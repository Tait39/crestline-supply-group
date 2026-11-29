-- Crestline Supply Group: customer management module
-- Creates the customer register without inserting sample or fictional customers.

create extension if not exists pgcrypto;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_code text unique,
  legal_name text not null,
  trading_name text,
  customer_type text not null default 'business'
    check (customer_type in ('business','institution','school','government','ngo','other')),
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
  account_status text not null default 'prospect'
    check (account_status in ('prospect','active','on_hold','inactive')),
  payment_terms text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customers_name_idx on public.customers (legal_name);
create index if not exists customers_status_idx on public.customers (account_status, is_active);
create index if not exists customers_type_idx on public.customers (customer_type);

create or replace function public.set_customer_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists customers_updated_at on public.customers;
create trigger customers_updated_at
before update on public.customers
for each row execute function public.set_customer_updated_at();

alter table public.customers enable row level security;

drop policy if exists "Active staff can read customers" on public.customers;
create policy "Active staff can read customers"
on public.customers for select to authenticated
using (public.current_user_is_active_staff());

drop policy if exists "Active staff can add customers" on public.customers;
create policy "Active staff can add customers"
on public.customers for insert to authenticated
with check (public.current_user_is_active_staff());

drop policy if exists "Active staff can update customers" on public.customers;
create policy "Active staff can update customers"
on public.customers for update to authenticated
using (public.current_user_is_active_staff())
with check (public.current_user_is_active_staff());

-- No DELETE policy: deactivate accounts to preserve the customer history.
