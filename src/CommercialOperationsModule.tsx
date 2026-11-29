import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Boxes, Check, ChevronDown, FileText, Plus, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { supabase } from './supabase';

type Product = {
  id: string; sku: string | null; product_name: string; description: string | null;
  unit_of_measure: string; default_currency: 'USD' | 'ZiG';
  indicative_unit_price: number | null; tax_rate: number; is_active: boolean;
};
type Category = { id: string; name: string };
type SummaryRow = { id: string; number: string; customer: string; status: string; total: number; currency: string; date: string };

const tabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'catalogue', label: 'Product catalogue' },
  { id: 'quotes', label: 'Quotations' },
  { id: 'orders', label: 'Sales orders' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'payments', label: 'Payments' },
  { id: 'deliveries', label: 'Deliveries' },
] as const;
type Tab = typeof tabs[number]['id'];

export default function CommercialOperationsModule() {
  const [tab, setTab] = useState<Tab>('overview');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [quotes, setQuotes] = useState<SummaryRow[]>([]);
  const [orders, setOrders] = useState<SummaryRow[]>([]);
  const [invoices, setInvoices] = useState<SummaryRow[]>([]);
  const [payments, setPayments] = useState<Array<{id:string; receipt_number:string; amount:number; currency:string; payment_date:string; payment_method:string}>>([]);
  const [deliveries, setDeliveries] = useState<Array<{id:string; delivery_note_number:string; status:string; dispatch_date:string|null; customer_id:string}>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ product_name:'', sku:'', category_id:'', description:'', unit_of_measure:'unit', default_currency:'USD' as 'USD'|'ZiG', indicative_unit_price:'', tax_rate:'0' });

  async function loadData() {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return; }
    setLoading(true); setError('');
    const [p,c,q,o,i,pm,d] = await Promise.all([
      supabase.from('catalogue_products').select('id,sku,product_name,description,unit_of_measure,default_currency,indicative_unit_price,tax_rate,is_active').order('product_name'),
      supabase.from('catalogue_categories').select('id,name').eq('is_active',true).order('name'),
      supabase.from('commercial_quotes').select('id,quote_number,status,total,currency,issue_date,customers(legal_name)').order('created_at',{ascending:false}).limit(8),
      supabase.from('sales_orders').select('id,order_number,status,total,currency,order_date,customers(legal_name)').order('created_at',{ascending:false}).limit(8),
      supabase.from('sales_invoices').select('id,invoice_number,status,total,currency,issue_date,customers(legal_name)').order('created_at',{ascending:false}).limit(8),
      supabase.from('customer_payments').select('id,receipt_number,amount,currency,payment_date,payment_method').order('created_at',{ascending:false}).limit(8),
      supabase.from('delivery_notes').select('id,delivery_note_number,status,dispatch_date,customer_id').order('created_at',{ascending:false}).limit(8),
    ]);
    const failed = [p,c,q,o,i,pm,d].find(x => x.error);
    if (failed?.error) {
      setError(failed.error.code === '42P01' || failed.error.code === 'PGRST205'
        ? 'One or more Stage 5 commercial tables are not available yet. Check that the four Stage 5 database parts were installed in Supabase.'
        : 'Some commercial records could not be loaded. Check the active staff permissions and database policies.');
    }
    if (!p.error) setProducts((p.data ?? []) as Product[]);
    if (!c.error) setCategories((c.data ?? []) as Category[]);
    const mapRows = (rows:any[], numberKey:string, dateKey:string):SummaryRow[] => (rows ?? []).map(row => ({
      id:row.id, number:row[numberKey], customer:row.customers?.legal_name ?? 'Customer not linked',
      status:row.status, total:Number(row.total ?? 0), currency:row.currency, date:row[dateKey],
    }));
    if (!q.error) setQuotes(mapRows(q.data ?? [],'quote_number','issue_date'));
    if (!o.error) setOrders(mapRows(o.data ?? [],'order_number','order_date'));
    if (!i.error) setInvoices(mapRows(i.data ?? [],'invoice_number','issue_date'));
    if (!pm.error) setPayments(pm.data ?? []);
    if (!d.error) setDeliveries(d.data ?? []);
    setLoading(false);
  }

  useEffect(() => { void loadData(); }, []);

  const filteredProducts = useMemo(() => products.filter(p =>
    [p.product_name,p.sku,p.description].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase())
  ), [products,search]);

  async function saveProduct(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    if (!form.product_name.trim()) { setError('Enter a product name.'); return; }
    setSaving(true); setError(''); setNotice('');
    const payload = {
      product_name:form.product_name.trim(), sku:form.sku.trim() || null,
      category_id:form.category_id || null, description:form.description.trim() || null,
      unit_of_measure:form.unit_of_measure.trim() || 'unit', default_currency:form.default_currency,
      indicative_unit_price:form.indicative_unit_price === '' ? null : Number(form.indicative_unit_price),
      tax_rate:Number(form.tax_rate),
    };
    const {error:saveError} = await supabase.from('catalogue_products').insert(payload);
    setSaving(false);
    if (saveError) { setError(saveError.code === '23505' ? 'That SKU is already in use.' : 'Product could not be saved. Check the details and staff permissions.'); return; }
    setForm({product_name:'',sku:'',category_id:'',description:'',unit_of_measure:'unit',default_currency:'USD',indicative_unit_price:'',tax_rate:'0'});
    setShowForm(false); setNotice('Product added to the catalogue.'); await loadData();
  }

  async function toggleProduct(product:Product) {
    if (!supabase) return;
    const {error:updateError} = await supabase.from('catalogue_products').update({is_active:!product.is_active}).eq('id',product.id);
    if (updateError) setError('Product status could not be updated.');
    else { setNotice(product.is_active ? 'Product deactivated; its document history is retained.' : 'Product reactivated.'); await loadData(); }
  }

  const money = (amount:number,currency:string) => new Intl.NumberFormat('en-US',{style:'currency',currency:currency === 'ZiG' ? 'USD' : 'USD',minimumFractionDigits:2}).format(amount).replace('$',currency === 'ZiG' ? 'ZiG ' : 'US$');
  const renderDocuments = (rows:SummaryRow[]) => rows.length === 0
    ? <div className="commercial-empty">No records have been created yet.</div>
    : <div className="commercial-table-wrap"><table className="commercial-table"><thead><tr><th>Reference</th><th>Customer</th><th>Status</th><th>Date</th><th className="commercial-number">Total</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td><strong>{row.number}</strong></td><td>{row.customer}</td><td><span className="commercial-status">{row.status.replaceAll('_',' ')}</span></td><td>{row.date || '—'}</td><td className="commercial-number">{money(row.total,row.currency)}</td></tr>)}</tbody></table></div>;

  return <section className="commercial-module">
    <div className="commercial-heading"><div><p className="staff-eyebrow">STAGE 5 · COMMERCIAL OPERATIONS</p><h2>Commercial workspace</h2><p>Product catalogue, quotations, orders, invoices, payments and deliveries.</p></div><button className="commercial-refresh" onClick={()=>void loadData()} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>
    <div className="commercial-tabs" role="tablist" aria-label="Commercial modules">{tabs.map(item=><button key={item.id} role="tab" aria-selected={tab===item.id} className={tab===item.id?'active':''} onClick={()=>setTab(item.id)}>{item.label}</button>)}</div>
    {notice && <div className="supplier-notice"><Check size={15}/>{notice}</div>}
    {error && <div className="supplier-alert" role="alert">{error}</div>}
    {loading ? <div className="supplier-empty"><span className="staff-spinner"/>Loading commercial workspace…</div> : <>
      {tab==='overview' && <><div className="commercial-stats"><div><strong>{products.length}</strong><span>Catalogue products</span></div><div><strong>{quotes.length}</strong><span>Recent quotations</span></div><div><strong>{orders.length}</strong><span>Recent sales orders</span></div><div><strong>{invoices.filter(x=>x.status!=='paid'&&x.status!=='void').length}</strong><span>Recent open invoices</span></div></div><div className="commercial-overview-grid"><article><h3>Recent quotations</h3>{renderDocuments(quotes.slice(0,4))}</article><article><h3>Recent invoices</h3>{renderDocuments(invoices.slice(0,4))}</article></div><p className="supplier-footnote"><ShieldCheck size={13}/> Commercial records are restricted to authenticated, active Crestline staff. No sample transactions are inserted.</p></>}
      {tab==='catalogue' && <><div className="commercial-toolbar"><label className="supplier-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products or SKU"/></label><button className="supplier-add" onClick={()=>setShowForm(v=>!v)}><Plus size={15}/> Add product</button></div>
        {showForm && <form className="supplier-form" onSubmit={saveProduct}><div className="supplier-form-heading"><div><h3>New catalogue product</h3><p>Enter confirmed product details. Prices are indicative until quoted.</p></div><button type="button" className="supplier-icon-button" onClick={()=>setShowForm(false)}>×</button></div><div className="supplier-fields">
          <label>Product name *<input required value={form.product_name} onChange={e=>setForm({...form,product_name:e.target.value})}/></label>
          <label>SKU / product code<input value={form.sku} onChange={e=>setForm({...form,sku:e.target.value})}/></label>
          <label>Category<select value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}><option value="">Uncategorised</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Unit of measure<input value={form.unit_of_measure} onChange={e=>setForm({...form,unit_of_measure:e.target.value})} placeholder="unit, box, ream, carton"/></label>
          <label>Default currency<select value={form.default_currency} onChange={e=>setForm({...form,default_currency:e.target.value as 'USD'|'ZiG'})}><option value="USD">USD</option><option value="ZiG">ZiG</option></select></label>
          <label>Indicative unit price<input type="number" min="0" step="0.01" value={form.indicative_unit_price} onChange={e=>setForm({...form,indicative_unit_price:e.target.value})}/></label>
          <label>Tax rate (%)<input type="number" min="0" max="100" step="0.0001" value={form.tax_rate} onChange={e=>setForm({...form,tax_rate:e.target.value})}/></label>
          <label className="supplier-field-wide">Description<textarea rows={2} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
        </div><div className="supplier-form-actions"><button type="button" className="supplier-cancel" onClick={()=>setShowForm(false)}>Cancel</button><button type="submit" className="supplier-save" disabled={saving}>{saving?'Saving…':'Save product'}</button></div></form>}
        {filteredProducts.length===0?<div className="commercial-empty"><Boxes size={22}/><strong>No catalogue products yet</strong><span>Add verified products when you are ready. No sample stock is preloaded.</span></div>:<div className="commercial-table-wrap"><table className="commercial-table"><thead><tr><th>Product</th><th>SKU</th><th>Unit</th><th>Indicative price</th><th>Tax</th><th>Status</th><th></th></tr></thead><tbody>{filteredProducts.map(p=><tr key={p.id}><td><strong>{p.product_name}</strong><small>{p.description||'—'}</small></td><td>{p.sku||'—'}</td><td>{p.unit_of_measure}</td><td>{p.indicative_unit_price==null?'Not set':money(Number(p.indicative_unit_price),p.default_currency)}</td><td>{Number(p.tax_rate)}%</td><td><span className="commercial-status">{p.is_active?'Active':'Inactive'}</span></td><td><button className="commercial-row-action" onClick={()=>void toggleProduct(p)}>{p.is_active?'Deactivate':'Reactivate'}</button></td></tr>)}</tbody></table></div>}
      </>}
      {tab==='quotes' && <><h3 className="commercial-section-title">Quotation register</h3>{renderDocuments(quotes)}</>}
      {tab==='orders' && <><h3 className="commercial-section-title">Sales order register</h3>{renderDocuments(orders)}</>}
      {tab==='invoices' && <><h3 className="commercial-section-title">Customer invoice register</h3>{renderDocuments(invoices)}<p className="commercial-note">Invoice totals and payment balances will be database-calculated after the Stage 5 automation migration is installed. Zimbabwe tax and fiscalisation requirements must be confirmed before these are used as official tax invoices.</p></>}
      {tab==='payments' && <><h3 className="commercial-section-title">Payment and receipt register</h3>{payments.length===0?<div className="commercial-empty">No payments have been recorded.</div>:<div className="commercial-table-wrap"><table className="commercial-table"><thead><tr><th>Receipt</th><th>Date</th><th>Method</th><th className="commercial-number">Amount</th></tr></thead><tbody>{payments.map(p=><tr key={p.id}><td><strong>{p.receipt_number}</strong></td><td>{p.payment_date}</td><td>{p.payment_method.replaceAll('_',' ')}</td><td className="commercial-number">{money(Number(p.amount),p.currency)}</td></tr>)}</tbody></table></div>}</>}
      {tab==='deliveries' && <><h3 className="commercial-section-title">Delivery note register</h3>{deliveries.length===0?<div className="commercial-empty">No delivery notes have been created.</div>:<div className="commercial-table-wrap"><table className="commercial-table"><thead><tr><th>Delivery note</th><th>Dispatch date</th><th>Status</th></tr></thead><tbody>{deliveries.map(d=><tr key={d.id}><td><strong>{d.delivery_note_number}</strong></td><td>{d.dispatch_date||'Not dispatched'}</td><td><span className="commercial-status">{d.status}</span></td></tr>)}</tbody></table></div>}</>}
    </>}
  </section>;
}
