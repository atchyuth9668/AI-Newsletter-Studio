import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { saveProjectSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to view projects." }, { status: 401 });
  const schoolId = new URL(request.url).searchParams.get("schoolId");
  let query = supabase
    .from("projects")
    .select("id,school_id,title,status,content,created_at,updated_at,school:schools(name)")
    .order("updated_at", { ascending: false });
  if (schoolId) query = query.eq("school_id", schoolId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Could not load projects." }, { status: 500 });
  return NextResponse.json({ projects: data });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to save projects." }, { status: 401 });
  const raw = await request.json().catch(() => null);
  const parsed = saveProjectSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid project data.", details: parsed.error.flatten() }, { status: 400 });
  const value = parsed.data;

  const { data: membership } = await supabase
    .from("school_members")
    .select("role")
    .eq("school_id", value.schoolId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) return NextResponse.json({ error: "You don't have access to this school." }, { status: 403 });
  if (membership.role === "viewer") return NextResponse.json({ error: "Viewer access cannot edit projects." }, { status: 403 });

  const imageIds = Array.from(new Set(value.content.pages.flatMap((page) => page.imageAssetId ? [page.imageAssetId] : [])));
  if (imageIds.length > 0) {
    const { data: schoolAssets, error: assetsError } = await supabase
      .from("media_assets")
      .select("id")
      .eq("school_id", value.schoolId)
      .in("id", imageIds);
    if (assetsError || schoolAssets?.length !== imageIds.length) {
      return NextResponse.json({ error: "A selected image is unavailable in this school's library." }, { status: 400 });
    }
  }
  if (value.content.templateId) {
    const { data: template } = await supabase
      .from("templates")
      .select("id")
      .eq("id", value.content.templateId)
      .eq("school_id", value.schoolId)
      .maybeSingle();
    if (!template) return NextResponse.json({ error: "The selected template reference is unavailable." }, { status: 400 });
  }

  const projectPayload = {
    ...(value.id ? { id: value.id } : {}),
    school_id: value.schoolId,
    title: value.title,
    status: value.status,
    content: value.content,
    created_by: user.id,
    updated_at: new Date().toISOString(),
  };
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .upsert(projectPayload)
    .select("id,school_id,title,status,content,created_at,updated_at")
    .single();
  if (projectError || !project) {
    console.error("Project save failed", projectError);
    return NextResponse.json({ error: "Could not save this project." }, { status: 500 });
  }

  const { error: clearError } = await supabase.from("newsletter_pages").delete().eq("project_id", project.id);
  if (clearError) {
    console.error("Page update failed", clearError);
    return NextResponse.json({ error: "Project was saved, but its pages could not be updated." }, { status: 500 });
  }
  const pageRows = value.content.pages.map((page, index) => ({
    project_id: project.id,
    school_id: value.schoolId,
    page_number: index + 1,
    content: page,
  }));
  const { error: pagesError } = await supabase.from("newsletter_pages").insert(pageRows);
  if (pagesError) {
    console.error("Page update failed", pagesError);
    return NextResponse.json({ error: "Project was saved, but its pages could not be updated." }, { status: 500 });
  }

  const { error: clearActivitiesError } = await supabase.from("activities").delete().eq("project_id", project.id);
  if (clearActivitiesError) {
    console.error("Activity update failed", clearActivitiesError);
    return NextResponse.json({ error: "Project and pages were saved, but activities could not be updated." }, { status: 500 });
  }
  if (value.content.activities.length > 0) {
    const activityRows = value.content.activities.map((activity) => ({
      school_id: value.schoolId,
      project_id: project.id,
      title: activity.title,
      activity_date: activity.date || null,
      description: activity.description,
      participants: activity.participants || null,
      achievement: activity.achievement || null,
    }));
    const { error: activitiesError } = await supabase.from("activities").insert(activityRows);
    if (activitiesError) {
      console.error("Activity update failed", activitiesError);
      return NextResponse.json({ error: "Project and pages were saved, but activities could not be updated." }, { status: 500 });
    }
  }

  if (value.saveVersion) {
    const { error: versionError } = await supabase.from("project_versions").insert({
      project_id: project.id,
      school_id: value.schoolId,
      created_by: user.id,
      snapshot: { title: value.title, status: value.status, content: value.content },
    });
    if (versionError) {
      console.error("Version snapshot failed", versionError);
      return NextResponse.json({ error: "Project saved, but the version snapshot could not be created." }, { status: 500 });
    }
  }
  return NextResponse.json({ project });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to delete projects." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Project ID is required." }, { status: 400 });
  const { data: project } = await supabase.from("projects").select("school_id").eq("id", id).maybeSingle();
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const { data: member } = await supabase
    .from("school_members")
    .select("role")
    .eq("school_id", project.school_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member || !["admin", "super_admin"].includes(member.role)) {
    return NextResponse.json({ error: "Only school admins can delete projects." }, { status: 403 });
  }
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Could not delete the project." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
