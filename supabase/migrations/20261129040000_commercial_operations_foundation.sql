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

-- Invoices can be raised against a customer and optionally a sales order.
create table if not exists public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique default public.next_commercial_document_number('INV'),
  sales_order_id uuid references public.sales_orders(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft','issued','partially_paid','paid','overdue','void')),
  currency text not null check (currency in ('USD','ZiG')),
  exchange_rate_to_usd numeric(18,8) check (exchange_rate_to_usd is null or exchange_rate_to_usd > 0),
  issue_date date not null default current_date,
  due_date date,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  tax_total numeric(14,2) not null default 0 check (tax_total >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0 and amount_paid <= total),
  balance_due numeric(14,2) generated always as (total - amount_paid) stored,
  customer_tax_number text,
  billing_address text,
  notes text,
  issued_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id) on delete cascade,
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

-- Payments and receipts. Payment recording is separate from invoice issue.
create table if not exists public.customer_payments (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique default public.next_commercial_document_number('RCPT'),
  invoice_id uuid not null references public.sales_invoices(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  payment_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency in ('USD','ZiG')),
  payment_method text not null default 'other'
    check (payment_method in ('cash','bank_transfer','mobile_money','card','cheque','other')),
  reference text,
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Delivery notes preserve what was dispatched against an order.
create table if not exists public.delivery_notes (
  id uuid primary key default gen_random_uuid(),
  delivery_note_number text not null unique default public.next_commercial_document_number('DN'),
  sales_order_id uuid not null references public.sales_orders(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft','dispatched','delivered','cancelled')),
  dispatch_date date,
  delivered_at timestamptz,
  received_by text,
  delivery_address text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.delivery_note_items (
  id uuid primary key default gen_random_uuid(),
  delivery_note_id uuid not null references public.delivery_notes(id) on delete cascade,
  sales_order_item_id uuid not null references public.sales_order_items(id) on delete restrict,
  quantity numeric(14,3) not null check (quantity > 0),
  created_at timestamptz not null default now()
);

-- Indexes for common operational searches and financial ageing.
create index if not exists catalogue_products_name_idx on public.catalogue_products(product_name);
create index if not exists catalogue_products_category_idx on public.catalogue_products(category_id);
create index if not exists commercial_quotes_customer_idx on public.commercial_quotes(customer_id, created_at desc);
create index if not exists commercial_quotes_status_idx on public.commercial_quotes(status, created_at desc);
create index if not exists sales_orders_customer_idx on public.sales_orders(customer_id, order_date desc);
create index if not exists sales_invoices_customer_due_idx on public.sales_invoices(customer_id, due_date);
create index if not exists sales_invoices_status_idx on public.sales_invoices(status, issue_date desc);
create index if not exists customer_payments_invoice_idx on public.customer_payments(invoice_id, payment_date desc);
create index if not exists delivery_notes_order_idx on public.delivery_notes(sales_order_id);

-- Keep updated_at current on editable records.
do $$
declare t text;
begin
  foreach t in array array[
    'catalogue_categories','catalogue_products','commercial_quotes',
    'sales_orders','sales_invoices','delivery_notes'
  ] loop
    execute format('drop trigger if exists %I_updated_at on public.%I', t, t);
    execute format(
      'create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end $$;

-- All commercial data is private to authenticated, active Crestline staff.
alter table public.catalogue_categories enable row level security;
alter table public.catalogue_products enable row level security;
alter table public.document_number_counters enable row level security;
alter table public.commercial_quotes enable row level security;
alter table public.commercial_quote_items enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_items enable row level security;
alter table public.sales_invoices enable row level security;
alter table public.sales_invoice_items enable row level security;
alter table public.customer_payments enable row level security;
alter table public.delivery_notes enable row level security;
alter table public.delivery_note_items enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'catalogue_categories','catalogue_products','commercial_quotes',
    'commercial_quote_items','sales_orders','sales_order_items',
    'sales_invoices','sales_invoice_items','customer_payments',
    'delivery_notes','delivery_note_items'
  ] loop
    execute format('drop policy if exists %I on public.%I', 'Active staff can read ' || t, t);
    execute format('create policy %I on public.%I for select to authenticated using (public.current_user_is_active_staff())', 'Active staff can read ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Active staff can add ' || t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.current_user_is_active_staff())', 'Active staff can add ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Active staff can update ' || t, t);
    execute format('create policy %I on public.%I for update to authenticated using (public.current_user_is_active_staff()) with check (public.current_user_is_active_staff())', 'Active staff can update ' || t, t);
  end loop;
end $$;

-- Counter rows are managed only through the SECURITY DEFINER numbering function.
drop policy if exists "Active staff can read document counters" on public.document_number_counters;
create policy "Active staff can read document counters"
on public.document_number_counters for select to authenticated
using (public.current_user_is_active_staff());

-- No DELETE policies: commercial records are retained for audit history.
