import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  createAdminClient,
  signatureMatches,
  uploadBuckets,
  uploadLimit,
  uploadMimeTypes,
} from "@/lib/uploads/server";

const requestSchema = z.object({
  schoolId: z.string().uuid(),
  kind: z.enum(["logo", "photo", "template"]),
  path: z.string().min(1).max(300),
  name: z.string().trim().min(1).max(240),
  category: z.string().trim().max(60).default("general"),
  description: z.string().trim().max(500).nullable().default(null),
  mimeType: z.string().max(100),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in before completing an upload." }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Secure server-side uploads are not configured." }, { status: 503 });

  const raw = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid upload completion request." }, { status: 400 });
  const input = parsed.data;
  const { data: membership } = await supabase
    .from("school_members")
    .select("role")
    .eq("school_id", input.schoolId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) return NextResponse.json({ error: "You don't have access to this school." }, { status: 403 });
  if (membership.role === "viewer") return NextResponse.json({ error: "Viewer access cannot upload files." }, { status: 403 });
  if (input.kind === "logo" && !["admin", "super_admin"].includes(membership.role)) {
    return NextResponse.json({ error: "Only school admins can replace the school logo." }, { status: 403 });
  }

  const bucket = uploadBuckets[input.kind];
  const pathParts = input.path.split("/");
  if (pathParts.length !== 3 || pathParts[0] !== user.id || pathParts[1] !== input.schoolId) {
    return NextResponse.json({ error: "The uploaded file path is invalid." }, { status: 400 });
  }
  const { data: existingAsset } = await admin.from("media_assets").select("id").eq("storage_path", input.path).maybeSingle();
  if (existingAsset) return NextResponse.json({ error: "This upload has already been completed." }, { status: 409 });
  if (!uploadMimeTypes[input.kind].includes(input.mimeType)) {
    return NextResponse.json({ error: "This file type is not supported for the selected upload category." }, { status: 415 });
  }
  const { data: blob, error: downloadError } = await admin.storage.from(bucket).download(input.path);
  if (downloadError || !blob) {
    return NextResponse.json({ error: "The uploaded file could not be verified." }, { status: 400 });
  }
  if (blob.size === 0 || blob.size > uploadLimit(input.kind)) {
    await admin.storage.from(bucket).remove([input.path]);
    return NextResponse.json({ error: "The uploaded file exceeds the allowed size." }, { status: 413 });
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (!signatureMatches(input.mimeType, bytes)) {
    await admin.storage.from(bucket).remove([input.path]);
    return NextResponse.json({ error: "The file content does not match its declared MIME type." }, { status: 415 });
  }

  const { data: asset, error: assetError } = await admin.from("media_assets").insert({
    school_id: input.schoolId,
    uploaded_by: user.id,
    kind: input.kind,
    category: input.category || (input.kind === "logo" ? "School Logo" : "general"),
    name: input.name,
    description: input.kind === "photo" ? input.description : null,
    mime_type: input.mimeType,
    size_bytes: blob.size,
    bucket,
    storage_path: input.path,
  }).select("*").single();
  if (assetError || !asset) {
    await admin.storage.from(bucket).remove([input.path]);
    console.error("Uploaded file metadata save failed", assetError);
    return NextResponse.json({ error: "The file was uploaded but its metadata could not be saved." }, { status: 500 });
  }

  let template = null;
  if (input.kind === "template") {
    const { data, error: templateError } = await admin.from("templates").insert({
      school_id: input.schoolId,
      media_asset_id: asset.id,
      created_by: user.id,
      name: input.name,
      reference_json: { originalName: input.name, mimeType: input.mimeType, byteSize: blob.size },
    }).select("*").single();
    if (templateError || !data) {
      await admin.from("media_assets").delete().eq("id", asset.id);
      await admin.storage.from(bucket).remove([input.path]);
      console.error("Template reference save failed", templateError);
      return NextResponse.json({ error: "The template file was uploaded but its reference could not be saved." }, { status: 500 });
    }
    template = data;
  }
  if (input.kind === "logo") {
    const { error: logoError } = await admin.from("schools").update({ logo_asset_id: asset.id }).eq("id", input.schoolId);
    if (logoError) {
      await admin.from("media_assets").delete().eq("id", asset.id);
      await admin.storage.from(bucket).remove([input.path]);
      console.error("School logo update failed", logoError);
      return NextResponse.json({ error: "The logo was uploaded but could not be assigned to this school." }, { status: 500 });
    }
  }

  const { data: signed, error: signedError } = await admin.storage.from(bucket).createSignedUrl(input.path, 3600);
  if (signedError || !signed) {
    console.error("Private file URL creation failed", signedError);
    return NextResponse.json({ error: "The upload succeeded but a preview URL could not be created." }, { status: 500 });
  }
  return NextResponse.json({ asset: { ...asset, url: signed.signedUrl }, template });
}
