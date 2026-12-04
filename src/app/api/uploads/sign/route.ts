import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, uploadBuckets, uploadLimit, uploadMimeTypes } from "@/lib/uploads/server";

const requestSchema = z.object({
  schoolId: z.string().uuid(),
  kind: z.enum(["logo", "photo", "template"]),
  name: z.string().trim().min(1).max(240),
  mimeType: z.string().max(100),
  sizeBytes: z.number().int().positive(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in before uploading files." }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Secure server-side uploads are not configured." }, { status: 503 });

  const raw = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  const input = parsed.data;
  if (!uploadMimeTypes[input.kind].includes(input.mimeType)) {
    return NextResponse.json({ error: "This file type is not supported for the selected upload category." }, { status: 415 });
  }
  if (input.sizeBytes > uploadLimit(input.kind)) {
    return NextResponse.json({ error: `File size must be less than ${input.kind === "logo" ? "5" : "20"} MB.` }, { status: 413 });
  }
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

  const safeName = input.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120) || "upload";
  const bucket = uploadBuckets[input.kind];
  const path = `${user.id}/${input.schoolId}/${crypto.randomUUID()}-${safeName}`;
  const { data, error } = await admin.storage.from(bucket).createSignedUploadUrl(path, { upsert: false });
  if (error || !data) {
    console.error("Signed file upload URL creation failed", error);
    return NextResponse.json({ error: "Could not prepare a secure upload. Please try again." }, { status: 502 });
  }
  return NextResponse.json({ bucket, path: data.path, token: data.token });
}
