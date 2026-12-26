import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Globe,
  MapPin,
  Minus,
  PackageSearch,
  Phone,
  Plus,
  ShoppingBag,
  Star,
  Tag,
  Truck,
  UserCircle2,
  Utensils,
  X,
} from 'lucide-react';
import type { WebsiteConfigDocument } from '../../data/websiteTemplates';
import { formatIdrCompact } from '../../services/saasApi';

interface TenantPublicSiteProps {
  slug: string;
  /** Optional inline preview mode used by Website Builder Studio (no API fetch required) */
  previewConfig?: WebsiteConfigDocument;
  previewProducts?: any[];
  previewFaqs?: any[];
  previewBlogPosts?: any[];
  onFlagshipDetected?: () => void;
}

export function TenantPublicSite({
  slug,
  previewConfig,
  previewProducts,
  previewFaqs,
  previewBlogPosts,
  onFlagshipDetected,
}: TenantPublicSiteProps) {
  const [loading, setLoading] = useState(!previewConfig);
  const [error, setError] = useState<string | null>(null);
  const [siteData, setSiteData] = useState<any>(null);
  const [activeCategory, setActiveCategory] = useState('All');
  const [cart, setCart] = useState<Array<{ product: any; qty: number; variantLabel?: string; unitPrice: number }>>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [checkoutForm, setCheckoutForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    fulfillmentType: 'pickup' as 'dine_in' | 'pickup' | 'delivery',
    tableCode: '',
    shippingAddress: '',
    discountCode: '',
    notes: '',
  });
  const [orderResult, setOrderResult] = useState<any>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [resForm, setResForm] = useState({ customerName: '', customerPhone: '', partySize: 2, reservedFor: '', notes: '' });
  const [resSuccess, setResSuccess] = useState<string | null>(null);

  // Tenant Member, Loyalty & Live Order Tracker (KOJI SPACE experience for EVERY tenant, non-3D)
  const [memberOpen, setMemberOpen] = useState(false);
  const [memberTab, setMemberTab] = useState<'member' | 'track'>('member');
  const [memberForm, setMemberForm] = useState({ name: '', phone: '', email: '' });
  const [memberProfile, setMemberProfile] = useState<any>(null);
  const [memberVouchers, setMemberVouchers] = useState<any[]>([]);
  const [memberOrders, setMemberOrders] = useState<any[]>([]);
  const [memberErr, setMemberErr] = useState<string | null>(null);
  const [trackCode, setTrackCode] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<any>(null);
  const [trackErr, setTrackErr] = useState<string | null>(null);

  const handleMemberAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewConfig) return;
    setMemberErr(null);
    const res = await fetch(`/api/public/sites/${encodeURIComponent(slug)}/member`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(memberForm),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMemberErr(j.error || 'Gagal masuk member.');
      return;
    }
    setMemberProfile(j.member);
    setMemberVouchers(j.vouchers || []);
    setMemberOrders(j.recentOrders || []);
    setCheckoutForm((prev) => ({
      ...prev,
      customerName: prev.customerName || j.member.name,
      customerPhone: prev.customerPhone || j.member.phone,
      customerEmail: prev.customerEmail || j.member.email || '',
    }));
  };

  const handleTrackOrder = async (codeOverride?: string) => {
    const code = (codeOverride ?? trackCode).trim();
    if (!code || previewConfig) return;
    setTrackErr(null);
    setTrackedOrder(null);
    const res = await fetch(`/api/public/sites/${encodeURIComponent(slug)}/orders/${encodeURIComponent(code)}`);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setTrackErr(j.error || 'Pesanan tidak ditemukan.');
      return;
    }
    setTrackedOrder(j.order);
  };

  useEffect(() => {
    if (previewConfig) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/public/sites/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error || 'Website not found.');
        return j;
      })
      .then((j) => {
        if (cancelled) return;
        if (j.websiteType === 'flagship_3d') {
          onFlagshipDetected?.();
          return;
        }
        setSiteData(j);
        if (j.siteConfig?.seo?.metaTitle) {
          document.title = j.siteConfig.seo.metaTitle;
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load storefront.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, previewConfig]);

  const config: WebsiteConfigDocument | null = previewConfig || siteData?.siteConfig || null;
  const products: any[] = previewProducts || siteData?.products || [];
  const faqs: any[] = previewFaqs || siteData?.faqs || [];
  const blogPosts: any[] = previewBlogPosts || siteData?.blogPosts || [];
  const categories = useMemo(() => ['All', ...Array.from(new Set(products.map((p) => p.category).filter(Boolean)))], [products]);
  const visibleProducts = useMemo(
    () => (activeCategory === 'All' ? products : products.filter((p) => p.category === activeCategory)),
    [products, activeCategory]
  );

  const cartSubtotal = cart.reduce((sum, it) => sum + it.unitPrice * it.qty, 0);
  const cartCount = cart.reduce((sum, it) => sum + it.qty, 0);

  const addToCart = (product: any, variant?: { label: string; priceIdr: number }) => {
    const unitPrice = variant?.priceIdr || Number(product.price_idr || 0);
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.variantLabel === variant?.label);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, qty: 1, variantLabel: variant?.label, unitPrice }];
    });
    setCartOpen(true);
  };

  const submitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewConfig) {
      setCheckoutError('Checkout is disabled inside live editor preview.');
      return;
    }
    setCheckoutError(null);
    const res = await fetch(`/api/public/sites/${encodeURIComponent(slug)}/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...checkoutForm,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.qty, variantLabel: c.variantLabel })),
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setCheckoutError(j?.error || 'Checkout failed.');
      return;
    }
    setOrderResult(j);
    setCart([]);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-zinc-500 text-sm">
        Loading storefront...
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50 p-6 text-center">
        <h1 className="text-xl font-bold text-zinc-900">Storefront Not Available</h1>
        <p className="text-sm text-zinc-500 mt-2 max-w-md">{error || 'This website has not been published yet.'}</p>
        <a href="/" className="mt-5 px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-semibold">Back to Home</a>
      </div>
    );
  }

  const { brand, sections, contact, social, footer } = config;
  const enabledSections = sections.filter((s) => s.enabled);

  return (
    <div
      className="min-h-screen"
      style={{
        backgroundColor: brand.backgroundColor,
        color: brand.textColor,
        fontFamily: `"${brand.fontBody}", Inter, system-ui, sans-serif`,
      }}
    >
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 backdrop-blur bg-white/95">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {brand.logoUrl ? (
              <img src={brand.logoUrl} alt={brand.siteName} className="w-8 h-8 rounded-lg object-cover border border-zinc-200" />
            ) : (
              <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0" style={{ backgroundColor: brand.primaryColor }}>
                {brand.siteName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="font-bold text-base truncate" style={{ fontFamily: `"${brand.fontHeading}", inherit` }}>{brand.siteName}</span>
          </div>

          <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-zinc-600">
            {config.navigation.map((n) => (
              <a key={n.id} href={n.href} className="hover:text-zinc-900 transition-colors">{n.label}</a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMemberTab('member');
                setMemberOpen(true);
              }}
              className="px-3 py-2 rounded-full border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5"
            >
              <UserCircle2 className="w-3.5 h-3.5" style={{ color: brand.primaryColor }} />
              <span className="hidden sm:inline">{memberProfile ? `${memberProfile.name} (${memberProfile.points} pts)` : 'Member & Lacak'}</span>
            </button>
            {config.commerce.orderingEnabled && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="px-3.5 py-2 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5"
                style={{ backgroundColor: brand.primaryColor }}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Cart ({cartCount})
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Sections */}
      <main>
        {enabledSections.map((sec) => {
          switch (sec.type) {
            case 'hero':
              return (
                <section key={sec.id} className="relative overflow-hidden border-b border-zinc-100">
                  <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
                    <div className="space-y-5">
                      <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]" style={{ fontFamily: `"${brand.fontHeading}", inherit` }}>
                        {sec.heading}
                      </h1>
                      <p className="text-sm sm:text-base text-zinc-600 max-w-lg leading-relaxed">{sec.subheading}</p>
                      <div className="flex items-center gap-3 flex-wrap pt-1">
                        <a
                          href={sec.ctaHref || '#menu'}
                          className="px-5 py-2.5 rounded-lg text-white text-sm font-semibold"
                          style={{ backgroundColor: brand.primaryColor }}
                        >
                          {sec.ctaLabel || 'Order Online'}
                        </a>
                        {config.commerce.reservationEnabled && (
                          <a href="#reservation" className="px-5 py-2.5 rounded-lg border border-zinc-300 text-sm font-medium text-zinc-800 hover:bg-zinc-50">
                            Reserve Table
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-zinc-200 flex items-center justify-center" style={{ backgroundColor: brand.surfaceColor }}>
                      {sec.imageUrl ? (
                        <img src={sec.imageUrl} alt={sec.heading} className="w-full h-full object-cover" />
                      ) : (
                        <div className="text-center p-8">
                          <div className="w-14 h-14 rounded-2xl mx-auto mb-3 flex items-center justify-center text-white font-bold text-xl" style={{ backgroundColor: brand.primaryColor }}>
                            {brand.siteName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="text-xs text-zinc-500">Upload a hero banner in Website Studio</div>
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              );

            case 'promo':
              return (
                <section key={sec.id} className="py-6 px-4 sm:px-6">
                  <div className="max-w-6xl mx-auto rounded-2xl px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3" style={{ backgroundColor: brand.accentColor || '#18181B' }}>
                    <div>
                      <div className="font-bold text-sm">{sec.heading}</div>
                      <div className="text-xs opacity-85 mt-0.5">{sec.subheading}</div>
                    </div>
                    {sec.ctaLabel && (
                      <a href={sec.ctaHref || '#menu'} className="px-4 py-2 rounded-lg bg-white text-zinc-900 text-xs font-semibold w-fit shrink-0">{sec.ctaLabel}</a>
                    )}
                  </div>
                </section>
              );

            case 'menu':
              return (
                <section key={sec.id} id="menu" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <h2 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ fontFamily: `"${brand.fontHeading}", inherit` }}>{sec.heading}</h2>
                      <p className="text-sm text-zinc-500 mt-1">{sec.subheading}</p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setActiveCategory(cat)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                            activeCategory === cat ? 'text-white border-transparent' : 'bg-white border-zinc-200 text-zinc-600'
                          }`}
                          style={activeCategory === cat ? { backgroundColor: brand.primaryColor } : undefined}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                  {visibleProducts.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500">
                      Published products from KOJI Commerce will appear here automatically.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {visibleProducts.map((p) => (
                        <div key={p.id} className="rounded-xl border border-zinc-200 bg-white overflow-hidden flex flex-col">
                          <div className="aspect-[4/3] bg-zinc-100 overflow-hidden cursor-pointer" onClick={() => setSelectedProduct(p)}>
                            {p.media?.[0] ? (
                              <img src={p.media[0]} alt={p.title} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-400 text-xs">{p.category}</div>
                            )}
                          </div>
                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <div>
                              <div className="text-[11px] uppercase tracking-wider text-zinc-400">{p.category}</div>
                              <h3 className="font-semibold text-zinc-900 mt-0.5">{p.title}</h3>
                              {p.description && <p className="text-xs text-zinc-500 mt-1 line-clamp-2">{p.description}</p>}
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                              <span className="font-bold text-sm">{formatIdrCompact(p.price_idr)}</span>
                              {config.commerce.orderingEnabled && (
                                <button
                                  type="button"
                                  onClick={() => (p.variants?.length ? setSelectedProduct(p) : addToCart(p))}
                                  className="px-3 py-1.5 rounded-lg text-white text-xs font-semibold"
                                  style={{ backgroundColor: brand.primaryColor }}
                                >
                                  {p.variants?.length ? 'Select Option' : 'Add'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );

            case 'about':
              return (
                <section key={sec.id} id="about" className="border-t border-b border-zinc-100 py-14" style={{ backgroundColor: brand.surfaceColor }}>
                  <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-3">
                    <h2 className="text-2xl sm:text-3xl font-bold" style={{ fontFamily: `"${brand.fontHeading}", inherit` }}>{sec.heading}</h2>
                    <p className="text-sm font-medium text-zinc-600">{sec.subheading}</p>
                    <p className="text-sm text-zinc-600 leading-relaxed max-w-2xl mx-auto">{sec.body}</p>
                  </div>
                </section>
              );

            case 'gallery':
              return (
                <section key={sec.id} id="gallery" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-5">
                  <div>
                    <h2 className="text-2xl font-bold" style={{ fontFamily: `"${brand.fontHeading}", inherit` }}>{sec.heading}</h2>
                    <p className="text-sm text-zinc-500">{sec.subheading}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {(sec.items || []).map((item) => (
                      <div key={item.id} className="rounded-xl overflow-hidden border border-zinc-200 bg-zinc-50 aspect-[4/3] relative flex items-end p-4">
                        {item.imageUrl && <img src={item.imageUrl} alt={item.title} className="absolute inset-0 w-full h-full object-cover" />}
                        <div className="relative z-10 bg-white/90 backdrop-blur px-3 py-1.5 rounded-lg">
                          <div className="text-xs font-semibold text-zinc-900">{item.title}</div>
                          {item.subtitle && <div className="text-[11px] text-zinc-500">{item.subtitle}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );

            case 'delivery_pickup':
              return (
                <section key={sec.id} className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-5 rounded-xl border border-zinc-200 bg-white flex items-start gap-3">
                      <ShoppingBag className="w-5 h-5 shrink-0 mt-0.5" style={{ color: brand.primaryColor }} />
                      <div>
                        <h3 className="font-semibold text-sm">Express Pickup</h3>
                        <p className="text-xs text-zinc-600 mt-1">{contact.pickupNote || 'Order ahead and pick up straight at our counter.'}</p>
                      </div>
                    </div>
                    <div className="p-5 rounded-xl border border-zinc-200 bg-white flex items-start gap-3">
                      <Truck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: brand.primaryColor }} />
                      <div>
                        <h3 className="font-semibold text-sm">Direct Local Delivery</h3>
                        <p className="text-xs text-zinc-600 mt-1">{contact.deliveryNote || 'Delivered straight from our kitchen.'}</p>
                      </div>
                    </div>
                  </div>
                </section>
              );

            case 'testimonials':
              return (
                <section key={sec.id} className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-5">
                  <h2 className="text-2xl font-bold" style={{ fontFamily: `"${brand.fontHeading}", inherit` }}>{sec.heading}</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(sec.items || []).map((r) => (
                      <div key={r.id} className="p-5 rounded-xl border border-zinc-200 bg-white space-y-2">
                        <div className="flex gap-0.5 text-amber-500">
                          {Array.from({ length: r.rating || 5 }).map((_, i) => <Star key={i} className="w-3.5 h-3.5 fill-current" />)}
                        </div>
                        <p className="text-sm text-zinc-700">“{r.detail}”</p>
                        <div className="text-xs font-semibold text-zinc-900">{r.title} <span className="font-normal text-zinc-400">· {r.subtitle}</span></div>
                      </div>
                    ))}
                  </div>
                </section>
              );

            case 'reservation':
              return (
                <section key={sec.id} id="reservation" className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
                  <div className="p-6 rounded-2xl border border-zinc-200 bg-white space-y-4">
                    <div>
                      <h2 className="text-xl font-bold">{sec.heading}</h2>
                      <p className="text-xs text-zinc-500">{sec.subheading}</p>
                    </div>
                    {resSuccess && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{resSuccess}</div>}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (previewConfig) { setResSuccess('Preview mode: reservation form verified.'); return; }
                        const r = await fetch(`/api/public/sites/${encodeURIComponent(slug)}/reservations`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify(resForm),
                        });
                        if (r.ok) {
                          setResSuccess('Reservation request submitted! Our team will confirm shortly.');
                          setResForm({ customerName: '', customerPhone: '', partySize: 2, reservedFor: '', notes: '' });
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
                    >
                      <input required className="koji-saas-input" placeholder="Full Name" value={resForm.customerName} onChange={(e) => setResForm({ ...resForm, customerName: e.target.value })} />
                      <input required className="koji-saas-input" placeholder="Phone / WhatsApp" value={resForm.customerPhone} onChange={(e) => setResForm({ ...resForm, customerPhone: e.target.value })} />
                      <input required type="datetime-local" className="koji-saas-input" value={resForm.reservedFor} onChange={(e) => setResForm({ ...resForm, reservedFor: e.target.value })} />
                      <input type="number" min={1} max={30} className="koji-saas-input" placeholder="Party Size" value={resForm.partySize} onChange={(e) => setResForm({ ...resForm, partySize: Number(e.target.value) })} />
                      <button type="submit" className="sm:col-span-2 py-2.5 rounded-lg text-white font-semibold" style={{ backgroundColor: brand.primaryColor }}>Request Reservation</button>
                    </form>
                  </div>
                </section>
              );

            case 'location':
            case 'hours':
            case 'contact':
              if (sec.type === 'hours' || sec.type === 'contact') return null;
              return (
                <section key={sec.id} id="location" className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-5 rounded-xl border border-zinc-200 bg-white space-y-1.5">
                      <MapPin className="w-4 h-4" style={{ color: brand.primaryColor }} />
                      <h3 className="font-semibold text-sm">Location</h3>
                      <p className="text-xs text-zinc-600">{contact.address || sec.subheading}</p>
                    </div>
                    <div className="p-5 rounded-xl border border-zinc-200 bg-white space-y-1.5">
                      <Clock className="w-4 h-4" style={{ color: brand.primaryColor }} />
                      <h3 className="font-semibold text-sm">Operating Hours</h3>
                      <p className="text-xs text-zinc-600">{contact.openingHours || 'Daily 08:00 – 22:00'}</p>
                    </div>
                    <div className="p-5 rounded-xl border border-zinc-200 bg-white space-y-1.5">
                      <Phone className="w-4 h-4" style={{ color: brand.primaryColor }} />
                      <h3 className="font-semibold text-sm">Contact</h3>
                      <p className="text-xs text-zinc-600">{contact.phone || '—'} · {contact.email || '—'}</p>
                    </div>
                  </div>
                </section>
              );

            case 'blog':
              if (blogPosts.length === 0) return null;
              return (
                <section key={sec.id} className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-5">
                  <h2 className="text-2xl font-bold">{sec.heading}</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {blogPosts.map((post) => (
                      <article key={post.id} className="p-5 rounded-xl border border-zinc-200 bg-white space-y-2">
                        <h3 className="font-semibold text-sm text-zinc-900">{post.title}</h3>
                        <p className="text-xs text-zinc-600 line-clamp-3">{post.excerpt || post.content}</p>
                      </article>
                    ))}
                  </div>
                </section>
              );

            case 'faq':
              if (faqs.length === 0) return null;
              return (
                <section key={sec.id} id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-4">
                  <h2 className="text-2xl font-bold text-center">{sec.heading}</h2>
                  <div className="space-y-2.5">
                    {faqs.map((f) => (
                      <details key={f.id} className="p-4 rounded-xl border border-zinc-200 bg-white text-xs">
                        <summary className="font-semibold text-zinc-900 cursor-pointer">{f.question}</summary>
                        <p className="text-zinc-600 mt-2 leading-relaxed">{f.answer}</p>
                      </details>
                    ))}
                  </div>
                </section>
              );

            default:
              return null;
          }
        })}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-200 bg-white py-10 mt-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <div>
            <div className="font-bold text-zinc-900">{brand.siteName}</div>
            <div className="mt-0.5">{footer.aboutShort}</div>
            <div className="mt-1">{footer.copyrightText}</div>
          </div>
          <div className="flex items-center gap-4">
            {social.instagram && <a href={social.instagram} className="inline-flex items-center gap-1 hover:text-zinc-900"><Globe className="w-3.5 h-3.5" />Instagram</a>}
            {social.whatsapp && <span>WA: {social.whatsapp}</span>}
          </div>
        </div>
      </footer>

      {/* Product Option Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-zinc-900/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold text-base">{selectedProduct.title}</h3>
                <p className="text-xs text-zinc-500">{selectedProduct.description}</p>
              </div>
              <button type="button" onClick={() => setSelectedProduct(null)}><X className="w-4 h-4" /></button>
            </div>
            {(selectedProduct.variants || []).length > 0 ? (
              <div className="space-y-2">
                {selectedProduct.variants.map((v: any) => (
                  <button
                    key={v.id || v.label}
                    type="button"
                    onClick={() => { addToCart(selectedProduct, v); setSelectedProduct(null); }}
                    className="w-full p-3 rounded-lg border border-zinc-200 hover:border-zinc-900 flex justify-between text-xs font-medium"
                  >
                    <span>{v.label}</span>
                    <strong>{formatIdrCompact(v.priceIdr)}</strong>
                  </button>
                ))}
              </div>
            ) : (
              <button type="button" onClick={() => { addToCart(selectedProduct); setSelectedProduct(null); }} className="w-full py-2.5 rounded-lg text-white text-xs font-semibold" style={{ backgroundColor: brand.primaryColor }}>
                Add to Cart — {formatIdrCompact(selectedProduct.price_idr)}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-900/45 flex justify-end">
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-5 flex flex-col justify-between gap-4 shadow-xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
                <h3 className="font-bold text-base">Your Order</h3>
                <button type="button" onClick={() => setCartOpen(false)}><X className="w-5 h-5" /></button>
              </div>

              {orderResult ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs text-emerald-900">
                  <div className="flex items-center gap-2 font-bold text-sm"><CheckCircle2 className="w-4 h-4" />Order Received!</div>
                  <div>Order #: <strong>{orderResult.orderNumber}</strong></div>
                  <div>Total: <strong>{formatIdrCompact(orderResult.totalIdr)}</strong></div>
                  <div>Payment Status: <strong>{orderResult.paymentStatus}</strong></div>
                  <p className="text-[11px] opacity-80">{orderResult.message}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackCode(orderResult.orderNumber);
                      setCartOpen(false);
                      setMemberTab('track');
                      setMemberOpen(true);
                      void handleTrackOrder(orderResult.orderNumber);
                    }}
                    className="mt-2 px-3 py-1.5 rounded-full bg-emerald-700 text-white text-[11px] font-bold"
                  >
                    Lacak Status Pesanan →
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-10">Your cart is empty.</p>
              ) : (
                <>
                  <div className="space-y-2.5">
                    {cart.map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-xs border-b border-zinc-100 pb-2">
                        <div>
                          <div className="font-semibold">{it.product.title} {it.variantLabel ? `(${it.variantLabel})` : ''}</div>
                          <div className="text-zinc-500">{formatIdrCompact(it.unitPrice)}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => setCart((p) => p.map((x, i) => (i === idx ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0))} className="w-6 h-6 rounded border border-zinc-200 flex items-center justify-center"><Minus className="w-3 h-3" /></button>
                          <span className="w-5 text-center font-semibold">{it.qty}</span>
                          <button type="button" onClick={() => setCart((p) => p.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x)))} className="w-6 h-6 rounded border border-zinc-200 flex items-center justify-center"><Plus className="w-3 h-3" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={submitCheckout} className="space-y-2.5 text-xs pt-2">
                    {checkoutError && <div className="p-2.5 rounded bg-red-50 text-red-700 border border-red-200">{checkoutError}</div>}
                    <input required className="koji-saas-input" placeholder="Your Name" value={checkoutForm.customerName} onChange={(e) => setCheckoutForm({ ...checkoutForm, customerName: e.target.value })} />
                    <input required className="koji-saas-input" placeholder="Phone / WhatsApp" value={checkoutForm.customerPhone} onChange={(e) => setCheckoutForm({ ...checkoutForm, customerPhone: e.target.value })} />
                    {/* 3 Order Modes (Dine-In, Takeaway, Delivery — KOJI SPACE commerce pattern for every tenant) */}
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        ['dine_in', 'Dine-In', Utensils],
                        ['pickup', 'Takeaway', ShoppingBag],
                        ['delivery', 'Delivery', Truck],
                      ] as const).map(([mode, label, Icon]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setCheckoutForm({ ...checkoutForm, fulfillmentType: mode })}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 transition ${
                            checkoutForm.fulfillmentType === mode
                              ? 'text-white border-transparent'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                          }`}
                          style={checkoutForm.fulfillmentType === mode ? { backgroundColor: brand.primaryColor } : undefined}
                        >
                          <Icon className="w-3 h-3" />
                          {label}
                        </button>
                      ))}
                    </div>
                    {checkoutForm.fulfillmentType === 'dine_in' && (
                      <input
                        required
                        className="koji-saas-input"
                        placeholder="Nomor Meja (mis. T-05 / Indoor 3)"
                        value={checkoutForm.tableCode}
                        onChange={(e) => setCheckoutForm({ ...checkoutForm, tableCode: e.target.value })}
                      />
                    )}
                    {checkoutForm.fulfillmentType === 'delivery' && (
                      <input required className="koji-saas-input" placeholder="Alamat Pengiriman Lengkap" value={checkoutForm.shippingAddress} onChange={(e) => setCheckoutForm({ ...checkoutForm, shippingAddress: e.target.value })} />
                    )}
                    <input className="koji-saas-input uppercase" placeholder="Kode Voucher / Diskon (opsional)" value={checkoutForm.discountCode} onChange={(e) => setCheckoutForm({ ...checkoutForm, discountCode: e.target.value.toUpperCase() })} />
                    <div className="flex justify-between font-bold text-sm pt-2 border-t border-zinc-200">
                      <span>Subtotal (tax calculated by server)</span>
                      <span>{formatIdrCompact(cartSubtotal)}</span>
                    </div>
                    <button type="submit" className="w-full py-2.5 rounded-lg text-white font-semibold" style={{ backgroundColor: brand.primaryColor }}>
                      Place Order (Pay After Verification)
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Member, Loyalty, Vouchers & Live Order Tracker Modal (Every Tenant!) */}
      {memberOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="font-bold text-base text-zinc-900">{brand.siteName} · Member &amp; Orders</div>
              <button type="button" onClick={() => setMemberOpen(false)}><X className="w-5 h-5" /></button>
            </div>

            <div className="flex gap-1.5 p-1 rounded-full bg-zinc-100">
              <button
                type="button"
                onClick={() => setMemberTab('member')}
                className={`flex-1 py-1.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                  memberTab === 'member' ? 'text-white' : 'text-zinc-600'
                }`}
                style={memberTab === 'member' ? { backgroundColor: brand.primaryColor } : undefined}
              >
                <Award className="w-3.5 h-3.5" /> Member &amp; Poin
              </button>
              <button
                type="button"
                onClick={() => setMemberTab('track')}
                className={`flex-1 py-1.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                  memberTab === 'track' ? 'text-white' : 'text-zinc-600'
                }`}
                style={memberTab === 'track' ? { backgroundColor: brand.primaryColor } : undefined}
              >
                <PackageSearch className="w-3.5 h-3.5" /> Lacak Pesanan
              </button>
            </div>

            {memberTab === 'member' ? (
              memberProfile ? (
                <div className="space-y-3 text-xs">
                  <div className="p-4 rounded-2xl text-white space-y-1" style={{ backgroundColor: brand.primaryColor }}>
                    <div className="text-[10px] uppercase tracking-widest opacity-80">
                      {brand.siteName} Loyalty · Tier {memberProfile.tier}
                    </div>
                    <div className="text-lg font-extrabold">{memberProfile.name}</div>
                    <div className="flex items-center justify-between pt-2 border-t border-white/20">
                      <span>Poin Aktif: <strong>{memberProfile.points} pts</strong></span>
                      <span>Total Order: <strong>{memberProfile.ordersCount}x</strong></span>
                    </div>
                  </div>

                  {memberVouchers.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-bold text-zinc-800 inline-flex items-center gap-1">
                        <Tag className="w-3.5 h-3.5" /> Voucher Aktif
                      </div>
                      {memberVouchers.map((v) => (
                        <div key={v.code} className="p-2.5 rounded-xl border border-zinc-200 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-mono font-bold text-zinc-900">{v.code}</div>
                            <div className="text-[11px] text-zinc-500">{v.title}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setCheckoutForm((p) => ({ ...p, discountCode: v.code }));
                              setMemberOpen(false);
                              setCartOpen(true);
                            }}
                            className="px-2.5 py-1 rounded-full text-white text-[11px] font-bold"
                            style={{ backgroundColor: brand.primaryColor }}
                          >
                            Pakai
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {memberOrders.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-bold text-zinc-800">Riwayat Pesanan Anda</div>
                      {memberOrders.map((o) => (
                        <button
                          key={o.order_number}
                          type="button"
                          onClick={() => {
                            setTrackCode(o.order_number);
                            setMemberTab('track');
                            void handleTrackOrder(o.order_number);
                          }}
                          className="w-full p-2.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 flex items-center justify-between text-left"
                        >
                          <div>
                            <div className="font-mono font-bold">{o.order_number}</div>
                            <div className="text-[11px] text-zinc-500">{o.fulfillment_status} · {o.payment_status}</div>
                          </div>
                          <strong>{formatIdrCompact(o.total_idr)}</strong>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleMemberAuth} className="space-y-3 text-xs">
                  <p className="text-zinc-600">
                    Daftar atau masuk sebagai Member <strong>{brand.siteName}</strong> untuk mengumpulkan poin loyalty, klaim voucher, dan pantau pesanan.
                  </p>
                  {memberErr && <div className="p-2.5 rounded-xl bg-red-50 text-red-700 border border-red-200">{memberErr}</div>}
                  <input
                    required
                    className="koji-saas-input"
                    placeholder="Nomor WhatsApp / HP (mis. 08123456789)"
                    value={memberForm.phone}
                    onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
                  />
                  <input
                    className="koji-saas-input"
                    placeholder="Nama Lengkap (wajib untuk member baru)"
                    value={memberForm.name}
                    onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                  />
                  <input
                    type="email"
                    className="koji-saas-input"
                    placeholder="Email (opsional)"
                    value={memberForm.email}
                    onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                  />
                  <button type="submit" className="w-full py-2.5 rounded-full text-white font-bold" style={{ backgroundColor: brand.primaryColor }}>
                    Masuk / Daftar Member (+10 Poin)
                  </button>
                </form>
              )
            ) : (
              <div className="space-y-3 text-xs">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleTrackOrder();
                  }}
                  className="flex gap-2"
                >
                  <input
                    required
                    className="koji-saas-input font-mono uppercase flex-1"
                    placeholder="Nomor Pesanan (mis. WEB-261226-ABCD)"
                    value={trackCode}
                    onChange={(e) => setTrackCode(e.target.value.toUpperCase())}
                  />
                  <button type="submit" className="px-4 rounded-full text-white font-bold shrink-0" style={{ backgroundColor: brand.primaryColor }}>
                    Cek
                  </button>
                </form>
                {trackErr && <div className="p-2.5 rounded-xl bg-red-50 text-red-700 border border-red-200">{trackErr}</div>}
                {trackedOrder && (
                  <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-extrabold text-sm">{trackedOrder.orderNumber}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                        {trackedOrder.kdsStatus || trackedOrder.fulfillmentStatus}
                      </span>
                    </div>
                    <div className="text-zinc-600">
                      Pembayaran: <strong>{trackedOrder.paymentStatus}</strong> · Total: <strong>{formatIdrCompact(trackedOrder.totalIdr)}</strong>
                    </div>
                    {trackedOrder.notes && <div className="text-[11px] text-zinc-500">{trackedOrder.notes}</div>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
