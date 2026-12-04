"use client";

/* eslint-disable react/no-unescaped-entities, @next/next/no-img-element */
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  FileImage,
  FileText,
  FolderOpen,
  ImagePlus,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Redo2,
  Undo2,
  Palette,
  Plus,
  Printer,
  Save,
  School as SchoolIcon,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { toJpeg, toPng } from "html-to-image";
import type { CSSProperties, DragEvent, FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ActivityInput,
  MediaAsset,
  NewsletterContent,
  NewsletterPage,
  Project,
  School,
  SchoolRole,
  Template,
} from "@/lib/types";
import { createClient } from "@/lib/supabase/client";
import { newsletterContentSchema } from "@/lib/validation";

type ViewName = "dashboard" | "create" | "templates" | "library" | "projects" | "exports" | "settings";
type AuthMode = "signin" | "signup" | "forgot" | "update";
type ExportRow = { id: string; project_id: string; format: string; created_at: string; project?: { title: string } };
type StudioClient = NonNullable<ReturnType<typeof createClient>>;

const errorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
};

const mimeAllowed = (kind: "logo" | "photo" | "template", file: File) => {
  const allowed = kind === "template"
    ? ["application/pdf", "image/png", "image/jpeg"]
    : kind === "photo"
      ? ["image/png", "image/jpeg", "image/webp"]
      : ["image/png", "image/jpeg", "image/webp"];
  return allowed.includes(file.type);
};

const assetSignedUrl = async (client: StudioClient, asset: MediaAsset) => {
  const { data, error } = await client.storage.from(asset.bucket).createSignedUrl(asset.storage_path, 3600);
  if (error) throw error;
  return data.signedUrl;
};

const sectionInitial = (): ActivityInput => ({
  title: "",
  date: "",
  description: "",
  participants: "",
  achievement: "",
});

const pageFrom = (input: Partial<NewsletterPage>): NewsletterPage => ({
  id: crypto.randomUUID(),
  section: input.section ?? "New section",
  title: input.title ?? "",
  kicker: input.kicker ?? "",
  body: input.body ?? "",
  caption: input.caption ?? "",
  imageAssetId: input.imageAssetId ?? null,
  imageFit: input.imageFit ?? "cover",
  imagePosition: input.imagePosition ?? "center",
  textAlignment: input.textAlignment ?? "left",
});

function IconButton({
  label,
  onClick,
  children,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#e7e8e5] bg-white text-[#46515c] transition hover:border-[#cbd6df] hover:bg-[#f5f8fa] disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 text-sm font-medium text-[#36424e] ${className}`}>
      {label}
      {children}
    </label>
  );
}

const inputClass = "w-full rounded-lg border border-[#dfe3e6] bg-white px-3 py-2.5 text-sm text-[#202b35] outline-none transition placeholder:text-[#99a2aa] focus:border-[#4a7da3] focus:ring-2 focus:ring-[#4a7da3]/15";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-lg bg-[#244f71] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1d435f] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-[#dfe3e6] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#394753] transition hover:bg-[#f6f8f8] disabled:cursor-not-allowed disabled:opacity-50";

export default function Studio() {
  const client = useMemo(() => createClient(), []);
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [view, setView] = useState<ViewName>("dashboard");
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolId, setSchoolId] = useState("");
  const [role, setRole] = useState<SchoolRole | null>(null);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [exports, setExports] = useState<ExportRow[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [schoolModal, setSchoolModal] = useState(false);
  const [schoolName, setSchoolName] = useState("");
  const [schoolLocation, setSchoolLocation] = useState("");
  const [schoolYear, setSchoolYear] = useState("");
  const [schoolBusy, setSchoolBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadKind, setUploadKind] = useState<"logo" | "photo" | "template" | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [photoCategory, setPhotoCategory] = useState("Student Activities");
  const [photoDescription, setPhotoDescription] = useState("");

  const [newsletterTitle, setNewsletterTitle] = useState("");
  const [newsletterMonth, setNewsletterMonth] = useState("");
  const [newsletterYear, setNewsletterYear] = useState("");
  const [newsletterTheme, setNewsletterTheme] = useState("");
  const [newsletterIntroduction, setNewsletterIntroduction] = useState("");
  const [principalMessage, setPrincipalMessage] = useState("");
  const [activities, setActivities] = useState<ActivityInput[]>([sectionInitial()]);
  const [generationMode, setGenerationMode] = useState<"strict" | "creative">("strict");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [generating, setGenerating] = useState(false);

  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [workingTitle, setWorkingTitle] = useState("");
  const [workingContent, setWorkingContent] = useState<NewsletterContent | null>(null);
  const [focusedPage, setFocusedPage] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [versions, setVersions] = useState<Array<{ id: string; created_at: string; snapshot: { title: string; status: Project["status"]; content: NewsletterContent } }>>([]);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<"pages" | "design" | "media">("pages");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [exporting, setExporting] = useState<"" | "pdf" | "png" | "jpeg">("");
  const pageRefs = useRef<Array<HTMLElement | null>>([]);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const templateInputRef = useRef<HTMLInputElement>(null);
  const workspaceRequest = useRef(0);
  const uploadCount = useRef(0);
  const contentUndo = useRef<NewsletterContent[]>([]);
  const contentRedo = useRef<NewsletterContent[]>([]);

  const activeSchool = schools.find((school) => school.id === schoolId) ?? null;
  const activeAssets = assets.filter((asset) => asset.school_id === schoolId);
  const photoAssets = activeAssets.filter((asset) => asset.kind === "photo");
  const logoAsset = activeAssets.find((asset) => asset.id === activeSchool?.logo_asset_id);
  const canEdit = role !== null && role !== "viewer";
  const canManage = role === "admin" || role === "super_admin";
  const editorPages = workingContent?.pages ?? [];

  const resetNewsletterDraft = () => {
    setNewsletterTitle("");
    setNewsletterMonth("");
    setNewsletterYear("");
    setNewsletterTheme("");
    setNewsletterIntroduction("");
    setPrincipalMessage("");
    setActivities([sectionInitial()]);
    setSelectedTemplateId("");
    setCurrentProject(null);
    setWorkingContent(null);
    setDirty(false);
  };

  const changeSchool = async (nextSchoolId: string) => {
    if (generating || uploading || saving) return;
    const hasUnsubmittedNewsletter = Boolean(
      newsletterTitle.trim()
      || newsletterMonth.trim()
      || newsletterTheme.trim()
      || newsletterIntroduction.trim()
      || principalMessage.trim()
      || activities.some((activity) => activity.title.trim() || activity.description.trim()),
    );
    if (currentProject && dirty && workingContent) {
      setSaving(true);
      try {
        await persistProject(currentProject, workingTitle.trim(), workingContent);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "Could not save before switching schools.");
        return;
      } finally {
        setSaving(false);
      }
    } else if (hasUnsubmittedNewsletter && !window.confirm("Switching schools clears this unsaved newsletter form. Continue?")) {
      return;
    }
    resetNewsletterDraft();
    setRole(null);
    setAssets([]);
    setTemplates([]);
    setProjects([]);
    setExports([]);
    setSchoolId(nextSchoolId);
  };

  const reloadWorkspace = useCallback(async (nextSchoolId?: string) => {
    if (!client || !user) return;
    await Promise.resolve();
    const requestId = ++workspaceRequest.current;
    setWorkspaceLoading(true);
    setError("");
    try {
      const [{ data: schoolData, error: schoolError }, { data: membershipData, error: memberError }] = await Promise.all([
        client.from("schools").select("*").order("created_at", { ascending: true }),
        client.from("school_members").select("school_id,role"),
      ]);
      if (schoolError) throw schoolError;
      if (memberError) throw memberError;
      const loadedSchools = (schoolData ?? []) as School[];
      if (requestId !== workspaceRequest.current) return;
      setSchools(loadedSchools);
      const selectedSchool = loadedSchools.some((school) => school.id === nextSchoolId)
        ? nextSchoolId!
        : loadedSchools.some((school) => school.id === schoolId)
          ? schoolId
          : loadedSchools[0]?.id ?? "";
      setSchoolId(selectedSchool);
      const membership = (membershipData ?? []).find((item: { school_id: string }) => item.school_id === selectedSchool);
      setRole((membership?.role as SchoolRole | undefined) ?? null);
      if (!selectedSchool) {
        setAssets([]);
        setTemplates([]);
        setProjects([]);
        setExports([]);
        return;
      }

      const [assetResult, templateResult, projectResponse, exportResult] = await Promise.all([
        client.from("media_assets").select("*").eq("school_id", selectedSchool).order("created_at", { ascending: false }),
        client.from("templates").select("*").eq("school_id", selectedSchool).order("created_at", { ascending: false }),
        fetch(`/api/projects?schoolId=${encodeURIComponent(selectedSchool)}`, { cache: "no-store" }),
        client.from("exports").select("id,project_id,format,created_at,project:projects(title)").eq("school_id", selectedSchool).order("created_at", { ascending: false }).limit(50),
      ]);
      if (assetResult.error) throw assetResult.error;
      if (templateResult.error) throw templateResult.error;
      if (exportResult.error) throw exportResult.error;
      const assetRows = (assetResult.data ?? []) as MediaAsset[];
      const signatureFailures: string[] = [];
      const signedAssets = await Promise.all(assetRows.map(async (asset) => {
        try {
          return { ...asset, url: await assetSignedUrl(client, asset) };
        } catch (signError) {
          console.error("Private asset preview URL could not be created", signError);
          signatureFailures.push(asset.name);
          return asset;
        }
      }));
      if (signatureFailures.length > 0) {
        setError(`Some private file previews could not be loaded (${signatureFailures.length}). Refresh the school library to retry.`);
      }
      if (requestId !== workspaceRequest.current) return;
      setAssets(signedAssets);
      const templateRows = (templateResult.data ?? []) as Template[];
      setTemplates(templateRows.map((template) => ({
        ...template,
        media: signedAssets.find((asset) => asset.id === template.media_asset_id),
      })));
      const projectBody = await projectResponse.json();
      if (!projectResponse.ok) throw new Error(projectBody.error ?? "Could not load projects.");
      setProjects((projectBody.projects ?? []) as Project[]);
      const exportRows = (exportResult.data ?? []).map((row) => ({
        ...row,
        project: row.project?.[0],
      }));
      setExports(exportRows as ExportRow[]);
    } catch (loadError) {
      setError(errorMessage(loadError, "Could not load this school workspace."));
    } finally {
      if (requestId === workspaceRequest.current) setWorkspaceLoading(false);
    }
  }, [client, schoolId, user]);

  useEffect(() => {
    if (!client) {
      return;
    }
    let active = true;
    client.auth.getUser().then(({ data }) => {
      if (active) {
        setUser(data.user ? { id: data.user.id, email: data.user.email } : null);
        setAuthLoading(false);
      }
    }).catch(() => {
      if (active) setAuthLoading(false);
    });
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
      setAuthError("");
      if (event === "PASSWORD_RECOVERY") setAuthMode("update");
      if (!session?.user) {
        resetNewsletterDraft();
        setCurrentProject(null);
        setWorkingContent(null);
        setSchools([]);
        setSchoolId("");
        setAssets([]);
        setTemplates([]);
        setProjects([]);
        setExports([]);
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => void reloadWorkspace(), 0);
    return () => window.clearTimeout(timer);
  }, [reloadWorkspace, user]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client) return;
    setAuthBusy(true);
    setAuthError("");
    setAuthSuccess("");
    try {
      if (authMode === "signin") {
        const { error: signInError } = await client.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
      } else if (authMode === "signup") {
        const { data, error: signUpError } = await client.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setAuthSuccess("Check your inbox to confirm your email before signing in.");
          setAuthMode("signin");
        }
      } else if (authMode === "forgot") {
        const { error: resetError } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/`,
        });
        if (resetError) throw resetError;
        setAuthSuccess("If an account exists for that address, a password reset email has been sent.");
      } else {
        const { error: updateError } = await client.auth.updateUser({ password });
        if (updateError) throw updateError;
        setAuthSuccess("Password updated. You can continue to your workspace.");
        setAuthMode("signin");
      }
    } catch (signError) {
      setAuthError(signError instanceof Error ? signError.message : "Authentication failed. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  };

  const createSchool = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || schoolName.trim().length === 0) return;
    if (!currentProject && (newsletterTitle.trim() || activities.some((activity) => activity.title.trim() || activity.description.trim()))
      && !window.confirm("Creating this school will clear the unsaved newsletter form. Continue?")) return;
    setSchoolBusy(true);
    setError("");
    try {
      const { data, error: createError } = await client.rpc("create_school", {
        school_name: schoolName.trim(),
        school_year: schoolYear.trim() || null,
        school_location: schoolLocation.trim() || null,
      });
      if (createError) throw createError;
      const newId = data as string;
      resetNewsletterDraft();
      setRole(null);
      setSchoolModal(false);
      setSchoolName("");
      setSchoolYear("");
      setSchoolLocation("");
      setNotice("School workspace created.");
      await reloadWorkspace(newId);
    } catch (createError) {
      setError(errorMessage(createError, "Could not create the school."));
    } finally {
      setSchoolBusy(false);
    }
  };

  const uploadAsset = async (file: File, kind: "logo" | "photo" | "template") => {
    if (!client || !user || !activeSchool) return;
    const maxBytes = kind === "logo" ? 5 * 1024 * 1024 : 20 * 1024 * 1024;
    if (!mimeAllowed(kind, file)) {
      setError(kind === "template"
        ? "Templates must be PDF, PNG, or JPG files."
        : "Images must be PNG, JPG, or WEBP files.");
      return;
    }
    if (file.size === 0 || file.size > maxBytes) {
      setError(`This file must be smaller than ${kind === "logo" ? "5" : "20"} MB.`);
      return;
    }
    uploadCount.current += 1;
    setUploading(true);
    setUploadKind(kind);
    setError("");
    try {
      const assetName = kind === "template" && templateName.trim() ? templateName.trim() : file.name;
      const signedResponse = await fetch("/api/uploads/sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schoolId: activeSchool.id,
          kind,
          name: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
        }),
      });
      const signed = await signedResponse.json();
      if (!signedResponse.ok) throw new Error(signed.error ?? "Could not prepare a secure upload.");
      const { error: storageError } = await client.storage
        .from(signed.bucket as string)
        .uploadToSignedUrl(signed.path as string, signed.token as string, file, { contentType: file.type });
      if (storageError) throw storageError;
      const response = await fetch("/api/uploads/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schoolId: activeSchool.id,
          kind,
          path: signed.path,
          name: assetName,
          category: kind === "logo" ? "School Logo" : kind === "template" ? "Design reference" : photoCategory,
          description: photoDescription.trim() || null,
          mimeType: file.type,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Upload failed. Please try again.");
      const asset = result.asset as MediaAsset;
      if (kind === "template") {
        const template = result.template as Template;
        setTemplates((current) => [{ ...template, media: asset }, ...current]);
        setSelectedTemplateId((current) => current || template.id);
      }
      if (kind === "logo") {
        setSchools((current) => current.map((school) =>
          school.id === activeSchool.id ? { ...school, logo_asset_id: asset.id } : school,
        ));
      }
      setAssets((current) => [asset, ...current]);
      setNotice(`${kind === "template" ? "Template reference" : kind === "logo" ? "School logo" : "Photo"} uploaded.`);
      setPhotoDescription("");
      setTemplateName("");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed. Please try again.");
    } finally {
      uploadCount.current = Math.max(0, uploadCount.current - 1);
      setUploading(uploadCount.current > 0);
      if (uploadCount.current === 0) setUploadKind(null);
    }
  };

  const recordExport = async (format: "pdf" | "png" | "jpeg") => {
    if (!client || !currentProject || !activeSchool || !user) return;
    const { error: saveError } = await client.from("exports").insert({
      school_id: activeSchool.id,
      project_id: currentProject.id,
      created_by: user.id,
      format,
    });
    if (saveError) throw saveError;
    setExports((current) => [{
      id: crypto.randomUUID(),
      project_id: currentProject.id,
      format,
      created_at: new Date().toISOString(),
      project: { title: workingTitle },
    }, ...current]);
  };

  const persistProject = useCallback(async (
    project: Project | null,
    title: string,
    content: NewsletterContent,
    saveVersion = false,
    status?: Project["status"],
  ) => {
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...(project ? { id: project.id } : {}),
        schoolId: project?.school_id ?? schoolId,
        title,
        status: status ?? project?.status ?? "draft",
        content,
        saveVersion,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not save the newsletter.");
    const saved = result.project as Project;
    setProjects((current) => {
      const existing = current.find((entry) => entry.id === saved.id);
      const complete = { ...existing, ...saved, school: existing?.school ?? { name: activeSchool?.name ?? "School" } };
      return existing
        ? current.map((entry) => entry.id === saved.id ? complete : entry)
        : [complete, ...current];
    });
    return saved;
  }, [activeSchool?.name, schoolId]);

  const generateNewsletter = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSchool || !client) return;
    const validActivities = activities.filter((activity) => activity.title.trim());
    if (validActivities.length === 0 && !newsletterIntroduction.trim() && !principalMessage.trim()) {
      setError("Add at least one activity, introduction, or principal message before generating.");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schoolId: activeSchool.id,
          schoolName: activeSchool.name,
          title: newsletterTitle.trim() || `${newsletterMonth || "School"} Newsletter`,
          month: newsletterMonth,
          academicYear: newsletterYear || activeSchool.academic_year || "",
          theme: newsletterTheme,
          introduction: newsletterIntroduction,
          principalMessage,
          mode: generationMode,
          activities: validActivities,
          photos: photoAssets.map((asset) => ({
            id: asset.id,
            name: asset.name,
            category: asset.category,
            description: asset.description ?? "",
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Newsletter generation failed.");
      const pages = (result.pages as Array<Pick<NewsletterPage, "section" | "title" | "kicker" | "body" | "caption" | "imageAssetId">>).map((page) => pageFrom(page));
      const content: NewsletterContent = {
        mode: generationMode,
        month: newsletterMonth,
        academicYear: newsletterYear || activeSchool.academic_year || "",
        theme: newsletterTheme,
        primaryColor: activeSchool.brand_primary,
        secondaryColor: activeSchool.brand_secondary,
        templateId: selectedTemplateId || null,
        activities: validActivities,
        pages,
      };
      const title = newsletterTitle.trim() || `${newsletterMonth || "School"} Newsletter`;
      const saved = await persistProject(null, title, content);
      setCurrentProject(saved);
      setWorkingTitle(saved.title);
      setWorkingContent(content);
      contentUndo.current = [];
      contentRedo.current = [];
      setCanUndo(false);
      setCanRedo(false);
      setFocusedPage(0);
      setDirty(false);
      setView("projects");
      setNotice("Newsletter generated and saved. Your content is editable.");
      void reloadWorkspace(schoolId);
    } catch (generateError) {
      setError(generateError instanceof Error ? generateError.message : "Newsletter generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const openProject = (project: Project) => {
    if (!project.content || !Array.isArray(project.content.pages)) {
      setError("This project has no editable newsletter pages.");
      return;
    }
    setCurrentProject(project);
    setWorkingTitle(project.title);
    setWorkingContent(project.content);
    setFocusedPage(0);
    setDirty(false);
    setEditorTab("pages");
    contentUndo.current = [];
    contentRedo.current = [];
    setCanUndo(false);
    setCanRedo(false);
    setVersionsOpen(false);
    setView("projects");
  };

  const updateContent = (update: (content: NewsletterContent) => NewsletterContent) => {
    if (workingContent) {
      contentUndo.current = [...contentUndo.current.slice(-39), structuredClone(workingContent)];
      contentRedo.current = [];
      setCanUndo(true);
      setCanRedo(false);
    }
    setWorkingContent((current) => current ? update(current) : current);
    setDirty(true);
  };

  const undoContent = () => {
    const previous = contentUndo.current.pop();
    if (!previous || !workingContent) return;
    contentRedo.current = [...contentRedo.current.slice(-39), structuredClone(workingContent)];
    setCanUndo(contentUndo.current.length > 0);
    setCanRedo(true);
    setWorkingContent(previous);
    setFocusedPage(Math.min(focusedPage, previous.pages.length - 1));
    setDirty(true);
  };

  const redoContent = () => {
    const next = contentRedo.current.pop();
    if (!next || !workingContent) return;
    contentUndo.current = [...contentUndo.current.slice(-39), structuredClone(workingContent)];
    setCanUndo(true);
    setCanRedo(contentRedo.current.length > 0);
    setWorkingContent(next);
    setFocusedPage(Math.min(focusedPage, next.pages.length - 1));
    setDirty(true);
  };

  useEffect(() => {
    if (view !== "projects" || !currentProject) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      if (event.shiftKey) redoContent();
      else undoContent();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    if (!dirty || !currentProject || !workingContent || !workingTitle.trim()) return;
    const timer = window.setTimeout(async () => {
      setSaving(true);
      try {
        const saved = await persistProject(currentProject, workingTitle.trim(), workingContent);
        setCurrentProject(saved);
        setDirty(false);
        setLastSaved(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "Autosave failed.");
      } finally {
        setSaving(false);
      }
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [currentProject, dirty, persistProject, workingContent, workingTitle]);

  const saveVersion = async () => {
    if (!workingContent || !currentProject) return;
    setHistoryBusy(true);
    setError("");
    try {
      const saved = await persistProject(currentProject, workingTitle.trim(), workingContent, true);
      setCurrentProject(saved);
      setDirty(false);
      setLastSaved(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      setNotice("A named project version has been saved to version history.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not create a version.");
    } finally {
      setHistoryBusy(false);
    }
  };

  const toggleProjectStatus = async () => {
    if (!currentProject || !workingContent || !canEdit) return;
    const status = currentProject.status === "completed" ? "draft" : "completed";
    setSaving(true);
    setError("");
    try {
      const saved = await persistProject(currentProject, workingTitle.trim(), workingContent, false, status);
      setCurrentProject(saved);
      setDirty(false);
      setLastSaved(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      setNotice(status === "completed" ? "Newsletter marked complete." : "Newsletter moved back to drafts.");
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not update the project status.");
    } finally {
      setSaving(false);
    }
  };

  const backFromEditor = async () => {
    if (dirty && currentProject && workingContent) {
      setSaving(true);
      try {
        const saved = await persistProject(currentProject, workingTitle.trim(), workingContent);
        setCurrentProject(saved);
        setDirty(false);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "Could not save before leaving the editor.");
        return;
      } finally {
        setSaving(false);
      }
    }
    setCurrentProject(null);
    setWorkingContent(null);
    setDirty(false);
  };

  const addPage = () => {
    const newPage = pageFrom({ section: "New section", title: "Add a headline", body: "" });
    updateContent((content) => ({ ...content, pages: [...content.pages, newPage] }));
    setFocusedPage(editorPages.length);
  };

  const movePage = (index: number, direction: -1 | 1) => {
    if (!workingContent) return;
    const target = index + direction;
    if (target < 0 || target >= workingContent.pages.length) return;
    updateContent((content) => {
      const pages = [...content.pages];
      [pages[index], pages[target]] = [pages[target], pages[index]];
      return { ...content, pages };
    });
    setFocusedPage(target);
  };

  const exportPageImage = async (format: "png" | "jpeg", pageIndex: number) => {
    if (!currentProject || !client || !pageRefs.current[pageIndex]) return;
    setExporting(format);
    setError("");
    try {
      const element = pageRefs.current[pageIndex]!;
      const dataUrl = format === "png"
        ? await toPng(element, { pixelRatio: 3, cacheBust: true, backgroundColor: "#ffffff", style: { outline: "none" }, filter: (node) => !node.classList?.contains("paper-floating-actions") })
        : await toJpeg(element, { pixelRatio: 3, quality: 0.96, cacheBust: true, backgroundColor: "#ffffff", style: { outline: "none" }, filter: (node) => !node.classList?.contains("paper-floating-actions") });
      const link = document.createElement("a");
      link.download = `${workingTitle.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase()}-page-${pageIndex + 1}.${format === "jpeg" ? "jpg" : "png"}`;
      link.href = dataUrl;
      link.click();
      await recordExport(format);
      setNotice(`Page ${pageIndex + 1} exported as high-resolution ${format.toUpperCase()}.`);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Image export failed.");
    } finally {
      setExporting("");
    }
  };

  const exportPdf = async () => {
    if (!currentProject) return;
    setExporting("pdf");
    setError("");
    try {
      await recordExport("pdf");
      window.print();
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not record this export.");
    } finally {
      setExporting("");
    }
  };

  const openPhotoPicker = () => {
    setView("library");
    window.setTimeout(() => photoInputRef.current?.click(), 80);
  };

  const deleteProject = async (project: Project) => {
    if (!window.confirm(`Delete "${project.title}" and its saved versions? This cannot be undone.`)) return;
    const response = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error ?? "Could not delete the project.");
      return;
    }
    setProjects((current) => current.filter((entry) => entry.id !== project.id));
    if (currentProject?.id === project.id) {
      setCurrentProject(null);
      setWorkingContent(null);
    }
    setNotice("Project deleted.");
  };

  const duplicateProject = async (project: Project) => {
    try {
      const saved = await persistProject(null, `${project.title} copy`, project.content);
      await reloadWorkspace();
      openProject(saved);
      setNotice("Project duplicated.");
    } catch (duplicateError) {
      setError(duplicateError instanceof Error ? duplicateError.message : "Could not duplicate project.");
    }
  };

  if (!client) return <SetupScreen />;
  if (authLoading) return <LoadingScreen label="Connecting to your workspace" />;
  if (!user || authMode === "update") {
    return (
      <AuthScreen
        mode={authMode}
        setMode={(next) => {
          setAuthMode(next);
          setAuthError("");
          setAuthSuccess("");
        }}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        fullName={fullName}
        setFullName={setFullName}
        busy={authBusy}
        error={authError}
        success={authSuccess}
        onSubmit={signIn}
      />
    );
  }

  const nav = [
    { id: "dashboard" as const, label: "Overview", icon: LayoutDashboard },
    { id: "create" as const, label: "Create newsletter", icon: Sparkles },
    { id: "templates" as const, label: "Templates", icon: BookOpen },
    { id: "library" as const, label: "School library", icon: ImagePlus },
    { id: "projects" as const, label: "My projects", icon: FolderOpen },
    { id: "exports" as const, label: "Export history", icon: Download },
    { id: "settings" as const, label: "School settings", icon: Settings },
  ];

  return (
    <div className="studio-shell min-h-screen bg-[#f7f8f7] text-[#24313c]">
      <div className="studio-layout">
        <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
          <div className="brand-lockup">
            <div className="brand-symbol"><Sparkles size={19} strokeWidth={2.2} /></div>
            <div><div className="brand-name">Newsletter Studio</div><div className="brand-caption">SCHOOL EDITION</div></div>
            <button type="button" className="mobile-close" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={18} /></button>
          </div>
          <div className="school-switcher">
            <span className="school-avatar"><SchoolIcon size={17} /></span>
            <select aria-label="Choose school" value={schoolId} disabled={generating || uploading || saving} onChange={(event) => void changeSchool(event.target.value)}>
              {schools.length === 0 && <option value="">Set up your school</option>}
              {schools.map((school) => <option value={school.id} key={school.id}>{school.name}</option>)}
            </select>
            <ChevronDown size={14} className="switcher-chevron" />
          </div>
          <div className="nav-caption">WORKSPACE</div>
          <nav className="side-nav">
            {nav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`nav-item ${view === item.id ? "nav-item-active" : ""}`}
                  onClick={() => { setView(item.id); setMobileMenu(false); }}
                >
                  <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>
                  {item.id === "projects" && projects.length > 0 && <span className="nav-count">{projects.length}</span>}
                </button>
              );
            })}
          </nav>
          <div className="sidebar-bottom">
            <div className="help-card">
              <span className="help-icon"><CircleHelp size={17} /></span>
              <div><strong>Need a hand?</strong><span>Make your next issue shine.</span></div>
              <a href="mailto:support@ainewsletter.studio" aria-label="Email support"><ArrowRight size={15} /></a>
            </div>
            <div className="user-card">
              <div className="user-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</div>
              <div className="user-copy"><strong>{user.email?.split("@")[0] ?? "Your account"}</strong><span>{role ? role.replace("_", " ") : "Member"}</span></div>
              <button type="button" title="Sign out" aria-label="Sign out" className="logout-button" onClick={async () => { await client.auth.signOut(); resetNewsletterDraft(); setSchools([]); setSchoolId(""); setAssets([]); setTemplates([]); setProjects([]); setExports([]); }}><LogOut size={17} /></button>
            </div>
          </div>
        </aside>
        {mobileMenu && <button className="sidebar-scrim" onClick={() => setMobileMenu(false)} aria-label="Close navigation" />}

        <main className="main-panel">
          <header className="topbar">
            <button type="button" className="mobile-menu-button" onClick={() => setMobileMenu(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <div className="breadcrumbs"><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>{currentProject && view === "projects" ? currentProject.title : nav.find((item) => item.id === view)?.label}</strong></div>
            <div className="topbar-right">
              <span className={`connection-indicator ${workspaceLoading || saving || dirty ? "is-loading" : ""}`}><span />{workspaceLoading ? "Syncing" : saving || dirty ? "Saving" : "All changes saved"}</span>
              {canEdit && <button type="button" className="topbar-create" onClick={() => setView("create")}><Plus size={16} /> New newsletter</button>}
            </div>
          </header>

          <section className={`page-content ${view === "projects" && currentProject ? "page-content-editor" : ""}`}>
            {(error || notice) && (
              <div className={`toast-message ${error ? "toast-error" : "toast-success"}`} role={error ? "alert" : "status"}>
                <span>{error || notice}</span>
                <button type="button" onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss message"><X size={15} /></button>
              </div>
            )}

            {!schoolId ? (
              <EmptySchoolState onCreate={() => setSchoolModal(true)} />
            ) : view === "dashboard" ? (
              <Dashboard
                school={activeSchool}
                schoolCount={schools.length}
                projects={projects}
                assets={activeAssets}
                canEdit={canEdit}
                loading={workspaceLoading}
                onCreate={() => setView("create")}
                onUpload={() => setView("library")}
                onOpen={openProject}
                onAddSchool={() => setSchoolModal(true)}
              />
            ) : view === "create" ? (
              <CreateView
                school={activeSchool}
                photos={photoAssets}
                templates={templates}
                mode={generationMode}
                setMode={setGenerationMode}
                title={newsletterTitle}
                setTitle={setNewsletterTitle}
                month={newsletterMonth}
                setMonth={setNewsletterMonth}
                year={newsletterYear}
                setYear={setNewsletterYear}
                theme={newsletterTheme}
                setTheme={setNewsletterTheme}
                introduction={newsletterIntroduction}
                setIntroduction={setNewsletterIntroduction}
                principalMessage={principalMessage}
                setPrincipalMessage={setPrincipalMessage}
                activities={activities}
                setActivities={setActivities}
                selectedTemplateId={selectedTemplateId}
                setSelectedTemplateId={setSelectedTemplateId}
                busy={generating}
                canEdit={canEdit}
                onGenerate={generateNewsletter}
                onGoToTemplates={() => setView("templates")}
                onGoToPhotos={() => setView("library")}
              />
            ) : view === "templates" ? (
              <TemplatesView
                templates={templates}
                canEdit={canEdit}
                uploading={uploading && uploadKind === "template"}
                templateName={templateName}
                setTemplateName={setTemplateName}
                inputRef={templateInputRef}
                onFile={(file) => void uploadAsset(file, "template")}
                onSelect={(id) => { setSelectedTemplateId(id); setView("create"); }}
              />
            ) : view === "library" ? (
              <LibraryView
                assets={activeAssets}
                school={activeSchool}
                logo={logoAsset}
                canEdit={canEdit}
                canManage={canManage}
                uploading={uploading}
                uploadKind={uploadKind}
                photoCategory={photoCategory}
                setPhotoCategory={setPhotoCategory}
                photoDescription={photoDescription}
                setPhotoDescription={setPhotoDescription}
                photoInputRef={photoInputRef}
                logoInputRef={logoInputRef}
                onPhoto={(file) => void uploadAsset(file, "photo")}
                onLogo={(file) => void uploadAsset(file, "logo")}
                onError={setError}
              />
            ) : view === "projects" ? (
              currentProject && workingContent ? (
                <EditorView
                  project={currentProject}
                  title={workingTitle}
                  setTitle={(title) => { setWorkingTitle(title); setDirty(true); }}
                  content={workingContent}
                  setContent={updateContent}
                  assets={activeAssets}
                  templates={templates}
                  canEdit={canEdit}
                  canManage={canManage}
                  saving={saving}
                  lastSaved={lastSaved}
                  busy={historyBusy}
                  tab={editorTab}
                  setTab={setEditorTab}
                  pageRefs={pageRefs}
                  focusedPage={focusedPage}
                  setFocusedPage={setFocusedPage}
                  exporting={exporting}
                  canUndo={canUndo}
                  canRedo={canRedo}
                  onUndo={undoContent}
                  onRedo={redoContent}
                  onSaveVersion={saveVersion}
                  onShowVersions={async () => {
                    if (!currentProject) return;
                    setHistoryBusy(true);
                    setError("");
                    try {
                      const response = await fetch(`/api/projects/${currentProject.id}/versions`, { cache: "no-store" });
                      const result = await response.json();
                      if (!response.ok) throw new Error(result.error ?? "Could not load version history.");
                      setVersions(result.versions ?? []);
                      setVersionsOpen(true);
                    } catch (historyError) {
                      setError(historyError instanceof Error ? historyError.message : "Could not load version history.");
                    } finally {
                      setHistoryBusy(false);
                    }
                  }}
                  onRestoreVersion={async (version) => {
                    const parsedContent = newsletterContentSchema.safeParse(version.snapshot.content);
                    if (!parsedContent.success) {
                      setError("This saved version is not in a supported format.");
                      return;
                    }
                    try {
                      const restored = await persistProject(currentProject, version.snapshot.title, parsedContent.data, false, version.snapshot.status);
                      setCurrentProject(restored);
                      setWorkingTitle(restored.title);
                      setWorkingContent(parsedContent.data);
                      setDirty(false);
                      setVersionsOpen(false);
                      setNotice("Saved version restored.");
                    } catch (restoreError) {
                      setError(restoreError instanceof Error ? restoreError.message : "Could not restore this version.");
                    }
                  }}
                  versions={versions}
                  versionsOpen={versionsOpen}
                  closeVersions={() => setVersionsOpen(false)}
                  onBack={() => void backFromEditor()}
                  onToggleStatus={toggleProjectStatus}
                  onAddPage={addPage}
                  onMovePage={movePage}
                  onExportPdf={exportPdf}
                  onExportImage={exportPageImage}
                  onAddPhoto={openPhotoPicker}
                  onDelete={() => void deleteProject(currentProject)}
                />
              ) : (
                <ProjectsView
                  projects={projects}
                  canEdit={canEdit}
                  canManage={canManage}
                  loading={workspaceLoading}
                  onCreate={() => setView("create")}
                  onOpen={openProject}
                  onDelete={(project) => void deleteProject(project)}
                  onDuplicate={(project) => void duplicateProject(project)}
                />
              )
            ) : view === "exports" ? (
              <ExportsView exports={exports} onOpen={(id) => {
                const project = projects.find((entry) => entry.id === id);
                if (project) openProject(project);
              }} />
            ) : (
              <SettingsView
                key={activeSchool?.id ?? "school-settings"}
                school={activeSchool}
                role={role}
                canManage={canManage}
                client={client}
                onSave={async (updates) => {
                  if (!activeSchool) return;
                  const { error: updateError } = await client.from("schools").update(updates).eq("id", activeSchool.id);
                  if (updateError) throw updateError;
                  setSchools((current) => current.map((school) => school.id === activeSchool.id ? { ...school, ...updates } : school));
                  setNotice("School information saved.");
                }}
              />
            )}
          </section>
        </main>
      </div>

      {schoolModal && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSchoolModal(false); }}>
          <form className="modal-card" onSubmit={(event) => void createSchool(event)}>
            <div className="modal-head"><div><div className="eyebrow">NEW WORKSPACE</div><h2>Add your school</h2></div><button type="button" className="icon-quiet" onClick={() => setSchoolModal(false)} aria-label="Close"><X size={19} /></button></div>
            <p className="modal-intro">Each school has its own projects, templates, branding, and private photo library.</p>
            <Field label="School name"><input className={inputClass} required maxLength={160} value={schoolName} onChange={(event) => setSchoolName(event.target.value)} placeholder="e.g. Northwood Academy" /></Field>
            <div className="form-grid-two">
              <Field label="Academic year"><input className={inputClass} value={schoolYear} onChange={(event) => setSchoolYear(event.target.value)} placeholder="2026–27" /></Field>
              <Field label="Location"><input className={inputClass} value={schoolLocation} onChange={(event) => setSchoolLocation(event.target.value)} placeholder="City, country" /></Field>
            </div>
            <div className="modal-actions"><button type="button" className={secondaryButtonClass} onClick={() => setSchoolModal(false)}>Cancel</button><button type="submit" className={buttonClass} disabled={schoolBusy}>{schoolBusy ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}Create school</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

function SetupScreen() {
  return (
    <div className="setup-screen">
      <div className="setup-card">
        <div className="brand-symbol"><Sparkles size={20} /></div>
        <div className="eyebrow">AI NEWSLETTER STUDIO</div>
        <h1>Connect your workspace</h1>
        <p>To protect school data, this app requires a Supabase project before sign-in or uploads are enabled.</p>
        <div className="setup-steps">
          <span><b>1</b> Create a Supabase project</span>
          <span><b>2</b> Add Supabase public and server-only keys to <code>.env.local</code></span>
          <span><b>3</b> Apply the included database migration</span>
        </div>
        <p className="setup-code">NEXT_PUBLIC_SUPABASE_URL<br />NEXT_PUBLIC_SUPABASE_ANON_KEY<br />SUPABASE_SERVICE_ROLE_KEY<br />OPENAI_API_KEY</p>
        <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">Open Supabase dashboard <ArrowRight size={15} /></a>
      </div>
    </div>
  );
}

function LoadingScreen({ label }: { label: string }) {
  return <div className="auth-screen"><div className="loading-label"><LoaderCircle className="spin" size={19} />{label}</div></div>;
}

function AuthScreen({
  mode,
  setMode,
  email,
  setEmail,
  password,
  setPassword,
  fullName,
  setFullName,
  busy,
  error,
  success,
  onSubmit,
}: {
  mode: AuthMode;
  setMode: (mode: AuthMode) => void;
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  fullName: string;
  setFullName: (value: string) => void;
  busy: boolean;
  error: string;
  success: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const isSignup = mode === "signup";
  const title = mode === "forgot" ? "Reset your password" : mode === "update" ? "Choose a new password" : isSignup ? "Create your account" : "Welcome back";
  return (
    <div className="auth-screen">
      <div className="auth-visual">
        <div className="auth-visual-brand"><span className="brand-symbol"><Sparkles size={19} /></span> AI Newsletter Studio</div>
        <div className="auth-visual-content">
          <div className="eyebrow">GOOD STORIES DESERVE GREAT DESIGN</div>
          <h1>Every school has a story worth sharing.</h1>
          <p>Bring your community's moments together in thoughtful, beautifully designed newsletters.</p>
          <div className="auth-preview">
            <div className="preview-topline">THE NORTHWOOD JOURNAL <span>VOL. 04 · 2026</span></div>
            <div className="preview-photo"><span>STEM · COMMUNITY · CURIOSITY</span></div>
            <strong>Curiosity takes<br />the lead.</strong>
            <div className="preview-rules"><i /><i /><i /></div>
          </div>
        </div>
        <span className="auth-visual-footer">A thoughtful space for your school's stories.</span>
      </div>
      <div className="auth-form-side">
        <div className="auth-mobile-brand"><span className="brand-symbol"><Sparkles size={18} /></span> AI Newsletter Studio</div>
        <form className="auth-card" onSubmit={onSubmit}>
          <div className="eyebrow">{isSignup ? "GET STARTED" : mode === "forgot" ? "ACCOUNT RECOVERY" : "YOUR WORKSPACE"}</div>
          <h2>{title}</h2>
          <p className="auth-subtitle">{isSignup ? "Create an account to start designing with your school team." : mode === "forgot" ? "Enter your email and we'll send you a secure reset link." : mode === "update" ? "Set a new password for your account." : "Sign in to pick up where your school's stories left off."}</p>
          {isSignup && <Field label="Full name"><input className={inputClass} autoComplete="name" required maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your name" /></Field>}
          {mode !== "update" && <Field label="Email address"><input className={inputClass} autoComplete="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@school.edu" /></Field>}
          {mode !== "forgot" && <Field label={mode === "update" ? "New password" : "Password"}><input className={inputClass} autoComplete={isSignup ? "new-password" : "current-password"} type="password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /></Field>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          {success && <div className="auth-success" role="status">{success}</div>}
          <button type="submit" className={`${buttonClass} auth-submit`} disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : null}{mode === "forgot" ? "Send reset link" : mode === "update" ? "Update password" : isSignup ? "Create account" : "Sign in"}<ArrowRight size={16} /></button>
          <div className="auth-links">
            {mode === "signin" ? <><button type="button" onClick={() => setMode("forgot")}>Forgot password?</button><span>New here? <button type="button" onClick={() => setMode("signup")}>Create an account</button></span></> : mode === "forgot" ? <button type="button" onClick={() => setMode("signin")}>Back to sign in</button> : mode === "update" ? null : <span>Already have an account? <button type="button" onClick={() => setMode("signin")}>Sign in</button></span>}
          </div>
          <div className="auth-secure-note"><span /> Your workspace is secured with Supabase authentication.</div>
        </form>
      </div>
    </div>
  );
}

function EmptySchoolState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="empty-workspace">
      <div className="empty-illustration"><FileText size={31} /><span><Plus size={16} /></span></div>
      <div className="eyebrow">YOUR SCHOOL WORKSPACE</div>
      <h1>Start with your school.</h1>
      <p>Set up a school workspace to organize its newsletters, design references, branding, and private photo library.</p>
      <button type="button" className={buttonClass} onClick={onCreate}><Plus size={16} /> Add your school</button>
    </div>
  );
}

function Dashboard({
  school,
  schoolCount,
  projects,
  assets,
  canEdit,
  loading,
  onCreate,
  onUpload,
  onOpen,
  onAddSchool,
}: {
  school: School | null;
  schoolCount: number;
  projects: Project[];
  assets: MediaAsset[];
  canEdit: boolean;
  loading: boolean;
  onCreate: () => void;
  onUpload: () => void;
  onOpen: (project: Project) => void;
  onAddSchool: () => void;
}) {
  const drafts = projects.filter((project) => project.status === "draft").length;
  const finished = projects.filter((project) => project.status !== "draft").length;
  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div><div className="eyebrow">{school?.academic_year || "SCHOOL WORKSPACE"}</div><h1>Good stories start here<span>.</span></h1><p>Bring your school's latest moments together in one beautiful issue.</p></div>
        <div className="welcome-actions">{canEdit && <><button type="button" className={secondaryButtonClass} onClick={onUpload}><Upload size={16} /> Add photos</button><button type="button" className={buttonClass} onClick={onCreate}><Plus size={17} /> Create newsletter</button></>}</div>
      </div>
      <div className="dashboard-stats">
        <StatCard label="Total newsletters" value={loading ? "—" : projects.length.toString()} note="Across this school" icon={<FileText size={17} />} />
        <StatCard label="Drafts in progress" value={loading ? "—" : drafts.toString()} note="Ready for another edit" icon={<Clock3 size={17} />} />
        <StatCard label="Completed issues" value={loading ? "—" : finished.toString()} note="Ready to share or print" icon={<Check size={17} />} />
        <StatCard label="Schools" value={loading ? "—" : schoolCount.toString()} note="Your authorized workspaces" icon={<SchoolIcon size={17} />} />
      </div>
      <div className="dashboard-section-heading"><div><h2>Recent projects</h2><p>Your school's latest newsletter work.</p></div><a href="#" onClick={(event) => { event.preventDefault(); onCreate(); }}>Create a new issue <ArrowRight size={15} /></a></div>
      {projects.length === 0 ? (
        <div className="empty-projects-card">
          <div className="empty-illustration"><FileText size={31} /><span><Sparkles size={15} /></span></div>
          <div><h3>Your next issue starts with a story.</h3><p>Start with a few school updates. AI will help shape your copy, and you can fine-tune every page before export.</p>{canEdit && <button className={buttonClass} type="button" onClick={onCreate}><Sparkles size={16} /> Start your first newsletter</button>}</div>
        </div>
      ) : (
        <div className="project-card-grid">
          {projects.slice(0, 6).map((project, index) => <ProjectCard key={project.id} project={project} index={index} onClick={() => onOpen(project)} />)}
        </div>
      )}
      {assets.some((asset) => asset.kind === "photo") && <section className="recent-uploads"><div><h2>Recent school photos</h2><p>Private photos ready to add to your next issue.</p></div><div className="recent-upload-strip">{assets.filter((asset) => asset.kind === "photo").slice(0, 5).map((asset) => <div className="recent-upload-thumb" key={asset.id} title={asset.name}>{asset.url ? <img src={asset.url} alt={asset.description || asset.name} /> : <ImagePlus size={18} />}</div>)}</div></section>}
      <div className="lower-dashboard-row">
        <div className="dashboard-tip"><div className="tip-mark"><Palette size={18} /></div><div><strong>Keep your brand close</strong><p>Add your logo and school colours to give every issue a familiar feel.</p></div><button type="button" onClick={onAddSchool}>Add another school <ArrowRight size={15} /></button></div>
        <div className="dashboard-footnote"><span><Users size={15} /></span>Built for your school team. Drafts are private to authorized school members.</div>
      </div>
    </div>
  );
}

function StatCard({ label, value, note, icon }: { label: string; value: string; note: string; icon: ReactNode }) {
  return <div className="stat-card"><div className="stat-icon">{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-note">{note}</div></div>;
}

function ProjectCard({ project, index, onClick }: { project: Project; index: number; onClick: () => void }) {
  return (
    <button type="button" className="project-card" onClick={onClick}>
      <div className={`project-cover cover-${index % 4}`}><div className="cover-topline">{project.school?.name ?? "SCHOOL NEWS"} <span>ISSUE 01</span></div><div className="cover-art-shape" /><div className="cover-title">{project.title}</div><div className="cover-footer">THE SCHOOL JOURNAL</div></div>
      <div className="project-card-info"><div><strong>{project.title}</strong><span>{new Date(project.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span></div><span className={`status-pill status-${project.status}`}>{project.status}</span></div>
    </button>
  );
}

function CreateView({
  school,
  photos,
  templates,
  mode,
  setMode,
  title,
  setTitle,
  month,
  setMonth,
  year,
  setYear,
  theme,
  setTheme,
  introduction,
  setIntroduction,
  principalMessage,
  setPrincipalMessage,
  activities,
  setActivities,
  selectedTemplateId,
  setSelectedTemplateId,
  busy,
  canEdit,
  onGenerate,
  onGoToTemplates,
  onGoToPhotos,
}: {
  school: School | null;
  photos: MediaAsset[];
  templates: Template[];
  mode: "strict" | "creative";
  setMode: (value: "strict" | "creative") => void;
  title: string;
  setTitle: (value: string) => void;
  month: string;
  setMonth: (value: string) => void;
  year: string;
  setYear: (value: string) => void;
  theme: string;
  setTheme: (value: string) => void;
  introduction: string;
  setIntroduction: (value: string) => void;
  principalMessage: string;
  setPrincipalMessage: (value: string) => void;
  activities: ActivityInput[];
  setActivities: (value: ActivityInput[]) => void;
  selectedTemplateId: string;
  setSelectedTemplateId: (value: string) => void;
  busy: boolean;
  canEdit: boolean;
  onGenerate: (event: FormEvent<HTMLFormElement>) => void;
  onGoToTemplates: () => void;
  onGoToPhotos: () => void;
}) {
  const patchActivity = (index: number, key: keyof ActivityInput, value: string) => {
    setActivities(activities.map((activity, itemIndex) => itemIndex === index ? { ...activity, [key]: value } : activity));
  };
  return (
    <div className="create-page">
      <div className="page-heading-row"><div><div className="eyebrow">A NEW SCHOOL STORY</div><h1>Create a newsletter</h1><p>Share the details. We'll help shape a clear, polished first draft.</p></div><span className="secure-tag"><span /> Private school workspace</span></div>
      {!canEdit && <div className="viewer-notice">Your role is read-only. Ask a school admin for editor access to create or change newsletters.</div>}
      <form className="create-layout" onSubmit={onGenerate}>
        <div className="create-form-column">
          <section className="form-section-card">
            <div className="form-section-heading"><span className="step-count">01</span><div><h2>Issue details</h2><p>Set the voice and direction for this edition.</p></div></div>
            <div className="form-grid-two"><Field label="Newsletter title"><input className={inputClass} maxLength={140} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. The Northwood Journal" /></Field><Field label="School"><input className={`${inputClass} field-readonly`} value={school?.name ?? ""} readOnly /></Field></div>
            <div className="form-grid-two"><Field label="Month / issue"><input className={inputClass} value={month} onChange={(event) => setMonth(event.target.value)} placeholder="e.g. October 2026" /></Field><Field label="Academic year"><input className={inputClass} value={year || school?.academic_year || ""} onChange={(event) => setYear(event.target.value)} placeholder="e.g. 2026–27" /></Field></div>
            <Field label="Issue theme"><input className={inputClass} maxLength={240} value={theme} onChange={(event) => setTheme(event.target.value)} placeholder="e.g. Building, testing, and learning together" /></Field>
            <Field label="Opening introduction"><textarea className={`${inputClass} min-h-24 resize-y`} maxLength={3000} value={introduction} onChange={(event) => setIntroduction(event.target.value)} placeholder="What's the story behind this issue? Add your own introduction or leave it to the editor." /></Field>
            <Field label="Principal's message"><textarea className={`${inputClass} min-h-20 resize-y`} maxLength={3000} value={principalMessage} onChange={(event) => setPrincipalMessage(event.target.value)} placeholder="Optional. Only supplied words will be used; no quotes are invented." /></Field>
          </section>

          <section className="form-section-card">
            <div className="form-section-heading"><span className="step-count">02</span><div><h2>School activities</h2><p>Add the factual details you'd like the issue to cover.</p></div><span className="section-counter">{activities.filter((activity) => activity.title.trim()).length} added</span></div>
            <div className="activity-list">
              {activities.map((activity, index) => (
                <div className="activity-entry" key={index}>
                  <div className="activity-entry-heading"><span>ACTIVITY {String(index + 1).padStart(2, "0")}</span>{activities.length > 1 && <button type="button" aria-label={`Remove activity ${index + 1}`} onClick={() => setActivities(activities.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></button>}</div>
                  <div className="form-grid-two"><Field label="Activity title"><input className={inputClass} maxLength={160} value={activity.title} onChange={(event) => patchActivity(index, "title", event.target.value)} placeholder="Robotics showcase" /></Field><Field label="Date (optional)"><input className={inputClass} maxLength={40} value={activity.date} onChange={(event) => patchActivity(index, "date", event.target.value)} placeholder="October 12" /></Field></div>
                  <Field label="What happened?"><textarea className={`${inputClass} min-h-20 resize-y`} maxLength={2000} value={activity.description} onChange={(event) => patchActivity(index, "description", event.target.value)} placeholder="Share the details. The editor will not add unprovided facts." /></Field>
                  <div className="form-grid-two"><Field label="Participants (optional)"><input className={inputClass} maxLength={300} value={activity.participants} onChange={(event) => patchActivity(index, "participants", event.target.value)} placeholder="e.g. Grade 8 students" /></Field><Field label="Achievement (optional)"><input className={inputClass} maxLength={600} value={activity.achievement} onChange={(event) => patchActivity(index, "achievement", event.target.value)} placeholder="Only if confirmed" /></Field></div>
                </div>
              ))}
            </div>
            <button type="button" className="add-activity-button" onClick={() => setActivities([...activities, sectionInitial()])}><Plus size={16} /> Add another activity</button>
          </section>
        </div>

        <aside className="create-side-column">
          <section className="form-section-card design-choice-card">
            <div className="form-section-heading"><span className="step-count">03</span><div><h2>Choose a design reference</h2><p>Use a Canva export or start with your school branding.</p></div></div>
            {templates.length > 0 ? <Field label="Saved template references"><select className={inputClass} value={selectedTemplateId} onChange={(event) => setSelectedTemplateId(event.target.value)}><option value="">School branding only</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></Field> : <div className="template-empty"><div className="template-empty-icon"><FileImage size={20} /></div><div><strong>No design references yet</strong><span>Upload a PDF or image exported from Canva.</span></div></div>}
            <button type="button" className={secondaryButtonClass} onClick={onGoToTemplates}><Upload size={15} /> Manage templates</button>
            <div className="mode-selector">
              <div className="mode-label">LAYOUT MODE</div>
              <button type="button" className={`mode-option ${mode === "strict" ? "mode-selected" : ""}`} onClick={() => setMode("strict")}><span className="mode-radio" /><span><strong>Strict reference</strong><small>Keep the copy concise and the supplied design in view.</small></span></button>
              <button type="button" className={`mode-option ${mode === "creative" ? "mode-selected" : ""}`} onClick={() => setMode("creative")}><span className="mode-radio" /><span><strong>Creative direction</strong><small>Explore editorial flow while keeping school facts intact.</small></span></button>
            </div>
          </section>
          <section className="form-section-card media-summary-card">
            <div className="media-summary-head"><div><div className="eyebrow">VISUAL LIBRARY</div><h3>Photos for this issue</h3></div><button type="button" onClick={onGoToPhotos}><Plus size={14} /> Add</button></div>
            <p>AI can suggest a photo by its saved description and category. It does not claim to visually inspect uploads.</p>
            {photos.length > 0 ? <div className="mini-photo-grid">{photos.slice(0, 4).map((photo) => <div className="mini-photo" key={photo.id}>{photo.url ? <img src={photo.url} alt={photo.name} /> : <ImagePlus size={18} />}</div>)}{photos.length > 4 && <span className="more-photos">+{photos.length - 4}</span>}</div> : <div className="no-photos"><ImagePlus size={18} /><span>No photos added yet</span></div>}
          </section>
          <div className="generation-note"><Sparkles size={16} /><span>AI will only use the details and photos you provide. Review every page before sharing.</span></div>
          <button type="submit" className={`${buttonClass} generate-button`} disabled={!canEdit || busy}>{busy ? <><LoaderCircle size={17} className="spin" /> Creating your first draft…</> : <><Sparkles size={17} /> Generate newsletter <ArrowRight size={16} /></>}</button>
          <p className="generate-footnote">Your draft will be saved automatically to this school.</p>
        </aside>
      </form>
    </div>
  );
}

function TemplatesView({
  templates,
  canEdit,
  uploading,
  templateName,
  setTemplateName,
  inputRef,
  onFile,
  onSelect,
}: {
  templates: Template[];
  canEdit: boolean;
  uploading: boolean;
  templateName: string;
  setTemplateName: (value: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onFile: (file: File) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="library-page">
      <div className="page-heading-row"><div><div className="eyebrow">YOUR VISUAL STARTING POINTS</div><h1>Design references</h1><p>Keep Canva-exported PDFs and images close to each school project.</p></div></div>
      <div className="template-caveat"><FileText size={18} /><p><strong>References, not native Canva files.</strong> Uploads are stored privately and used as visual references. This editor does not recreate Canva's editable layers or claim direct Canva editing.</p></div>
      {canEdit && <div className="upload-toolbar"><Field label="Name this reference"><input className={inputClass} value={templateName} maxLength={120} onChange={(event) => setTemplateName(event.target.value)} placeholder="e.g. Term newsletter cover" /></Field><button type="button" className={buttonClass} disabled={uploading} onClick={() => inputRef.current?.click()}>{uploading ? <LoaderCircle className="spin" size={16} /> : <Upload size={16} />}Upload PDF or image</button><input ref={inputRef} hidden type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={(event) => { const file = event.target.files?.[0]; if (file) onFile(file); event.currentTarget.value = ""; }} /></div>}
      {templates.length === 0 ? <div className="empty-library"><div className="empty-library-icon"><BookOpen size={22} /></div><h3>No templates uploaded</h3><p>Upload an exported PDF, PNG, or JPG as a private visual reference.</p>{canEdit && <button type="button" className={secondaryButtonClass} onClick={() => inputRef.current?.click()}><Upload size={15} /> Choose a file</button>}</div> : <div className="template-grid">{templates.map((template) => <article className="template-card" key={template.id}><div className="template-preview">{template.media?.mime_type === "application/pdf" && template.media.url ? <iframe title={`${template.name} PDF reference`} src={template.media.url} /> : template.media?.url ? <img src={template.media.url} alt={template.name} /> : <FileImage size={28} />}<span className="reference-chip">{template.media?.mime_type === "application/pdf" ? "PDF" : "IMAGE"} REFERENCE</span></div><div className="template-card-copy"><div><strong>{template.name}</strong><span>Added {new Date(template.created_at).toLocaleDateString()}</span></div><button type="button" className={secondaryButtonClass} onClick={() => onSelect(template.id)}>Use reference <ArrowRight size={14} /></button></div></article>)}</div>}
      <p className="privacy-footnote"><span /> School files are private and accessed through signed URLs. <a href="https://www.canva.com/developers/" target="_blank" rel="noreferrer">Canva developer platform <ArrowRight size={13} /></a></p>
    </div>
  );
}

function LibraryView({
  assets,
  school,
  logo,
  canEdit,
  canManage,
  uploading,
  uploadKind,
  photoCategory,
  setPhotoCategory,
  photoDescription,
  setPhotoDescription,
  photoInputRef,
  logoInputRef,
  onPhoto,
  onLogo,
  onError,
}: {
  assets: MediaAsset[];
  school: School | null;
  logo: MediaAsset | undefined;
  canEdit: boolean;
  canManage: boolean;
  uploading: boolean;
  uploadKind: "logo" | "photo" | "template" | null;
  photoCategory: string;
  setPhotoCategory: (value: string) => void;
  photoDescription: string;
  setPhotoDescription: (value: string) => void;
  photoInputRef: React.RefObject<HTMLInputElement | null>;
  logoInputRef: React.RefObject<HTMLInputElement | null>;
  onPhoto: (file: File) => void;
  onLogo: (file: File) => void;
  onError: (message: string) => void;
}) {
  const [filter, setFilter] = useState("All photos");
  const photos = assets.filter((asset) => asset.kind === "photo");
  const visiblePhotos = filter === "All photos" ? photos : photos.filter((asset) => asset.category === filter);
  const categories = ["All photos", ...new Set(photos.map((asset) => asset.category))];
  return (
    <div className="library-page">
      <div className="page-heading-row"><div><div className="eyebrow">A PRIVATE SCHOOL COLLECTION</div><h1>School library</h1><p>Keep the logos and moments that bring your school's stories to life.</p></div></div>
      <section className="logo-library-card">
        <div className="school-logo-block">{logo?.url ? <img src={logo.url} alt={`${school?.name ?? "School"} logo`} /> : <SchoolIcon size={25} />}</div>
        <div className="logo-library-copy"><div className="eyebrow">SCHOOL BRANDING</div><h3>{school?.name ?? "School logo"}</h3><p>{logo ? `Current logo · ${logo.name}` : "Add a transparent PNG, JPG, or WEBP logo."} Logos keep their original proportions in your newsletter.</p></div>
        {canManage && <button type="button" className={secondaryButtonClass} disabled={uploading} onClick={() => logoInputRef.current?.click()}>{uploading && uploadKind === "logo" ? <LoaderCircle className="spin" size={16} /> : <Upload size={15} />}{logo ? "Replace logo" : "Upload logo"}</button>}
        <input ref={logoInputRef} hidden type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) onLogo(file); event.currentTarget.value = ""; }} />
      </section>
      <div className="library-toolbar"><div><h2>School photographs <span>{photos.length}</span></h2><p>Original image files stay private to your school.</p></div>{canEdit && <button type="button" className={buttonClass} disabled={uploading} onClick={() => photoInputRef.current?.click()}>{uploading && uploadKind === "photo" ? <LoaderCircle className="spin" size={16} /> : <Upload size={16} />}Upload photos</button>}</div>
      {canEdit && <div className="photo-upload-options" onDragOver={(event: DragEvent<HTMLDivElement>) => event.preventDefault()} onDrop={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); for (const file of Array.from(event.dataTransfer.files)) onPhoto(file); }}><Field label="Category"><select className={inputClass} value={photoCategory} onChange={(event) => setPhotoCategory(event.target.value)}>{["School Building", "STEM Lab", "Robotics Lab", "Student Activities", "Robotics Projects", "Teacher Training", "Competitions", "Events", "Achievements", "Other"].map((item) => <option key={item}>{item}</option>)}</select></Field><Field label="Short image description"><input className={inputClass} maxLength={500} value={photoDescription} onChange={(event) => setPhotoDescription(event.target.value)} placeholder="Who or what is pictured? Add only verified context." /></Field><div className="dropzone-copy"><Upload size={15} /><span>Drop JPG, PNG, or WEBP photos here, or <button type="button" onClick={() => photoInputRef.current?.click()}>browse files</button></span></div><input ref={photoInputRef} hidden type="file" multiple accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" onChange={(event) => { const files = Array.from(event.target.files ?? []); for (const file of files) onPhoto(file); event.currentTarget.value = ""; }} /></div>}
      {photos.length > 0 && <div className="filter-pills">{categories.map((category) => <button type="button" key={category} className={filter === category ? "filter-active" : ""} onClick={() => setFilter(category)}>{category}</button>)}</div>}
      {visiblePhotos.length === 0 ? <div className="empty-library"><div className="empty-library-icon"><ImagePlus size={22} /></div><h3>{photos.length === 0 ? "Your library is ready for its first photo" : "No photos in this category"}</h3><p>Upload JPG, PNG, or WEBP photos up to 20 MB. Add a description to help find the right story.</p>{canEdit && <button type="button" className={secondaryButtonClass} disabled={uploading} onClick={() => { if (photos.length === 0) photoInputRef.current?.click(); else onError("Choose another photo category to see more images."); }}><Upload size={15} /> Add photos</button>}</div> : <div className="photo-grid">{visiblePhotos.map((asset) => <article className="photo-card" key={asset.id}><div className="photo-thumb">{asset.url ? <img src={asset.url} alt={asset.description || asset.name} /> : <ImagePlus size={25} />}<span className="photo-category-tag">{asset.category}</span></div><div className="photo-card-info"><strong title={asset.name}>{asset.name}</strong><span>{asset.description || "No description added"} · {(asset.size_bytes / 1024 / 1024).toFixed(1)} MB</span></div></article>)}</div>}
      <p className="privacy-footnote"><span /> Private storage · Original uploads are not compressed. JPEG, PNG, and WEBP are accepted.</p>
    </div>
  );
}

function ProjectsView({
  projects,
  canEdit,
  canManage,
  loading,
  onCreate,
  onOpen,
  onDelete,
  onDuplicate,
}: {
  projects: Project[];
  canEdit: boolean;
  canManage: boolean;
  loading: boolean;
  onCreate: () => void;
  onOpen: (project: Project) => void;
  onDelete: (project: Project) => void;
  onDuplicate: (project: Project) => void;
}) {
  return (
    <div className="projects-page">
      <div className="page-heading-row"><div><div className="eyebrow">YOUR SCHOOL'S WORK IN PROGRESS</div><h1>My projects</h1><p>Reopen a draft, continue editing, or keep an issue ready to publish.</p></div>{canEdit && <button type="button" className={buttonClass} onClick={onCreate}><Plus size={16} /> New project</button>}</div>
      {loading ? <div className="loading-projects"><LoaderCircle size={19} className="spin" /> Loading projects…</div> : projects.length === 0 ? <div className="empty-library"><div className="empty-library-icon"><FolderOpen size={22} /></div><h3>No projects yet</h3><p>Generated and saved newsletters will appear here.</p>{canEdit && <button type="button" className={buttonClass} onClick={onCreate}><Sparkles size={16} /> Create your first issue</button>}</div> : <div className="project-list">{projects.map((project, index) =>             <div className="project-list-row" key={project.id}><button type="button" className={`project-list-cover cover-${index % 4}`} onClick={() => onOpen(project)}><span>{project.title}</span><small>THE SCHOOL JOURNAL</small></button><button type="button" className="project-list-main" onClick={() => onOpen(project)}><strong>{project.title}</strong><span>{project.school?.name ?? "School"} · Updated {new Date(project.updated_at).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span><small>{Array.isArray(project.content?.pages) ? project.content.pages.length : 0} pages</small></button><span className={`status-pill status-${project.status}`}>{project.status}</span><div className="project-row-actions">{canEdit && <IconButton label="Duplicate project" onClick={() => onDuplicate(project)}><Copy size={15} /></IconButton>}{canManage && <IconButton label="Delete project" onClick={() => onDelete(project)}><Trash2 size={15} /></IconButton>}</div></div>)}</div>}
    </div>
  );
}

function EditorView({
  project,
  title,
  setTitle,
  content,
  setContent,
  assets,
  templates,
  canEdit,
  canManage,
  saving,
  lastSaved,
  busy,
  tab,
  setTab,
  pageRefs,
  focusedPage,
  setFocusedPage,
  exporting,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSaveVersion,
  onShowVersions,
  onRestoreVersion,
  versions,
  versionsOpen,
  closeVersions,
  onBack,
  onToggleStatus,
  onAddPage,
  onMovePage,
  onExportPdf,
  onExportImage,
  onAddPhoto,
  onDelete,
}: {
  project: Project;
  title: string;
  setTitle: (title: string) => void;
  content: NewsletterContent;
  setContent: (update: (content: NewsletterContent) => NewsletterContent) => void;
  assets: MediaAsset[];
  templates: Template[];
  canEdit: boolean;
  canManage: boolean;
  saving: boolean;
  lastSaved: string;
  busy: boolean;
  tab: "pages" | "design" | "media";
  setTab: (tab: "pages" | "design" | "media") => void;
  pageRefs: React.MutableRefObject<Array<HTMLElement | null>>;
  focusedPage: number;
  setFocusedPage: (index: number) => void;
  exporting: "" | "pdf" | "png" | "jpeg";
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSaveVersion: () => void;
  onShowVersions: () => void;
  onRestoreVersion: (version: { id: string; created_at: string; snapshot: { title: string; status: Project["status"]; content: NewsletterContent } }) => void;
  versions: Array<{ id: string; created_at: string; snapshot: { title: string; status: Project["status"]; content: NewsletterContent } }>;
  versionsOpen: boolean;
  closeVersions: () => void;
  onBack: () => void;
  onToggleStatus: () => void;
  onAddPage: () => void;
  onMovePage: (index: number, direction: -1 | 1) => void;
  onExportPdf: () => void;
  onExportImage: (format: "png" | "jpeg", pageIndex: number) => void;
  onAddPhoto: () => void;
  onDelete: () => void;
}) {
  const editorPages = content.pages;
  const reference = templates.find((template) => template.id === content.templateId);
  const logo = assets.find((asset) => asset.kind === "logo");
  const updatePage = (index: number, field: keyof NewsletterPage, value: string | null) => {
    setContent((current) => ({
      ...current,
      pages: current.pages.map((page, pageIndex) => pageIndex === index ? { ...page, [field]: value } : page),
    }));
  };
  const updateColor = (field: "primaryColor" | "secondaryColor", value: string) => {
    setContent((current) => ({ ...current, [field]: value }));
  };
  const jumpToPage = (index: number) => {
    setFocusedPage(index);
    pageRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="editor-page">
      <div className="editor-toolbar">
        <button type="button" className="back-button" onClick={onBack}><ArrowLeft size={16} /> Projects</button>
        <div className="editor-title-control"><input aria-label="Newsletter title" maxLength={140} value={title} onChange={(event) => setTitle(event.target.value)} disabled={!canEdit} /><span>{saving ? <><LoaderCircle size={13} className="spin" /> Saving…</> : lastSaved ? <><Check size={13} /> Saved {lastSaved}</> : <><Save size={13} /> Autosave on</>}</span></div>
        <div className="editor-toolbar-actions">
          {canEdit && <><IconButton label="Undo" disabled={!canUndo} onClick={onUndo}><Undo2 size={15} /></IconButton><IconButton label="Redo" disabled={!canRedo} onClick={onRedo}><Redo2 size={15} /></IconButton><button type="button" className={secondaryButtonClass} disabled={busy} onClick={onSaveVersion}><Clock3 size={15} /> Save version</button><button type="button" className={secondaryButtonClass} disabled={busy} onClick={onShowVersions}><FolderOpen size={15} /> History</button></>}
          {canEdit && <button type="button" className={secondaryButtonClass} disabled={saving} onClick={onToggleStatus}>{project.status === "completed" ? <><ArrowLeft size={14} /> Reopen draft</> : <><Check size={14} /> Mark complete</>}</button>}
          <button type="button" className={secondaryButtonClass} disabled={!!exporting || editorPages.length === 0} onClick={() => void onExportImage("png", focusedPage)}>{exporting === "png" ? <LoaderCircle className="spin" size={14} /> : <Download size={14} />} PNG</button>
          <button type="button" className={secondaryButtonClass} disabled={!!exporting || editorPages.length === 0} onClick={() => void onExportImage("jpeg", focusedPage)}>{exporting === "jpeg" ? <LoaderCircle className="spin" size={14} /> : <Download size={14} />} JPG</button>
          <button type="button" className={buttonClass} disabled={!!exporting || editorPages.length === 0} onClick={onExportPdf}>{exporting === "pdf" ? <LoaderCircle className="spin" size={16} /> : <Printer size={16} />} Print / PDF</button>
        </div>
      </div>
      <div className="editor-workspace">
        <aside className="editor-left-panel">
          <div className="editor-tabs"><button type="button" className={tab === "pages" ? "editor-tab-active" : ""} onClick={() => setTab("pages")}><FileText size={16} /><span>Pages</span></button><button type="button" className={tab === "design" ? "editor-tab-active" : ""} onClick={() => setTab("design")}><Palette size={16} /><span>Design</span></button><button type="button" className={tab === "media" ? "editor-tab-active" : ""} onClick={() => setTab("media")}><ImagePlus size={16} /><span>Media</span></button></div>
          {tab === "pages" && <div className="page-manager"><div className="panel-section-label">PAGES <span>{editorPages.length}</span></div>{editorPages.map((page, index) => <button type="button" className={`page-thumb-row ${focusedPage === index ? "page-thumb-active" : ""}`} key={page.id} onClick={() => jumpToPage(index)}><span className="page-thumb-number">{String(index + 1).padStart(2, "0")}</span><span className="page-thumb-copy"><strong>{page.section || "Untitled section"}</strong><small>{page.title || "Add a headline"}</small></span></button>)}{canEdit && <button type="button" className="add-page-button" onClick={onAddPage}><Plus size={15} /> Add page</button>}</div>}
          {tab === "design" && <div className="editor-panel-content"><div className="panel-section-label">SCHOOL PALETTE</div><p className="panel-help">Adjust the colours used on each page. Your edits save automatically.</p><Field label="Primary colour"><div className="color-input-row"><input type="color" value={content.primaryColor} onChange={(event) => updateColor("primaryColor", event.target.value)} disabled={!canEdit} /><code>{content.primaryColor}</code></div></Field><Field label="Accent colour"><div className="color-input-row"><input type="color" value={content.secondaryColor} onChange={(event) => updateColor("secondaryColor", event.target.value)} disabled={!canEdit} /><code>{content.secondaryColor}</code></div></Field><div className="panel-section-label panel-subheading">REFERENCE</div><p className="panel-help">{reference ? `${reference.name} is saved as a visual reference. The source Canva layers remain uneditable.` : "No uploaded template reference is attached to this issue."}</p>{reference?.media?.url && reference.media.mime_type !== "application/pdf" && <img className="editor-reference-thumb" src={reference.media.url} alt={`${reference.name} reference`} />}</div>}
          {tab === "media" && <div className="editor-panel-content"><div className="panel-section-label">SCHOOL PHOTOS <span>{assets.filter((asset) => asset.kind === "photo").length}</span></div><p className="panel-help">Choose a saved photo for the selected page, or add a new upload.</p>{canEdit && <button type="button" className={`${secondaryButtonClass} panel-upload-button`} onClick={onAddPhoto}><Upload size={15} /> Upload photos</button>}{assets.filter((asset) => asset.kind === "photo").map((asset) => <button type="button" key={asset.id} className="media-picker-row" onClick={() => updatePage(focusedPage, "imageAssetId", asset.id)}><span className="media-picker-thumb">{asset.url ? <img src={asset.url} alt="" /> : <ImagePlus size={15} />}</span><span><strong>{asset.name}</strong><small>{asset.category}</small></span>{editorPages[focusedPage]?.imageAssetId === asset.id && <Check size={15} />}</button>)}{editorPages[focusedPage]?.imageAssetId && canEdit && <button type="button" className="remove-image-button" onClick={() => updatePage(focusedPage, "imageAssetId", null)}><Trash2 size={14} /> Remove from this page</button>}</div>}
        </aside>
        <main className="editor-canvas">
          <div className="canvas-topline"><span>LIVE PREVIEW</span><span>A4 · PORTRAIT <i /> {editorPages.length} PAGES</span></div>
          {editorPages.length === 0 ? <div className="empty-editor">Add a page to get started.</div> : <div className="canvas-scroll">
            {editorPages.map((page, index) => {
              const asset = assets.find((item) => item.id === page.imageAssetId);
              return (
                <article
                  className={`newsletter-paper ${focusedPage === index ? "newsletter-paper-focused" : ""}`}
                  style={{ "--page-primary": content.primaryColor, "--page-accent": content.secondaryColor } as CSSProperties}
                  key={page.id}
                  ref={(element) => { pageRefs.current[index] = element; }}
                  onClick={() => setFocusedPage(index)}
                >
                  <div className="paper-masthead"><span className="paper-logo-mark">{logo?.url ? <img src={logo.url} alt="" /> : project.school?.name?.slice(0, 1) ?? "S"}</span><span className="paper-school-name">{project.school?.name ?? "School Newsletter"}</span><span className="paper-issue">{content.month || "SCHOOL EDITION"}{content.academicYear ? ` · ${content.academicYear}` : ""}</span></div>
                  <div className="paper-accent-line" />
                  <div className="paper-body">
                    <div className="paper-kicker">{page.kicker || page.section}</div>
                    <div className="paper-title-edit" style={{ textAlign: page.textAlignment }} contentEditable={canEdit} suppressContentEditableWarning role="textbox" aria-label={`Page ${index + 1} headline`} onBlur={(event) => updatePage(index, "title", event.currentTarget.textContent ?? "")}>{page.title}</div>
                    {index === 0 && content.theme && <div className="paper-theme">{content.theme}</div>}
                    {asset?.url ? <div className="paper-image-frame"><img style={{ objectFit: page.imageFit, objectPosition: page.imagePosition }} src={asset.url} alt={page.caption || asset.description || asset.name} /><span>{page.caption || asset.name}</span></div> : <button type="button" className="paper-image-placeholder" onClick={(event) => { event.stopPropagation(); setFocusedPage(index); setTab("media"); }}><ImagePlus size={20} /><span>Add a school photo</span></button>}
                    <div className="paper-copy-edit" style={{ textAlign: page.textAlignment }} contentEditable={canEdit} suppressContentEditableWarning role="textbox" aria-label={`Page ${index + 1} newsletter text`} onBlur={(event) => updatePage(index, "body", event.currentTarget.textContent ?? "")}>{page.body || "Add your school story here. Only the details you provide will be included."}</div>
                    {page.caption && asset?.url && <div className="paper-caption">{page.caption}</div>}
                  </div>
                  <div className="paper-footer"><span>{project.school?.name ?? "SCHOOL NEWSLETTER"}</span><span>{String(index + 1).padStart(2, "0")} <i /> {String(editorPages.length).padStart(2, "0")}</span></div>
                  {focusedPage === index && canEdit && <div className="paper-floating-actions" onClick={(event) => event.stopPropagation()}><IconButton label="Move page up" disabled={index === 0} onClick={() => onMovePage(index, -1)}><ArrowUp size={15} /></IconButton><IconButton label="Move page down" disabled={index === editorPages.length - 1} onClick={() => onMovePage(index, 1)}><ArrowDown size={15} /></IconButton><IconButton label="Download page as PNG" disabled={!!exporting} onClick={() => void onExportImage("png", index)}><Download size={15} /></IconButton><IconButton label="Delete page" disabled={editorPages.length < 2} onClick={() => { if (window.confirm("Delete this page?")) setContent((current) => ({ ...current, pages: current.pages.filter((_, pageIndex) => pageIndex !== index) })); }}><Trash2 size={15} /></IconButton></div>}
                </article>
              );
            })}
          </div>}
          <div className="canvas-bottomline"><span>Changes save as you type</span><span>Print uses your browser's print-to-PDF dialog</span></div>
        </main>
        <aside className="editor-right-panel">
          <div className="properties-head"><div><div className="eyebrow">PAGE PROPERTIES</div><h3>{editorPages[focusedPage]?.section || "No page selected"}</h3></div><span>{String(focusedPage + 1).padStart(2, "0")}</span></div>
          {editorPages[focusedPage] ? <>
            <Field label="Section"><input className={inputClass} disabled={!canEdit} maxLength={80} value={editorPages[focusedPage].section} onChange={(event) => updatePage(focusedPage, "section", event.target.value)} /></Field>
            <Field label="Small heading"><input className={inputClass} disabled={!canEdit} maxLength={120} value={editorPages[focusedPage].kicker} onChange={(event) => updatePage(focusedPage, "kicker", event.target.value)} placeholder="Optional label" /></Field>
            <Field label="Headline"><textarea className={`${inputClass} min-h-20 resize-y`} disabled={!canEdit} maxLength={180} value={editorPages[focusedPage].title} onChange={(event) => updatePage(focusedPage, "title", event.target.value)} /></Field>
            <Field label="Image caption"><input className={inputClass} disabled={!canEdit} maxLength={300} value={editorPages[focusedPage].caption} onChange={(event) => updatePage(focusedPage, "caption", event.target.value)} placeholder="Optional, factual caption" /></Field>
            <Field label="Body copy"><textarea className={`${inputClass} min-h-48 resize-y`} disabled={!canEdit} maxLength={6000} value={editorPages[focusedPage].body} onChange={(event) => updatePage(focusedPage, "body", event.target.value)} /></Field>
            <div className="character-count">{editorPages[focusedPage].body.length} / 6,000 characters</div>
            <Field label="Photograph"><select className={inputClass} disabled={!canEdit} value={editorPages[focusedPage].imageAssetId ?? ""} onChange={(event) => updatePage(focusedPage, "imageAssetId", event.target.value || null)}><option value="">No image</option>{assets.filter((asset) => asset.kind === "photo").map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></Field>
            <div className="form-grid-two editor-property-grid">
              <Field label="Image fit"><select className={inputClass} disabled={!canEdit} value={editorPages[focusedPage].imageFit} onChange={(event) => updatePage(focusedPage, "imageFit", event.target.value)}><option value="cover">Fill frame</option><option value="contain">Fit whole image</option></select></Field>
              <Field label="Image position"><select className={inputClass} disabled={!canEdit} value={editorPages[focusedPage].imagePosition} onChange={(event) => updatePage(focusedPage, "imagePosition", event.target.value)}><option value="center">Center</option><option value="top">Top</option><option value="bottom">Bottom</option></select></Field>
            </div>
            <Field label="Text alignment"><select className={inputClass} disabled={!canEdit} value={editorPages[focusedPage].textAlignment} onChange={(event) => updatePage(focusedPage, "textAlignment", event.target.value)}><option value="left">Left</option><option value="center">Center</option></select></Field>
            <div className="properties-tip"><Sparkles size={15} /><span>AI text is a starting point. Verify names, dates, and achievements before you share.</span></div>
            {canManage && <button type="button" className="delete-project-link" onClick={onDelete}><Trash2 size={14} /> Delete this project</button>}
          </> : <div className="empty-properties">Choose a page to edit its text and images.</div>}
        </aside>
      </div>
      {versionsOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeVersions(); }}><div className="modal-card versions-dialog" role="dialog" aria-modal="true" aria-labelledby="versions-title"><div className="modal-head"><div><div className="eyebrow">PROJECT SNAPSHOTS</div><h2 id="versions-title">Version history</h2></div><button type="button" className="icon-quiet" onClick={closeVersions} aria-label="Close version history"><X size={19} /></button></div><p className="modal-intro">Restore a saved snapshot to continue from that exact issue. This replaces the current draft.</p>{versions.length === 0 ? <div className="versions-empty"><Clock3 size={18} />No saved versions yet. Use “Save version” before editing to create one.</div> : <div className="version-list">{versions.map((version) => <div className="version-row" key={version.id}><div><strong>{version.snapshot.title}</strong><span>{new Date(version.created_at).toLocaleString()} · {version.snapshot.content.pages?.length ?? 0} pages</span></div><button type="button" className={secondaryButtonClass} disabled={!canEdit} onClick={() => onRestoreVersion(version)}>Restore</button></div>)}</div>}</div></div>}
    </div>
  );
}

function ExportsView({ exports, onOpen }: { exports: ExportRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="projects-page">
      <div className="page-heading-row"><div><div className="eyebrow">PRINT AND DOWNLOAD ACTIVITY</div><h1>Export history</h1><p>Reopen an issue to print a PDF or download high-resolution page images.</p></div></div>
      {exports.length === 0 ? <div className="empty-library"><div className="empty-library-icon"><Download size={22} /></div><h3>No exports yet</h3><p>PDF and image exports will appear here after you export a project.</p></div> : <div className="export-list">{exports.map((item) =>             <div className="export-row" key={item.id}><span className="export-icon">{item.format === "pdf" ? <FileText size={18} /> : <FileImage size={18} />}</span><span className="export-format">{item.format.toUpperCase()}</span><strong>{item.project?.title ?? "Newsletter"}</strong><span>{new Date(item.created_at).toLocaleString()}</span><button type="button" className={secondaryButtonClass} disabled={!item.project_id} onClick={() => onOpen(item.project_id)}>Open project <ArrowRight size={14} /></button></div>)}</div>}
      <p className="privacy-footnote"><span /> Export history records when an export was requested. Files downloaded to your device are not stored in school storage.</p>
    </div>
  );
}

function SettingsView({
  school,
  role,
  canManage,
  client,
  onSave,
}: {
  school: School | null;
  role: SchoolRole | null;
  canManage: boolean;
  client: StudioClient;
  onSave: (updates: Partial<School>) => Promise<void>;
}) {
  const [form, setForm] = useState({
    name: school?.name ?? "",
    address: school?.address ?? "",
    location: school?.location ?? "",
    principal_name: school?.principal_name ?? "",
    academic_year: school?.academic_year ?? "",
    contact_email: school?.contact_email ?? "",
    brand_primary: school?.brand_primary ?? "#234f74",
    brand_secondary: school?.brand_secondary ?? "#e7a84b",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [members, setMembers] = useState<Array<{ user_id: string; role: SchoolRole }>>([]);
  const [membersError, setMembersError] = useState("");

  useEffect(() => {
    if (!school) return;
    let active = true;
    void (async () => {
      try {
        const { data, error: loadError } = await client
          .from("school_members")
          .select("user_id,role")
          .eq("school_id", school.id);
        if (!active) return;
        if (loadError) {
          setMembersError("Could not load school membership details.");
          return;
        }
        setMembersError("");
        setMembers((data ?? []) as Array<{ user_id: string; role: SchoolRole }>);
      } catch {
        if (active) setMembersError("Could not load school membership details.");
      }
    })();
    return () => { active = false; };
  }, [client, school]);

  const updateField = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await onSave(form);
      setSuccess("School profile saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save school settings.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-page">
      <div className="page-heading-row"><div><div className="eyebrow">SCHOOL PROFILE & ACCESS</div><h1>School settings</h1><p>Keep the details and colours behind your school's newsletter work up to date.</p></div></div>
      <form className="settings-card" onSubmit={(event) => void saveSettings(event)}>
        <div className="settings-card-heading"><span className="settings-card-icon"><SchoolIcon size={18} /></span><div><h2>School information</h2><p>Shown in your workspace and available to your newsletter layouts.</p></div></div>
        <div className="settings-fields"><Field label="School name"><input className={inputClass} required maxLength={160} disabled={!canManage} value={form.name} onChange={(event) => updateField("name", event.target.value)} /></Field><Field label="Academic year"><input className={inputClass} disabled={!canManage} value={form.academic_year} onChange={(event) => updateField("academic_year", event.target.value)} placeholder="2026–27" /></Field><Field label="Address"><input className={inputClass} disabled={!canManage} value={form.address} onChange={(event) => updateField("address", event.target.value)} /></Field><Field label="Location"><input className={inputClass} disabled={!canManage} value={form.location} onChange={(event) => updateField("location", event.target.value)} /></Field><Field label="Principal name"><input className={inputClass} disabled={!canManage} value={form.principal_name} onChange={(event) => updateField("principal_name", event.target.value)} /></Field><Field label="Contact email"><input className={inputClass} type="email" disabled={!canManage} value={form.contact_email} onChange={(event) => updateField("contact_email", event.target.value)} /></Field></div>
        <div className="settings-divider" /><div className="brand-settings"><div><h3>School colours</h3><p>These are the initial colours used when you create a new issue.</p></div><Field label="Primary"><div className="color-input-row"><input type="color" disabled={!canManage} value={form.brand_primary} onChange={(event) => updateField("brand_primary", event.target.value)} /><code>{form.brand_primary}</code></div></Field><Field label="Accent"><div className="color-input-row"><input type="color" disabled={!canManage} value={form.brand_secondary} onChange={(event) => updateField("brand_secondary", event.target.value)} /><code>{form.brand_secondary}</code></div></Field></div>
        {error && <div className="settings-feedback settings-error" role="alert">{error}</div>}{success && <div className="settings-feedback settings-success" role="status">{success}</div>}
        {canManage ? <div className="settings-actions"><span>Access role: <strong>{role?.replace("_", " ")}</strong></span><button type="submit" className={buttonClass} disabled={busy}>{busy ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}Save changes</button></div> : <div className="settings-actions"><span>Your role is read-only. An admin can edit school settings.</span></div>}
      </form>
      <section className="settings-card members-card"><div className="settings-card-heading"><span className="settings-card-icon"><Users size={18} /></span><div><h2>School members</h2><p>School membership roles are enforced by Supabase row-level security.</p></div></div>{membersError ? <div className="settings-feedback settings-error" role="alert">{membersError}</div> : <div className="member-list">{members.map((member) => <div className="member-row" key={member.user_id}><span className="member-avatar">{member.user_id.slice(0, 1).toUpperCase()}</span><code>{member.user_id}</code><span className={`role-chip role-${member.role}`}>{member.role.replace("_", " ")}</span></div>)}</div>}<p className="member-help">Adding team members securely requires Supabase Auth invitations. Manage invitations from Supabase; assign a role in <code>school_members</code> after the user accepts. No email addresses are exposed to other school members here.</p></section>
    </div>
  );
}
