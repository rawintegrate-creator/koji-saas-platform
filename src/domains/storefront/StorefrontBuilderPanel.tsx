import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Eye, Globe, History, Plus, Save, Star, Tag, Trash2, Truck, UtensilsCrossed } from 'lucide-react';

export function StorefrontBuilderPanel({ tenantId }: { tenantId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [slug, setSlug] = useState('');
  const [draft, setDraft] = useState<any | null>(null);
  const [published, setPublished] = useState<any | null>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [avgRating, setAvgRating] = useState<number>(0);

  // Single-source-of-truth Menu Manager state (persists to tenant site-config)
  const [siteConfigObj, setSiteConfigObj] = useState<Record<string, any>>({});
  const [products, setProducts] = useState<any[]>([]);
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState('Signature');
  const [pPrice, setPPrice] = useState('35000');
  const [pDesc, setPDesc] = useState('');

  const [vCode, setVCode] = useState('');
  const [vTitle, setVTitle] = useState('');
  const [vType, setVType] = useState<'percent' | 'fixed'>('percent');
  const [vVal, setVVal] = useState('10');
  const [vMin, setVMin] = useState('25000');

  const [zName, setZName] = useState('');
  const [zFee, setZFee] = useState('10000');
  const [zEta, setZEta] = useState('30');

  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    'X-Koji-Tenant-Id': tenantId,
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, cfgRes, fbRes] = await Promise.all([
        fetch(`/api/storefront-builder/config?tenantId=${encodeURIComponent(tenantId)}`, { headers }),
        fetch(`/api/site-config?tenantId=${encodeURIComponent(tenantId)}`, { headers }).catch(() => null),
        fetch(`/api/storefront-builder/feedback?tenantId=${encodeURIComponent(tenantId)}`, { headers }).catch(() => null),
      ]);
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || 'Failed to load builder');
      setSlug(body.slug);
      setDraft(body.draft);
      setPublished(body.published);
      setVersions(body.versions || []);
      setVouchers(body.vouchers || []);
      setZones(body.deliveryZones || []);
      setOrders(body.orders || []);
      if (cfgRes && cfgRes.ok) {
        const cfgBody = await cfgRes.json();
        const cfg = cfgBody?.config || {};
        setSiteConfigObj(cfg);
        const list = Array.isArray(cfg?.catalog?.products)
          ? cfg.catalog.products
          : Array.isArray(cfg?.products)
            ? cfg.products
            : [];
        setProducts(list);
      }
      if (fbRes && fbRes.ok) {
        const fbBody = await fbRes.json();
        setFeedbacks(fbBody.feedbacks || []);
        setAvgRating(fbBody.avgRating || 0);
      }
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  const saveTenantCatalog = async (nextProducts: any[]) => {
    const nextCfg = {
      ...siteConfigObj,
      catalog: {
        ...(siteConfigObj.catalog || {}),
        products: nextProducts,
      },
    };
    const r = await fetch(`/api/site-config?tenantId=${encodeURIComponent(tenantId)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ config: nextCfg }),
    });
    if (r.ok) {
      setSiteConfigObj(nextCfg);
      setProducts(nextProducts);
      setMsg('Live tenant menu catalog updated (synced to Storefront, POS & KDS).');
    }
  };

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/storefront-builder/draft', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          tenantId,
          branding: draft.branding,
          seo: draft.seo,
          openingHours: draft.openingHours,
          sections: draft.sections,
          commerceSettings: draft.commerceSettings,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || 'Failed saving draft');
      setDraft(body.draft);
      setMsg('Draft saved successfully.');
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    await handleSaveDraft();
    const res = await fetch('/api/storefront-builder/publish', {
      method: 'POST',
      headers,
      body: JSON.stringify({ tenantId }),
    });
    const body = await res.json();
    if (!res.ok) { setMsg(body?.error || 'Publish failed'); return; }
    setPublished(body.published);
    setVersions(body.versions || []);
    setMsg(`Published v${body.published.versionNumber} live at /s/${slug}`);
  };

  const handleUnpublish = async () => {
    const res = await fetch('/api/storefront-builder/unpublish', {
      method: 'POST',
      headers,
      body: JSON.stringify({ tenantId }),
    });
    if (res.ok) {
      setPublished(null);
      setMsg('Storefront unpublished.');
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const next = [...draft.sections];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, sections: next });
  };

  if (loading || !draft) {
    return <div className="bg-white border border-[#E3E5E8] rounded-2xl p-6 text-sm text-[#64676D]">Loading Storefront Builder...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E3E5E8] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#E85B19]" /> 2D Multi-Section Storefront Builder
          </h3>
          <p className="text-xs text-[#64676D]">
            Public URL: <code className="font-mono text-[#181B1D]">/s/{slug}</code> · Status:{' '}
            <span className={`font-bold ${published ? 'text-emerald-700' : 'text-amber-700'}`}>
              {published ? `Published v${published.versionNumber}` : 'Draft / Unpublished'}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/s/${slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[#E3E5E8] text-xs font-semibold hover:bg-[#F7F6F2]">
            <Eye className="w-3.5 h-3.5" /> Preview <ExternalLink className="w-3 h-3" />
          </a>
          <button type="button" onClick={handleSaveDraft} disabled={saving} className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[#181B1D] text-xs font-semibold cursor-pointer">
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button type="button" onClick={handlePublish} className="px-4 h-9 rounded-xl bg-[#E85B19] text-white text-xs font-bold cursor-pointer">
            Publish Live
          </button>
          {published && (
            <button type="button" onClick={handleUnpublish} className="px-3 h-9 rounded-xl border border-red-200 text-red-700 text-xs font-semibold cursor-pointer">
              Unpublish
            </button>
          )}
        </div>
      </div>

      {msg && <div className="px-4 py-2.5 rounded-xl bg-[#FFF1E8] border border-[#E85B19]/30 text-xs font-semibold text-[#CE480F]">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Branding & SEO */}
        <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold">Branding, Location &amp; SEO</h4>
          <div className="grid grid-cols-2 gap-2.5">
            <input value={draft.branding.brandName} onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, brandName: e.target.value } })} placeholder="Brand Name" className="h-9 px-3 rounded-xl border border-[#E3E5E8] text-xs" />
            <input value={draft.branding.cuisineCategory} onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, cuisineCategory: e.target.value } })} placeholder="Category (e.g. Bakery)" className="h-9 px-3 rounded-xl border border-[#E3E5E8] text-xs" />
            <input value={draft.branding.city} onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, city: e.target.value } })} placeholder="City" className="h-9 px-3 rounded-xl border border-[#E3E5E8] text-xs" />
            <div className="flex items-center gap-2">
              <input type="color" value={draft.branding.primaryColor} onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, primaryColor: e.target.value } })} className="h-9 w-12 rounded-lg border border-[#E3E5E8]" />
              <input value={draft.branding.primaryColor} onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, primaryColor: e.target.value } })} className="flex-1 h-9 px-2 rounded-xl border border-[#E3E5E8] text-xs font-mono" />
            </div>
          </div>
          <input value={draft.branding.tagline} onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, tagline: e.target.value } })} placeholder="Tagline" className="w-full h-9 px-3 rounded-xl border border-[#E3E5E8] text-xs" />
          <input value={draft.seo.metaTitle} onChange={(e) => setDraft({ ...draft, seo: { ...draft.seo, metaTitle: e.target.value } })} placeholder="SEO Meta Title" className="w-full h-9 px-3 rounded-xl border border-[#E3E5E8] text-xs" />
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={draft.commerceSettings.guestCheckoutEnabled} onChange={(e) => setDraft({ ...draft, commerceSettings: { ...draft.commerceSettings, guestCheckoutEnabled: e.target.checked } })} className="accent-[#E85B19]" />
            Allow Guest Checkout
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={draft.openingHours.forceClosed} onChange={(e) => setDraft({ ...draft, openingHours: { ...draft.openingHours, forceClosed: e.target.checked } })} className="accent-[#E85B19]" />
            Temporarily Close Outlet (Blocks immediate checkout)
          </label>
        </section>

        {/* Ordered Homepage Sections */}
        <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-2.5">
          <h4 className="text-sm font-extrabold">Homepage Sections (Toggle &amp; Reorder)</h4>
          {draft.sections.map((s: any, idx: number) => (
            <div key={s.id} className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F7F6F2] border border-[#E3E5E8]">
              <input type="checkbox" checked={s.enabled} onChange={(e) => {
                const next = [...draft.sections];
                next[idx] = { ...s, enabled: e.target.checked };
                setDraft({ ...draft, sections: next });
              }} className="accent-[#E85B19]" />
              <input value={s.title} onChange={(e) => {
                const next = [...draft.sections];
                next[idx] = { ...s, title: e.target.value };
                setDraft({ ...draft, sections: next });
              }} className="flex-1 h-8 px-2 rounded-lg bg-white border border-[#E3E5E8] text-xs font-semibold" />
              <span className="text-[10px] font-mono text-[#858992]">{s.type}</span>
              <button type="button" onClick={() => moveSection(idx, -1)} className="p-1 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => moveSection(idx, 1)} className="p-1 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </section>

        {/* Vouchers */}
        <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold flex items-center gap-1.5"><Tag className="w-4 h-4 text-[#E85B19]" /> Vouchers &amp; Promotions ({vouchers.length})</h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <input value={vCode} onChange={(e) => setVCode(e.target.value.toUpperCase())} placeholder="CODE" className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs font-mono" />
            <input value={vTitle} onChange={(e) => setVTitle(e.target.value)} placeholder="Title" className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
            <select value={vType} onChange={(e) => setVType(e.target.value as any)} className="h-9 px-2 rounded-lg border border-[#E3E5E8] text-xs">
              <option value="percent">% Off</option>
              <option value="fixed">Fixed IDR</option>
            </select>
            <input type="number" value={vVal} onChange={(e) => setVVal(e.target.value)} placeholder="Value" className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
            <input type="number" value={vMin} onChange={(e) => setVMin(e.target.value)} placeholder="Min Order" className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/storefront-builder/vouchers', {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ tenantId, code: vCode, title: vTitle, discountType: vType, discountValue: Number(vVal), minOrderIdr: Number(vMin) }),
                });
                if (res.ok) { setVCode(''); setVTitle(''); void load(); }
              }}
              className="h-9 rounded-lg bg-[#181B1D] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="space-y-1.5">
            {vouchers.map((v) => (
              <div key={v.id} className="text-xs flex justify-between border-t border-[#F0F1F3] pt-1.5">
                <span className="font-mono font-bold">{v.code} — {v.title}</span>
                <span className="text-[#64676D]">{v.discountType === 'percent' ? `${v.discountValue}%` : `Rp ${v.discountValue.toLocaleString('id-ID')}`} · used {v.usageCount}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Delivery Zones & Versions */}
        <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold flex items-center gap-1.5"><Truck className="w-4 h-4 text-[#E85B19]" /> Delivery Zones ({zones.length})</h4>
          <div className="grid grid-cols-4 gap-2">
            <input value={zName} onChange={(e) => setZName(e.target.value)} placeholder="Zone Name" className="col-span-2 h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
            <input type="number" value={zFee} onChange={(e) => setZFee(e.target.value)} placeholder="Fee" className="h-9 px-2 rounded-lg border border-[#E3E5E8] text-xs" />
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/storefront-builder/delivery-zones', {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ tenantId, name: zName, maxDistanceKm: 5, feeIdr: Number(zFee), etaMinutes: Number(zEta) }),
                });
                if (res.ok) { setZName(''); void load(); }
              }}
              className="h-9 rounded-lg bg-[#181B1D] text-white text-xs font-bold cursor-pointer"
            >
              Add
            </button>
          </div>
          {zones.map((z) => (
            <div key={z.id} className="text-xs flex justify-between border-t border-[#F0F1F3] pt-1.5">
              <span className="font-bold">{z.name}</span>
              <span className="text-[#64676D]">Rp {z.feeIdr.toLocaleString('id-ID')} · ~{z.etaMinutes}m</span>
            </div>
          ))}

          {versions.length > 0 && (
            <div className="pt-3 border-t border-[#E3E5E8] space-y-1.5">
              <p className="text-xs font-bold flex items-center gap-1"><History className="w-3.5 h-3.5" /> Version History</p>
              {versions.slice(0, 5).map((v) => (
                <div key={v.versionNumber} className="flex items-center justify-between text-xs">
                  <span>v{v.versionNumber} ({v.status})</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/storefront-builder/rollback/${v.versionNumber}`, { method: 'POST', headers, body: JSON.stringify({ tenantId }) });
                      void load();
                    }}
                    className="underline font-semibold cursor-pointer"
                  >
                    Rollback
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Single-Source-of-Truth Tenant Menu Manager (syncs to Storefront, POS & KDS) */}
      <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-extrabold flex items-center gap-1.5">
            <UtensilsCrossed className="w-4 h-4 text-[#E85B19]" /> Live Tenant Menu &amp; Products ({products.length})
          </h4>
          <span className="text-[11px] text-[#64676D]">Single Source of Truth · Storefront, POS &amp; KDS</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Product Name" className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
          <input value={pCat} onChange={(e) => setPCat(e.target.value)} placeholder="Category" className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
          <input type="number" value={pPrice} onChange={(e) => setPPrice(e.target.value)} placeholder="Price (IDR)" className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs tabular-nums" />
          <input value={pDesc} onChange={(e) => setPDesc(e.target.value)} placeholder="Short Description" className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs" />
          <button
            type="button"
            onClick={() => {
              if (!pName.trim()) return;
              const next = [
                {
                  id: `prd-${Date.now().toString(36)}`,
                  name: pName.trim(),
                  category: pCat.trim() || 'Menu',
                  price: Math.max(0, Math.round(Number(pPrice) || 0)),
                  description: pDesc.trim(),
                  available: true,
                },
                ...products,
              ];
              setPName('');
              setPDesc('');
              void saveTenantCatalog(next);
            }}
            className="h-9 rounded-lg bg-[#181B1D] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Product
          </button>
        </div>
        {products.length > 0 && (
          <div className="divide-y divide-[#F0F1F3]">
            {products.slice(0, 15).map((p) => (
              <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-bold">{p.name}</span>{' '}
                  <span className="text-[#858992]">({p.category})</span> ·{' '}
                  <span className="tabular-nums font-semibold">Rp {Number(p.price || 0).toLocaleString('id-ID')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = products.map((x) =>
                        x.id === p.id ? { ...x, available: x.available === false } : x
                      );
                      void saveTenantCatalog(next);
                    }}
                    className={`px-2.5 h-7 rounded-md border text-[10px] font-bold cursor-pointer ${
                      p.available !== false
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-neutral-100 border-neutral-200 text-neutral-500'
                    }`}
                  >
                    {p.available !== false ? 'Available' : 'Sold Out'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveTenantCatalog(products.filter((x) => x.id !== p.id))}
                    className="p-1.5 rounded-md border border-[#E3E5E8] text-red-600 cursor-pointer"
                    aria-label="Delete product"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Customer Ratings & Feedback Summary */}
      <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-extrabold flex items-center gap-1.5">
            <Star className="w-4 h-4 text-[#E85B19]" /> Customer Ratings &amp; Feedback ({feedbacks.length})
          </h4>
          {feedbacks.length > 0 && (
            <span className="text-xs font-extrabold text-[#181B1D]">Avg: {avgRating} / 5.0</span>
          )}
        </div>
        {feedbacks.length === 0 ? (
          <p className="text-xs text-[#64676D]">No customer ratings submitted yet.</p>
        ) : (
          <div className="space-y-2">
            {feedbacks.slice(0, 8).map((f) => (
              <div key={f.id} className="p-3 rounded-xl bg-[#F7F6F2] text-xs flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold">#{f.orderNumber} · {f.customerName}</p>
                  {f.comment && <p className="text-[#64676D] mt-0.5">{f.comment}</p>}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] font-extrabold shrink-0">
                  {f.rating} ★
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Live Online Order Fulfillment Desk */}
      <section className="bg-white border border-[#E3E5E8] rounded-2xl p-5 space-y-3">
        <h4 className="text-sm font-extrabold">Online Storefront Orders ({orders.length})</h4>
        {orders.length === 0 ? (
          <p className="text-xs text-[#64676D]">No storefront orders placed yet.</p>
        ) : (
          <div className="space-y-2">
            {orders.slice(0, 10).map((o) => (
              <div key={o.orderId} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F7F6F2] text-xs">
                <div>
                  <span className="font-mono font-bold">#{o.orderNumber}</span> · {o.customerName} · <strong>{o.fulfillmentStatus}</strong> · Pay: {o.paymentStatus}
                </div>
                <div className="flex gap-1.5">
                  {['Confirmed', 'Accepted', 'Preparing', 'Ready', 'Out for Delivery', 'Completed'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/commerce/orders/${o.orderId}/fulfillment`, {
                          method: 'PATCH',
                          headers,
                          body: JSON.stringify({ tenantId, status: st }),
                        });
                        if (res.ok) void load();
                      }}
                      className="px-2 h-7 rounded-md border border-[#E3E5E8] bg-white hover:bg-[#181B1D] hover:text-white text-[10px] font-bold cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
