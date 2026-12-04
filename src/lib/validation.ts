import { z } from "zod";

export const newsletterPageSchema = z.object({
  id: z.string().uuid(),
  section: z.string().trim().min(1).max(80),
  title: z.string().trim().max(180),
  kicker: z.string().trim().max(120),
  body: z.string().trim().max(6000),
  caption: z.string().trim().max(300),
  imageAssetId: z.string().uuid().nullable(),
  imageFit: z.enum(["cover", "contain"]).default("cover"),
  imagePosition: z.enum(["center", "top", "bottom"]).default("center"),
  textAlignment: z.enum(["left", "center"]).default("left"),
});

export const newsletterContentSchema = z.object({
  mode: z.enum(["strict", "creative"]),
  month: z.string().max(40),
  academicYear: z.string().max(40),
  theme: z.string().max(240),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  templateId: z.string().uuid().nullable(),
  activities: z.array(z.object({
    title: z.string().trim().min(1).max(160),
    date: z.string().max(40),
    description: z.string().max(2000),
    participants: z.string().max(300),
    achievement: z.string().max(600),
  })).max(500).default([]),
  pages: z.array(newsletterPageSchema).min(1).max(30),
});

export const saveProjectSchema = z.object({
  id: z.string().uuid().optional(),
  schoolId: z.string().uuid(),
  title: z.string().trim().min(1).max(140),
  status: z.enum(["draft", "completed", "published"]).default("draft"),
  content: newsletterContentSchema,
  saveVersion: z.boolean().default(false),
});

export const generateSchema = z.object({
  schoolId: z.string().uuid(),
  schoolName: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(140),
  month: z.string().max(40),
  academicYear: z.string().max(40),
  theme: z.string().max(240),
  introduction: z.string().max(3000),
  principalMessage: z.string().max(3000),
  mode: z.enum(["strict", "creative"]),
  activities: z.array(
    z.object({
      title: z.string().trim().min(1).max(160),
      date: z.string().max(40),
      description: z.string().max(2000),
      participants: z.string().max(300),
      achievement: z.string().max(600),
    }),
  ).max(500),
  photos: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string().max(240),
      category: z.string().max(60),
      description: z.string().max(500),
    }),
  ).max(30),
});
