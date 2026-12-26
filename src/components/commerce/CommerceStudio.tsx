import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  CircleAlert,
  Download,
  FolderKanban,
  Package,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

interface CommerceStudioProps {
  api: SaasApiClient;
  tenantSlug: string;
}

type CommerceTab = 'overview' | 'products' | 'collections' | 'orders' | 'customers' | 'discounts' | 'payments';

export function CommerceStudio({ api, tenantSlug }: CommerceStudioProps) {
  const [tab, setTab] = useState<CommerceTab>('overview');
  const [analytics, setAnalytics] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [discounts, setDiscounts] = useState<any[]>([]);
  const [payCfg, setPayCfg] = useState<any>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [channelFilter, setChannelFilter] = useState<'all' | 'web' | 'pos' | 'delivery' | 'tv'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showProductForm, setShowProductForm] = useState(false);
  const [productForm, setProductForm] = useState({
    title: '',
    sku: '',
    barcode: '',
    category: 'Signature',
    priceIdr: 35000,
    compareAtIdr: '',
    costIdr: '',
    stockQty: 50,
    status: 'active',
    description: '',
    imageUrl: '',
    variantsText: '',
  });

  const [discountForm, setDiscountForm] = useState({
    code: '',
    title: '',
    discountType: 'percentage',
    value: 10,
    minOrderIdr: 0,
  });

  const [orderDetail, setOrderDetail] = useState<any>(null);
  const [customerForm, setCustomerForm] = useState({ name: '', email: '', phone: '', segment: 'regular' });
  const [collectionForm, setCollectionForm] = useState({ title: '', description: '' });

  const load = async (target: CommerceTab = tab) => {
    setLoading(true);
    setError(null);
    try {
      if (target === 'overview') setAnalytics(await api.commerceAnalytics());
      if (target === 'products') setProducts((await api.commerceProducts(search)).products || []);
      if (target === 'collections') setCollections((await api.commerceCollections()).collections || []);
      if (target === 'orders') setOrders((await api.commerceOrders()).orders || []);
      if (target === 'customers') setCustomers((await api.commerceCustomers(search)).customers || []);
      if (target === 'discounts') setDiscounts((await api.commerceDiscounts()).discounts || []);
      if (target === 'payments') setPayCfg((await api.commercePaymentConfig()).config);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load commerce data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(tab);
  }, [tab, tenantSlug]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const variants = productForm.variantsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((entry, idx) => {
          const [label, price] = entry.split(':').map((x) => x.trim());
          return {
            id: `var_${idx}_${Date.now()}`,
            label,
            priceIdr: price ? Number(price) : Number(productForm.priceIdr),
            stockQty: Number(productForm.stockQty),
          };
        });

      await api.createProduct({
        title: productForm.title,
        sku: productForm.sku,
        barcode: productForm.barcode,
        category: productForm.category,
        priceIdr: Number(productForm.priceIdr),
        compareAtIdr: productForm.compareAtIdr ? Number(productForm.compareAtIdr) : null,
        costIdr: productForm.costIdr ? Number(productForm.costIdr) : null,
        stockQty: Number(productForm.stockQty),
        status: productForm.status,
        description: productForm.description,
        media: productForm.imageUrl ? [productForm.imageUrl] : [],
        variants,
        channels: ['web', 'pos'],
      });
      setShowProductForm(false);
      setProductForm({ title: '', sku: '', barcode: '', category: 'Signature', priceIdr: 35000, compareAtIdr: '', costIdr: '', stockQty: 50, status: 'active', description: '', imageUrl: '', variantsText: '' });
      setNotice('Product saved to KOJI Commerce catalog.');
      await load('products');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create product.');
    }
  };

  const handleBulkStatus = async (status: string) => {
    if (selectedIds.length === 0) return;
    await api.bulkUpdateProducts(selectedIds, status);
    setSelectedIds([]);
    setNotice(`Updated ${selectedIds.length} products to ${status}.`);
    await load('products');
  };

  const handleUpdateOrder = async (orderId: string, patch: any) => {
    await api.updateOrder(orderId, patch);
    setNotice('Order updated and recorded in timeline.');
    await load('orders');
    if (orderDetail?.order?.id === orderId) {
      setOrderDetail(await api.commerceOrderDetail(orderId));
    }
  };

  const metrics = analytics?.metrics || {};

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 w-full max-w-full min-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="koji-saas-badge bg-zinc-900 text-white">NATIVE ENGINE</span>
            <span className="koji-saas-badge bg-zinc-100 text-zinc-600 border-zinc-200">Zero Shopify API Dependency</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 mt-1">
            KOJI Commerce Studio
          </h1>
          <p className="text-sm text-zinc-500">
            Manage products, variants, collections, orders, customers, discounts, checkout rules, and analytics natively.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              setError(null);
              try {
                const res = await api.syncMenuToCommerce();
                setNotice(`Menu & Collections synced to KOJI Commerce: ${res.synced} added, ${res.updated} updated (${res.total} total).`);
                setTab('products');
                await Promise.all([load('products'), api.commerceCollections().then((c) => setCollections(c.collections || [])).catch(() => undefined)]);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Menu sync failed.');
              }
            }}
            className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#596B42]" />
            Sync Menu → Commerce
          </button>
          <button type="button" onClick={() => void load(tab)} className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a href="/api/commerce/products/export.csv" className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
          <button type="button" onClick={() => { setTab('products'); setShowProductForm(true); }} className="koji-saas-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            Add Product
          </button>
        </div>
      </div>

      {error && <div className="koji-saas-card p-3 border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2"><CircleAlert className="w-4 h-4" />{error}</div>}
      {notice && <div className="koji-saas-card p-3 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center justify-between"><span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{notice}</span><button type="button" onClick={() => setNotice(null)}><X className="w-3.5 h-3.5" /></button></div>}

      <div className="koji-pill-tabs pb-1">
        {([
          ['overview', 'Analytics', BarChart3],
          ['products', 'Products', Package],
          ['collections', 'Collections', FolderKanban],
          ['orders', 'Orders', ShoppingCart],
          ['customers', 'Customers', Users],
          ['discounts', 'Discounts', Tag],
          ['payments', 'Checkout & Payments', Settings],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`koji-pill-tab ${tab === id ? 'is-active' : ''}`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* ANALYTICS */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Gross Sales', value: formatIdrCompact(metrics.grossSalesIdr || 0) },
              { label: 'Net Sales', value: formatIdrCompact(metrics.netSalesIdr || 0) },
              { label: 'Avg Order Value', value: formatIdrCompact(metrics.aovIdr || 0) },
              { label: 'Orders / Refunds', value: `${metrics.validOrders || 0} / ${formatIdrCompact(metrics.refundsIdr || 0)}` },
            ].map((k) => (
              <div key={k.label} className="koji-saas-card p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{k.label}</div>
                <div className="text-xl font-bold text-zinc-900 mt-1.5">{k.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="koji-saas-card p-4">
              <h3 className="text-sm font-semibold text-zinc-900 mb-3">Best-Selling Products</h3>
              {(analytics?.bestSellers || []).length === 0 ? (
                <p className="text-xs text-zinc-400 py-6 text-center">Orders will populate best-seller rankings automatically.</p>
              ) : (
                <div className="space-y-2">
                  {(analytics.bestSellers as any[]).map((b) => (
                    <div key={b.productId} className="flex items-center justify-between text-xs py-1.5 border-b border-zinc-100 last:border-0">
                      <span className="font-medium text-zinc-900">{b.title}</span>
                      <span className="text-zinc-600">{b.units} sold · <strong>{formatIdrCompact(b.revenueIdr)}</strong></span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="koji-saas-card p-4">
              <h3 className="text-sm font-semibold text-zinc-900 mb-3">Revenue by Channel</h3>
              {(analytics?.byChannel || []).length === 0 ? (
                <p className="text-xs text-zinc-400 py-6 text-center">No channel sales recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {(analytics.byChannel as any[]).map((c) => (
                    <div key={c.channel} className="flex items-center justify-between text-xs py-1.5 border-b border-zinc-100 last:border-0">
                      <span className="uppercase font-semibold text-zinc-700">{c.channel}</span>
                      <span>{c.orders} orders · <strong>{formatIdrCompact(c.revenue_idr)}</strong></span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-0 w-full sm:max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
              <input
                className="koji-saas-input pl-9"
                placeholder="Search title, SKU, or barcode..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void load('products')}
              />
            </div>
            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-zinc-500">{selectedIds.length} selected:</span>
                <button type="button" onClick={() => void handleBulkStatus('active')} className="koji-saas-btn-secondary px-2.5 py-1.5">Set Active</button>
                <button type="button" onClick={() => void handleBulkStatus('draft')} className="koji-saas-btn-secondary px-2.5 py-1.5">Set Draft</button>
                <button type="button" onClick={() => void handleBulkStatus('archived')} className="koji-saas-btn-secondary px-2.5 py-1.5">Archive</button>
              </div>
            )}
          </div>

          {/* Saleor-inspired Multi-Channel Filter Pills (Anti-Scroll Wrap) */}
          <div className="koji-pill-tabs">
            {([
              ['all', 'Semua Channel'],
              ['web', 'Web Store'],
              ['pos', 'POS Kasir'],
              ['delivery', 'Delivery'],
              ['tv', 'Smart TV'],
            ] as const).map(([ch, label]) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`koji-pill-tab text-[11px] py-1 px-3 ${channelFilter === ch ? 'is-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="koji-saas-card koji-table-wrap">
            <table className="koji-saas-table">
              <thead>
                <tr>
                  <th className="w-8"><input type="checkbox" checked={products.length > 0 && selectedIds.length === products.length} onChange={(e) => setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])} /></th>
                  <th>Product</th>
                  <th>Channels (Saleor)</th>
                  <th>Status</th>
                  <th>Stock Allocation</th>
                  <th>Price / Margin</th>
                  <th>Category</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.filter((p) => {
                  if (channelFilter === 'all') return true;
                  const chs: string[] = Array.isArray(p.channels) ? p.channels : ['web', 'pos'];
                  return chs.includes(channelFilter);
                }).length === 0 ? (
                  <tr><td colSpan={8} className="text-center py-8 text-zinc-400">No products match. Click “Sync Menu → Commerce” or “Add Product”.</td></tr>
                ) : products.filter((p) => {
                  if (channelFilter === 'all') return true;
                  const chs: string[] = Array.isArray(p.channels) ? p.channels : ['web', 'pos'];
                  return chs.includes(channelFilter);
                }).map((p) => {
                  const margin = p.cost_idr && p.price_idr > 0 ? Math.round(((p.price_idr - p.cost_idr) / p.price_idr) * 100) : null;
                  const activeChannels: string[] = Array.isArray(p.channels) ? p.channels : ['web', 'pos'];
                  const toggleChannel = async (ch: string) => {
                    const next = activeChannels.includes(ch)
                      ? activeChannels.filter((x) => x !== ch)
                      : [...activeChannels, ch];
                    try {
                      await api.updateProductChannels(p.id, next);
                      setNotice(`Channel "${ch.toUpperCase()}" diperbarui untuk ${p.title}.`);
                      await load('products');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Gagal update channel.');
                    }
                  };
                  const adjustStock = async (delta: number) => {
                    try {
                      await api.adjustProductStock(p.id, delta);
                      await load('products');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Gagal adjust stok.');
                    }
                  };
                  return (
                    <tr key={p.id}>
                      <td><input type="checkbox" checked={selectedIds.includes(p.id)} onChange={(e) => setSelectedIds(e.target.checked ? [...selectedIds, p.id] : selectedIds.filter((i) => i !== p.id))} /></td>
                      <td>
                        <div className="font-semibold text-zinc-900">{p.title}</div>
                        <div className="text-[11px] text-zinc-500">SKU: {p.sku || '—'} · {(p.variants || []).length} variants</div>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {(['web', 'pos', 'delivery', 'tv'] as const).map((ch) => {
                            const on = activeChannels.includes(ch);
                            return (
                              <button
                                key={ch}
                                type="button"
                                onClick={() => void toggleChannel(ch)}
                                className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase border transition cursor-pointer ${
                                  on
                                    ? 'bg-[#1A3A24] text-white border-[#1A3A24]'
                                    : 'bg-white text-zinc-400 border-zinc-200 hover:text-zinc-700'
                                }`}
                              >
                                {ch}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td>
                        <span className={`koji-saas-badge ${p.status === 'active' ? 'bg-emerald-50 text-emerald-700' : p.status === 'draft' ? 'bg-amber-50 text-amber-700' : 'bg-zinc-100 text-zinc-500'}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="text-xs">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => void adjustStock(-5)} className="w-5 h-5 rounded-full bg-zinc-100 hover:bg-zinc-200 font-bold text-[11px]">-</button>
                          <span className="font-semibold min-w-[2.5rem] text-center">{p.track_inventory ? `${p.stock_qty}` : '∞'}</span>
                          <button type="button" onClick={() => void adjustStock(5)} className="w-5 h-5 rounded-full bg-zinc-100 hover:bg-zinc-200 font-bold text-[11px]">+</button>
                        </div>
                      </td>
                      <td className="text-xs">
                        <div className="font-semibold text-zinc-900">{formatIdrCompact(p.price_idr)}</div>
                        {margin !== null && <div className="text-[11px] text-emerald-700">{margin}% margin</div>}
                      </td>
                      <td className="text-xs">{p.category}</td>
                      <td>
                        <button type="button" onClick={async () => { await api.deleteProduct(p.id); await load('products'); }} className="p-1.5 text-zinc-400 hover:text-red-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* COLLECTIONS */}
      {tab === 'collections' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createCollection(collectionForm);
              setCollectionForm({ title: '', description: '' });
              await load('collections');
            }}
            className="koji-saas-card p-4 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-zinc-900">New Collection</h3>
            <input required className="koji-saas-input text-xs" placeholder="Collection title (e.g., Signature Coffee)" value={collectionForm.title} onChange={(e) => setCollectionForm({ ...collectionForm, title: e.target.value })} />
            <textarea className="koji-saas-input text-xs" rows={2} placeholder="Short description" value={collectionForm.description} onChange={(e) => setCollectionForm({ ...collectionForm, description: e.target.value })} />
            <button type="submit" className="koji-saas-btn-primary w-full py-2 text-xs">Create Collection</button>
          </form>
          <div className="koji-saas-card p-4 lg:col-span-2 space-y-2">
            {collections.length === 0 ? <p className="text-xs text-zinc-400 text-center py-6">No collections yet.</p> : collections.map((c) => (
              <div key={c.id} className="p-3 rounded-lg border border-zinc-200 flex items-center justify-between text-xs">
                <div><strong>{c.title}</strong><div className="text-zinc-500">/{c.slug} · {c.description || 'No description'}</div></div>
                <span className="koji-saas-badge bg-emerald-50 text-emerald-700">{c.published ? 'published' : 'hidden'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ORDERS */}
      {tab === 'orders' && (
        <div className="koji-saas-card koji-table-wrap">
          <table className="koji-saas-table">
            <thead><tr><th>Order #</th><th>Customer</th><th>Channel</th><th>Total</th><th>Payment</th><th>Fulfillment</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {orders.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-8 text-zinc-400">No commerce orders yet.</td></tr>
              ) : orders.map((o) => (
                <tr key={o.id}>
                  <td className="font-mono text-xs font-semibold text-zinc-900">{o.order_number}</td>
                  <td><div className="font-medium text-zinc-900">{o.customer_name}</div><div className="text-[11px] text-zinc-500">{o.customer_phone}</div></td>
                  <td className="uppercase text-[11px]">{o.channel}</td>
                  <td className="font-semibold">{formatIdrCompact(o.total_idr)}</td>
                  <td><span className={`koji-saas-badge ${o.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700' : o.payment_status === 'refunded' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{o.payment_status}</span></td>
                  <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{o.fulfillment_status}</span></td>
                  <td><span className="koji-saas-badge bg-zinc-100 text-zinc-800">{o.status}</span></td>
                  <td><button type="button" onClick={async () => setOrderDetail(await api.commerceOrderDetail(o.id))} className="koji-saas-btn-secondary px-2.5 py-1 text-[11px]">Manage</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CUSTOMERS */}
      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createCustomer(customerForm);
              setCustomerForm({ name: '', email: '', phone: '', segment: 'regular' });
              await load('customers');
            }}
            className="koji-saas-card p-4 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-zinc-900">Add Customer</h3>
            <input required className="koji-saas-input text-xs" placeholder="Full name" value={customerForm.name} onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })} />
            <input type="email" className="koji-saas-input text-xs" placeholder="Email" value={customerForm.email} onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })} />
            <input className="koji-saas-input text-xs" placeholder="Phone / WhatsApp" value={customerForm.phone} onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })} />
            <select className="koji-saas-input text-xs" value={customerForm.segment} onChange={(e) => setCustomerForm({ ...customerForm, segment: e.target.value })}>
              <option value="new">New</option><option value="regular">Regular</option><option value="vip">VIP</option>
            </select>
            <button type="submit" className="koji-saas-btn-primary w-full py-2 text-xs">Save Customer</button>
          </form>
          <div className="koji-saas-card koji-table-wrap lg:col-span-2">
            <table className="koji-saas-table">
              <thead><tr><th>Customer</th><th>Contact</th><th>Segment</th><th>Orders</th><th>Total Spent</th></tr></thead>
              <tbody>
                {customers.length === 0 ? <tr><td colSpan={5} className="text-center py-8 text-zinc-400">No customers recorded yet.</td></tr> : customers.map((c) => (
                  <tr key={c.id}>
                    <td className="font-semibold text-zinc-900">{c.name}</td>
                    <td className="text-xs text-zinc-500">{c.email || '—'} · {c.phone || '—'}</td>
                    <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{c.segment}</span></td>
                    <td>{c.orders_count}</td>
                    <td className="font-semibold">{formatIdrCompact(c.total_spent_idr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DISCOUNTS */}
      {tab === 'discounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createDiscount(discountForm);
              setDiscountForm({ code: '', title: '', discountType: 'percentage', value: 10, minOrderIdr: 0 });
              await load('discounts');
            }}
            className="koji-saas-card p-4 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-zinc-900">Create Discount Code</h3>
            <input required className="koji-saas-input text-xs uppercase" placeholder="WELCOME10" value={discountForm.code} onChange={(e) => setDiscountForm({ ...discountForm, code: e.target.value.toUpperCase() })} />
            <input required className="koji-saas-input text-xs" placeholder="Campaign Title" value={discountForm.title} onChange={(e) => setDiscountForm({ ...discountForm, title: e.target.value })} />
            <select className="koji-saas-input text-xs" value={discountForm.discountType} onChange={(e) => setDiscountForm({ ...discountForm, discountType: e.target.value })}>
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed Amount (IDR)</option>
            </select>
            <input type="number" required min={1} className="koji-saas-input text-xs" placeholder="Value" value={discountForm.value} onChange={(e) => setDiscountForm({ ...discountForm, value: Number(e.target.value) })} />
            <input type="number" min={0} className="koji-saas-input text-xs" placeholder="Minimum Order (IDR)" value={discountForm.minOrderIdr} onChange={(e) => setDiscountForm({ ...discountForm, minOrderIdr: Number(e.target.value) })} />
            <button type="submit" className="koji-saas-btn-primary w-full py-2 text-xs">Create Discount</button>
          </form>
          <div className="koji-saas-card koji-table-wrap lg:col-span-2">
            <table className="koji-saas-table">
              <thead><tr><th>Code</th><th>Type / Value</th><th>Min Spend</th><th>Usage</th><th></th></tr></thead>
              <tbody>
                {discounts.length === 0 ? <tr><td colSpan={5} className="text-center py-8 text-zinc-400">No discounts created.</td></tr> : discounts.map((d) => (
                  <tr key={d.id}>
                    <td className="font-mono font-bold text-zinc-900">{d.code}<div className="font-sans font-normal text-[11px] text-zinc-500">{d.title}</div></td>
                    <td>{d.discount_type === 'percentage' ? `${d.value}%` : formatIdrCompact(d.value)}</td>
                    <td className="text-xs">{formatIdrCompact(d.min_order_idr)}</td>
                    <td className="text-xs">{d.used_count} / {d.usage_limit ?? '∞'}</td>
                    <td><button type="button" onClick={async () => { await api.deleteDiscount(d.id); await load('discounts'); }} className="text-zinc-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PAYMENT & SHIPPING */}
      {tab === 'payments' && payCfg && (
        <div className="koji-saas-card p-5 max-w-2xl space-y-4">
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <strong>Live Payment Gateway Status:</strong> {payCfg.liveGatewayConnected ? payCfg.provider : 'Not Configured (manual verification mode)'}. Online orders stay <code>awaiting_payment</code> until verified — payments are never faked.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-medium text-zinc-700 block mb-1">Flat Delivery Fee (IDR)</label>
              <input type="number" className="koji-saas-input" value={payCfg.delivery_flat_fee_idr} onChange={(e) => setPayCfg({ ...payCfg, delivery_flat_fee_idr: Number(e.target.value) })} />
            </div>
            <div>
              <label className="font-medium text-zinc-700 block mb-1">Free Delivery Threshold (IDR)</label>
              <input type="number" className="koji-saas-input" value={payCfg.free_delivery_min_idr} onChange={(e) => setPayCfg({ ...payCfg, free_delivery_min_idr: Number(e.target.value) })} />
            </div>
            <div className="sm:col-span-2">
              <label className="font-medium text-zinc-700 block mb-1">Manual Bank Transfer Instructions</label>
              <textarea className="koji-saas-input" rows={3} value={payCfg.bank_instructions || ''} onChange={(e) => setPayCfg({ ...payCfg, bank_instructions: e.target.value })} />
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await api.updatePaymentConfig({
                deliveryFlatFeeIdr: payCfg.delivery_flat_fee_idr,
                freeDeliveryMinIdr: payCfg.free_delivery_min_idr,
                bankInstructions: payCfg.bank_instructions,
                enabledMethods: payCfg.enabledMethods,
                pickupEnabled: payCfg.pickupEnabled,
                deliveryEnabled: payCfg.deliveryEnabled,
              });
              setNotice('Checkout & delivery rules saved.');
            }}
            className="koji-saas-btn-primary px-4 py-2 text-xs"
          >
            Save Checkout Rules
          </button>
        </div>
      )}

      {/* PRODUCT MODAL */}
      {showProductForm && (
        <div className="fixed inset-0 z-50 bg-zinc-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleCreateProduct} className="koji-saas-card w-full max-w-lg p-6 space-y-3 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-zinc-900">New Commerce Product</h2>
              <button type="button" onClick={() => setShowProductForm(false)}><X className="w-4 h-4 text-zinc-500" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="font-medium block mb-1">Title *</label>
                <input required className="koji-saas-input" value={productForm.title} onChange={(e) => setProductForm({ ...productForm, title: e.target.value })} placeholder="Iced Matcha Latte" />
              </div>
              <div><label className="font-medium block mb-1">SKU</label><input className="koji-saas-input" value={productForm.sku} onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })} placeholder="MAT-001" /></div>
              <div><label className="font-medium block mb-1">Barcode</label><input className="koji-saas-input" value={productForm.barcode} onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })} /></div>
              <div><label className="font-medium block mb-1">Category</label><input className="koji-saas-input" value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} /></div>
              <div>
                <label className="font-medium block mb-1">Status</label>
                <select className="koji-saas-input" value={productForm.status} onChange={(e) => setProductForm({ ...productForm, status: e.target.value })}>
                  <option value="active">Active (Published)</option><option value="draft">Draft</option><option value="archived">Archived</option>
                </select>
              </div>
              <div><label className="font-medium block mb-1">Price (IDR) *</label><input type="number" required className="koji-saas-input" value={productForm.priceIdr} onChange={(e) => setProductForm({ ...productForm, priceIdr: Number(e.target.value) })} /></div>
              <div><label className="font-medium block mb-1">Cost / COGS (IDR)</label><input type="number" className="koji-saas-input" value={productForm.costIdr} onChange={(e) => setProductForm({ ...productForm, costIdr: e.target.value })} /></div>
              <div><label className="font-medium block mb-1">Stock Qty</label><input type="number" className="koji-saas-input" value={productForm.stockQty} onChange={(e) => setProductForm({ ...productForm, stockQty: Number(e.target.value) })} /></div>
              <div><label className="font-medium block mb-1">Image URL</label><input className="koji-saas-input" value={productForm.imageUrl} onChange={(e) => setProductForm({ ...productForm, imageUrl: e.target.value })} placeholder="https://..." /></div>
              <div className="sm:col-span-2">
                <label className="font-medium block mb-1">Variants (optional: <code>Label:Price, Label:Price</code>)</label>
                <input className="koji-saas-input" value={productForm.variantsText} onChange={(e) => setProductForm({ ...productForm, variantsText: e.target.value })} placeholder="Regular:35000, Large:42000" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-medium block mb-1">Description</label>
                <textarea className="koji-saas-input" rows={2} value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowProductForm(false)} className="koji-saas-btn-secondary px-4 py-2">Cancel</button>
              <button type="submit" className="koji-saas-btn-primary px-4 py-2">Save Product</button>
            </div>
          </form>
        </div>
      )}

      {/* ORDER DETAIL DRAWER */}
      {orderDetail && (
        <div className="fixed inset-0 z-50 bg-zinc-900/40 backdrop-blur-[2px] flex justify-end">
          <div className="bg-white w-full max-w-lg h-full overflow-y-auto p-6 shadow-xl border-l border-zinc-200 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">{orderDetail.order.order_number}</h2>
                <p className="text-xs text-zinc-500">{orderDetail.order.customer_name} · {orderDetail.order.customer_phone}</p>
              </div>
              <button type="button" onClick={() => setOrderDetail(null)}><X className="w-5 h-5 text-zinc-500" /></button>
            </div>
            <div className="space-y-1.5 text-xs border-t border-b border-zinc-100 py-3">
              {(orderDetail.order.items || []).map((it: any, i: number) => (
                <div key={i} className="flex justify-between">
                  <span>{it.quantity}× {it.title} {it.variantLabel ? `(${it.variantLabel})` : ''}</span>
                  <strong>{formatIdrCompact(it.lineTotalIdr)}</strong>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-zinc-100 font-bold text-sm">
                <span>Total</span><span>{formatIdrCompact(orderDetail.order.total_idr)}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void handleUpdateOrder(orderDetail.order.id, { status: 'preparing', fulfillmentStatus: 'in_progress' })} className="koji-saas-btn-secondary px-3 py-1.5 text-xs">Mark Preparing</button>
              <button type="button" onClick={() => void handleUpdateOrder(orderDetail.order.id, { status: 'completed', fulfillmentStatus: 'fulfilled' })} className="koji-saas-btn-secondary px-3 py-1.5 text-xs">Mark Fulfilled</button>
              <button type="button" onClick={() => void handleUpdateOrder(orderDetail.order.id, { paymentStatus: 'paid', eventMessage: 'Payment verified manually by staff.' })} className="koji-saas-btn-primary px-3 py-1.5 text-xs">Confirm Verified Payment</button>
              <button type="button" onClick={() => void handleUpdateOrder(orderDetail.order.id, { status: 'cancelled', paymentStatus: 'refunded', refundAmountIdr: orderDetail.order.total_idr })} className="koji-saas-btn-secondary px-3 py-1.5 text-xs text-red-700 border-red-200">Cancel & Refund</button>
            </div>
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Timeline</h3>
              {(orderDetail.events || []).map((ev: any) => (
                <div key={ev.id} className="text-xs p-2 rounded bg-zinc-50 border border-zinc-100">
                  <div className="text-zinc-800">{ev.message}</div>
                  <div className="text-[10px] text-zinc-400">{ev.actor_email} · {new Date(ev.created_at).toLocaleString()}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
