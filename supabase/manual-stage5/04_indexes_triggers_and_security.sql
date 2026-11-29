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
