-- Quotations and their line items.
create table if not exists public.commercial_quotes (
  id uuid primary key default gen_random_uuid(),
  quote_number text not null unique default public.next_commercial_document_number('QUOTE'),
  customer_id uuid references public.customers(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft','sent','accepted','declined','expired','converted','cancelled')),
  currency text not null default 'USD' check (currency in ('USD','ZiG')),
  exchange_rate_to_usd numeric(18,8) check (exchange_rate_to_usd is null or exchange_rate_to_usd > 0),
  issue_date date not null default current_date,
  valid_until date,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  tax_total numeric(14,2) not null default 0 check (tax_total >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  delivery_address text,
  customer_notes text,
  internal_notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.commercial_quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.commercial_quotes(id) on delete cascade,
  product_id uuid references public.catalogue_products(id) on delete set null,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_of_measure text not null default 'unit',
  unit_price numeric(14,2) not null check (unit_price >= 0),
  tax_rate numeric(7,4) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  line_subtotal numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored,
  line_tax numeric(14,2) generated always as (round(quantity * unit_price * tax_rate / 100, 2)) stored,
  created_at timestamptz not null default now()
);

-- A quote can be converted into one sales order; original quote remains auditable.
create table if not exists public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default public.next_commercial_document_number('SO'),
  quote_id uuid unique references public.commercial_quotes(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft','confirmed','processing','partially_delivered','delivered','cancelled')),
  currency text not null check (currency in ('USD','ZiG')),
  exchange_rate_to_usd numeric(18,8) check (exchange_rate_to_usd is null or exchange_rate_to_usd > 0),
  order_date date not null default current_date,
  required_by date,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  tax_total numeric(14,2) not null default 0 check (tax_total >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales_order_items (
  id uuid primary key default gen_random_uuid(),
  sales_order_id uuid not null references public.sales_orders(id) on delete cascade,
  product_id uuid references public.catalogue_products(id) on delete set null,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_of_measure text not null default 'unit',
  unit_price numeric(14,2) not null check (unit_price >= 0),
  tax_rate numeric(7,4) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  quantity_delivered numeric(14,3) not null default 0 check (quantity_delivered >= 0 and quantity_delivered <= quantity),
  line_subtotal numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored,
  line_tax numeric(14,2) generated always as (round(quantity * unit_price * tax_rate / 100, 2)) stored,
  created_at timestamptz not null default now()
);
