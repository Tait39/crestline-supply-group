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
