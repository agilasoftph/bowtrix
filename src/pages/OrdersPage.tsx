import { useState, useEffect } from 'react';
import { ShoppingCart, Package, Clock, CheckCircle, XCircle, ChevronDown, ChevronUp, Trash2, Minus, Plus, ArrowRight, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';

interface Order {
  id: string;
  user_id: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  total_amount: number;
  notes: string;
  created_at: string;
  items?: OrderItem[];
}

interface OrderItem {
  id: string;
  order_id: string;
  item_type: 'product' | 'package';
  product_id: string | null;
  package_id: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
  product?: { name: string; image_url: string; store: { name: string } };
  package?: { name: string; venue_type: string; venue_id: string };
}

const STATUS_CONFIG = {
  pending:   { label: 'Pending',   icon: Clock,         bg: 'bg-amber-500/10',   text: 'text-amber-600 dark:text-amber-400' },
  confirmed: { label: 'Confirmed', icon: CheckCircle,   bg: 'bg-orange-500/10',    text: 'text-orange-600 dark:text-orange-400' },
  completed: { label: 'Completed', icon: CheckCircle,   bg: 'bg-emerald-500/10', text: 'text-emerald-600 dark:text-emerald-400' },
  cancelled: { label: 'Cancelled', icon: XCircle,       bg: 'bg-red-500/10',     text: 'text-red-600 dark:text-red-400' },
};

function CartPanel({ onOrderPlaced }: { onOrderPlaced: () => void }) {
  const { profile } = useAuth();
  const { items, removeItem, updateQuantity, clearCart, total, count } = useCart();
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  async function placeOrder() {
    if (!profile || items.length === 0) return;
    setSubmitting(true);
    setError('');

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .insert({ user_id: profile.id, total_amount: total, notes, status: 'pending' })
      .select()
      .maybeSingle();

    if (orderErr || !order) {
      setError(orderErr?.message ?? 'Failed to create order.');
      setSubmitting(false);
      return;
    }

    const orderItems = items.map(item => ({
      order_id: order.id,
      item_type: item.type,
      product_id: item.type === 'product' ? item.id : null,
      package_id: item.type === 'package' ? item.id : null,
      quantity: item.quantity,
      unit_price: item.price,
    }));

    const { error: itemsErr } = await supabase.from('order_items').insert(orderItems);
    if (itemsErr) {
      setError(itemsErr.message);
      setSubmitting(false);
      return;
    }

    clearCart();
    setNotes('');
    setSuccess(true);
    setSubmitting(false);
    onOrderPlaced();
    setTimeout(() => setSuccess(false), 4000);
  }

  if (items.length === 0) {
    return (
      <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-8 text-center">
        <ShoppingCart className="w-10 h-10 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
        <h3 className="text-gray-900 dark:text-white font-semibold mb-1">Your cart is empty</h3>
        <p className="text-gray-500 dark:text-stone-400 text-sm">Browse stores, ranges, and clubs to add products and packages.</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 dark:border-stone-800 flex items-center justify-between">
        <h2 className="text-gray-900 dark:text-white font-semibold flex items-center gap-2">
          <ShoppingCart className="w-5 h-5 text-orange-500" />
          Cart
          <span className="text-gray-400 dark:text-stone-500 text-sm font-normal">({count} item{count !== 1 ? 's' : ''})</span>
        </h2>
        <button onClick={clearCart} className="text-gray-400 dark:text-stone-500 hover:text-red-500 dark:hover:text-red-400 text-xs flex items-center gap-1 transition-colors">
          <Trash2 className="w-3.5 h-3.5" />Clear all
        </button>
      </div>

      <div className="divide-y divide-gray-50 dark:divide-stone-800">
        {items.map(item => (
          <div key={item.id} className="px-5 py-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gray-100 dark:bg-stone-800 flex items-center justify-center overflow-hidden flex-shrink-0">
              {item.imageUrl ? (
                <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
              ) : (
                <Package className="w-5 h-5 text-gray-400 dark:text-stone-500" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-gray-900 dark:text-white text-sm font-medium truncate">{item.name}</h4>
              <p className="text-gray-500 dark:text-stone-400 text-xs truncate">{item.vendorName}</p>
              <p className="text-gray-400 dark:text-stone-500 text-xs mt-0.5 capitalize">{item.type}</p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <div className="flex items-center gap-1 bg-gray-100 dark:bg-stone-800 rounded-lg">
                <button onClick={() => updateQuantity(item.id, item.quantity - 1)} className="p-1.5 text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white transition-colors">
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-gray-900 dark:text-white text-sm font-medium w-6 text-center">{item.quantity}</span>
                <button onClick={() => updateQuantity(item.id, item.quantity + 1)} className="p-1.5 text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white transition-colors">
                  <Plus className="w-3 h-3" />
                </button>
              </div>
              <div className="text-right min-w-[72px]">
                <p className="text-gray-900 dark:text-white text-sm font-semibold">₱{(item.price * item.quantity).toLocaleString()}</p>
                {item.quantity > 1 && <p className="text-gray-400 dark:text-stone-500 text-xs">₱{item.price.toLocaleString()} each</p>}
              </div>
              <button onClick={() => removeItem(item.id)} className="text-gray-400 dark:text-stone-500 hover:text-red-500 dark:hover:text-red-400 transition-colors p-1">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="px-5 py-4 border-t border-gray-100 dark:border-stone-800 space-y-4">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Order Notes (optional)</label>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Any special instructions..."
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors resize-none placeholder:text-gray-400 dark:placeholder:text-stone-500" />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-gray-500 dark:text-stone-400 text-sm">Total</p>
            <p className="text-gray-900 dark:text-white text-2xl font-bold">₱{total.toLocaleString()}</p>
          </div>
          <button
            onClick={placeOrder}
            disabled={submitting}
            className="flex items-center gap-2 bg-orange-500 hover:bg-orange-400 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold px-6 py-3 rounded-xl text-sm transition-colors"
          >
            {submitting ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <><ArrowRight className="w-4 h-4" />Place Order</>
            )}
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-sm bg-red-500/10 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
          </div>
        )}
        {success && (
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm bg-emerald-500/10 rounded-xl px-4 py-3">
            <CheckCircle className="w-4 h-4 flex-shrink-0" />Order placed successfully!
          </div>
        )}
      </div>
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const status = STATUS_CONFIG[order.status];
  const StatusIcon = status.icon;

  async function loadItems() {
    if (items.length > 0) return;
    setLoadingItems(true);
    const { data } = await supabase
      .from('order_items')
      .select('*, product:store_products(name, image_url, store:stores(name)), package:venue_packages(name, venue_type, venue_id)')
      .eq('order_id', order.id);
    setItems((data as OrderItem[]) ?? []);
    setLoadingItems(false);
  }

  function toggle() {
    if (!expanded) loadItems();
    setExpanded(v => !v);
  }

  return (
    <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden">
      <button onClick={toggle} className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-gray-50 dark:hover:bg-stone-800/50 transition-colors">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full flex-shrink-0 ${status.bg} ${status.text}`}>
            <StatusIcon className="w-3 h-3" />{status.label}
          </span>
          <div className="text-left min-w-0">
            <p className="text-gray-900 dark:text-white text-sm font-medium truncate">Order #{order.id.slice(0, 8).toUpperCase()}</p>
            <p className="text-gray-400 dark:text-stone-500 text-xs">
              {new Date(order.created_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <span className="text-gray-900 dark:text-white font-semibold">₱{order.total_amount.toLocaleString()}</span>
          {expanded ? <ChevronUp className="w-4 h-4 text-gray-400 dark:text-stone-500" /> : <ChevronDown className="w-4 h-4 text-gray-400 dark:text-stone-500" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-gray-100 dark:border-stone-800">
          {loadingItems ? (
            <div className="flex justify-center py-4"><div className="w-5 h-5 border-2 border-stone-700 border-t-orange-500 rounded-full animate-spin" /></div>
          ) : (
            <div className="divide-y divide-gray-50 dark:divide-stone-800">
              {items.map(item => (
                <div key={item.id} className="px-5 py-3 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-gray-100 dark:bg-stone-800 flex items-center justify-center flex-shrink-0">
                    {item.product?.image_url ? (
                      <img src={item.product.image_url} alt="" className="w-full h-full object-cover rounded-lg" />
                    ) : (
                      <Package className="w-4 h-4 text-gray-400 dark:text-stone-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-gray-900 dark:text-white text-sm font-medium truncate">
                      {item.product?.name ?? item.package?.name ?? 'Item'}
                    </p>
                    <p className="text-gray-400 dark:text-stone-500 text-xs capitalize">{item.item_type}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-gray-900 dark:text-white text-sm font-medium">₱{item.subtotal.toLocaleString()}</p>
                    <p className="text-gray-400 dark:text-stone-500 text-xs">×{item.quantity}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          {order.notes && (
            <div className="px-5 py-3 bg-gray-50 dark:bg-stone-800/50 border-t border-gray-100 dark:border-stone-800">
              <p className="text-gray-500 dark:text-stone-400 text-xs"><span className="font-medium">Notes: </span>{order.notes}</p>
            </div>
          )}
          <div className="px-5 py-3 border-t border-gray-100 dark:border-stone-800 flex justify-between">
            <span className="text-gray-500 dark:text-stone-400 text-sm">{items.length} item{items.length !== 1 ? 's' : ''}</span>
            <span className="text-gray-900 dark:text-white font-semibold text-sm">Total: ₱{order.total_amount.toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrdersPage() {
  const { profile } = useAuth();
  const { count: cartCount } = useCart();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'cart' | 'orders'>('cart');

  async function fetchOrders() {
    if (!profile) return;
    setLoading(true);
    const { data } = await supabase
      .from('orders')
      .select('*')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false });
    setOrders((data as Order[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    fetchOrders();
  }, [profile]);

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Orders</h1>
        <p className="text-gray-500 dark:text-stone-400 text-sm">Manage your cart and view order history</p>
      </div>

      <div className="flex bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl overflow-hidden mb-6 w-fit">
        <button onClick={() => setActiveTab('cart')} className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium transition-colors ${activeTab === 'cart' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}>
          <ShoppingCart className="w-4 h-4" />Cart
          {cartCount > 0 && <span className="bg-white/20 text-xs px-1.5 py-0.5 rounded-full leading-none">{cartCount}</span>}
        </button>
        <button onClick={() => setActiveTab('orders')} className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium transition-colors ${activeTab === 'orders' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}>
          <Package className="w-4 h-4" />My Orders
          {orders.length > 0 && <span className={`text-xs px-1.5 py-0.5 rounded-full leading-none ${activeTab === 'orders' ? 'bg-white/20' : 'bg-gray-200 dark:bg-stone-700 text-gray-600 dark:text-stone-300'}`}>{orders.length}</span>}
        </button>
      </div>

      {activeTab === 'cart' && <CartPanel onOrderPlaced={() => { fetchOrders(); setActiveTab('orders'); }} />}

      {activeTab === 'orders' && (
        loading ? <LoadingSpinner /> : orders.length === 0 ? (
          <EmptyState icon={Package} title="No orders yet" description="Add products or packages to your cart to place your first order." />
        ) : (
          <div className="flex flex-col gap-3">
            {orders.map(order => <OrderCard key={order.id} order={order} />)}
          </div>
        )
      )}
    </div>
  );
}
