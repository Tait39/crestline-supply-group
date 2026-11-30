-- Align the Director Portal's staff lookup with the repository schema.
-- Safe to apply to environments where the staff table already exists: existing
-- staff records and profile values are preserved; missing columns are added only.
-- This migration does not create or activate a Director account.

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete cascade,
  first_name text,
  last_name text,
  job_title text,
  department text,
  employment_status text not null default 'inactive'
    check (employment_status in ('active','inactive','on_leave','terminated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.staff
  add column if not exists profile_id uuid references public.profiles(id) on delete cascade;
alter table public.staff add column if not exists first_name text;
alter table public.staff add column if not exists last_name text;
alter table public.staff add column if not exists job_title text;
alter table public.staff add column if not exists department text;
alter table public.staff add column if not exists employment_status text not null default 'inactive';
alter table public.staff add column if not exists created_at timestamptz not null default now();
alter table public.staff add column if not exists updated_at timestamptz not null default now();

create index if not exists staff_profile_id_idx on public.staff(profile_id);

alter table public.staff enable row level security;

drop policy if exists "Staff can read own staff profile" on public.staff;
create policy "Staff can read own staff profile"
on public.staff for select to authenticated
using (profile_id = auth.uid());
