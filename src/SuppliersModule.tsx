import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Building2, Check, Edit3, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { supabase } from './supabase';

type Supplier = {
  id: string;
  supplier_code: string | null;
  legal_name: string;
  trading_name: string | null;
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
  payment_terms: string | null;
  delivery_terms: string | null;
  verification_status: 'unverified' | 'pending' | 'verified' | 'rejected';
  notes: string | null;
  is_active: boolean;
};

type SupplierForm = Omit<Supplier, 'id' | 'is_active'>;
const emptyForm: SupplierForm = {
  supplier_code: '', legal_name: '', trading_name: '', contact_person: '',
  email: '', phone: '', whatsapp_number: '', website_url: '', country: 'Zimbabwe',
  city: '', physical_address: '', tax_number: '', registration_number: '',
  payment_terms: '', delivery_terms: '', verification_status: 'unverified', notes: '',
};

export default function SuppliersModule() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<SupplierForm>(emptyForm);

  async function loadSuppliers() {
    if (!supabase) {
      setError('The database connection is not configured.');
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: queryError } = await supabase
      .from('suppliers')
      .select('id,supplier_code,legal_name,trading_name,contact_person,email,phone,whatsapp_number,website_url,country,city,physical_address,tax_number,registration_number,payment_terms,delivery_terms,verification_status,notes,is_active')
      .order('legal_name', { ascending: true });
    if (queryError) {
      setError(queryError.code === '42P01' || queryError.code === 'PGRST205'
        ? 'The supplier register has not been installed in Supabase yet. The database setup must be applied before this module can be used.'
        : 'We could not load suppliers. Check the database permissions and try again.');
    } else {
      setError('');
      setSuppliers((data ?? []) as Supplier[]);
    }
    setLoading(false);
  }

  useEffect(() => { void loadSuppliers(); }, []);

  const visibleSuppliers = useMemo(() => suppliers.filter(supplier => {
    const haystack = [supplier.legal_name, supplier.trading_name, supplier.contact_person, supplier.email, supplier.city, supplier.supplier_code]
      .filter(Boolean).join(' ').toLowerCase();
    const matchesSearch = haystack.includes(search.trim().toLowerCase());
    const matchesFilter = filter === 'all' ||
      (filter === 'active' && supplier.is_active) ||
      (filter === 'inactive' && !supplier.is_active) ||
      (['verified', 'pending', 'unverified', 'rejected'].includes(filter) &&
        supplier.is_active && supplier.verification_status === filter);
    return matchesSearch && matchesFilter;
  }), [suppliers, search, filter]);

  function startNew() {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setNotice('');
    setShowForm(true);
  }

  function startEdit(supplier: Supplier) {
    setEditingId(supplier.id);
    const { id, is_active, ...values } = supplier;
    setForm({ ...emptyForm, ...values });
    setError('');
    setNotice('');
    setShowForm(true);
  }

  async function saveSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setError('');
    setNotice('');
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, typeof value === 'string' ? (value.trim() || null) : value]));
    if (!payload.legal_name) {
      setError('Enter the supplier legal or registered name.');
      setSaving(false);
      return;
    }
    const result = editingId
      ? await supabase.from('suppliers').update(payload).eq('id', editingId)
      : await supabase.from('suppliers').insert(payload);
    setSaving(false);
    if (result.error) {
      setError('We could not save this supplier. Check the required fields and database permissions.');
      return;
    }
    setShowForm(false);
    setNotice(editingId ? 'Supplier details updated.' : 'Supplier added to the register.');
    await loadSuppliers();
  }

  async function toggleActive(supplier: Supplier) {
    if (!supabase) return;
    setError('');
    const { error: updateError } = await supabase.from('suppliers').update({ is_active: !supplier.is_active }).eq('id', supplier.id);
    if (updateError) setError('We could not update this supplier. Check your permissions.');
    else {
      setNotice(supplier.is_active ? 'Supplier deactivated. Its history has been retained.' : 'Supplier reactivated.');
      await loadSuppliers();
    }
  }

  const statusLabel = (status: Supplier['verification_status']) => ({
    unverified: 'Unverified', pending: 'Pending review', verified: 'Verified', rejected: 'Rejected',
  }[status]);

  return (
    <section className="supplier-module">
      <div className="supplier-heading">
        <div><p className="staff-eyebrow">PROCUREMENT OPERATIONS</p><h2>Supplier register</h2><p>Keep supplier contacts, verification and trading terms in one place.</p></div>
        <button className="supplier-add" onClick={startNew}><Plus size={16} /> Add supplier</button>
      </div>
      <div className="supplier-stats">
        <div><strong>{suppliers.length}</strong><span>Total suppliers</span></div>
        <div><strong>{suppliers.filter(s => s.is_active).length}</strong><span>Active</span></div>
        <div><strong>{suppliers.filter(s => s.verification_status === 'verified').length}</strong><span>Verified</span></div>
      </div>
      {notice && <div className="supplier-notice"><Check size={15} />{notice}</div>}
      {error && <div className="supplier-alert" role="alert">{error}</div>}
      {showForm && <form className="supplier-form" onSubmit={saveSupplier}>
        <div className="supplier-form-heading"><div><h3>{editingId ? 'Edit supplier' : 'New supplier'}</h3><p>Only enter information confirmed by the supplier.</p></div><button type="button" className="supplier-icon-button" onClick={() => setShowForm(false)} aria-label="Close form"><X size={18} /></button></div>
        <div className="supplier-fields">
          <label>Legal / registered name *<input required value={form.legal_name ?? ''} onChange={e => setForm({ ...form, legal_name: e.target.value })} /></label>
          <label>Trading name<input value={form.trading_name ?? ''} onChange={e => setForm({ ...form, trading_name: e.target.value })} /></label>
          <label>Supplier code<input value={form.supplier_code ?? ''} onChange={e => setForm({ ...form, supplier_code: e.target.value })} placeholder="Optional internal reference" /></label>
          <label>Contact person<input value={form.contact_person ?? ''} onChange={e => setForm({ ...form, contact_person: e.target.value })} /></label>
          <label>Email<input type="email" value={form.email ?? ''} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
          <label>Phone<input value={form.phone ?? ''} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
          <label>WhatsApp<input value={form.whatsapp_number ?? ''} onChange={e => setForm({ ...form, whatsapp_number: e.target.value })} /></label>
          <label>Website<input type="url" value={form.website_url ?? ''} onChange={e => setForm({ ...form, website_url: e.target.value })} placeholder="https://" /></label>
          <label>Country<input value={form.country ?? ''} onChange={e => setForm({ ...form, country: e.target.value })} /></label>
          <label>City<input value={form.city ?? ''} onChange={e => setForm({ ...form, city: e.target.value })} /></label>
          <label>Tax number<input value={form.tax_number ?? ''} onChange={e => setForm({ ...form, tax_number: e.target.value })} /></label>
          <label>Registration number<input value={form.registration_number ?? ''} onChange={e => setForm({ ...form, registration_number: e.target.value })} /></label>
          <label>Payment terms<input value={form.payment_terms ?? ''} onChange={e => setForm({ ...form, payment_terms: e.target.value })} placeholder="e.g. 30 days, advance" /></label>
          <label>Delivery terms<input value={form.delivery_terms ?? ''} onChange={e => setForm({ ...form, delivery_terms: e.target.value })} /></label>
          <label>Verification status<select value={form.verification_status} onChange={e => setForm({ ...form, verification_status: e.target.value as SupplierForm['verification_status']})}><option value="unverified">Unverified</option><option value="pending">Pending review</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></label>
          <label className="supplier-field-wide">Physical address<input value={form.physical_address ?? ''} onChange={e => setForm({ ...form, physical_address: e.target.value })} /></label>
          <label className="supplier-field-wide">Internal notes<textarea rows={3} value={form.notes ?? ''} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
        </div>
        <div className="supplier-form-actions"><button type="button" className="supplier-cancel" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="supplier-save" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save supplier'}</button></div>
      </form>}
      <div className="supplier-toolbar">
        <label className="supplier-search"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search suppliers, contacts or city" /></label>
        <div className="supplier-filter">
          <span className="supplier-filter-label">Filter</span>
          <div className="supplier-filter-control">
            <button type="button" className="supplier-filter-trigger" aria-haspopup="true" aria-expanded={filterMenuOpen} onClick={() => setFilterMenuOpen(open => !open)}>
              {({ all: 'All suppliers', active: 'Active', inactive: 'Inactive', verified: 'Verified', pending: 'Pending review', unverified: 'Unverified', rejected: 'Rejected' } as Record<string, string>)[filter]}
              <span aria-hidden="true">▾</span>
            </button>
            {filterMenuOpen && <div className="supplier-filter-menu" role="group" aria-label="Filter suppliers">
              {([{ value: 'all', label: 'All suppliers' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'verified', label: 'Verified' }, { value: 'pending', label: 'Pending review' }, { value: 'unverified', label: 'Unverified' }, { value: 'rejected', label: 'Rejected' }] as const).map(option => (
                <button key={option.value} type="button" className={filter === option.value ? 'selected' : ''} aria-pressed={filter === option.value} onClick={() => { setFilter(option.value); setFilterMenuOpen(false); }}>
                  {option.label}
                </button>
              ))}
            </div>}
          </div>
        </div>
      </div>
      {loading ? <div className="supplier-empty"><span className="staff-spinner" />Loading supplier register…</div> :
        visibleSuppliers.length === 0 ? <div className="supplier-empty"><Building2 size={25} /><strong>No suppliers found</strong><span>{suppliers.length === 0 ? 'No supplier records have been added yet.' : 'Try changing your search or filter.'}</span></div> :
        <div className="supplier-table-wrap"><table className="supplier-table"><thead><tr><th>Supplier</th><th>Contact</th><th>Location</th><th>Verification</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {visibleSuppliers.map(supplier => <tr key={supplier.id}>
            <td><strong>{supplier.trading_name || supplier.legal_name}</strong><small>{supplier.supplier_code || supplier.legal_name}</small></td>
            <td>{supplier.contact_person || '—'}<small>{supplier.email || supplier.phone || 'No contact details'}</small></td>
            <td>{[supplier.city, supplier.country].filter(Boolean).join(', ') || '—'}</td>
            <td><span className={'supplier-status supplier-' + supplier.verification_status}>{statusLabel(supplier.verification_status)}</span></td>
            <td><span className={supplier.is_active ? 'supplier-active' : 'supplier-inactive'}>{supplier.is_active ? 'Active' : 'Inactive'}</span></td>
            <td><div className="supplier-actions"><button onClick={() => startEdit(supplier)} aria-label={'Edit ' + supplier.legal_name}><Edit3 size={15} /></button><button onClick={() => void toggleActive(supplier)}>{supplier.is_active ? 'Deactivate' : 'Reactivate'}</button></div></td>
          </tr>)}
        </tbody></table></div>}
      <p className="supplier-footnote"><ShieldCheck size={13} /> Supplier records are private to authorised Crestline staff. Deactivation retains historical records.</p>
    </section>
  );
}
