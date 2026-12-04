import OpenAI from "openai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { generateSchema } from "@/lib/validation";

export const maxDuration = 60;

const generatedSchema = z.object({
  pages: z.array(
    z.object({
      section: z.string().min(1).max(80),
      title: z.string().max(180),
      kicker: z.string().max(120),
      body: z.string().max(6000),
      caption: z.string().max(300),
      imageAssetId: z.string().uuid().nullable(),
    }),
  ).min(1).max(16),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to generate a newsletter." }, { status: 401 });
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "OpenAI is not configured. Add OPENAI_API_KEY to the server environment." }, { status: 503 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = generateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Some newsletter fields are invalid.", details: parsed.error.flatten() }, { status: 400 });
  }

  const input = parsed.data;
  const { data: membership } = await supabase
    .from("school_members")
    .select("role")
    .eq("school_id", input.schoolId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) return NextResponse.json({ error: "You don't have access to this school." }, { status: 403 });
  if (membership.role === "viewer") {
    return NextResponse.json({ error: "Viewer access cannot generate or edit newsletters." }, { status: 403 });
  }
  if (input.photos.length > 0) {
    const ids = Array.from(new Set(input.photos.map((photo) => photo.id)));
    const { data: schoolPhotos, error: photoError } = await supabase
      .from("media_assets")
      .select("id")
      .eq("school_id", input.schoolId)
      .eq("kind", "photo")
      .in("id", ids);
    if (photoError || schoolPhotos?.length !== ids.length) {
      return NextResponse.json({ error: "One or more selected photos are unavailable in this school's library." }, { status: 400 });
    }
  }

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const completion = await client.chat.completions.create({
      model: "gpt-4.1-mini",
      temperature: 0.45,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "You are an exacting school newsletter editor. Return JSON matching {\"pages\":[{\"section\":\"string\",\"title\":\"string\",\"kicker\":\"string\",\"body\":\"string\",\"caption\":\"string\",\"imageAssetId\":\"uuid or null\"}]}.",
            "Use only facts present in the supplied user information. Never invent or infer people, dates, events, results, achievements, numbers, or quotes. Do not write a principal quote unless the supplied principal message contains one. Leave missing information out.",
            "You may improve grammar, readability, headlines, and organization without changing meaning. Keep an accurate, warm, professional educational tone. Make 2-10 concise pages, with a cover page and relevant sections. Do not create empty sections.",
            "Choose imageAssetId only from the provided photo IDs when the image description/category is relevant to that page; otherwise use null. Do not claim to visually inspect photos.",
            "Strict mode: keep section order and copy concise, suitable for a template with limited space. Creative mode: suggest a more varied editorial flow while remaining factual.",
          ].join(" "),
        },
        { role: "user", content: JSON.stringify(input) },
      ],
    });
    const text = completion.choices[0]?.message.content;
    if (!text) throw new Error("The AI returned an empty response.");
    const generated = generatedSchema.safeParse(JSON.parse(text));
    if (!generated.success) throw new Error("The AI response did not match the newsletter format.");
    const allowedPhotoIds = new Set(input.photos.map((photo) => photo.id));
    const pages = generated.data.pages.map((page, index) => ({
      ...page,
      id: crypto.randomUUID(),
      imageAssetId: page.imageAssetId && allowedPhotoIds.has(page.imageAssetId)
        ? page.imageAssetId
        : index === 0 && input.photos.length > 0
          ? input.photos[0].id
          : null,
    }));
    return NextResponse.json({ pages });
  } catch (error) {
    console.error("Newsletter generation failed", error);
    return NextResponse.json({ error: "Newsletter generation failed. Please try again or edit the content manually." }, { status: 502 });
  }
}
