import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Building2, Check, ChevronDown, Edit3, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { supabase } from './supabase';

type Customer = {
  id: string;
  customer_code: string | null;
  legal_name: string;
  trading_name: string | null;
  customer_type: 'business' | 'institution' | 'school' | 'government' | 'ngo' | 'other';
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  website_url: string | null;
  country: string;
  city: string | null;
  physical_address: string | null;
  tax_number: string | null;
  registration_number: string | null;
  account_status: 'prospect' | 'active' | 'on_hold' | 'inactive';
  payment_terms: string | null;
  notes: string | null;
  is_active: boolean;
};

type CustomerForm = Omit<Customer, 'id' | 'is_active'>;
const emptyForm: CustomerForm = {
  customer_code: '', legal_name: '', trading_name: '', customer_type: 'business',
  contact_person: '', email: '', phone: '', whatsapp_number: '', website_url: '',
  country: 'Zimbabwe', city: '', physical_address: '', tax_number: '',
  registration_number: '', account_status: 'prospect', payment_terms: '', notes: '',
};

export default function CustomersModule() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CustomerForm>(emptyForm);

  async function loadCustomers() {
    if (!supabase) {
      setError('The database connection is not configured.');
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: queryError } = await supabase.from('customers')
      .select('id,customer_code,legal_name,trading_name,customer_type,contact_person,email,phone,whatsapp_number,website_url,country,city,physical_address,tax_number,registration_number,account_status,payment_terms,notes,is_active')
      .order('legal_name', { ascending: true });
    if (queryError) {
      setError(queryError.code === '42P01' || queryError.code === 'PGRST205'
        ? 'The customer register has not been installed in Supabase yet. Apply the Stage 4 database migration first.'
        : 'We could not load customers. Check database permissions and try again.');
    } else {
      setError('');
      setCustomers((data ?? []) as Customer[]);
    }
    setLoading(false);
  }

  useEffect(() => { void loadCustomers(); }, []);

  const visibleCustomers = useMemo(() => customers.filter(customer => {
    const haystack = [customer.legal_name, customer.trading_name, customer.contact_person,
      customer.email, customer.phone, customer.whatsapp_number, customer.city, customer.customer_code]
      .filter(Boolean).join(' ').toLowerCase();
    const matchesSearch = haystack.includes(search.trim().toLowerCase());
    const matchesFilter = filter === 'all' ||
      (filter === 'active' && customer.is_active) ||
      (filter === 'inactive' && !customer.is_active) ||
      (['prospect','on_hold'].includes(filter) && customer.is_active && customer.account_status === filter);
    return matchesSearch && matchesFilter;
  }), [customers, search, filter]);

  function startNew() {
    setEditingId(null); setForm(emptyForm); setError(''); setNotice(''); setShowForm(true);
  }

  function startEdit(customer: Customer) {
    const { id, is_active, ...values } = customer;
    setEditingId(id); setForm({ ...emptyForm, ...values }); setError(''); setNotice(''); setShowForm(true);
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true); setError(''); setNotice('');
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) =>
      [key, typeof value === 'string' ? (value.trim() || null) : value]));
    if (!payload.legal_name) {
      setError('Enter the customer legal or registered name.'); setSaving(false); return;
    }
    const result = editingId
      ? await supabase.from('customers').update(payload).eq('id', editingId)
      : await supabase.from('customers').insert(payload);
    setSaving(false);
    if (result.error) {
      setError(result.error.code === '23505'
        ? 'That customer code is already in use. Enter a unique code or leave it blank.'
        : 'We could not save this customer. Check the required fields and database permissions.');
      return;
    }
    setShowForm(false);
    setNotice(editingId ? 'Customer details updated.' : 'Customer added to the register.');
    await loadCustomers();
  }

  async function toggleActive(customer: Customer) {
    if (!supabase) return;
    setError('');
    const { error: updateError } = await supabase.from('customers')
      .update({ is_active: !customer.is_active }).eq('id', customer.id);
    if (updateError) setError('We could not update this customer. Check your permissions.');
    else {
      setNotice(customer.is_active ? 'Customer deactivated. Its history has been retained.' : 'Customer reactivated.');
      await loadCustomers();
    }
  }

  const typeLabel = (type: Customer['customer_type']) => ({
    business: 'Business', institution: 'Institution', school: 'School',
    government: 'Government', ngo: 'NGO', other: 'Other',
  }[type]);
  const accountLabel = (status: Customer['account_status']) => ({
    prospect: 'Prospect', active: 'Active account', on_hold: 'On hold', inactive: 'Inactive',
  }[status]);

  return (
    <section className="supplier-module customer-module">
      <div className="supplier-heading">
        <div><p className="staff-eyebrow">COMMERCIAL OPERATIONS</p><h2>Customer register</h2><p>Manage business and institutional customer details, contacts and account terms.</p></div>
        <button className="supplier-add" onClick={startNew}><Plus size={16} /> Add customer</button>
      </div>
      <div className="supplier-stats">
        <div><strong>{customers.length}</strong><span>Total customers</span></div>
        <div><strong>{customers.filter(c => c.is_active).length}</strong><span>Active records</span></div>
        <div><strong>{customers.filter(c => c.account_status === 'active' && c.is_active).length}</strong><span>Active accounts</span></div>
      </div>
      {notice && <div className="supplier-notice"><Check size={15} />{notice}</div>}
      {error && <div className="supplier-alert" role="alert">{error}</div>}
      {showForm && <form className="supplier-form" onSubmit={saveCustomer}>
        <div className="supplier-form-heading"><div><h3>{editingId ? 'Edit customer' : 'New customer'}</h3><p>Only enter details confirmed by the customer.</p></div><button type="button" className="supplier-icon-button" onClick={() => setShowForm(false)} aria-label="Close form"><X size={18} /></button></div>
        <div className="supplier-fields">
          <label>Legal / registered name *<input required value={form.legal_name ?? ''} onChange={e => setForm({ ...form, legal_name: e.target.value })} /></label>
          <label>Trading name<input value={form.trading_name ?? ''} onChange={e => setForm({ ...form, trading_name: e.target.value })} /></label>
          <label>Customer code<input value={form.customer_code ?? ''} onChange={e => setForm({ ...form, customer_code: e.target.value })} placeholder="Optional internal reference" /></label>
          <label>Customer type<select value={form.customer_type} onChange={e => setForm({ ...form, customer_type: e.target.value as CustomerForm['customer_type'] })}><option value="business">Business</option><option value="institution">Institution</option><option value="school">School</option><option value="government">Government</option><option value="ngo">NGO</option><option value="other">Other</option></select></label>
          <label>Contact person<input value={form.contact_person ?? ''} onChange={e => setForm({ ...form, contact_person: e.target.value })} /></label>
          <label>Email<input type="email" value={form.email ?? ''} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
          <label>Phone<input value={form.phone ?? ''} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
          <label>WhatsApp<input value={form.whatsapp_number ?? ''} onChange={e => setForm({ ...form, whatsapp_number: e.target.value })} /></label>
          <label>Website<input type="url" value={form.website_url ?? ''} onChange={e => setForm({ ...form, website_url: e.target.value })} placeholder="https://" /></label>
          <label>Country<input value={form.country ?? ''} onChange={e => setForm({ ...form, country: e.target.value })} /></label>
          <label>City<input value={form.city ?? ''} onChange={e => setForm({ ...form, city: e.target.value })} /></label>
          <label>Tax number<input value={form.tax_number ?? ''} onChange={e => setForm({ ...form, tax_number: e.target.value })} /></label>
          <label>Registration number<input value={form.registration_number ?? ''} onChange={e => setForm({ ...form, registration_number: e.target.value })} /></label>
          <label>Account status<select value={form.account_status} onChange={e => setForm({ ...form, account_status: e.target.value as CustomerForm['account_status'] })}><option value="prospect">Prospect</option><option value="active">Active account</option><option value="on_hold">On hold</option><option value="inactive">Inactive</option></select></label>
          <label>Payment terms<input value={form.payment_terms ?? ''} onChange={e => setForm({ ...form, payment_terms: e.target.value })} placeholder="e.g. agreed terms" /></label>
          <label className="supplier-field-wide">Physical address<input value={form.physical_address ?? ''} onChange={e => setForm({ ...form, physical_address: e.target.value })} /></label>
          <label className="supplier-field-wide">Internal notes<textarea rows={3} value={form.notes ?? ''} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
        </div>
        <div className="supplier-form-actions"><button type="button" className="supplier-cancel" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="supplier-save" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save customer'}</button></div>
      </form>}
      <div className="supplier-toolbar">
        <label className="supplier-search"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search customers, contacts, phone or city" /></label>
        <label className="supplier-filter"><span>Filter</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All customers</option><option value="active">Active records</option><option value="inactive">Inactive records</option><option value="prospect">Prospects</option><option value="on_hold">On hold</option></select><ChevronDown size={14} /></label>
      </div>
      {loading ? <div className="supplier-empty"><span className="staff-spinner" />Loading customer register…</div> :
        visibleCustomers.length === 0 ? <div className="supplier-empty"><Building2 size={25} /><strong>No customers found</strong><span>{customers.length === 0 ? 'No customer records have been added yet.' : 'Try changing your search or filter.'}</span></div> :
        <div className="supplier-table-wrap"><table className="supplier-table"><thead><tr><th>Customer</th><th>Contact</th><th>Type</th><th>Location</th><th>Account</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {visibleCustomers.map(customer => <tr key={customer.id}>
            <td><strong>{customer.trading_name || customer.legal_name}</strong><small>{customer.customer_code || customer.legal_name}</small></td>
            <td>{customer.contact_person || '—'}<small>{customer.email || customer.phone || 'No contact details'}</small></td>
            <td>{typeLabel(customer.customer_type)}</td>
            <td>{[customer.city, customer.country].filter(Boolean).join(', ') || '—'}</td>
            <td><span className={'supplier-status supplier-' + customer.account_status}>{accountLabel(customer.account_status)}</span></td>
            <td><span className={customer.is_active ? 'supplier-active' : 'supplier-inactive'}>{customer.is_active ? 'Active' : 'Inactive'}</span></td>
            <td><div className="supplier-actions"><button onClick={() => startEdit(customer)} aria-label={'Edit ' + customer.legal_name}><Edit3 size={15} /></button><button onClick={() => void toggleActive(customer)}>{customer.is_active ? 'Deactivate' : 'Reactivate'}</button></div></td>
          </tr>)}
        </tbody></table></div>}
      <p className="supplier-footnote"><ShieldCheck size={13} /> Customer records are private to authorised Crestline staff. Deactivation retains account history.</p>
    </section>
  );
}
