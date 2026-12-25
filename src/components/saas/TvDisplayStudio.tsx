import React, { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, Copy, ExternalLink, Monitor, Plus, Trash2, Tv } from 'lucide-react';
import type { SaasApiClient } from '../../services/saasApi';

export function TvDisplayStudio({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [config, setConfig] = useState({
    mode: 'split_promo' as 'menu_board' | 'order_queue' | 'split_promo',
    theme: 'dark_forest' as 'dark_forest' | 'glass_light',
    headline: 'Freshly Crafted Daily',
    tickerText: 'Scan QR code to order directly from your table · Free Wi-Fi available',
    promoSlides: [{ title: 'Signature Menu', subtitle: 'Crafted fresh every day', badge: 'BEST SELLER' }],
    rotationSec: 10,
    showQr: true,
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tvUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/tv/${tenantSlug}`;

  useEffect(() => {
    void api
      .tvConfig()
      .then((res) => {
        if (res?.config) {
          setConfig({
            mode: res.config.mode || 'split_promo',
            theme: res.config.theme || 'dark_forest',
            headline: res.config.headline || 'Freshly Crafted Daily',
            tickerText: res.config.tickerText || '',
            promoSlides: Array.isArray(res.config.promoSlides) ? res.config.promoSlides : [],
            rotationSec: Number(res.config.rotationSec || 10),
            showQr: res.config.showQr !== false,
          });
        }
      })
      .catch(() => undefined);
  }, [tenantSlug]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await api.updateTvConfig(config);
      setNotice('TV Digital Signage settings saved! Live Smart TVs auto-refresh within 10 seconds.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save TV configuration.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="koji-saas-badge bg-[#1A3A24] text-white">SMART TV SIGNAGE</span>
            <span className="koji-saas-badge bg-white/75 text-[#2E3F30] border-white">16:9 Fullscreen · Auto-Refresh</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#16281B] mt-1">
            TV Display Mode (Menu Board · Order Queue · Promo)
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6A5C]">
            Open <code className="font-mono font-semibold">/tv/{tenantSlug}</code> on any Smart TV, Android TV box, or wall monitor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(tvUrl);
              setNotice('TV URL copied to clipboard.');
            }}
            className="koji-saas-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy TV Link
          </button>
          <a
            href={`/tv/${tenantSlug}`}
            target="_blank"
            rel="noreferrer"
            className="koji-saas-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Tv className="w-3.5 h-3.5" />
            Launch Fullscreen TV
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {error && <div className="koji-saas-card p-3 border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2"><CircleAlert className="w-4 h-4" />{error}</div>}
      {notice && <div className="koji-saas-card p-3 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form onSubmit={handleSave} className="koji-saas-card p-5 lg:col-span-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-[#16281B] block mb-1">Display Layout Mode</label>
              <select
                className="koji-saas-input text-xs"
                value={config.mode}
                onChange={(e) => setConfig({ ...config, mode: e.target.value as any })}
              >
                <option value="split_promo">Split: Menu + Live Queue + Promo</option>
                <option value="menu_board">Digital Menu Board (Full Prices)</option>
                <option value="order_queue">Live Order Queue (Preparing / Ready)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#16281B] block mb-1">TV Visual Theme</label>
              <select
                className="koji-saas-input text-xs"
                value={config.theme}
                onChange={(e) => setConfig({ ...config, theme: e.target.value as any })}
              >
                <option value="dark_forest">Dark Forest Luxury (High Contrast TV)</option>
                <option value="glass_light">Liquid Glass Light (Bright Cafe)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#16281B] block mb-1">Top Headline</label>
            <input
              className="koji-saas-input text-xs"
              value={config.headline}
              onChange={(e) => setConfig({ ...config, headline: e.target.value })}
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#16281B] block mb-1">Bottom Running Ticker Text</label>
            <input
              className="koji-saas-input text-xs"
              value={config.tickerText}
              onChange={(e) => setConfig({ ...config, tickerText: e.target.value })}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#16281B]">
              <input
                type="checkbox"
                checked={config.showQr}
                onChange={(e) => setConfig({ ...config, showQr: e.target.checked })}
              />
              Show Storefront Order QR Code on TV
            </label>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#5A6A5C]">Slide sec:</span>
              <input
                type="number"
                min={4}
                max={60}
                className="koji-saas-input w-20 text-xs"
                value={config.rotationSec}
                onChange={(e) => setConfig({ ...config, rotationSec: Number(e.target.value) })}
              />
            </div>
          </div>

          {/* Promo Slides */}
          <div className="space-y-2 pt-2 border-t border-[#DCE0DC]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#16281B]">Promo Slides ({config.promoSlides.length})</span>
              <button
                type="button"
                onClick={() =>
                  setConfig({
                    ...config,
                    promoSlides: [...config.promoSlides, { title: 'New Promo', subtitle: 'Limited time offer', badge: 'PROMO' }],
                  })
                }
                className="koji-saas-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Add Slide
              </button>
            </div>
            {config.promoSlides.map((s, idx) => (
              <div key={idx} className="p-2.5 rounded-2xl bg-white/70 border border-white flex flex-col sm:flex-row gap-2">
                <input
                  className="koji-saas-input text-xs"
                  placeholder="Title"
                  value={s.title}
                  onChange={(e) => {
                    const next = [...config.promoSlides];
                    next[idx] = { ...next[idx], title: e.target.value };
                    setConfig({ ...config, promoSlides: next });
                  }}
                />
                <input
                  className="koji-saas-input text-xs"
                  placeholder="Subtitle"
                  value={s.subtitle}
                  onChange={(e) => {
                    const next = [...config.promoSlides];
                    next[idx] = { ...next[idx], subtitle: e.target.value };
                    setConfig({ ...config, promoSlides: next });
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    setConfig({ ...config, promoSlides: config.promoSlides.filter((_, i) => i !== idx) })
                  }
                  className="p-2 rounded-xl text-red-600 hover:bg-red-50 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <button type="submit" disabled={saving} className="koji-saas-btn-primary px-5 py-2.5 text-xs">
            {saving ? 'Saving...' : 'Save TV Display Config'}
          </button>
        </form>

        {/* Live 16:9 TV Preview Card */}
        <div className="koji-saas-card p-5 lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#16281B] inline-flex items-center gap-1.5">
              <Monitor className="w-4 h-4 text-[#596B42]" />
              Live 16:9 TV Screen Preview
            </span>
            <span className="text-[11px] font-mono text-[#5A6A5C]">/tv/{tenantSlug}</span>
          </div>
          <div className="aspect-video w-full rounded-2xl overflow-hidden border border-[#26382B]/25 bg-[#122419] shadow-xl">
            <iframe
              title="KOJI TV Preview"
              src={`/tv/${tenantSlug}`}
              className="w-full h-full border-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
