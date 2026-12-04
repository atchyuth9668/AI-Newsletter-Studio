import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export type UploadKind = "logo" | "photo" | "template";

export const uploadBuckets: Record<UploadKind, string> = {
  logo: "school-logos",
  photo: "school-photos",
  template: "newsletter-templates",
};

export const uploadMimeTypes: Record<UploadKind, string[]> = {
  logo: ["image/png", "image/jpeg", "image/webp"],
  photo: ["image/png", "image/jpeg", "image/webp"],
  template: ["application/pdf", "image/png", "image/jpeg"],
};

export function uploadLimit(kind: UploadKind) {
  return kind === "logo" ? 5 * 1024 * 1024 : 20 * 1024 * 1024;
}

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function signatureMatches(type: string, bytes: Uint8Array) {
  if (type === "image/png") {
    return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  }
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === "image/webp") {
    return bytes.length >= 12
      && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
      && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  if (type === "application/pdf") return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  return false;
}
