import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Clock, MapPin, Search, Sparkles, Store } from 'lucide-react';
import { KojiSaasWordmark } from '../shared/KojiBrand';
import { KojiThemeSwitch } from '../ui/KojiThemeSwitch';
import { useMarketingTheme } from '../marketing/MarketingThemeContext';

interface DiscoveryStore {
  tenantId: string;
  slug: string;
  brandName: string;
  tagline: string;
  cuisineCategory: string;
  city: string;
  area: string;
  primaryColor: string;
  logoUrl?: string;
  bannerUrl?: string;
  isFeatured: boolean;
  isOpenNow: boolean;
  productTags: string[];
}

export default function PublicDiscoveryPage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  const { isDark } = useMarketingTheme();
  const [stores, setStores] = useState<DiscoveryStore[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [city, setCity] = useState('all');
  const [openNow, setOpenNow] = useState(false);

  const go = (path: string) => {
    if (onNavigate) onNavigate(path);
    else window.location.assign(path);
  };

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (category !== 'all') params.set('category', category);
        if (city !== 'all') params.set('city', city);
        if (openNow) params.set('openNow', 'true');
        const res = await fetch(`/api/public/discovery?${params.toString()}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error('Unable to load stores.');
        const data = await res.json();
        if (!active) return;
        setStores(Array.isArray(data.stores) ? data.stores : []);
        setCategories(Array.isArray(data.categories) ? data.categories : []);
        setCities(Array.isArray(data.cities) ? data.cities : []);
      } catch (err) {
        if (!active || (err as Error).name === 'AbortError') return;
        setError((err as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, category, city, openNow]);

  return (
    <div className="koji-portal-shell min-h-screen bg-[#F7F6F2] text-[#181B1D] font-sans">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-[#E3E5E8] px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => go('/')}
            className="inline-flex items-center gap-2 cursor-pointer"
            aria-label="KOJI Home"
          >
            <KojiSaasWordmark dark={isDark} heightPx={20} />
          </button>
          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase tracking-wider">
            Store Discovery
          </span>
        </div>
        <div className="flex items-center gap-2">
          <KojiThemeSwitch />
          <button
            type="button"
            onClick={() => go('/')}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[#E3E5E8] text-xs font-semibold hover:bg-[#F7F6F2] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Platform
          </button>
          <button
            type="button"
            onClick={() => go('/auth')}
            className="px-4 h-9 rounded-xl bg-[#181B1D] text-white text-xs font-semibold hover:bg-[#E85B19] transition-colors cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 sm:px-8 py-8 sm:py-12 space-y-8">
        <section className="max-w-2xl space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#E85B19]">
            Direct Ordering Directory
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.06] text-[#181B1D]">
            Discover independent F&amp;B stores powered by KOJI.
          </h1>
          <p className="text-sm sm:text-base text-[#64676D] leading-relaxed">
            Browse verified restaurants, coffee shops, bakeries, and kitchens with live menus, instant pickup, and direct delivery.
          </p>
        </section>

        {/* Search & Filter Bar */}
        <section className="bg-white border border-[#E3E5E8] rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center shadow-xs">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#858992] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search store, coffee, bakery, city, or dish..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E3E5E8] bg-[#F7F6F2]/50 text-sm focus:outline-none focus:border-[#E85B19]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by cuisine category"
              className="h-11 px-3 rounded-xl border border-[#E3E5E8] bg-white text-xs font-semibold text-[#181B1D]"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              aria-label="Filter by city"
              className="h-11 px-3 rounded-xl border border-[#E3E5E8] bg-white text-xs font-semibold text-[#181B1D]"
            >
              <option value="all">All Cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setOpenNow((v) => !v)}
              className={`h-11 px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                openNow
                  ? 'bg-[#E85B19] border-[#E85B19] text-white'
                  : 'bg-white border-[#E3E5E8] text-[#181B1D] hover:bg-[#F7F6F2]'
              }`}
            >
              Open Now
            </button>
          </div>
        </section>

        {/* Results */}
        {error ? (
          <div className="bg-white border border-red-200 rounded-2xl p-8 text-center text-sm text-red-700">
            {error}
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white border border-[#E3E5E8] rounded-2xl overflow-hidden animate-pulse">
                <div className="h-36 bg-[#ECEDE9]" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-[#ECEDE9] rounded w-2/3" />
                  <div className="h-3 bg-[#ECEDE9] rounded w-full" />
                  <div className="h-8 bg-[#ECEDE9] rounded w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : stores.length === 0 ? (
          <div className="bg-white border border-[#E3E5E8] rounded-2xl p-12 text-center space-y-3">
            <Store className="w-10 h-10 text-[#858992] mx-auto" />
            <h2 className="text-lg font-bold text-[#181B1D]">No published stores match your filter yet</h2>
            <p className="text-xs sm:text-sm text-[#64676D] max-w-md mx-auto">
              Only active, published storefronts enabled by Platform Superadmin appear in public discovery.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {stores.map((s) => (
              <article
                key={s.tenantId}
                onClick={() => go(`/s/${s.slug}`)}
                className="group bg-white border border-[#E3E5E8] rounded-2xl overflow-hidden hover:border-[#181B1D]/30 hover:shadow-md transition-all cursor-pointer flex flex-col"
              >
                <div
                  className="h-36 relative flex items-end p-4"
                  style={{
                    background: s.bannerUrl
                      ? `url(${s.bannerUrl}) center/cover`
                      : `linear-gradient(135deg, ${s.primaryColor || '#E85B19'} 0%, #181B1D 100%)`,
                  }}
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
                  <div className="relative z-10 flex items-center justify-between w-full">
                    <span className="px-2.5 py-1 rounded-full bg-white/95 text-[#181B1D] text-[10px] font-bold">
                      {s.cuisineCategory}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {s.isFeatured && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E85B19] text-white text-[10px] font-bold">
                          <Sparkles className="w-2.5 h-2.5" /> Featured
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          s.isOpenNow ? 'bg-emerald-600 text-white' : 'bg-neutral-800 text-neutral-200'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" /> {s.isOpenNow ? 'Open' : 'Closed'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#181B1D] group-hover:text-[#E85B19] transition-colors">
                      {s.brandName}
                    </h2>
                    <p className="text-xs text-[#64676D] line-clamp-2 mt-1">{s.tagline}</p>
                  </div>
                  {(s.city || s.area) && (
                    <p className="text-xs text-[#64676D] inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#E85B19]" />
                      {[s.area, s.city].filter(Boolean).join(', ')}
                    </p>
                  )}
                  <div className="mt-auto pt-2 flex items-center justify-between border-t border-[#F0F1F3]">
                    <span className="text-[11px] font-mono text-[#858992]">/s/{s.slug}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#181B1D] group-hover:text-[#E85B19]">
                      Order Now <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
