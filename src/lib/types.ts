export type SchoolRole = "super_admin" | "admin" | "editor" | "viewer";
export type AssetKind = "logo" | "photo" | "template";

export interface School {
  id: string;
  name: string;
  academic_year: string | null;
  location: string | null;
  address: string | null;
  principal_name: string | null;
  contact_email: string | null;
  brand_primary: string;
  brand_secondary: string;
  logo_asset_id: string | null;
  created_at: string;
}

export interface MediaAsset {
  id: string;
  school_id: string;
  kind: AssetKind;
  category: string;
  name: string;
  description: string | null;
  mime_type: string;
  size_bytes: number;
  bucket: string;
  storage_path: string;
  created_at: string;
  url?: string;
}

export interface NewsletterPage {
  id: string;
  section: string;
  title: string;
  kicker: string;
  body: string;
  caption: string;
  imageAssetId: string | null;
  imageFit: "cover" | "contain";
  imagePosition: "center" | "top" | "bottom";
  textAlignment: "left" | "center";
}

export interface NewsletterElement {
  id: string;
  project_id: string;
  page_id: string;
  school_id: string;
  element_type: "text" | "image" | "shape";
  x: number;
  y: number;
  width: number;
  height: number;
  z_index: number;
  properties: Record<string, unknown>;
}

export interface NewsletterContent {
  mode: "strict" | "creative";
  month: string;
  academicYear: string;
  theme: string;
  primaryColor: string;
  secondaryColor: string;
  templateId: string | null;
  activities: ActivityInput[];
  pages: NewsletterPage[];
}

export interface Project {
  id: string;
  school_id: string;
  title: string;
  status: "draft" | "completed" | "published";
  content: NewsletterContent;
  updated_at: string;
  created_at: string;
  school?: { name: string };
}

export interface Template {
  id: string;
  school_id: string;
  media_asset_id: string;
  name: string;
  reference_json: Record<string, unknown>;
  created_at: string;
  media?: MediaAsset;
}

export interface ActivityInput {
  title: string;
  date: string;
  description: string;
  participants: string;
  achievement: string;
}
