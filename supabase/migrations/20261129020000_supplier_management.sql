-- Crestline Supply Group: supplier management module
-- Adds the supplier register without creating sample supplier records.
-- Compatible with the current profiles/staff access model used by the Director portal.

create extension if not exists pgcrypto;

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  supplier_code text unique,
  legal_name text not null,
  trading_name text,
  contact_person text,
  email text,
  phone text,
  whatsapp_number text,
  website_url text,
  country text not null default 'Zimbabwe',
  city text,
  physical_address text,
  tax_number text,
  registration_number text,
  payment_terms text,
  delivery_terms text,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending','verified','rejected')),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.suppliers add column if not exists supplier_code text;
alter table public.suppliers add column if not exists legal_name text;
alter table public.suppliers add column if not exists trading_name text;
alter table public.suppliers add column if not exists contact_person text;
alter table public.suppliers add column if not exists email text;
alter table public.suppliers add column if not exists phone text;
alter table public.suppliers add column if not exists whatsapp_number text;
alter table public.suppliers add column if not exists website_url text;
alter table public.suppliers add column if not exists country text not null default 'Zimbabwe';
alter table public.suppliers add column if not exists city text;
alter table public.suppliers add column if not exists physical_address text;
alter table public.suppliers add column if not exists tax_number text;
alter table public.suppliers add column if not exists registration_number text;
alter table public.suppliers add column if not exists payment_terms text;
alter table public.suppliers add column if not exists delivery_terms text;
alter table public.suppliers add column if not exists verification_status text not null default 'unverified';
alter table public.suppliers add column if not exists notes text;
alter table public.suppliers add column if not exists is_active boolean not null default true;
alter table public.suppliers add column if not exists created_at timestamptz not null default now();
alter table public.suppliers add column if not exists updated_at timestamptz not null default now();

create index if not exists suppliers_name_idx on public.suppliers (legal_name);
create index if not exists suppliers_status_idx on public.suppliers (verification_status, is_active);

create or replace function public.set_supplier_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists suppliers_updated_at on public.suppliers;
create trigger suppliers_updated_at
before update on public.suppliers
for each row execute function public.set_supplier_updated_at();

alter table public.suppliers enable row level security;

drop policy if exists "Active staff can read suppliers" on public.suppliers;
create policy "Active staff can read suppliers"
on public.suppliers for select to authenticated
using (public.current_user_is_active_staff());

drop policy if exists "Active staff can add suppliers" on public.suppliers;
create policy "Active staff can add suppliers"
on public.suppliers for insert to authenticated
with check (public.current_user_is_active_staff());

drop policy if exists "Active staff can update suppliers" on public.suppliers;
create policy "Active staff can update suppliers"
on public.suppliers for update to authenticated
using (public.current_user_is_active_staff())
with check (public.current_user_is_active_staff());

-- No DELETE policy is granted in this stage. Suppliers should be deactivated,
-- not permanently removed, preserving the operational audit trail.
