import { useState, useEffect } from 'react';
import { ShoppingBag, MapPin, Phone, Globe, Plus, Mail, CreditCard as Edit3, ChevronDown, ChevronUp, List, Map, Package, Tag, Trash2, ShoppingCart, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import FormModal from '../components/ui/FormModal';
import SearchInput from '../components/ui/SearchInput';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import VerifiedBadge from '../components/ui/VerifiedBadge';
import MapEmbed from '../components/ui/MapEmbed';
import MultiPinMap from '../components/ui/MultiPinMap';
import TagInput from '../components/ui/TagInput';
import type { Store } from '../lib/database.types';

interface StoreFormData {
  name: string; description: string; address: string; city: string;
  state: string; country: string; latitude: string; longitude: string;
  phone: string; email: string; website: string; image_url: string;
}

interface StoreProduct {
  id: string;
  store_id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  image_url: string;
  stock_quantity: number;
  is_available: boolean;
}

interface ProductFormData {
  name: string;
  description: string;
  price: string;
  category: string;
  image_url: string;
  stock_quantity: string;
  is_available: boolean;
}

const EMPTY: StoreFormData = {
  name: '', description: '', address: '', city: '', state: '', country: 'PH',
  latitude: '', longitude: '', phone: '', email: '', website: '', image_url: '',
};

const EMPTY_PRODUCT: ProductFormData = {
  name: '', description: '', price: '', category: '', image_url: '', stock_quantity: '0', is_available: true,
};

const PRODUCT_CATEGORIES = ['Bows', 'Arrows', 'Accessories', 'Targets', 'Apparel', 'Safety', 'Maintenance', 'Other'];

function StoreFormModal({ initial, initialSpecialties, onClose, onSaved }: { initial?: Store; initialSpecialties?: string[]; onClose: () => void; onSaved: () => void }) {
  const { profile } = useAuth();
  const [form, setForm] = useState<StoreFormData>(
    initial
      ? { ...initial, latitude: initial.latitude?.toString() ?? '', longitude: initial.longitude?.toString() ?? '' }
      : EMPTY
  );
  const [specialties, setSpecialties] = useState<string[]>(initialSpecialties ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof StoreFormData, v: string) => setForm(f => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setLoading(true);
    setError('');
    const payload = {
      ...form,
      latitude: form.latitude ? Number(form.latitude) : null,
      longitude: form.longitude ? Number(form.longitude) : null,
      specialties,
    };
    const { error: err } = initial
      ? await supabase.from('stores').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', initial.id)
      : await supabase.from('stores').insert({ ...payload, created_by: profile.id });
    if (err) { setError(err.message); setLoading(false); return; }
    onSaved();
    onClose();
  }

  return (
    <FormModal
      title={initial ? 'Edit Store' : 'Add a Store'}
      subtitle={initial ? 'Update store details' : 'Help archers find great equipment shops'}
      onClose={onClose}
      onSubmit={handleSubmit}
      loading={loading}
      error={error}
      submitLabel={initial ? 'Save Changes' : 'Add Store'}
    >
      {([
        { k: 'name', label: 'Store Name', required: true },
        { k: 'address', label: 'Address', required: true },
        { k: 'city', label: 'City', required: true },
        { k: 'state', label: 'Province / State' },
        { k: 'phone', label: 'Phone' },
        { k: 'email', label: 'Email' },
        { k: 'website', label: 'Website URL' },
        { k: 'image_url', label: 'Image URL' },
      ] as { k: keyof StoreFormData; label: string; required?: boolean }[]).map(({ k, label, required }) => (
        <div key={k}>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">{label}{required && <span className="text-orange-500 ml-1">*</span>}</label>
          <input type="text" value={form[k]} onChange={e => set(k, e.target.value)} required={required}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
      ))}
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Description</label>
        <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={3}
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors resize-none" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Latitude</label>
          <input type="number" step="any" value={form.latitude} onChange={e => set('latitude', e.target.value)} placeholder="e.g. 14.5995"
            className="w-full bg-stone-800 border border-stone-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors placeholder:text-gray-400 dark:placeholder:text-stone-500" />
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Longitude</label>
          <input type="number" step="any" value={form.longitude} onChange={e => set('longitude', e.target.value)} placeholder="e.g. 120.9842"
            className="w-full bg-stone-800 border border-stone-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors placeholder:text-gray-400 dark:placeholder:text-stone-500" />
        </div>
      </div>
      <TagInput tags={specialties} onChange={setSpecialties} label="Specialties" placeholder="e.g. Compound bows, Fletching" />
    </FormModal>
  );
}

function ProductFormModal({ storeId, initial, onClose, onSaved }: { storeId: string; initial?: StoreProduct; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<ProductFormData>(
    initial
      ? { ...initial, price: initial.price.toString(), stock_quantity: initial.stock_quantity.toString() }
      : EMPTY_PRODUCT
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof ProductFormData, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name || !form.price) { setError('Name and price are required.'); return; }
    setLoading(true);
    setError('');
    const payload = {
      store_id: storeId,
      name: form.name,
      description: form.description,
      price: Number(form.price),
      category: form.category,
      image_url: form.image_url,
      stock_quantity: Number(form.stock_quantity) || 0,
      is_available: form.is_available,
    };
    const { error: err } = initial
      ? await supabase.from('store_products').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', initial.id)
      : await supabase.from('store_products').insert(payload);
    if (err) { setError(err.message); setLoading(false); return; }
    onSaved();
    onClose();
  }

  return (
    <FormModal
      title={initial ? 'Edit Product' : 'Add Product'}
      subtitle={initial ? 'Update product details' : 'List a product for members to order'}
      onClose={onClose}
      onSubmit={handleSubmit}
      loading={loading}
      error={error}
      submitLabel={initial ? 'Save Changes' : 'Add Product'}
    >
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Product Name <span className="text-orange-500">*</span></label>
        <input type="text" value={form.name} onChange={e => set('name', e.target.value)} required
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
      </div>
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Description</label>
        <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2}
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors resize-none" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Price (PHP) <span className="text-orange-500">*</span></label>
          <input type="number" min="0" step="0.01" value={form.price} onChange={e => set('price', e.target.value)} required
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Stock Qty</label>
          <input type="number" min="0" value={form.stock_quantity} onChange={e => set('stock_quantity', e.target.value)}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
      </div>
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Category</label>
        <select value={form.category} onChange={e => set('category', e.target.value)}
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors">
          <option value="">Select category</option>
          {PRODUCT_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Image URL</label>
        <input type="text" value={form.image_url} onChange={e => set('image_url', e.target.value)} placeholder="https://..."
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
      </div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={form.is_available} onChange={e => set('is_available', e.target.checked)} className="w-4 h-4 accent-orange-500" />
        <span className="text-gray-700 dark:text-stone-300 text-sm">Available for ordering</span>
      </label>
    </FormModal>
  );
}

function ProductCard({ product, canManage, vendorName, onEdit, onDelete }: {
  product: StoreProduct;
  canManage: boolean;
  vendorName: string;
  onEdit: (p: StoreProduct) => void;
  onDelete: (p: StoreProduct) => void;
}) {
  const { addItem, items } = useCart();
  const inCart = items.some(i => i.id === product.id);

  return (
    <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl overflow-hidden flex flex-col group hover:border-gray-300 dark:hover:border-stone-700 transition-colors">
      <div className="h-32 bg-gray-100 dark:bg-stone-800 relative overflow-hidden">
        {product.image_url ? (
          <img src={product.image_url} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full flex items-center justify-center"><Package className="w-8 h-8 text-gray-300 dark:text-stone-600" /></div>
        )}
        {!product.is_available && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <span className="text-white text-xs font-medium bg-stone-800/80 px-2 py-1 rounded-lg">Unavailable</span>
          </div>
        )}
        {canManage && (
          <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={() => onEdit(product)} className="bg-stone-950/80 backdrop-blur-sm text-orange-400 p-1.5 rounded-lg hover:bg-stone-950 transition-colors">
              <Edit3 className="w-3 h-3" />
            </button>
            <button onClick={() => onDelete(product)} className="bg-stone-950/80 backdrop-blur-sm text-red-400 p-1.5 rounded-lg hover:bg-stone-950 transition-colors">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
        {product.category && (
          <div className="absolute bottom-2 left-2">
            <span className="bg-stone-950/80 backdrop-blur-sm text-stone-300 text-xs px-2 py-0.5 rounded-lg flex items-center gap-1">
              <Tag className="w-2.5 h-2.5" />{product.category}
            </span>
          </div>
        )}
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <h4 className="text-gray-900 dark:text-white text-sm font-semibold leading-tight mb-1">{product.name}</h4>
        {product.description && <p className="text-gray-500 dark:text-stone-400 text-xs line-clamp-2 mb-2 flex-1">{product.description}</p>}
        <div className="flex items-center justify-between mt-auto">
          <div>
            <span className="text-gray-900 dark:text-white font-bold text-base">₱{product.price.toLocaleString()}</span>
            {product.stock_quantity > 0 && (
              <span className="text-gray-400 dark:text-stone-500 text-xs ml-1.5">{product.stock_quantity} left</span>
            )}
          </div>
          {!canManage && product.is_available && (
            <button
              onClick={() => addItem({ id: product.id, type: 'product', name: product.name, price: product.price, vendorName, imageUrl: product.image_url })}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                inCart
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-orange-500 hover:bg-orange-400 text-white'
              }`}
            >
              {inCart ? <><Check className="w-3 h-3" />Added</> : <><ShoppingCart className="w-3 h-3" />Add</>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function StoreProducts({ store, canManage }: { store: Store; canManage: boolean }) {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<StoreProduct | null>(null);

  async function fetchProducts() {
    setLoading(true);
    const { data } = await supabase
      .from('store_products')
      .select('*')
      .eq('store_id', store.id)
      .order('created_at', { ascending: false });
    setProducts((data as StoreProduct[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { fetchProducts(); }, [store.id]);

  async function deleteProduct(product: StoreProduct) {
    if (!confirm(`Remove "${product.name}"?`)) return;
    await supabase.from('store_products').delete().eq('id', product.id);
    fetchProducts();
  }

  const visible = canManage ? products : products.filter(p => p.is_available);

  return (
    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-stone-800">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-gray-700 dark:text-stone-300 text-sm font-semibold flex items-center gap-1.5">
          <Package className="w-4 h-4" />Products
          {visible.length > 0 && <span className="text-gray-400 dark:text-stone-500 font-normal">({visible.length})</span>}
        </h4>
        {canManage && (
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-1 text-orange-500 hover:text-orange-400 text-xs font-medium transition-colors">
            <Plus className="w-3.5 h-3.5" />Add Product
          </button>
        )}
      </div>
      {loading ? (
        <div className="flex justify-center py-3"><div className="w-5 h-5 border-2 border-stone-700 border-t-orange-500 rounded-full animate-spin" /></div>
      ) : visible.length === 0 ? (
        <p className="text-gray-400 dark:text-stone-500 text-xs text-center py-3">
          {canManage ? 'No products yet. Add your first product.' : 'No products available.'}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {visible.map(p => (
            <ProductCard key={p.id} product={p} canManage={canManage} vendorName={store.name} onEdit={setEditing} onDelete={deleteProduct} />
          ))}
        </div>
      )}
      {showAdd && <ProductFormModal storeId={store.id} onClose={() => setShowAdd(false)} onSaved={fetchProducts} />}
      {editing && <ProductFormModal storeId={store.id} initial={editing} onClose={() => setEditing(null)} onSaved={fetchProducts} />}
    </div>
  );
}

function StoreCard({ store, canEdit, canManageProducts, onEdit }: { store: Store; canEdit: boolean; canManageProducts: boolean; onEdit: (s: Store) => void }) {
  const [showMap, setShowMap] = useState(false);
  const [showProducts, setShowProducts] = useState(false);
  const hasCoords = store.latitude != null && store.longitude != null;

  return (
    <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden hover:border-gray-300 dark:hover:border-stone-700 transition-colors group">
      <div className="h-36 bg-gray-100 dark:bg-stone-800 overflow-hidden relative">
        {store.image_url ? (
          <img src={store.image_url} alt={store.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full flex items-center justify-center"><ShoppingBag className="w-10 h-10 text-gray-300 dark:text-stone-600" /></div>
        )}
        {canEdit && (
          <button onClick={() => onEdit(store)} className="absolute top-3 left-3 bg-stone-950/80 backdrop-blur-sm text-orange-400 p-1.5 rounded-lg hover:bg-stone-950 transition-colors opacity-0 group-hover:opacity-100">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between mb-1">
          <h3 className="text-gray-900 dark:text-white font-semibold">{store.name}</h3>
          {store.verified && <VerifiedBadge />}
        </div>
        <div className="flex items-center gap-1 text-gray-500 dark:text-stone-500 text-xs mb-2">
          <MapPin className="w-3.5 h-3.5" />
          <span>{store.address}, {store.city}{store.state ? `, ${store.state}` : ''}</span>
        </div>
        {store.specialties.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {store.specialties.map(s => <span key={s} className="bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-400 text-xs px-2 py-1 rounded-lg">{s}</span>)}
          </div>
        )}
        {store.description && <p className="text-gray-500 dark:text-stone-400 text-sm line-clamp-2 mb-3">{store.description}</p>}
        <div className="flex items-center gap-3 flex-wrap pt-3 border-t border-gray-100 dark:border-stone-800">
          {store.phone && (
            <a href={`tel:${store.phone}`} className="flex items-center gap-1 text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-colors">
              <Phone className="w-3.5 h-3.5" />{store.phone}
            </a>
          )}
          {store.email && (
            <a href={`mailto:${store.email}`} className="flex items-center gap-1 text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-colors">
              <Mail className="w-3.5 h-3.5" />Email
            </a>
          )}
          {store.website && (
            <a href={store.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-stone-500 hover:text-orange-400 text-xs transition-colors ml-auto">
              <Globe className="w-3.5 h-3.5" />Website
            </a>
          )}
          {hasCoords && (
            <button onClick={() => setShowMap(m => !m)} className="flex items-center gap-1 text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-colors">
              <MapPin className="w-3.5 h-3.5" />Map
              {showMap ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
          <button onClick={() => setShowProducts(p => !p)} className="flex items-center gap-1 text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-colors ml-auto">
            <Package className="w-3.5 h-3.5" />Products
            {showProducts ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
        {showMap && store.latitude != null && store.longitude != null && (
          <div className="mt-3">
            <MapEmbed latitude={store.latitude} longitude={store.longitude} name={store.name} className="h-48" />
          </div>
        )}
        {showProducts && <StoreProducts store={store} canManage={canManageProducts} />}
      </div>
    </div>
  );
}

export default function StoresPage() {
  const { profile, canManageStores, isSystemAdmin } = useAuth();
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Store | null>(null);

  async function fetchStores() {
    setLoading(true);
    const { data } = await supabase.from('stores').select('*').order('created_at', { ascending: false });
    setStores((data as Store[]) || []);
    setLoading(false);
  }

  useEffect(() => { fetchStores(); }, []);

  const filtered = stores.filter(s => {
    const q = search.toLowerCase();
    return !q || s.name.toLowerCase().includes(q) || s.city.toLowerCase().includes(q) || s.specialties.some(sp => sp.toLowerCase().includes(q));
  });

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Archery Stores</h1>
          <p className="text-stone-400 text-sm">Find equipment shops and order products</p>
        </div>
        {canManageStores && (
          <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 bg-orange-500 hover:bg-orange-400 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors">
            <Plus className="w-4 h-4" />Add Store
          </button>
        )}
      </div>

      <div className="flex gap-3 mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search stores..." className="flex-1" />
        <div className="flex bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl overflow-hidden">
          <button onClick={() => setViewMode('list')} className={`px-3 py-2.5 transition-colors ${viewMode === 'list' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}><List className="w-4 h-4" /></button>
          <button onClick={() => setViewMode('map')} className={`px-3 py-2.5 transition-colors ${viewMode === 'map' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}><Map className="w-4 h-4" /></button>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : filtered.length === 0 ? (
        <EmptyState icon={ShoppingBag} title="No stores found" description="Add an archery store to help the community!" />
      ) : viewMode === 'map' ? (
        <MultiPinMap
          items={filtered.filter(s => s.latitude != null && s.longitude != null).map(s => ({ id: s.id, name: s.name, latitude: s.latitude!, longitude: s.longitude! }))}
          className="h-[60vh]"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map(store => (
            <StoreCard
              key={store.id}
              store={store}
              canEdit={store.created_by === profile?.id || isSystemAdmin}
              canManageProducts={store.created_by === profile?.id || isSystemAdmin}
              onEdit={setEditing}
            />
          ))}
        </div>
      )}

      {canManageStores && showCreate && <StoreFormModal onClose={() => setShowCreate(false)} onSaved={fetchStores} />}
      {editing && <StoreFormModal initial={editing} initialSpecialties={editing.specialties} onClose={() => setEditing(null)} onSaved={fetchStores} />}
    </div>
  );
}
