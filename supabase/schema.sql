-- Portfolio content: projects, experience, certificates.
-- Anyone can read visible rows; only emails listed in public.admin_users can write.
-- Safe to run more than once.

begin;

-- ---------- admins ----------
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists "admins read admins" on public.admin_users;
create policy "admins read admins" on public.admin_users
  for select to authenticated using (public.is_admin());

-- ---------- shared trigger ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- projects ----------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- list on the home page
  title text not null,
  category text,
  year text,
  summary text,
  tags text[] not null default '{}',
  image_url text,
  -- detail page
  detail_title text,
  lead text,
  detail_tags text[] not null default '{}',
  github_url text,
  cover_url text,
  sections jsonb not null default '[]'::jsonb,
  legacy_url text,          -- a hand-built page under projects/, used instead of the template
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- experience ----------
create table if not exists public.experience (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company text,
  logo_url text,
  start_label text,         -- free text, e.g. "Oct 2024"
  end_label text,
  is_current boolean not null default false,
  description text,
  points text[] not null default '{}',
  tags text[] not null default '{}',
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- certificates ----------
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  issuer text,
  year text,                -- text so "2024/2025" works
  image_url text,
  description text,
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Links must be web links (no javascript: etc.)
alter table public.projects drop constraint if exists projects_github_url_http;
alter table public.projects add constraint projects_github_url_http
  check (github_url is null or github_url ~* '^https?://');

-- ---------- policies, grants, triggers for the three content tables ----------
do $$
declare t text;
begin
  foreach t in array array['projects', 'experience', 'certificates'] loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists "public reads visible" on public.%I', t);
    execute format('create policy "public reads visible" on public.%I for select to anon, authenticated using (is_visible or public.is_admin())', t);

    execute format('drop policy if exists "admins insert" on public.%I', t);
    execute format('create policy "admins insert" on public.%I for insert to authenticated with check (public.is_admin())', t);

    execute format('drop policy if exists "admins update" on public.%I', t);
    execute format('create policy "admins update" on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);

    execute format('drop policy if exists "admins delete" on public.%I', t);
    execute format('create policy "admins delete" on public.%I for delete to authenticated using (public.is_admin())', t);

    execute format('grant select on public.%I to anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

grant select on public.admin_users to authenticated;

-- Supabase's default grants include TRUNCATE / REFERENCES / TRIGGER, which RLS does not cover.
revoke truncate, references, trigger on public.projects, public.experience, public.certificates, public.admin_users from anon, authenticated;
revoke insert, update, delete on public.admin_users from anon, authenticated;
revoke all on public.admin_users from anon;

-- ---------- image storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio', 'portfolio', true, 10485760,
        array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif', 'video/mp4'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "portfolio admins upload" on storage.objects;
create policy "portfolio admins upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'portfolio' and public.is_admin());

drop policy if exists "portfolio admins update" on storage.objects;
create policy "portfolio admins update" on storage.objects
  for update to authenticated using (bucket_id = 'portfolio' and public.is_admin());

drop policy if exists "portfolio admins delete" on storage.objects;
create policy "portfolio admins delete" on storage.objects
  for delete to authenticated using (bucket_id = 'portfolio' and public.is_admin());

-- Public bucket: files are served by URL without a select policy, so listing stays closed.

commit;
