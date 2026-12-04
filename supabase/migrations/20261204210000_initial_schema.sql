create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  address text,
  location text,
  principal_name text,
  academic_year text,
  contact_email text,
  brand_primary text not null default '#234f74' check (brand_primary ~ '^#[0-9A-Fa-f]{6}$'),
  brand_secondary text not null default '#e7a84b' check (brand_secondary ~ '^#[0-9A-Fa-f]{6}$'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_members (
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('super_admin', 'admin', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (school_id, user_id)
);
create index if not exists school_members_user_idx on public.school_members(user_id);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  kind text not null check (kind in ('logo', 'photo', 'template')),
  category text not null default 'general',
  name text not null,
  description text,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  bucket text not null check (bucket in ('school-logos', 'school-photos', 'newsletter-templates')),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists media_assets_school_kind_idx on public.media_assets(school_id, kind, created_at desc);

alter table public.schools
  add column if not exists logo_asset_id uuid references public.media_assets(id) on delete set null;

create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  media_asset_id uuid not null references public.media_assets(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(name) between 1 and 120),
  reference_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (school_id, media_asset_id)
);
create index if not exists templates_school_idx on public.templates(school_id, created_at desc);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 140),
  status text not null default 'draft' check (status in ('draft', 'completed', 'published')),
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_school_updated_idx on public.projects(school_id, updated_at desc);
create index if not exists projects_creator_idx on public.projects(created_by);

create table if not exists public.newsletter_pages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  page_number integer not null check (page_number > 0),
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, page_number)
);
create index if not exists newsletter_pages_project_idx on public.newsletter_pages(project_id, page_number);

create table if not exists public.newsletter_elements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  page_id uuid not null references public.newsletter_pages(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  element_type text not null check (element_type in ('text', 'image', 'shape')),
  x numeric(7,4) not null default 0 check (x between 0 and 1),
  y numeric(7,4) not null default 0 check (y between 0 and 1),
  width numeric(7,4) not null default 1 check (width > 0 and width <= 1),
  height numeric(7,4) not null default 0.1 check (height > 0 and height <= 1),
  z_index integer not null default 0,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists newsletter_elements_page_idx on public.newsletter_elements(page_id, z_index);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  activity_date text,
  description text not null default '',
  participants text,
  achievement text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists activities_project_idx on public.activities(project_id);

create table if not exists public.exports (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  format text not null check (format in ('pdf', 'png', 'jpeg')),
  file_path text,
  created_at timestamptz not null default now()
);
create index if not exists exports_project_created_idx on public.exports(project_id, created_at desc);

create table if not exists public.project_versions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists project_versions_project_created_idx on public.project_versions(project_id, created_at desc);

create or replace function public.has_school_access(target_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.school_members
    where school_id = target_school_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.can_edit_school(target_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.school_members
    where school_id = target_school_id
      and user_id = (select auth.uid())
      and role in ('super_admin', 'admin', 'editor')
  );
$$;

create or replace function public.can_manage_school(target_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.school_members
    where school_id = target_school_id
      and user_id = (select auth.uid())
      and role in ('super_admin', 'admin')
  );
$$;

revoke all on function public.has_school_access(uuid) from public;
revoke all on function public.can_edit_school(uuid) from public;
revoke all on function public.can_manage_school(uuid) from public;
grant execute on function public.has_school_access(uuid) to authenticated;
grant execute on function public.can_edit_school(uuid) to authenticated;
grant execute on function public.can_manage_school(uuid) to authenticated;

create or replace function public.create_school(
  school_name text,
  school_year text default null,
  school_location text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_school_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if char_length(trim(school_name)) not between 1 and 160 then
    raise exception 'School name must be between 1 and 160 characters';
  end if;
  insert into public.schools (name, academic_year, location, created_by)
  values (trim(school_name), nullif(trim(school_year), ''), nullif(trim(school_location), ''), auth.uid())
  returning id into new_school_id;
  insert into public.school_members (school_id, user_id, role)
  values (new_school_id, auth.uid(), 'admin');
  return new_school_id;
end;
$$;
revoke all on function public.create_school(text, text, text) from public;
grant execute on function public.create_school(text, text, text) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.schools enable row level security;
alter table public.school_members enable row level security;
alter table public.media_assets enable row level security;
alter table public.templates enable row level security;
alter table public.projects enable row level security;
alter table public.newsletter_pages enable row level security;
alter table public.newsletter_elements enable row level security;
alter table public.activities enable row level security;
alter table public.exports enable row level security;
alter table public.project_versions enable row level security;

create policy "Profiles are private to their owner" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Users update their own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Members read their schools" on public.schools
  for select to authenticated using (public.has_school_access(id));
create policy "School admins update school details" on public.schools
  for update to authenticated using (public.can_manage_school(id)) with check (public.can_manage_school(id));

create policy "Members read school membership" on public.school_members
  for select to authenticated using (public.has_school_access(school_id));
create policy "School admins manage membership" on public.school_members
  for all to authenticated
  using (public.can_manage_school(school_id))
  with check (public.can_manage_school(school_id));

create policy "Members read media metadata" on public.media_assets
  for select to authenticated using (public.has_school_access(school_id));

create policy "Members read templates" on public.templates
  for select to authenticated using (public.has_school_access(school_id));

create policy "Members read projects" on public.projects
  for select to authenticated using (public.has_school_access(school_id));
create policy "Editors create projects" on public.projects
  for insert to authenticated with check (
    created_by = (select auth.uid()) and public.can_edit_school(school_id)
  );
create policy "Editors update projects" on public.projects
  for update to authenticated using (public.can_edit_school(school_id))
  with check (public.can_edit_school(school_id));
create policy "Admins delete projects" on public.projects
  for delete to authenticated using (public.can_manage_school(school_id));

create policy "Members read newsletter pages" on public.newsletter_pages
  for select to authenticated using (public.has_school_access(school_id));
create policy "Editors manage newsletter pages" on public.newsletter_pages
  for all to authenticated using (public.can_edit_school(school_id))
  with check (public.can_edit_school(school_id));

create policy "Members read newsletter elements" on public.newsletter_elements
  for select to authenticated using (public.has_school_access(school_id));
create policy "Editors manage newsletter elements" on public.newsletter_elements
  for all to authenticated using (public.can_edit_school(school_id))
  with check (public.can_edit_school(school_id));

create policy "Members read activities" on public.activities
  for select to authenticated using (public.has_school_access(school_id));
create policy "Editors manage activities" on public.activities
  for all to authenticated using (public.can_edit_school(school_id))
  with check (public.can_edit_school(school_id));

create policy "Members read exports" on public.exports
  for select to authenticated using (public.has_school_access(school_id));
create policy "Members record exports" on public.exports
  for insert to authenticated with check (
    created_by = (select auth.uid()) and public.has_school_access(school_id)
  );

create policy "Members read project versions" on public.project_versions
  for select to authenticated using (public.has_school_access(school_id));
create policy "Editors create project versions" on public.project_versions
  for insert to authenticated with check (
    created_by = (select auth.uid()) and public.can_edit_school(school_id)
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('school-logos', 'school-logos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('school-photos', 'school-photos', false, 20971520, array['image/png', 'image/jpeg', 'image/webp']),
  ('newsletter-templates', 'newsletter-templates', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg']),
  ('newsletter-exports', 'newsletter-exports', false, 52428800, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "School members view private files" on storage.objects
  for select to authenticated using (
    bucket_id in ('school-logos', 'school-photos', 'newsletter-templates', 'newsletter-exports')
    and case
      when split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.has_school_access(split_part(name, '/', 2)::uuid)
      else false
    end
  );
