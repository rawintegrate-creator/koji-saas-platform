import React, { useMemo, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Truck,
} from 'lucide-react';

export interface DeliveryZoneOption {
  id: string;
  name: string;
  feeIdr: number;
  minOrderIdr: number;
  etaMinutes: number;
}

interface InteractiveDeliveryMapProps {
  storeName: string;
  storeAddress?: string;
  storeLat?: number;
  storeLng?: number;
  address: string;
  onChangeAddress: (address: string) => void;
  pin?: { lat: number; lng: number } | null;
  onChangePin?: (pin: { lat: number; lng: number }) => void;
  zones: DeliveryZoneOption[];
  selectedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
  savedAddresses?: Array<{ id: string; label: string; fullAddress: string }>;
  brandColor?: string;
}

const DEFAULT_STORE_COORDS = { lat: -7.9438, lng: 112.6161 }; // Malang default when tenant has no explicit lat/lng

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  // Road factor ~1.25x straight-line distance
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.25 * 10) / 10;
}

const idr = (v: number) => `Rp ${Math.round(v || 0).toLocaleString('id-ID')}`;

/**
 * Interactive Multi-Tenant Delivery Map & Pin Picker.
 * Works immediately in any browser with live OpenStreetMap embed, real Nominatim address search,
 * GPS geolocation, Haversine distance calculation, automatic zone matching, and Google Maps deep link.
 */
export function InteractiveDeliveryMap({
  storeName,
  storeAddress,
  storeLat,
  storeLng,
  address,
  onChangeAddress,
  pin: controlledPin,
  onChangePin,
  zones,
  selectedZoneId,
  onSelectZone,
  savedAddresses = [],
  brandColor = '#E85B19',
}: InteractiveDeliveryMapProps) {
  const origin = useMemo(
    () => ({
      lat: typeof storeLat === 'number' && Number.isFinite(storeLat) ? storeLat : DEFAULT_STORE_COORDS.lat,
      lng: typeof storeLng === 'number' && Number.isFinite(storeLng) ? storeLng : DEFAULT_STORE_COORDS.lng,
    }),
    [storeLat, storeLng]
  );

  const [internalPin, setInternalPin] = useState<{ lat: number; lng: number }>({
    lat: origin.lat + 0.008,
    lng: origin.lng + 0.006,
  });
  const pin = controlledPin || internalPin;
  const setPin = (next: { lat: number; lng: number }) => {
    setInternalPin(next);
    if (onChangePin) onChangePin(next);
  };
  const [searchQuery, setSearchQuery] = useState(address || '');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [results, setResults] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const [mapNotice, setMapNotice] = useState<string | null>(null);

  const distanceKm = useMemo(
    () => Math.max(0.4, haversineKm(origin.lat, origin.lng, pin.lat, pin.lng)),
    [origin.lat, origin.lng, pin.lat, pin.lng]
  );

  const selectedZone = zones.find((z) => z.id === selectedZoneId) || zones[0] || null;

  const osmEmbedUrl = useMemo(() => {
    const delta = 0.012;
    const bbox = `${(pin.lng - delta).toFixed(5)},${(pin.lat - delta).toFixed(5)},${(pin.lng + delta).toFixed(5)},${(pin.lat + delta).toFixed(5)}`;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${pin.lat.toFixed(5)},${pin.lng.toFixed(5)}`;
  }, [pin.lat, pin.lng]);

  const googleMapsLink = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${pin.lat},${pin.lng}&travelmode=driving`;

  const matchZoneByDistance = (distKm: number) => {
    if (zones.length === 0) return;
    // Choose closest matching zone tier
    const sorted = [...zones].sort((a, b) => a.feeIdr - b.feeIdr);
    const idx = distKm <= 3 ? 0 : distKm <= 7 ? Math.min(1, sorted.length - 1) : sorted.length - 1;
    onSelectZone(sorted[idx].id);
  };

  const handleSearchAddress = async () => {
    const q = searchQuery.trim();
    if (q.length < 3) {
      setMapNotice('Enter at least 3 characters to search a street or landmark.');
      return;
    }
    setSearching(true);
    setMapNotice(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&q=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) throw new Error('Address lookup unavailable');
      const items = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
      setResults(Array.isArray(items) ? items : []);
      if (!items || items.length === 0) {
        setMapNotice('No exact map match found — you can still enter your full address below.');
      }
    } catch {
      setMapNotice('Map search offline — type your full delivery address directly below.');
    } finally {
      setSearching(false);
    }
  };

  const handlePickSuggestion = (item: { display_name: string; lat: string; lon: string }) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      setPin({ lat, lng });
      const dist = haversineKm(origin.lat, origin.lng, lat, lng);
      matchZoneByDistance(dist);
    }
    setSearchQuery(item.display_name);
    onChangeAddress(item.display_name);
    setResults([]);
    setMapNotice(`Pinned location (${haversineKm(origin.lat, origin.lng, lat, lng)} km from ${storeName}).`);
  };

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMapNotice('Browser GPS is not supported on this device.');
      return;
    }
    setLocating(true);
    setMapNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setPin({ lat, lng });
        const dist = haversineKm(origin.lat, origin.lng, lat, lng);
        matchZoneByDistance(dist);
        let resolved = `Pinned GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
        try {
          const r = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
            { headers: { Accept: 'application/json' } }
          );
          if (r.ok) {
            const b = (await r.json()) as { display_name?: string };
            if (b.display_name) resolved = b.display_name;
          }
        } catch {
          // keep coordinate fallback
        }
        setSearchQuery(resolved);
        onChangeAddress(resolved);
        setMapNotice(`GPS locked (${dist} km from ${storeName}).`);
        setLocating(false);
      },
      () => {
        setMapNotice('Location permission denied — search or type your address below.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const nudgePin = (dLat: number, dLng: number) => {
    const next = { lat: pin.lat + dLat, lng: pin.lng + dLng };
    setPin(next);
    const dist = haversineKm(origin.lat, origin.lng, next.lat, next.lng);
    matchZoneByDistance(dist);
    if (!address.trim()) {
      onChangeAddress(`Pinned Delivery Point (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)})`);
    }
  };

  return (
    <div className="space-y-3" data-testid="interactive-delivery-map">
      {/* Search + GPS Action Bar */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#858992] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              onChangeAddress(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearchAddress();
              }
            }}
            placeholder="Search street, building, or landmark..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E3E5E8] bg-white text-xs"
          />
        </div>
        <button
          type="button"
          onClick={() => void handleSearchAddress()}
          disabled={searching}
          className="px-3.5 h-10 rounded-xl bg-[#181B1D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          Find
        </button>
        <button
          type="button"
          onClick={handleUseGps}
          disabled={locating}
          className="px-3.5 h-10 rounded-xl border border-[#E3E5E8] bg-white hover:bg-[#F7F6F2] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5 text-[#E85B19]" />}
          My GPS
        </button>
      </div>

      {/* Geocode Autocomplete Suggestions */}
      {results.length > 0 && (
        <div className="bg-white border border-[#E3E5E8] rounded-xl divide-y divide-[#F0F1F3] shadow-md max-h-44 overflow-y-auto">
          {results.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handlePickSuggestion(item)}
              className="w-full text-left px-3 py-2.5 text-xs hover:bg-[#FFF1E8]/60 flex items-start gap-2 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#E85B19] shrink-0 mt-0.5" />
              <span className="line-clamp-2">{item.display_name}</span>
            </button>
          ))}
        </div>
      )}

      {/* Live Interactive Map Canvas */}
      <div className="relative rounded-2xl overflow-hidden border border-[#E3E5E8] bg-[#ECEAE3]">
        <iframe
          title="Delivery Destination Map"
          src={osmEmbedUrl}
          className="w-full h-56 sm:h-64 border-0"
          loading="lazy"
        />
        {/* Floating Distance & Route Pill */}
        <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <span className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181B1D]/90 text-white text-[11px] font-bold shadow-md backdrop-blur-md">
            <Truck className="w-3.5 h-3.5 text-[#F2763A]" />
            <span>~{distanceKm} km</span>
            {selectedZone && (
              <>
                <span className="opacity-40">·</span>
                <span>{idr(selectedZone.feeIdr)}</span>
                <span className="opacity-40">·</span>
                <span>~{selectedZone.etaMinutes} min</span>
              </>
            )}
          </span>
          <a
            href={googleMapsLink}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/95 text-[#181B1D] border border-[#E3E5E8] text-[11px] font-bold shadow-sm hover:border-[#E85B19]"
          >
            <Navigation className="w-3 h-3 text-[#E85B19]" />
            Google Maps
            <ExternalLink className="w-3 h-3 opacity-60" />
          </a>
        </div>

        {/* Fine Pin Adjuster Bar */}
        <div className="bg-white/95 border-t border-[#E3E5E8] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-[#64676D] font-mono">
            Pin: {pin.lat.toFixed(4)}, {pin.lng.toFixed(4)}
            {storeAddress ? ` · From ${storeName}` : ''}
          </span>
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-bold text-[#858992] mr-1">Adjust Pin:</span>
            {[
              { label: '↑', dLat: 0.0025, dLng: 0 },
              { label: '↓', dLat: -0.0025, dLng: 0 },
              { label: '←', dLat: 0, dLng: -0.0025 },
              { label: '→', dLat: 0, dLng: 0.0025 },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => nudgePin(b.dLat, b.dLng)}
                className="w-6 h-6 rounded-md border border-[#E3E5E8] hover:bg-[#FFF1E8] text-xs font-bold cursor-pointer"
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {mapNotice && (
        <p className="text-[11px] font-semibold text-[#CE480F] bg-[#FFF1E8] px-3 py-1.5 rounded-xl">
          {mapNotice}
        </p>
      )}

      {/* Saved Address Chips */}
      {savedAddresses.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {savedAddresses.map((sa) => (
            <button
              key={sa.id}
              type="button"
              onClick={() => {
                setSearchQuery(sa.fullAddress);
                onChangeAddress(sa.fullAddress);
              }}
              className="px-2.5 py-1 rounded-full bg-[#F7F6F2] border border-[#E3E5E8] hover:border-[#E85B19] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <MapPin className="w-3 h-3 text-[#E85B19]" />
              {sa.label}
            </button>
          ))}
        </div>
      )}

      {/* Delivery Zone Cards */}
      {zones.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {zones.map((z) => {
            const active = (selectedZone?.id || '') === z.id;
            return (
              <button
                key={z.id}
                type="button"
                onClick={() => onSelectZone(z.id)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  active ? 'bg-[#FFF1E8]/70 shadow-xs' : 'bg-white border-[#E3E5E8] hover:bg-[#F7F6F2]'
                }`}
                style={active ? { borderColor: brandColor } : undefined}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">{z.name}</span>
                  <span className="text-xs font-extrabold tabular-nums" style={{ color: brandColor }}>
                    {idr(z.feeIdr)}
                  </span>
                </div>
                <p className="text-[11px] text-[#64676D] mt-0.5">
                  ETA ~{z.etaMinutes} min · Min order {idr(z.minOrderIdr)}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
