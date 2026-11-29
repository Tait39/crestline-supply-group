-- Crestline Supply Group — Stage 5 calculations and payment automation
-- Additive migration. Apply only after the Stage 5 commercial foundation exists.
-- Totals are recalculated in the database so the UI cannot silently drift.

create or replace function public.recalculate_commercial_document_totals()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_parent_id uuid;
  v_subtotal numeric(14,2);
  v_tax_total numeric(14,2);
begin
  if tg_op = 'DELETE' then
    v_parent_id := case tg_table_name
      when 'commercial_quote_items' then old.quote_id
      when 'sales_order_items' then old.sales_order_id
      when 'sales_invoice_items' then old.invoice_id
    end;
  else
    v_parent_id := case tg_table_name
      when 'commercial_quote_items' then new.quote_id
      when 'sales_order_items' then new.sales_order_id
      when 'sales_invoice_items' then new.invoice_id
    end;
  end if;

  if tg_table_name = 'commercial_quote_items' then
    select coalesce(sum(line_subtotal), 0), coalesce(sum(line_tax), 0)
      into v_subtotal, v_tax_total
      from public.commercial_quote_items where quote_id = v_parent_id;
    update public.commercial_quotes
      set subtotal = v_subtotal, tax_total = v_tax_total,
          total = v_subtotal + v_tax_total
      where id = v_parent_id;
  elsif tg_table_name = 'sales_order_items' then
    select coalesce(sum(line_subtotal), 0), coalesce(sum(line_tax), 0)
      into v_subtotal, v_tax_total
      from public.sales_order_items where sales_order_id = v_parent_id;
    update public.sales_orders
      set subtotal = v_subtotal, tax_total = v_tax_total,
          total = v_subtotal + v_tax_total
      where id = v_parent_id;
  elsif tg_table_name = 'sales_invoice_items' then
    select coalesce(sum(line_subtotal), 0), coalesce(sum(line_tax), 0)
      into v_subtotal, v_tax_total
      from public.sales_invoice_items where invoice_id = v_parent_id;
    update public.sales_invoices
      set subtotal = v_subtotal, tax_total = v_tax_total,
          total = v_subtotal + v_tax_total
      where id = v_parent_id;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists commercial_quote_items_recalculate_totals on public.commercial_quote_items;
create trigger commercial_quote_items_recalculate_totals
after insert or update or delete on public.commercial_quote_items
for each row execute function public.recalculate_commercial_document_totals();

drop trigger if exists sales_order_items_recalculate_totals on public.sales_order_items;
create trigger sales_order_items_recalculate_totals
after insert or update or delete on public.sales_order_items
for each row execute function public.recalculate_commercial_document_totals();

drop trigger if exists sales_invoice_items_recalculate_totals on public.sales_invoice_items;
create trigger sales_invoice_items_recalculate_totals
after insert or update or delete on public.sales_invoice_items
for each row execute function public.recalculate_commercial_document_totals();

-- If an item is moved to another parent document, recalculate both documents.
create or replace function public.recalculate_moved_commercial_document_totals()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old_id uuid;
  v_new_id uuid;
  v_subtotal numeric(14,2);
  v_tax_total numeric(14,2);
begin
  if tg_table_name = 'commercial_quote_items' then
    v_old_id := old.quote_id; v_new_id := new.quote_id;
  elsif tg_table_name = 'sales_order_items' then
    v_old_id := old.sales_order_id; v_new_id := new.sales_order_id;
  else
    v_old_id := old.invoice_id; v_new_id := new.invoice_id;
  end if;

  if v_old_id is distinct from v_new_id then
    if tg_table_name = 'commercial_quote_items' then
      select coalesce(sum(line_subtotal),0), coalesce(sum(line_tax),0) into v_subtotal,v_tax_total from public.commercial_quote_items where quote_id=v_old_id;
      update public.commercial_quotes set subtotal=v_subtotal,tax_total=v_tax_total,total=v_subtotal+v_tax_total where id=v_old_id;
      select coalesce(sum(line_subtotal),0), coalesce(sum(line_tax),0) into v_subtotal,v_tax_total from public.commercial_quote_items where quote_id=v_new_id;
      update public.commercial_quotes set subtotal=v_subtotal,tax_total=v_tax_total,total=v_subtotal+v_tax_total where id=v_new_id;
    elsif tg_table_name = 'sales_order_items' then
      select coalesce(sum(line_subtotal),0), coalesce(sum(line_tax),0) into v_subtotal,v_tax_total from public.sales_order_items where sales_order_id=v_old_id;
      update public.sales_orders set subtotal=v_subtotal,tax_total=v_tax_total,total=v_subtotal+v_tax_total where id=v_old_id;
      select coalesce(sum(line_subtotal),0), coalesce(sum(line_tax),0) into v_subtotal,v_tax_total from public.sales_order_items where sales_order_id=v_new_id;
      update public.sales_orders set subtotal=v_subtotal,tax_total=v_tax_total,total=v_subtotal+v_tax_total where id=v_new_id;
    else
      select coalesce(sum(line_subtotal),0), coalesce(sum(line_tax),0) into v_subtotal,v_tax_total from public.sales_invoice_items where invoice_id=v_old_id;
      update public.sales_invoices set subtotal=v_subtotal,tax_total=v_tax_total,total=v_subtotal+v_tax_total where id=v_old_id;
      select coalesce(sum(line_subtotal),0), coalesce(sum(line_tax),0) into v_subtotal,v_tax_total from public.sales_invoice_items where invoice_id=v_new_id;
      update public.sales_invoices set subtotal=v_subtotal,tax_total=v_tax_total,total=v_subtotal+v_tax_total where id=v_new_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists commercial_quote_items_recalculate_moved_totals on public.commercial_quote_items;
create trigger commercial_quote_items_recalculate_moved_totals
after update of quote_id on public.commercial_quote_items
for each row execute function public.recalculate_moved_commercial_document_totals();

drop trigger if exists sales_order_items_recalculate_moved_totals on public.sales_order_items;
create trigger sales_order_items_recalculate_moved_totals
after update of sales_order_id on public.sales_order_items
for each row execute function public.recalculate_moved_commercial_document_totals();

drop trigger if exists sales_invoice_items_recalculate_moved_totals on public.sales_invoice_items;
create trigger sales_invoice_items_recalculate_moved_totals
after update of invoice_id on public.sales_invoice_items
for each row execute function public.recalculate_moved_commercial_document_totals();

-- Validate payment ownership/currency and prevent payments against draft/void invoices
-- or payments that would exceed the invoice total.
create or replace function public.validate_customer_invoice_payment()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_invoice public.sales_invoices%rowtype;
  v_existing numeric(14,2);
begin
  select * into v_invoice
  from public.sales_invoices
  where id = new.invoice_id
  for update;

  if not found then
    raise exception 'The selected invoice does not exist';
  end if;

  if v_invoice.status in ('draft','void') then
    raise exception 'Payments can only be recorded against an issued invoice';
  end if;

  if new.customer_id <> v_invoice.customer_id then
    raise exception 'The payment customer must match the invoice customer';
  end if;

  if new.currency <> v_invoice.currency then
    raise exception 'The payment currency must match the invoice currency';
  end if;

  select coalesce(sum(amount),0) into v_existing
  from public.customer_payments
  where invoice_id = new.invoice_id
    and (tg_op = 'INSERT' or id <> old.id);

  if v_existing + new.amount > v_invoice.total then
    raise exception 'This payment would exceed the invoice balance';
  end if;

  return new;
end;
$$;

drop trigger if exists customer_payments_validate_invoice on public.customer_payments;
create trigger customer_payments_validate_invoice
before insert or update on public.customer_payments
for each row execute function public.validate_customer_invoice_payment();

-- Keep invoice paid amount, balance_due (generated), and payment status in sync.
create or replace function public.sync_invoice_payment_totals()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_invoice_id uuid;
  v_paid numeric(14,2);
begin
  if tg_op = 'DELETE' then
    v_invoice_id := old.invoice_id;
  else
    v_invoice_id := new.invoice_id;
  end if;

  select coalesce(sum(amount),0) into v_paid
  from public.customer_payments
  where invoice_id = v_invoice_id;

  update public.sales_invoices
  set amount_paid = v_paid,
      status = case
        when status in ('draft','void') then status
        when v_paid >= total and total > 0 then 'paid'
        when v_paid > 0 then 'partially_paid'
        when due_date is not null and due_date < current_date then 'overdue'
        else 'issued'
      end
  where id = v_invoice_id;

  if tg_op = 'UPDATE' and old.invoice_id is distinct from new.invoice_id then
    select coalesce(sum(amount),0) into v_paid
    from public.customer_payments where invoice_id = old.invoice_id;
    update public.sales_invoices
    set amount_paid = v_paid,
        status = case
          when status in ('draft','void') then status
          when v_paid >= total and total > 0 then 'paid'
          when v_paid > 0 then 'partially_paid'
          when due_date is not null and due_date < current_date then 'overdue'
          else 'issued'
        end
    where id = old.invoice_id;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists customer_payments_sync_invoice on public.customer_payments;
create trigger customer_payments_sync_invoice
after insert or update or delete on public.customer_payments
for each row execute function public.sync_invoice_payment_totals();

-- Recalculate invoice payment status when its total or due date changes.
create or replace function public.refresh_invoice_payment_status()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.status not in ('draft','void') then
    new.status := case
      when new.amount_paid >= new.total and new.total > 0 then 'paid'
      when new.amount_paid > 0 then 'partially_paid'
      when new.due_date is not null and new.due_date < current_date then 'overdue'
      else 'issued'
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists sales_invoices_refresh_payment_status on public.sales_invoices;
create trigger sales_invoices_refresh_payment_status
before update of total, amount_paid, due_date, status on public.sales_invoices
for each row execute function public.refresh_invoice_payment_status();

-- Backfill totals/status for any line items or payments already entered before
-- this automation migration was installed.
update public.commercial_quotes q
set subtotal = totals.subtotal, tax_total = totals.tax_total,
    total = totals.subtotal + totals.tax_total
from (
  select quote_id, coalesce(sum(line_subtotal),0) subtotal,
         coalesce(sum(line_tax),0) tax_total
  from public.commercial_quote_items group by quote_id
) totals
where q.id = totals.quote_id;

update public.sales_orders o
set subtotal = totals.subtotal, tax_total = totals.tax_total,
    total = totals.subtotal + totals.tax_total
from (
  select sales_order_id, coalesce(sum(line_subtotal),0) subtotal,
         coalesce(sum(line_tax),0) tax_total
  from public.sales_order_items group by sales_order_id
) totals
where o.id = totals.sales_order_id;

update public.sales_invoices i
set subtotal = totals.subtotal, tax_total = totals.tax_total,
    total = totals.subtotal + totals.tax_total
from (
  select invoice_id, coalesce(sum(line_subtotal),0) subtotal,
         coalesce(sum(line_tax),0) tax_total
  from public.sales_invoice_items group by invoice_id
) totals
where i.id = totals.invoice_id;

update public.sales_invoices i
set amount_paid = coalesce(payments.paid,0)
from (
  select invoice_id, sum(amount) paid
  from public.customer_payments group by invoice_id
) payments
where i.id = payments.invoice_id;
