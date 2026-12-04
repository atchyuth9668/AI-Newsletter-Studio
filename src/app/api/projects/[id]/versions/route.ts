import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to view version history." }, { status: 401 });
  const { id } = await context.params;
  const { data: project } = await supabase.from("projects").select("school_id").eq("id", id).maybeSingle();
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const { data: member } = await supabase
    .from("school_members")
    .select("user_id")
    .eq("school_id", project.school_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member) return NextResponse.json({ error: "You don't have access to this project." }, { status: 403 });
  const { data, error } = await supabase
    .from("project_versions")
    .select("id,created_at,snapshot")
    .eq("project_id", id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) {
    console.error("Version history load failed", error);
    return NextResponse.json({ error: "Could not load version history." }, { status: 500 });
  }
  return NextResponse.json({ versions: data ?? [] });
}
