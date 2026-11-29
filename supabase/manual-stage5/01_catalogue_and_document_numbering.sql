-- Crestline Supply Group: Stage 5 commercial operations foundation
-- Structure only: no sample products, customers, suppliers, invoices or transactions.
-- Builds alongside the existing supplier/customer modules on feature/staff-auth.
-- Currency is stored per document/line. Tax rates are configurable and never assumed.

create extension if not exists pgcrypto;

-- Product catalogue. Kept separate from any legacy product table so existing
-- records and earlier schema versions are not overwritten.
create table if not exists public.catalogue_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  parent_id uuid references public.catalogue_categories(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.catalogue_products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.catalogue_categories(id) on delete set null,
  sku text unique,
  product_name text not null,
  description text,
  unit_of_measure text not null default 'unit',
  default_currency text not null default 'USD' check (default_currency in ('USD','ZiG')),
  indicative_unit_price numeric(14,2) check (indicative_unit_price is null or indicative_unit_price >= 0),
  tax_rate numeric(7,4) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A controlled counter creates readable, unique document references.
create table if not exists public.document_number_counters (
  document_type text not null check (document_type in ('QUOTE','SO','INV','RCPT','PO','DN')),
  document_year integer not null,
  last_number bigint not null default 0 check (last_number >= 0),
  primary key (document_type, document_year)
);

create or replace function public.next_commercial_document_number(p_type text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year integer := extract(year from current_date)::integer;
  v_number bigint;
  v_prefix text;
begin
  if auth.uid() is null or not public.current_user_is_active_staff() then
    raise exception 'Active staff authentication is required to generate document numbers';
  end if;

  if p_type not in ('QUOTE','SO','INV','RCPT','PO','DN') then
    raise exception 'Unsupported document type';
  end if;

  insert into public.document_number_counters(document_type, document_year, last_number)
  values (p_type, v_year, 1)
  on conflict (document_type, document_year)
  do update set last_number = public.document_number_counters.last_number + 1
  returning last_number into v_number;

  v_prefix := case p_type
    when 'QUOTE' then 'QTN'
    when 'SO' then 'SO'
    when 'INV' then 'INV'
    when 'RCPT' then 'RCT'
    when 'PO' then 'PO'
    when 'DN' then 'DN'
  end;

  return v_prefix || '-' || v_year::text || '-' || lpad(v_number::text, 5, '0');
end;
$$;
