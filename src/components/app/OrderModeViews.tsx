/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Crosshair,
  Home,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  QrCode,
  Search,
  ShoppingBag,
  TreePine,
  Truck,
  Utensils,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { formatRupiah, IMAGES, STORE_INFO } from '../../data/kojiData';
import { KojiThemeService } from '../../services/kojiThemeService';
import { DeliveryAddress, FulfillmentMethod } from '../../types/koji';
import { BotanicalLeavesAccent, KojiLogoMark } from '../shared/KojiBrand';

function isWithinOperatingHours(hhmm: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return false;
  const [hStr, mStr] = hhmm.split(':');
  const minutes = Number(hStr) * 60 + Number(mStr);
  return minutes >= 7 * 60 && minutes <= 22 * 60;
}

const TAKEAWAY_PRESETS = [
  'Ambil Sekarang (±15 mnt)',
  '15 Menit Lagi',
  '30 Menit Lagi',
] as const;

const STORE_ORIGIN: google.maps.LatLngLiteral = {
  lat: STORE_INFO.lat,
  lng: STORE_INFO.lng,
};

const MAX_DELIVERY_RADIUS_KM = 25;

interface ShippingInlineMapProps {
  destination: google.maps.LatLngLiteral;
  onUpdateDestination: (coords: google.maps.LatLngLiteral, resolvedAddress?: string) => void;
  onRouteMetrics: (metrics: { distanceKm: number; fee: number; etaMinutes: number }) => void;
  searchInput: string;
  setSearchInput: (value: string) => void;
  savedAddresses: DeliveryAddress[];
  selectedAddress: DeliveryAddress;
  onSelectSavedAddress: (addr: DeliveryAddress) => void;
  courierNotes: string;
  setCourierNotes: (value: string) => void;
  metrics: { distanceKm: number; fee: number; etaMinutes: number };
  onFallbackTakeaway: () => void;
  showToast: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

function ShippingInlineMap({
  destination,
  onUpdateDestination,
  onRouteMetrics,
  searchInput,
  setSearchInput,
  savedAddresses,
  selectedAddress,
  onSelectSavedAddress,
  courierNotes,
  setCourierNotes,
  metrics,
  onFallbackTakeaway,
  showToast,
}: ShippingInlineMapProps) {
  const map = useMap('koji-shipping-inline-map');
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [centerPinMode, setCenterPinMode] = useState(false);
  const [cameraCenter, setCameraCenter] = useState<google.maps.LatLngLiteral>(destination);

  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [isReversing, setIsReversing] = useState(false);
  const [isComputingRoute, setIsComputingRoute] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const skipNextAutocompleteRef = useRef(false);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const fitOnNextRouteRef = useRef(true);

  const isOutOfCoverage = metrics.distanceKm > MAX_DELIVERY_RADIUS_KM;

  const reverseGeocodeCoords = useCallback(
    async (coords: google.maps.LatLngLiteral) => {
      setIsReversing(true);
      try {
        const res = await fetch(
          `/api/maps/reverse?lat=${encodeURIComponent(coords.lat)}&lng=${encodeURIComponent(coords.lng)}`
        );
        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          const fallback = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
          onUpdateDestination(coords, fallback);
          return fallback;
        }
        const data = (await res.json().catch(() => null)) as {
          formattedAddress?: string;
          fallbackAddress?: string;
          quotaExceeded?: boolean;
        } | null;
        if (data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (data?.formattedAddress) {
          skipNextAutocompleteRef.current = true;
          setSearchInput(data.formattedAddress);
          onUpdateDestination(coords, data.formattedAddress);
          return data.formattedAddress;
        }
        if (data?.fallbackAddress) {
          skipNextAutocompleteRef.current = true;
          setSearchInput(data.fallbackAddress);
          onUpdateDestination(coords, data.fallbackAddress);
          return data.fallbackAddress;
        }
      } catch {
        const fallback = `Titik Peta (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;
        skipNextAutocompleteRef.current = true;
        setSearchInput(fallback);
        onUpdateDestination(coords, fallback);
        return fallback;
      } finally {
        setIsReversing(false);
      }
      return undefined;
    },
    [onUpdateDestination, setSearchInput]
  );

  useEffect(() => {
    if (!placesLib) return;
    if (skipNextAutocompleteRef.current) {
      skipNextAutocompleteRef.current = false;
      return;
    }

    const trimmed = searchInput.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        setIsSearchingPlaces(true);
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const { AutocompleteSuggestion } = placesLib;
        const { suggestions: fetched } =
          await AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            includedRegionCodes: ['id'],
            language: 'id',
            region: 'id',
            locationBias: {
              center: STORE_ORIGIN,
              radius: 35000,
            },
          });
        setSuggestions(fetched || []);
        setShowSuggestions(true);
      } catch (err) {
        if (isQuotaOrAuthError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSuggestions([]);
      } finally {
        setIsSearchingPlaces(false);
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [placesLib, searchInput]);

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!suggestion.placePrediction) return;
    setShowSuggestions(false);
    setSuggestions([]);
    setIsSearchingPlaces(true);

    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });
      sessionTokenRef.current = null;

      if (place.location) {
        const coords: google.maps.LatLngLiteral = {
          lat: place.location.lat(),
          lng: place.location.lng(),
        };
        const label =
          place.displayName &&
          place.formattedAddress &&
          !place.formattedAddress.toLowerCase().includes(place.displayName.toLowerCase())
            ? `${place.displayName}, ${place.formattedAddress}`
            : place.formattedAddress || place.displayName || searchInput;

        skipNextAutocompleteRef.current = true;
        fitOnNextRouteRef.current = true;
        setSearchInput(label);
        onUpdateDestination(coords, label);

        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else {
            map.panTo(coords);
            map.setZoom(16);
          }
        }
      }
    } catch (err) {
      if (isQuotaOrAuthError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      showToast('Gagal memuat detail lokasi dari Google Maps', 'error');
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  const handleTextSearchSubmit = async () => {
    const query = searchInput.trim();
    if (!query || !placesLib) return;

    if (suggestions.length > 0 && showSuggestions) {
      await handleSelectSuggestion(suggestions[0]);
      return;
    }

    setIsSearchingPlaces(true);
    setShowSuggestions(false);
    try {
      const { places } = await placesLib.Place.searchByText({
        textQuery: query,
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        region: 'id',
        language: 'id',
        maxResultCount: 1,
        locationBias: {
          center: STORE_ORIGIN,
          radius: 45000,
        },
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });

      const found = places?.[0];
      if (!found || !found.location) {
        showToast(`Lokasi "${query}" tidak ditemukan. Coba kata kunci lebih spesifik.`, 'info');
        return;
      }

      const coords: google.maps.LatLngLiteral = {
        lat: found.location.lat(),
        lng: found.location.lng(),
      };
      const label =
        found.displayName &&
        found.formattedAddress &&
        !found.formattedAddress.toLowerCase().includes(found.displayName.toLowerCase())
          ? `${found.displayName}, ${found.formattedAddress}`
          : found.formattedAddress || found.displayName || query;

      skipNextAutocompleteRef.current = true;
      fitOnNextRouteRef.current = true;
      setSearchInput(label);
      onUpdateDestination(coords, label);

      if (map) {
        map.panTo(coords);
        map.setZoom(16);
      }
    } catch (err) {
      if (isQuotaOrAuthError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      } else {
        showToast('Tidak dapat mencari alamat saat ini.', 'error');
      }
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  const handleManualPinAt = async (coords: google.maps.LatLngLiteral) => {
    fitOnNextRouteRef.current = false;
    onUpdateDestination(coords);
    await reverseGeocodeCoords(coords);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      showToast('Browser Anda tidak mendukung GPS lokasi', 'error');
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords: google.maps.LatLngLiteral = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        fitOnNextRouteRef.current = true;
        onUpdateDestination(coords);
        if (map) {
          map.panTo(coords);
          map.setZoom(16);
        }
        await reverseGeocodeCoords(coords);
        setIsLocatingGps(false);
        showToast('Lokasi GPS Anda berhasil ditemukan');
      },
      (err) => {
        setIsLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          showToast(
            'Izin akses lokasi ditolak. Geser atau klik titik langsung di peta.',
            'error'
          );
        } else {
          showToast('Gagal mendapatkan koordinat GPS saat ini.', 'error');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    const clearPolylines = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    if (!routesLib || !map) {
      const approxDist = haversineDistanceKm(STORE_ORIGIN, destination);
      onRouteMetrics(calculateDeliveryPricing(approxDist));
      return;
    }

    let cancelled = false;
    setIsComputingRoute(true);

    routesLib.Route.computeRoutes({
      origin: STORE_ORIGIN,
      destination,
      travelMode: routesLib.TravelMode.DRIVING,
      fields: ['distanceMeters', 'durationMillis', 'path', 'viewport'],
      language: 'id',
      region: 'id',
      internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
    })
      .then((res) => {
        if (cancelled) return;
        clearPolylines();

        const route = res.routes?.[0];
        if (route) {
          const created = route.createPolylines({
            polylineOptions: {
              strokeColor: KojiThemeService.getCssVar('--koji-green'),
              strokeOpacity: 0.92,
              strokeWeight: 5,
            },
          });
          created.forEach((line) => line.setMap(map));
          polylinesRef.current = created;

          if (fitOnNextRouteRef.current) {
            if (route.viewport) {
              map.fitBounds(route.viewport, 36);
            } else {
              const bounds = new google.maps.LatLngBounds();
              bounds.extend(STORE_ORIGIN);
              bounds.extend(destination);
              map.fitBounds(bounds, 36);
            }
            fitOnNextRouteRef.current = false;
          }

          const distKm =
            typeof route.distanceMeters === 'number'
              ? Math.max(0.5, Number((route.distanceMeters / 1000).toFixed(1)))
              : haversineDistanceKm(STORE_ORIGIN, destination);
          const travelMin =
            typeof route.durationMillis === 'number'
              ? Math.round(route.durationMillis / 60000)
              : undefined;

          onRouteMetrics(calculateDeliveryPricing(distKm, travelMin));
        } else {
          const approxDist = haversineDistanceKm(STORE_ORIGIN, destination);
          onRouteMetrics(calculateDeliveryPricing(approxDist));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (isQuotaOrAuthError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        const approxDist = haversineDistanceKm(STORE_ORIGIN, destination);
        onRouteMetrics(calculateDeliveryPricing(approxDist));
      })
      .finally(() => {
        if (!cancelled) setIsComputingRoute(false);
      });

    return () => {
      cancelled = true;
      clearPolylines();
    };
  }, [routesLib, map, destination, onRouteMetrics]);

  return (
    <div className="space-y-3">
      {/* Search + GPS */}
      <div className="space-y-2 relative z-30">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 flex items-center min-w-0">
            <Search className="w-3.5 h-3.5 text-koji-ink/45 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onFocus={() => {
                if (suggestions.length > 0) setShowSuggestions(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleTextSearchSubmit();
                }
              }}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Cari alamat, jalan, atau lokasi antar..."
              className="w-full pl-8 pr-8 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong focus:border-koji-green focus:outline-none text-xs"
            />
            {isSearchingPlaces || isReversing ? (
              <Loader2 className="w-3.5 h-3.5 text-koji-green animate-spin absolute right-3" />
            ) : (
              <MapPin className="w-3.5 h-3.5 text-koji-green absolute right-3 pointer-events-none" />
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleTextSearchSubmit()}
            className="px-3 py-2.5 rounded-xl bg-koji-green hover:bg-koji-forest-deep text-white text-xs font-semibold shrink-0 transition-colors"
          >
            Cari
          </button>
          <button
            type="button"
            onClick={handleUseGps}
            disabled={isLocatingGps}
            aria-label="Gunakan GPS"
            title="Gunakan GPS"
            className="w-10 h-10 rounded-xl bg-white border border-koji-border hover:border-koji-green flex items-center justify-center text-koji-green shrink-0 transition-colors"
          >
            {isLocatingGps ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Crosshair className="w-4 h-4" />
            )}
          </button>
        </div>

        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-[44px] bg-white rounded-2xl border border-koji-border shadow-xl overflow-hidden z-40 divide-y divide-koji-muted">
            {suggestions.map((sug, idx) => {
              const mainText = sug.placePrediction?.mainText?.text || sug.placePrediction?.text.text;
              const secondaryText = sug.placePrediction?.secondaryText?.text;
              return (
                <button
                  key={`${sug.placePrediction?.placeId || idx}`}
                  type="button"
                  onClick={() => void handleSelectSuggestion(sug)}
                  className="w-full px-3 py-2 text-left hover:bg-koji-canvas flex items-start gap-2 transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-koji-cta shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-koji-ink truncate">{mainText}</p>
                    {secondaryText && (
                      <p className="text-[11px] text-koji-ink/60 truncate">{secondaryText}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Saved Address Chips */}
        {savedAddresses.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {savedAddresses.map((addr) => {
              const active = selectedAddress.id === addr.id;
              return (
                <button
                  key={addr.id}
                  type="button"
                  onClick={() => {
                    const coords = { lat: addr.lat, lng: addr.lng };
                    skipNextAutocompleteRef.current = true;
                    fitOnNextRouteRef.current = true;
                    setShowSuggestions(false);
                    setSearchInput(addr.street);
                    onSelectSavedAddress(addr);
                    if (map) {
                      map.panTo(coords);
                      map.setZoom(15);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-koji-sage border-koji-green text-koji-green font-semibold'
                      : 'bg-white border-koji-border hover:border-koji-green text-koji-ink'
                  }`}
                >
                  <Home className="w-3 h-3 text-koji-green" />
                  <span className="font-semibold text-koji-green">{addr.label}:</span>
                  <span className="max-w-[160px] truncate">{addr.street}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Google Map */}
      <div className="relative h-52 sm:h-64 rounded-2xl overflow-hidden border border-koji-border bg-koji-muted">
        <GoogleMap
          id="koji-shipping-inline-map"
          mapId="DEMO_MAP_ID"
          mapTypeId={mapTypeId}
          defaultCenter={STORE_ORIGIN}
          defaultZoom={14}
          gestureHandling="greedy"
          disableDefaultUI={false}
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
          onClick={(ev) => {
            if (centerPinMode || !ev.detail.latLng) return;
            void handleManualPinAt(ev.detail.latLng);
          }}
          onCameraChanged={(ev) => {
            setCameraCenter(ev.detail.center);
          }}
        >
          <AdvancedMarker position={STORE_ORIGIN} title="KOJI SPACE · Griya Shanta Blk. K No. 360">
            <Pin
              background={KojiThemeService.getCssVar('--koji-green')}
              borderColor={KojiThemeService.getCssVar('--koji-forest-deep')}
              glyphColor={KojiThemeService.getCssVar('--koji-warm-white')}
              scale={1}
            />
          </AdvancedMarker>

          {!centerPinMode && (
            <AdvancedMarker
              position={destination}
              draggable={true}
              title="Titik Pengiriman (Geser untuk akurasi)"
              onDragEnd={(ev) => {
                const pos = ev.latLng;
                if (!pos) return;
                void handleManualPinAt({ lat: pos.lat(), lng: pos.lng() });
              }}
            >
              <Pin
                background={KojiThemeService.getCssVar('--koji-cta')}
                borderColor={KojiThemeService.getCssVar('--koji-cta-deep')}
                glyphColor="white"
                scale={1.1}
              />
            </AdvancedMarker>
          )}
        </GoogleMap>

        <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none z-10">
          <div className="inline-flex p-0.5 rounded-full glassmorphism bg-white/88 shadow-md pointer-events-auto">
            <button
              type="button"
              onClick={() => setMapTypeId('roadmap')}
              className={`px-2.5 py-1 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 transition-colors ${
                mapTypeId === 'roadmap' ? 'bg-koji-green text-white' : 'text-koji-ink/75'
              }`}
            >
              <Layers className="w-3 h-3" />
              Maps
            </button>
            <button
              type="button"
              onClick={() => setMapTypeId('hybrid')}
              className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors ${
                mapTypeId === 'hybrid' ? 'bg-koji-green text-white' : 'text-koji-ink/75'
              }`}
            >
              Satelit
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !centerPinMode;
              setCenterPinMode(next);
              if (next && map) {
                map.panTo(destination);
              }
            }}
            className={`px-2.5 py-1 rounded-full border shadow-md text-[10px] font-bold inline-flex items-center gap-1 pointer-events-auto transition-colors ${
              centerPinMode
                ? 'bg-koji-cta border-koji-cta text-white'
                : 'bg-white/95 border-koji-border text-koji-green'
            }`}
          >
            <Navigation className="w-3 h-3" />
            {centerPinMode ? 'Pin Tengah Aktif' : 'Atur Pin Tengah'}
          </button>
        </div>

        {centerPinMode && (
          <>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
              <div className="-translate-y-4 flex flex-col items-center">
                <div className="w-7 h-7 rounded-full bg-koji-cta text-white border-2 border-white shadow-lg flex items-center justify-center">
                  <MapPin className="w-3.5 h-3.5" />
                </div>
                <div className="w-2 h-2 rounded-full bg-koji-green/60 mt-0.5" />
              </div>
            </div>
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10">
              <button
                type="button"
                onClick={() => {
                  setCenterPinMode(false);
                  void handleManualPinAt(cameraCenter);
                  showToast('Titik pengiriman diperbarui');
                }}
                className="px-3.5 py-1.5 rounded-full bg-koji-cta text-white text-[11px] font-bold shadow-lg flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                Tetapkan Titik Ini
              </button>
            </div>
          </>
        )}

        {!centerPinMode && (
          <div className="absolute left-2.5 bottom-2.5 px-2.5 py-1 rounded-xl glassmorphism bg-white/90 shadow-sm text-[10px] font-bold text-koji-ink tabular-nums z-10 flex items-center gap-1.5">
            {isComputingRoute ? (
              <Loader2 className="w-3 h-3 animate-spin text-koji-green" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-koji-cta" />
            )}
            <span>
              {metrics.distanceKm} km · ± {metrics.etaMinutes} min · {formatRupiah(metrics.fee)}
            </span>
          </div>
        )}
      </div>

      {isOutOfCoverage && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] space-y-1">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Di Luar Jangkauan Kurir Koji ({MAX_DELIVERY_RADIUS_KM} km)</span>
          </div>
          <button
            type="button"
            onClick={onFallbackTakeaway}
            className="text-[11px] font-bold underline text-koji-green"
          >
            Ubah ke Mode Takeaway →
          </button>
        </div>
      )}

      {/* Selected Address Summary & Courier Notes */}
      <div className="p-3 rounded-2xl bg-koji-canvas border border-koji-border space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-koji-cta shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-koji-ink/60">Lokasi Pengiriman</p>
              <p className="text-xs font-bold text-koji-ink leading-snug break-words">
                {searchInput.trim() || 'Klik peta atau cari alamat tujuan'}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-koji-green tabular-nums shrink-0">
            {formatRupiah(metrics.fee)}
          </span>
        </div>

        <input
          type="text"
          value={courierNotes}
          onChange={(e) => setCourierNotes(e.target.value)}
          placeholder="Catatan kurir (contoh: pintu samping, pagar hijau)..."
          className="w-full px-3 py-2 rounded-xl bg-white border border-koji-border-strong text-xs focus:outline-none focus:border-koji-green"
        />
      </div>
    </div>
  );
}

export function OrderModeSelectionView() {
  const {
    fulfillmentMethod,
    setFulfillmentMethod,
    navigate,
    tables,
    selectedTable,
    selectTable,
    takeawayDetails,
    setTakeawayDetails,
    addresses,
    selectedAddress,
    selectAddress,
    addOrUpdateAddress,
    setQrScannerOpen,
    showToast,
    siteConfig,
  } = useKoji();

  // Single-active dropdown state synced with fulfillmentMethod
  const [openMethod, setOpenMethod] = useState<FulfillmentMethod | null>(fulfillmentMethod);

  // Dine In inline state (original area tabs + table selection)
  const [dineInArea, setDineInArea] = useState<'Indoor' | 'Outdoor'>(selectedTable.area);
  const [isTablePicked, setIsTablePicked] = useState<boolean>(Boolean(selectedTable?.number));

  // Takeaway inline state (original pickupMethod, name, phone, pickupTime + custom time)
  const initialIsCustomTime =
    Boolean(takeawayDetails.pickupTime) &&
    !TAKEAWAY_PRESETS.includes(takeawayDetails.pickupTime as (typeof TAKEAWAY_PRESETS)[number]) &&
    !takeawayDetails.pickupTime.toLowerCase().includes('secepatnya');
  const initialTimeMatch = takeawayDetails.pickupTime.match(/(\d{2})[.:](\d{2})/);
  const [customTimeMode, setCustomTimeMode] = useState<boolean>(initialIsCustomTime);
  const [scheduledTime, setScheduledTime] = useState<string>(
    initialTimeMatch ? `${initialTimeMatch[1]}:${initialTimeMatch[2]}` : '16:30'
  );

  // Shipping inline state
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [destination, setDestination] = useState<google.maps.LatLngLiteral>({
    lat: selectedAddress.lat || -7.9345,
    lng: selectedAddress.lng || 112.6258,
  });
  const [searchInput, setSearchInput] = useState(selectedAddress.street);
  const [courierNotes, setCourierNotes] = useState(selectedAddress.courierNotes);
  const [metrics, setMetrics] = useState({
    distanceKm: selectedAddress.distanceKm || 2.8,
    fee: selectedAddress.fee || 12000,
    etaMinutes: selectedAddress.etaMinutes || 25,
  });

  // Validation error feedback
  const [validationError, setValidationError] = useState<{
    method: FulfillmentMethod;
    message: string;
  } | null>(null);

  const dineInRef = useRef<HTMLDivElement | null>(null);
  const takeawayRef = useRef<HTMLDivElement | null>(null);
  const shippingRef = useRef<HTMLDivElement | null>(null);

  // Sync if QR scanner or external trigger updates fulfillmentMethod/selectedTable
  useEffect(() => {
    setOpenMethod(fulfillmentMethod);
    if (fulfillmentMethod === 'dine_in' && selectedTable?.number) {
      setDineInArea(selectedTable.area);
      setIsTablePicked(true);
      setValidationError((prev) => (prev?.method === 'dine_in' ? null : prev));
    }
  }, [fulfillmentMethod, selectedTable]);

  const handleToggleDropdown = (method: FulfillmentMethod) => {
    setValidationError(null);
    if (openMethod === method) {
      setOpenMethod(null);
    } else {
      setFulfillmentMethod(method);
      setOpenMethod(method);
    }
  };

  const handleUpdateDestination = useCallback(
    (coords: google.maps.LatLngLiteral, resolvedAddress?: string) => {
      setDestination(coords);
      if (resolvedAddress !== undefined) {
        setSearchInput(resolvedAddress);
        selectAddress({
          ...selectedAddress,
          street: resolvedAddress,
          lat: coords.lat,
          lng: coords.lng,
          courierNotes,
          distanceKm: metrics.distanceKm,
          fee: metrics.fee,
          etaMinutes: metrics.etaMinutes,
        });
      }
      setValidationError(null);
    },
    [courierNotes, metrics.distanceKm, metrics.etaMinutes, metrics.fee, selectAddress, selectedAddress]
  );

  const handleRouteMetrics = useCallback(
    (next: { distanceKm: number; fee: number; etaMinutes: number }) => {
      setMetrics(next);
    },
    []
  );

  const handleSelectSavedAddress = useCallback(
    (addr: DeliveryAddress) => {
      setDestination({ lat: addr.lat, lng: addr.lng });
      setSearchInput(addr.street);
      setCourierNotes(addr.courierNotes);
      setMetrics({
        distanceKm: addr.distanceKm,
        fee: addr.fee,
        etaMinutes: addr.etaMinutes,
      });
      selectAddress(addr);
      setValidationError(null);
    },
    [selectAddress]
  );

  const filteredTables = tables.filter((t) => t.area === dineInArea);

  const handleContinue = () => {
    if (fulfillmentMethod === 'dine_in') {
      if (!isTablePicked || !selectedTable?.number) {
        setOpenMethod('dine_in');
        const msg = 'Pilih nomor meja terlebih dahulu atau scan QR meja.';
        setValidationError({ method: 'dine_in', message: msg });
        showToast(msg, 'error');
        dineInRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      setFulfillmentMethod('dine_in');
      navigate('catalog');
      return;
    }

    if (fulfillmentMethod === 'takeaway') {
      if (!takeawayDetails.customerName.trim() || !takeawayDetails.phone.trim()) {
        setOpenMethod('takeaway');
        const msg = 'Lengkapi nama pengambil dan nomor HP terlebih dahulu.';
        setValidationError({ method: 'takeaway', message: msg });
        showToast(msg, 'error');
        takeawayRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (customTimeMode) {
        if (!scheduledTime || !isWithinOperatingHours(scheduledTime)) {
          setOpenMethod('takeaway');
          const msg = 'Pilih waktu pengambilan antara 07.00 – 22.00 WIB.';
          setValidationError({ method: 'takeaway', message: msg });
          showToast(msg, 'error');
          takeawayRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        setTakeawayDetails({
          ...takeawayDetails,
          pickupTime: `Pukul ${scheduledTime.replace(':', '.')} WIB`,
        });
      }
      setFulfillmentMethod('takeaway');
      navigate('catalog');
      return;
    }

    if (fulfillmentMethod === 'shipping') {
      const streetVal = searchInput.trim() || selectedAddress.street.trim();
      if (!streetVal) {
        setOpenMethod('shipping');
        const msg = 'Tentukan alamat pengiriman terlebih dahulu sebelum melanjutkan.';
        setValidationError({ method: 'shipping', message: msg });
        showToast(msg, 'error');
        shippingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (metrics.distanceKm > MAX_DELIVERY_RADIUS_KM) {
        setOpenMethod('shipping');
        const msg = `Jarak (${metrics.distanceKm} km) melebihi batas layanan ${MAX_DELIVERY_RADIUS_KM} km.`;
        setValidationError({ method: 'shipping', message: msg });
        showToast(msg, 'error');
        shippingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      const updated: DeliveryAddress = {
        ...selectedAddress,
        id: selectedAddress.id || `addr-${Date.now()}`,
        street: streetVal,
        courierNotes,
        lat: destination.lat,
        lng: destination.lng,
        distanceKm: metrics.distanceKm,
        fee: metrics.fee,
        etaMinutes: metrics.etaMinutes,
      };
      addOrUpdateAddress(updated);
      navigate('catalog');
    }
  };

  const modes = [
    {
      id: 'dine_in' as const,
      title: 'Dine In',
      subtitle: 'Pilih nomor meja',
      summary: isTablePicked ? `Meja ${selectedTable.number} (${selectedTable.area})` : 'Belum pilih meja',
      image: siteConfig.photos.spaceInterior,
      icon: Utensils,
    },
    {
      id: 'takeaway' as const,
      title: 'Takeaway',
      subtitle: 'Ambil sendiri di counter',
      summary: `${takeawayDetails.pickupMethod} · ${takeawayDetails.pickupTime || 'Ambil Sekarang'}`,
      image: siteConfig.photos.catalogBanner,
      icon: ShoppingBag,
    },
    {
      id: 'shipping' as const,
      title: 'Shipping',
      subtitle: 'Antar ke lokasi Anda',
      summary: searchInput.trim() || selectedAddress.street || 'Tentukan alamat',
      image: siteConfig.photos.heroCombo,
      icon: Truck,
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-8 pb-28 space-y-4 lg:space-y-5">
      {/* Original Mobile Header */}
      <div className="flex items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={() => navigate('home')}
          aria-label="Kembali"
          className="w-10 h-10 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-1.5">
          <KojiLogoMark
            variant={siteConfig.branding.logoVariant}
            customLogoUrl={siteConfig.branding.customLogoUrl}
            className="w-6 h-6"
          />
          <div className="font-display font-extrabold text-xs leading-[0.95] text-koji-green">
            {siteConfig.branding.brandPrefix.toUpperCase()}
            <span className="block">{siteConfig.branding.brandBold.toUpperCase()}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('home')}
          aria-label="Home"
          className="w-10 h-10 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink"
        >
          <Home className="w-4 h-4" />
        </button>
      </div>

      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-koji-ink">
          Pilih Metode Order
        </h1>
        <p className="text-xs sm:text-sm text-koji-ink/65 mt-0.5">
          Nikmati Koji dengan cara favoritmu
        </p>
      </div>

      {/* Original 3 Photo Cards converted into Single-Active Accordion Dropdowns */}
      <div className="space-y-3">
        {modes.map((m) => {
          const Icon = m.icon;
          const active = fulfillmentMethod === m.id;
          const isOpen = openMethod === m.id;
          const hasError = validationError?.method === m.id;
          const sectionRef =
            m.id === 'dine_in' ? dineInRef : m.id === 'takeaway' ? takeawayRef : shippingRef;

          return (
            <div
              key={m.id}
              ref={sectionRef}
              className={`w-full relative rounded-[20px] overflow-hidden border bg-white transition-all duration-300 ${
                hasError
                  ? 'border-koji-vermilion ring-2 ring-koji-vermilion/25'
                  : active
                  ? 'border-koji-green ring-2 ring-koji-cta/25'
                  : 'border-koji-border hover:border-koji-green/45'
              }`}
            >
              {/* Original Photo Card Header Button */}
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => handleToggleDropdown(m.id)}
                className="w-full text-left relative h-24 sm:h-26 flex items-center justify-between pr-4 transition-colors hover:bg-koji-canvas/35"
              >
                <div className="relative w-32 sm:w-44 h-full shrink-0 overflow-hidden bg-black">
                  <img
                    src={m.image}
                    alt={m.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/25 to-transparent" />
                </div>

                <div className="relative z-10 -ml-6 w-12 h-12 rounded-full bg-white border border-koji-border shadow-md flex items-center justify-center text-koji-green shrink-0">
                  <Icon className="w-5 h-5" />
                </div>

                <div className="flex-1 pl-3 pr-2 min-w-0">
                  <h2 className="font-display font-bold text-base sm:text-lg text-koji-ink leading-tight">
                    {m.title}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-koji-ink/65 truncate mt-0.5">
                    {isOpen ? m.subtitle : m.summary}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {active && (
                    <span className="w-6 h-6 rounded-full bg-koji-cta text-white flex items-center justify-center shadow-sm">
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    </span>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 text-koji-ink/70 transition-transform duration-300 ease-out ${
                      isOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                </div>
              </button>

              {/* Smooth Inline Dropdown Panel */}
              <div
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="border-t border-koji-border px-4 py-4 space-y-3.5 bg-white">
                    {/* A. ORIGINAL DINE IN CONCEPT (Inline Dropdown) */}
                    {m.id === 'dine_in' && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-display font-bold text-sm text-koji-ink">
                              Pilih Nomor Meja
                            </p>
                            <p className="text-[11px] text-koji-ink/60">
                              Scan QR atau pilih meja yang tersedia
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setQrScannerOpen(true)}
                            className="px-3 py-2 rounded-full bg-koji-canvas border border-koji-border hover:border-koji-green flex items-center gap-1.5 text-koji-green text-xs font-semibold shrink-0 transition-colors"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Scan QR Meja</span>
                          </button>
                        </div>

                        {/* Area Tabs: Indoor / Outdoor */}
                        <div className="grid grid-cols-2 gap-1.5 p-1 bg-koji-canvas rounded-full border border-koji-border">
                          <button
                            type="button"
                            onClick={() => setDineInArea('Indoor')}
                            className={`py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                              dineInArea === 'Indoor' ? 'bg-koji-green text-white' : 'text-koji-ink/70'
                            }`}
                          >
                            <Home className="w-3.5 h-3.5" />
                            Indoor
                          </button>
                          <button
                            type="button"
                            onClick={() => setDineInArea('Outdoor')}
                            className={`py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                              dineInArea === 'Outdoor' ? 'bg-koji-green text-white' : 'text-koji-ink/70'
                            }`}
                          >
                            <TreePine className="w-3.5 h-3.5" />
                            Outdoor
                          </button>
                        </div>

                        {/* 3-Column Table Grid */}
                        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                          {filteredTables.map((t) => {
                            const isSelected = isTablePicked && selectedTable.id === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                disabled={!t.available}
                                onClick={() => {
                                  if (isSelected) {
                                    setIsTablePicked(false);
                                    return;
                                  }
                                  selectTable(t);
                                  setIsTablePicked(true);
                                  setValidationError(null);
                                }}
                                className={`relative py-3 px-2 rounded-2xl border text-center transition-all ${
                                  !t.available
                                    ? 'bg-koji-muted border-koji-border opacity-50 cursor-not-allowed'
                                    : isSelected
                                    ? 'bg-koji-sage border-koji-green ring-1 ring-koji-green'
                                    : 'bg-white border-koji-border hover:border-koji-green/40'
                                }`}
                              >
                                {isSelected && (
                                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-koji-green text-white flex items-center justify-center border-2 border-white">
                                    <Check className="w-3 h-3" />
                                  </span>
                                )}
                                <p className="font-display font-extrabold text-sm sm:text-base text-koji-ink tabular-nums">
                                  {t.number}
                                </p>
                                <p className="text-[10px] text-koji-ink/65 mt-0.5">
                                  {t.available ? 'Tersedia' : 'Terisi'}
                                </p>
                              </button>
                            );
                          })}
                        </div>

                        {/* Selected Table Info Strip */}
                        <div className="bg-koji-canvas rounded-2xl border border-koji-border p-2.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green shrink-0">
                              <Utensils className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-display font-bold text-xs text-koji-ink truncate">
                                {isTablePicked
                                  ? `Meja ${selectedTable.number} · ${selectedTable.area}`
                                  : 'Belum ada meja dipilih'}
                              </p>
                              <p className="text-[10px] text-koji-ink/65 truncate">
                                {isTablePicked
                                  ? selectedTable.seatingType
                                  : 'Pilih salah satu meja atau Scan QR Meja'}
                              </p>
                            </div>
                          </div>
                        </div>

                        {hasError && (
                          <p className="text-xs font-medium text-koji-vermilion flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{validationError.message}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* B. ORIGINAL TAKEAWAY CONCEPT (Inline Dropdown) */}
                    {m.id === 'takeaway' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2.5">
                          {(['Self Service', 'Pick Up at Bar'] as const).map((method) => {
                            const activeMethod = takeawayDetails.pickupMethod === method;
                            return (
                              <button
                                key={method}
                                type="button"
                                onClick={() =>
                                  setTakeawayDetails({ ...takeawayDetails, pickupMethod: method })
                                }
                                className={`p-3 rounded-2xl border text-left transition-colors ${
                                  activeMethod
                                    ? 'bg-koji-sage border-koji-green'
                                    : 'bg-white border-koji-border'
                                }`}
                              >
                                <p className="font-display font-bold text-xs sm:text-sm text-koji-green">
                                  {method}
                                </p>
                                <p className="text-[10px] sm:text-xs text-koji-ink/65 mt-0.5">
                                  {method === 'Self Service'
                                    ? 'Ambil di rak pick-up'
                                    : 'Ambil di meja bar'}
                                </p>
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold mb-1">
                              Nama Pengambil
                            </label>
                            <input
                              type="text"
                              value={takeawayDetails.customerName}
                              onChange={(e) => {
                                setValidationError(null);
                                setTakeawayDetails({
                                  ...takeawayDetails,
                                  customerName: e.target.value,
                                });
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold mb-1">Nomor HP</label>
                            <input
                              type="tel"
                              value={takeawayDetails.phone}
                              onChange={(e) => {
                                setValidationError(null);
                                setTakeawayDetails({ ...takeawayDetails, phone: e.target.value });
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold mb-1.5">
                            Waktu Pengambilan
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {TAKEAWAY_PRESETS.map((slot) => {
                              const selectedSlot =
                                !customTimeMode &&
                                (takeawayDetails.pickupTime === slot ||
                                  (slot === 'Ambil Sekarang (±15 mnt)' &&
                                    takeawayDetails.pickupTime.toLowerCase().includes('secepatnya')));
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  onClick={() => {
                                    setCustomTimeMode(false);
                                    setValidationError(null);
                                    setTakeawayDetails({ ...takeawayDetails, pickupTime: slot });
                                  }}
                                  className={`py-2 px-2.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                                    selectedSlot
                                      ? 'bg-koji-green text-white border-koji-green'
                                      : 'bg-koji-canvas text-koji-ink border-koji-border-strong'
                                  }`}
                                >
                                  {slot}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => {
                                setCustomTimeMode(true);
                                setValidationError(null);
                                setTakeawayDetails({
                                  ...takeawayDetails,
                                  pickupTime: `Pukul ${scheduledTime.replace(':', '.')} WIB`,
                                });
                              }}
                              className={`py-2 px-2.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                                customTimeMode
                                  ? 'bg-koji-green text-white border-koji-green'
                                  : 'bg-koji-canvas text-koji-ink border-koji-border-strong'
                              }`}
                            >
                              Atur Waktu Ambil
                            </button>
                          </div>

                          {customTimeMode && (
                            <div className="mt-2.5 p-3 rounded-xl bg-koji-canvas border border-koji-border flex items-center justify-between gap-3">
                              <span className="text-xs font-semibold text-koji-ink/75 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-koji-green" />
                                Pilih Waktu (07.00–22.00)
                              </span>
                              <input
                                type="time"
                                min="07:00"
                                max="22:00"
                                value={scheduledTime}
                                onChange={(e) => {
                                  setValidationError(null);
                                  setScheduledTime(e.target.value);
                                  setTakeawayDetails({
                                    ...takeawayDetails,
                                    pickupTime: e.target.value
                                      ? `Pukul ${e.target.value.replace(':', '.')} WIB`
                                      : '',
                                  });
                                }}
                                className="px-3 py-1.5 rounded-lg bg-white border border-koji-border-strong text-sm font-bold tabular-nums text-koji-ink"
                              />
                            </div>
                          )}
                        </div>

                        <div className="p-3 rounded-2xl bg-koji-sage text-[11px] text-koji-green flex items-center gap-2">
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>Nomor antrean muncul setelah QRIS terverifikasi lunas.</span>
                        </div>

                        {hasError && (
                          <p className="text-xs font-medium text-koji-vermilion flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{validationError.message}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* C. ORIGINAL SHIPPING CONCEPT (Inline Dropdown with Google Maps + Saved Addresses) */}
                    {m.id === 'shipping' && (
                      <div className="space-y-3">
                        {mapsApiKey ? (
                          <APIProvider
                            apiKey={mapsApiKey}
                            language="id"
                            region="ID"
                            libraries={['places', 'routes', 'marker']}
                          >
                            <ShippingInlineMap
                              destination={destination}
                              onUpdateDestination={handleUpdateDestination}
                              onRouteMetrics={handleRouteMetrics}
                              searchInput={searchInput}
                              setSearchInput={(val) => {
                                setSearchInput(val);
                                setValidationError(null);
                              }}
                              savedAddresses={addresses}
                              selectedAddress={selectedAddress}
                              onSelectSavedAddress={handleSelectSavedAddress}
                              courierNotes={courierNotes}
                              setCourierNotes={setCourierNotes}
                              metrics={metrics}
                              onFallbackTakeaway={() => {
                                setFulfillmentMethod('takeaway');
                                setOpenMethod('takeaway');
                              }}
                              showToast={showToast}
                            />
                          </APIProvider>
                        ) : (
                          <div className="space-y-2.5">
                            {addresses.length > 0 && (
                              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                                {addresses.map((addr) => (
                                  <button
                                    key={addr.id}
                                    type="button"
                                    onClick={() => handleSelectSavedAddress(addr)}
                                    className={`px-3 py-1.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                                      selectedAddress.id === addr.id
                                        ? 'bg-koji-sage border-koji-green text-koji-green font-semibold'
                                        : 'bg-white border-koji-border text-koji-ink'
                                    }`}
                                  >
                                    <Home className="w-3 h-3 text-koji-green" />
                                    <span className="font-semibold">{addr.label}:</span>
                                    <span>{addr.street}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                            <div>
                              <label className="block text-[11px] font-semibold mb-1">
                                Alamat Pengiriman
                              </label>
                              <input
                                type="text"
                                value={searchInput}
                                onChange={(e) => {
                                  setSearchInput(e.target.value);
                                  setValidationError(null);
                                }}
                                placeholder="Masukkan alamat lengkap pengiriman..."
                                className="w-full px-3 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold mb-1">
                                Catatan untuk Kurir (Opsional)
                              </label>
                              <input
                                type="text"
                                value={courierNotes}
                                onChange={(e) => setCourierNotes(e.target.value)}
                                placeholder="Contoh: Pintu samping, pagar hijau..."
                                className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                              />
                            </div>
                          </div>
                        )}

                        {hasError && (
                          <p className="text-xs font-medium text-koji-vermilion flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{validationError.message}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* STICKY Bottom Primary Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-koji-canvas/92 backdrop-blur-md border-t border-koji-border px-4 sm:px-6 lg:px-8 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto lg:flex lg:justify-end">
          <button
            type="button"
            onClick={handleContinue}
            className="w-full lg:w-auto lg:px-10 py-3.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover active:scale-[0.99] text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-koji-cta/25 transition-all"
          >
            <span>Lanjutkan</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function DineInView() {
  const { tables, selectedTable, selectTable, navigate, showToast, siteConfig } = useKoji();
  const [area, setArea] = useState<'Indoor' | 'Outdoor'>(selectedTable.area);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [manualTable, setManualTable] = useState('');

  const filteredTables = tables.filter((t) => t.area === area);

  const handleManualOrScan = (tableCode: string) => {
    const clean = tableCode.trim().toUpperCase();
    const match = tables.find((t) => t.number.toUpperCase() === clean);
    if (!match) {
      showToast(`Nomor meja "${clean}" tidak ditemukan`, 'error');
      return;
    }
    if (!match.available) {
      showToast(`Meja ${match.number} sedang tidak tersedia`, 'error');
      return;
    }
    setArea(match.area);
    selectTable(match);
    setQrModalOpen(false);
    showToast(`Meja ${match.number} (${match.area}) terhubung otomatis`);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-12 space-y-3.5 lg:space-y-5">
      {/* Header matching Reference Image 5 (Middle screen) */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('order_mode')}
          className="w-10 h-10 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display font-bold text-base sm:text-xl text-koji-ink">Dine In</h1>
        <button
          type="button"
          onClick={() => setQrModalOpen(true)}
          aria-label="Scan QR Meja"
          className="w-10 h-10 sm:w-auto sm:px-4 rounded-full bg-white border border-koji-border flex items-center justify-center gap-2 text-koji-green"
        >
          <QrCode className="w-4 h-4" />
          <span className="hidden sm:inline text-xs font-semibold">Scan QR Meja</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
        <div className="lg:col-span-5 space-y-3.5">
          {/* Banner */}
          <div className="relative rounded-[20px] overflow-hidden h-36 sm:h-52 border border-black/15 bg-black">
            <img
              src={area === 'Outdoor' ? siteConfig.photos.gardenOutdoor : siteConfig.photos.spaceInterior}
              alt={`Dine In ${area}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
            <div className="absolute bottom-3.5 left-4 right-4 text-white">
              <h2 className="font-display font-bold text-xl sm:text-2xl">Pilih Nomor Meja</h2>
              <p className="text-[11px] sm:text-xs text-koji-cream/85">
                Scan QR atau pilih meja yang tersedia
              </p>
            </div>
          </div>

          {/* Selected Table Preview Card */}
          <div className="hidden lg:flex bg-white rounded-2xl border border-koji-border p-3 items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-koji-canvas border border-koji-border flex items-center justify-center text-koji-green shrink-0">
                <Utensils className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-koji-ink truncate">
                  Meja {selectedTable.number} · {selectedTable.area}
                </p>
                <p className="text-xs text-koji-ink/65 truncate">
                  {selectedTable.seatingType}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-3.5">
          {/* Area Tabs: Indoor / Outdoor */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-full border border-koji-border">
            <button
              type="button"
              onClick={() => setArea('Indoor')}
              className={`py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                area === 'Indoor' ? 'bg-koji-green text-white' : 'text-koji-ink/70'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              Indoor
            </button>
            <button
              type="button"
              onClick={() => setArea('Outdoor')}
              className={`py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                area === 'Outdoor' ? 'bg-koji-green text-white' : 'text-koji-ink/70'
              }`}
            >
              <TreePine className="w-3.5 h-3.5" />
              Outdoor
            </button>
          </div>

          {/* 3-Column Table Grid matching Reference Image 5 */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {filteredTables.map((t) => {
              const isSelected = selectedTable.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={!t.available}
                  onClick={() => selectTable(t)}
                  className={`relative py-3.5 sm:py-4 px-2 rounded-2xl border text-center transition-all ${
                    !t.available
                      ? 'bg-koji-muted border-koji-border opacity-50 cursor-not-allowed'
                      : isSelected
                      ? 'bg-koji-sage border-koji-green ring-1 ring-koji-green'
                      : 'bg-white border-koji-border hover:border-koji-green/40'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-koji-green text-white flex items-center justify-center border-2 border-white">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                  <p className="font-display font-extrabold text-base sm:text-lg text-koji-ink tabular-nums">
                    {t.number}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-koji-ink/65 mt-0.5">
                    {t.available ? 'Tersedia' : 'Terisi'}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Table Preview Card (Mobile) */}
          <div className="lg:hidden bg-white rounded-2xl border border-koji-border p-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-koji-canvas border border-koji-border flex items-center justify-center text-koji-green shrink-0">
                <Utensils className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-xs text-koji-ink truncate">
                  Meja {selectedTable.number} · {selectedTable.area}
                </p>
                <p className="text-[10px] text-koji-ink/65 truncate">
                  Lokasi: Area {selectedTable.area}
                </p>
              </div>
            </div>
            <img
              src={area === 'Outdoor' ? siteConfig.photos.gardenOutdoor : siteConfig.photos.spaceInterior}
              alt="Area"
              referrerPolicy="no-referrer"
              className="w-16 h-11 rounded-xl object-cover shrink-0"
            />
          </div>

          <button
            type="button"
            onClick={() => navigate('catalog')}
            className="w-full py-3.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-koji-cta/25 transition-colors"
          >
            Konfirmasi Meja
          </button>
        </div>
      </div>

      {qrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-koji-forest-deep/50 backdrop-blur-xs"
            onClick={() => setQrModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-[360px] glassmorphism bg-white/90 rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-koji-green">
                Scan QR atau Input Meja
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="w-8 h-8 rounded-full bg-koji-canvas flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-2xl bg-koji-green text-white text-center space-y-2.5">
              <QrCode className="w-12 h-12 mx-auto text-koji-cta" />
              <div className="flex flex-wrap justify-center gap-1.5">
                {['01', '02', 'VIP-01', '08 OUT'].map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleManualOrScan(code)}
                    className="px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-semibold"
                  >
                    Meja {code}
                  </button>
                ))}
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleManualOrScan(manualTable);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={manualTable}
                onChange={(e) => setManualTable(e.target.value)}
                placeholder="Nomor meja..."
                className="flex-1 px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-koji-cta text-white text-xs font-semibold"
              >
                Pilih
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function TakeawayView() {
  const { takeawayDetails, setTakeawayDetails, setFulfillmentMethod, navigate } = useKoji();

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setFulfillmentMethod('takeaway');
    navigate('catalog');
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-12 space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('order_mode')}
          className="w-10 h-10 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display font-bold text-lg sm:text-2xl text-koji-green">Takeaway</h1>
          <p className="text-[11px] sm:text-xs text-koji-ink/65">
            Ambil langsung tanpa antre meja
          </p>
        </div>
      </div>

      <form onSubmit={handleConfirm} className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
          {(['Self Service', 'Pick Up at Bar'] as const).map((method) => {
            const active = takeawayDetails.pickupMethod === method;
            return (
              <button
                key={method}
                type="button"
                onClick={() => setTakeawayDetails({ ...takeawayDetails, pickupMethod: method })}
                className={`p-3.5 sm:p-4 rounded-2xl border text-left transition-colors ${
                  active ? 'bg-koji-sage border-koji-green' : 'bg-white border-koji-border'
                }`}
              >
                <p className="font-display font-bold text-xs sm:text-sm text-koji-green">{method}</p>
                <p className="text-[10px] sm:text-xs text-koji-ink/65 mt-1">
                  {method === 'Self Service' ? 'Ambil di rak pick-up' : 'Ambil di meja bar'}
                </p>
              </button>
            );
          })}
        </div>

        <div className="koji-card p-4 sm:p-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">Nama Pengambil</label>
              <input
                type="text"
                required
                value={takeawayDetails.customerName}
                onChange={(e) =>
                  setTakeawayDetails({ ...takeawayDetails, customerName: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Nomor HP</label>
              <input
                type="tel"
                required
                value={takeawayDetails.phone}
                onChange={(e) => setTakeawayDetails({ ...takeawayDetails, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1.5">Waktu Pengambilan</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {['Secepatnya (10–15 mnt)', '15 Menit Lagi', '30 Menit Lagi', '1 Jam Lagi'].map(
                (slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTakeawayDetails({ ...takeawayDetails, pickupTime: slot })}
                    className={`py-2 px-2 rounded-xl text-[11px] font-semibold border ${
                      takeawayDetails.pickupTime === slot
                        ? 'bg-koji-green text-white border-koji-green'
                        : 'bg-koji-canvas text-koji-ink border-koji-border-strong'
                    }`}
                  >
                    {slot}
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-koji-sage text-[11px] sm:text-xs text-koji-green flex items-center gap-2.5">
          <Clock className="w-4 h-4 shrink-0" />
          <span>Nomor antrean muncul setelah QRIS terverifikasi lunas.</span>
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-koji-cta/25"
        >
          Lanjut ke Menu
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

function haversineDistanceKm(a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))).toFixed(1));
}

function calculateDeliveryPricing(distanceKm: number, travelDurationMin?: number) {
  const safeDist = Math.max(0.5, Number(distanceKm.toFixed(1)));
  const fee = Math.max(6000, Math.round((6000 + safeDist * 2200) / 1000) * 1000);
  const etaMinutes = travelDurationMin
    ? Math.max(12, Math.round(travelDurationMin + 10))
    : Math.max(12, Math.round(10 + safeDist * 4.5));
  return { distanceKm: safeDist, fee, etaMinutes };
}

function isQuotaOrAuthError(err: unknown): boolean {
  const msg = String((err as { message?: string; status?: string })?.message || err || '');
  const status = String((err as { status?: string; code?: unknown })?.status || '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuota') ||
    msg.includes('Quota') ||
    msg.includes('429') ||
    status === 'RESOURCE_EXHAUSTED' ||
    status === 'OVER_QUERY_LIMIT'
  );
}

interface ShippingMapWorkspaceProps {
  destination: google.maps.LatLngLiteral;
  onUpdateDestination: (coords: google.maps.LatLngLiteral, resolvedAddress?: string) => void;
  onRouteMetrics: (metrics: { distanceKm: number; fee: number; etaMinutes: number }) => void;
  searchInput: string;
  setSearchInput: (value: string) => void;
  savedAddresses: DeliveryAddress[];
  courierNotes: string;
  setCourierNotes: (value: string) => void;
  metrics: { distanceKm: number; fee: number; etaMinutes: number };
  onConfirm: (e: React.FormEvent) => void;
  onBack: () => void;
  onFallbackTakeaway: () => void;
  showToast: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

function ShippingMapWorkspace({
  destination,
  onUpdateDestination,
  onRouteMetrics,
  searchInput,
  setSearchInput,
  savedAddresses,
  courierNotes,
  setCourierNotes,
  metrics,
  onConfirm,
  onBack,
  onFallbackTakeaway,
  showToast,
}: ShippingMapWorkspaceProps) {
  const map = useMap('koji-shipping-map');
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [centerPinMode, setCenterPinMode] = useState(false);
  const [cameraCenter, setCameraCenter] = useState<google.maps.LatLngLiteral>(destination);

  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [isReversing, setIsReversing] = useState(false);
  const [isComputingRoute, setIsComputingRoute] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const skipNextAutocompleteRef = useRef(false);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const fitOnNextRouteRef = useRef(true);

  const isOutOfCoverage = metrics.distanceKm > MAX_DELIVERY_RADIUS_KM;

  const reverseGeocodeCoords = useCallback(
    async (coords: google.maps.LatLngLiteral) => {
      setIsReversing(true);
      try {
        const res = await fetch(
          `/api/maps/reverse?lat=${encodeURIComponent(coords.lat)}&lng=${encodeURIComponent(coords.lng)}`
        );
        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          return `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
        }
        const data = (await res.json().catch(() => null)) as {
          formattedAddress?: string;
          fallbackAddress?: string;
          quotaExceeded?: boolean;
        } | null;
        if (data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (data?.formattedAddress) {
          skipNextAutocompleteRef.current = true;
          setSearchInput(data.formattedAddress);
          return data.formattedAddress;
        }
        if (data?.fallbackAddress) {
          skipNextAutocompleteRef.current = true;
          setSearchInput(data.fallbackAddress);
          return data.fallbackAddress;
        }
      } catch {
        const fallback = `Titik Peta (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;
        skipNextAutocompleteRef.current = true;
        setSearchInput(fallback);
        return fallback;
      } finally {
        setIsReversing(false);
      }
      return undefined;
    },
    [setSearchInput]
  );

  // Autocomplete predictions using modern Places API (AutocompleteSuggestion + SessionToken)
  useEffect(() => {
    if (!placesLib) return;
    if (skipNextAutocompleteRef.current) {
      skipNextAutocompleteRef.current = false;
      return;
    }

    const trimmed = searchInput.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        setIsSearchingPlaces(true);
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const { AutocompleteSuggestion } = placesLib;
        const { suggestions: fetched } =
          await AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            includedRegionCodes: ['id'],
            language: 'id',
            region: 'id',
            locationBias: {
              center: STORE_ORIGIN,
              radius: 35000,
            },
          });
        setSuggestions(fetched || []);
        setShowSuggestions(true);
      } catch (err) {
        if (isQuotaOrAuthError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSuggestions([]);
      } finally {
        setIsSearchingPlaces(false);
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [placesLib, searchInput]);

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!suggestion.placePrediction) return;
    setShowSuggestions(false);
    setSuggestions([]);
    setIsSearchingPlaces(true);

    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });
      // Reset session token after Place details fetch
      sessionTokenRef.current = null;

      if (place.location) {
        const coords: google.maps.LatLngLiteral = {
          lat: place.location.lat(),
          lng: place.location.lng(),
        };
        const label =
          place.displayName &&
          place.formattedAddress &&
          !place.formattedAddress.toLowerCase().includes(place.displayName.toLowerCase())
            ? `${place.displayName}, ${place.formattedAddress}`
            : place.formattedAddress || place.displayName || searchInput;

        skipNextAutocompleteRef.current = true;
        fitOnNextRouteRef.current = true;
        setSearchInput(label);
        onUpdateDestination(coords, label);

        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else {
            map.panTo(coords);
            map.setZoom(16);
          }
        }
      }
    } catch (err) {
      if (isQuotaOrAuthError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      showToast('Gagal memuat detail lokasi dari Google Maps', 'error');
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  const handleTextSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchInput.trim();
    if (!query || !placesLib) return;

    if (suggestions.length > 0 && showSuggestions) {
      await handleSelectSuggestion(suggestions[0]);
      return;
    }

    setIsSearchingPlaces(true);
    setShowSuggestions(false);
    try {
      const { places } = await placesLib.Place.searchByText({
        textQuery: query,
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        region: 'id',
        language: 'id',
        maxResultCount: 1,
        locationBias: {
          center: STORE_ORIGIN,
          radius: 45000,
        },
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });

      const found = places?.[0];
      if (!found || !found.location) {
        showToast(`Lokasi "${query}" tidak ditemukan. Coba kata kunci lebih spesifik.`, 'info');
        return;
      }

      const coords: google.maps.LatLngLiteral = {
        lat: found.location.lat(),
        lng: found.location.lng(),
      };
      const label =
        found.displayName &&
        found.formattedAddress &&
        !found.formattedAddress.toLowerCase().includes(found.displayName.toLowerCase())
          ? `${found.displayName}, ${found.formattedAddress}`
          : found.formattedAddress || found.displayName || query;

      skipNextAutocompleteRef.current = true;
      fitOnNextRouteRef.current = true;
      setSearchInput(label);
      onUpdateDestination(coords, label);

      if (map) {
        map.panTo(coords);
        map.setZoom(16);
      }
    } catch (err) {
      if (isQuotaOrAuthError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      } else {
        showToast('Tidak dapat mencari alamat saat ini.', 'error');
      }
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  const handleManualPinAt = async (coords: google.maps.LatLngLiteral) => {
    fitOnNextRouteRef.current = false;
    onUpdateDestination(coords);
    await reverseGeocodeCoords(coords);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      showToast('Browser Anda tidak mendukung GPS lokasi', 'error');
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords: google.maps.LatLngLiteral = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        fitOnNextRouteRef.current = true;
        onUpdateDestination(coords);
        if (map) {
          map.panTo(coords);
          map.setZoom(16);
        }
        await reverseGeocodeCoords(coords);
        setIsLocatingGps(false);
        showToast('Lokasi GPS Anda berhasil ditemukan');
      },
      (err) => {
        setIsLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          showToast(
            'Izin akses lokasi ditolak. Geser atau klik titik langsung di peta.',
            'error'
          );
        } else {
          showToast('Gagal mendapatkan koordinat GPS saat ini.', 'error');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Compute driving route via modern Routes API (Route.computeRoutes)
  useEffect(() => {
    const clearPolylines = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    if (!routesLib || !map) {
      const approxDist = haversineDistanceKm(STORE_ORIGIN, destination);
      onRouteMetrics(calculateDeliveryPricing(approxDist));
      return;
    }

    let cancelled = false;
    setIsComputingRoute(true);

    routesLib.Route.computeRoutes({
      origin: STORE_ORIGIN,
      destination,
      travelMode: routesLib.TravelMode.DRIVING,
      fields: ['distanceMeters', 'durationMillis', 'path', 'viewport'],
      language: 'id',
      region: 'id',
      internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
    })
      .then((res) => {
        if (cancelled) return;
        clearPolylines();

        const route = res.routes?.[0];
        if (route) {
          const created = route.createPolylines({
            polylineOptions: {
              strokeColor: KojiThemeService.getCssVar('--koji-green'),
              strokeOpacity: 0.92,
              strokeWeight: 5,
            },
          });
          created.forEach((line) => line.setMap(map));
          polylinesRef.current = created;

          if (fitOnNextRouteRef.current) {
            if (route.viewport) {
              map.fitBounds(route.viewport, 48);
            } else {
              const bounds = new google.maps.LatLngBounds();
              bounds.extend(STORE_ORIGIN);
              bounds.extend(destination);
              map.fitBounds(bounds, 48);
            }
            fitOnNextRouteRef.current = false;
          }

          const distKm =
            typeof route.distanceMeters === 'number'
              ? Math.max(0.5, Number((route.distanceMeters / 1000).toFixed(1)))
              : haversineDistanceKm(STORE_ORIGIN, destination);
          const travelMin =
            typeof route.durationMillis === 'number'
              ? Math.round(route.durationMillis / 60000)
              : undefined;

          onRouteMetrics(calculateDeliveryPricing(distKm, travelMin));
        } else {
          const approxDist = haversineDistanceKm(STORE_ORIGIN, destination);
          onRouteMetrics(calculateDeliveryPricing(approxDist));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (isQuotaOrAuthError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        const approxDist = haversineDistanceKm(STORE_ORIGIN, destination);
        onRouteMetrics(calculateDeliveryPricing(approxDist));
      })
      .finally(() => {
        if (!cancelled) setIsComputingRoute(false);
      });

    return () => {
      cancelled = true;
      clearPolylines();
    };
  }, [routesLib, map, destination, onRouteMetrics]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-12 space-y-3.5 lg:space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="text-center">
          <h1 className="font-display font-bold text-base sm:text-xl text-koji-ink">Pengiriman</h1>
          <p className="text-[10px] sm:text-xs text-koji-ink/60">
            Cari tempat atau geser pin ke titik antar akurat
          </p>
        </div>
        <button
          type="button"
          onClick={handleUseGps}
          disabled={isLocatingGps}
          className="w-10 h-10 sm:w-auto sm:px-4 rounded-full bg-white border border-koji-border hover:border-koji-green flex items-center justify-center gap-1.5 text-koji-green transition-colors"
        >
          {isLocatingGps ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Crosshair className="w-4 h-4" />
          )}
          <span className="hidden sm:inline text-xs font-semibold">
            {isLocatingGps ? 'Mencari GPS...' : 'Gunakan GPS'}
          </span>
        </button>
      </div>

      {/* Places Autocomplete Search & Saved Address Chips */}
      <div className="space-y-2.5 relative z-30">
        <form onSubmit={handleTextSearchSubmit} className="relative flex items-center gap-2">
          <div className="relative flex-1 flex items-center">
            <Search className="w-4 h-4 text-koji-ink/45 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onFocus={() => {
                if (suggestions.length > 0) setShowSuggestions(true);
              }}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Cari nama tempat, jalan, kampus, atau gedung di Indonesia..."
              className="w-full pl-9 pr-10 py-2.5 sm:py-3 rounded-2xl bg-white border border-koji-border focus:border-koji-green focus:outline-none text-xs sm:text-sm shadow-xs"
            />
            {isSearchingPlaces || isReversing ? (
              <Loader2 className="w-4 h-4 text-koji-green animate-spin absolute right-3.5" />
            ) : (
              <MapPin className="w-4 h-4 text-koji-green absolute right-3.5 pointer-events-none" />
            )}
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 sm:py-3 rounded-2xl bg-koji-green hover:bg-koji-forest-deep text-white text-xs sm:text-sm font-semibold shrink-0 transition-colors"
          >
            Cari
          </button>
        </form>

        {/* Live Google Places Autocomplete Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-[48px] sm:top-[52px] bg-white rounded-2xl border border-koji-border shadow-xl overflow-hidden z-40 divide-y divide-koji-muted">
            {suggestions.map((sug, idx) => {
              const mainText = sug.placePrediction?.mainText?.text || sug.placePrediction?.text.text;
              const secondaryText = sug.placePrediction?.secondaryText?.text;
              return (
                <button
                  key={`${sug.placePrediction?.placeId || idx}`}
                  type="button"
                  onClick={() => void handleSelectSuggestion(sug)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-koji-canvas flex items-start gap-2.5 transition-colors"
                >
                  <MapPin className="w-4 h-4 text-koji-cta shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-koji-ink truncate">
                      {mainText}
                    </p>
                    {secondaryText && (
                      <p className="text-[11px] text-koji-ink/60 truncate">{secondaryText}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Saved Addresses */}
        {savedAddresses.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {savedAddresses.map((addr) => (
              <button
                key={addr.id}
                type="button"
                onClick={() => {
                  const coords = { lat: addr.lat, lng: addr.lng };
                  skipNextAutocompleteRef.current = true;
                  fitOnNextRouteRef.current = true;
                  setShowSuggestions(false);
                  setSearchInput(addr.street);
                  onUpdateDestination(coords, addr.street);
                  if (map) {
                    map.panTo(coords);
                    map.setZoom(15);
                  }
                }}
                className="px-3 py-1.5 rounded-full bg-white border border-koji-border hover:border-koji-green text-[10px] sm:text-xs font-medium text-koji-ink whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
              >
                <Home className="w-3 h-3 text-koji-green" />
                <span className="font-semibold text-koji-green">{addr.label}:</span>
                <span>{addr.street}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Desktop 2-column Split: Interactive Google Map + Delivery Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-stretch">
        <div className="lg:col-span-7 relative h-72 sm:h-80 lg:h-[430px] rounded-[24px] overflow-hidden border border-koji-border bg-koji-muted shadow-xs">
          <GoogleMap
            id="koji-shipping-map"
            mapId="DEMO_MAP_ID"
            mapTypeId={mapTypeId}
            defaultCenter={STORE_ORIGIN}
            defaultZoom={14}
            gestureHandling="greedy"
            disableDefaultUI={false}
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
            onClick={(ev) => {
              if (centerPinMode || !ev.detail.latLng) return;
              void handleManualPinAt(ev.detail.latLng);
            }}
            onCameraChanged={(ev) => {
              setCameraCenter(ev.detail.center);
            }}
          >
            {/* Outlet Origin Marker */}
            <AdvancedMarker position={STORE_ORIGIN} title="KOJI SPACE · Griya Shanta Blk. K No. 360">
              <Pin
                background={KojiThemeService.getCssVar('--koji-green')}
                borderColor={KojiThemeService.getCssVar('--koji-forest-deep')}
                glyphColor={KojiThemeService.getCssVar('--koji-warm-white')}
                scale={1.05}
              />
            </AdvancedMarker>

            {/* Draggable Destination Marker */}
            {!centerPinMode && (
              <AdvancedMarker
                position={destination}
                draggable={true}
                title="Titik Pengiriman (Geser untuk akurasi)"
                onDragEnd={(ev) => {
                  const pos = ev.latLng;
                  if (!pos) return;
                  void handleManualPinAt({ lat: pos.lat(), lng: pos.lng() });
                }}
              >
                <Pin
                  background={KojiThemeService.getCssVar('--koji-cta')}
                  borderColor={KojiThemeService.getCssVar('--koji-cta-deep')}
                  glyphColor="white"
                  scale={1.15}
                />
              </AdvancedMarker>
            )}
          </GoogleMap>

          {/* Grab-Style Top Controls: Map Type Switcher + Pin Tengah Mode */}
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none z-10">
            <div className="inline-flex p-1 rounded-full glassmorphism bg-white/88 shadow-md pointer-events-auto">
              <button
                type="button"
                onClick={() => setMapTypeId('roadmap')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                  mapTypeId === 'roadmap'
                    ? 'bg-koji-green text-white'
                    : 'text-koji-ink/75 hover:text-koji-green'
                }`}
              >
                <Layers className="w-3 h-3" />
                Google Maps
              </button>
              <button
                type="button"
                onClick={() => setMapTypeId('hybrid')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  mapTypeId === 'hybrid'
                    ? 'bg-koji-green text-white'
                    : 'text-koji-ink/75 hover:text-koji-green'
                }`}
              >
                Satelit / Peta App
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !centerPinMode;
                setCenterPinMode(next);
                if (next && map) {
                  map.panTo(destination);
                }
              }}
              className={`px-3 py-1.5 rounded-full border shadow-md text-[11px] font-bold inline-flex items-center gap-1.5 pointer-events-auto transition-colors ${
                centerPinMode
                  ? 'bg-koji-cta border-koji-cta text-white'
                  : 'bg-white/95 border-koji-border text-koji-green'
              }`}
            >
              <Navigation className="w-3 h-3" />
              {centerPinMode ? 'Mode Pin Tengah Aktif' : 'Atur Pin Tengah'}
            </button>
          </div>

          {/* Grab-Style Fixed Center Crosshair Pin Overlay */}
          {centerPinMode && (
            <>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                <div className="-translate-y-4 flex flex-col items-center">
                  <div className="px-2.5 py-1 rounded-full bg-koji-green text-white text-[10px] font-bold shadow-md mb-1">
                    Arahkan ke titik antar
                  </div>
                  <div className="w-8 h-8 rounded-full bg-koji-cta text-white border-2 border-white shadow-lg flex items-center justify-center">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="w-2 h-2 rounded-full bg-koji-green/60 mt-0.5" />
                </div>
              </div>

              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
                <button
                  type="button"
                  onClick={() => {
                    setCenterPinMode(false);
                    void handleManualPinAt(cameraCenter);
                    showToast('Titik pengiriman diperbarui');
                  }}
                  className="px-4 py-2 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs font-bold shadow-lg flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  Tetapkan Titik Ini
                </button>
              </div>
            </>
          )}

          {/* Distance & ETA Floating Badge */}
          {!centerPinMode && (
            <div className="absolute left-3 bottom-3 px-3 py-1.5 rounded-2xl glassmorphism bg-white/88 shadow-md text-[11px] font-bold text-koji-ink tabular-nums z-10 flex items-center gap-2">
              {isComputingRoute ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-koji-green" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-koji-cta" />
              )}
              <span>
                {metrics.distanceKm} km · ± {metrics.etaMinutes} min
              </span>
            </div>
          )}
        </div>

        {/* Delivery Summary Card */}
        <form
          onSubmit={onConfirm}
          className="lg:col-span-5 koji-card relative overflow-hidden p-4 sm:p-5 space-y-3.5 flex flex-col justify-between"
        >
          <BotanicalLeavesAccent className="w-28 h-28 absolute -right-4 -top-6 opacity-40 pointer-events-none" />
          <div className="relative z-10 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-koji-muted">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-koji-green flex items-center justify-center shrink-0">
                  <Coffee className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-xs sm:text-sm text-koji-ink">
                    Koji Space
                  </p>
                  <p className="text-[11px] text-koji-ink/65 truncate">{STORE_INFO.address}</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-koji-canvas border border-koji-border-strong text-[10px] font-semibold">
                Outlet
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pb-2.5 border-b border-koji-muted">
              <div>
                <p className="text-[10px] sm:text-xs text-koji-ink/60">Estimasi Pengiriman</p>
                <p className="font-display font-bold text-sm sm:text-base text-koji-ink tabular-nums">
                  ± {metrics.etaMinutes} menit
                </p>
              </div>
              <div>
                <p className="text-[10px] sm:text-xs text-koji-ink/60">Ongkir ({metrics.distanceKm} km)</p>
                <p className="font-display font-bold text-sm sm:text-base text-koji-ink tabular-nums">
                  {formatRupiah(metrics.fee)}
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] sm:text-xs text-koji-ink/60">Alamat Pengiriman</p>
                <span className="text-[10px] font-mono text-koji-ink/45">
                  {destination.lat.toFixed(4)}, {destination.lng.toFixed(4)}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-bold text-koji-ink mt-0.5 leading-snug">
                {searchInput || 'Klik peta atau geser pin untuk menentukan alamat'}
              </p>
            </div>

            {isOutOfCoverage && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Di Luar Jangkauan Kurir Koji ({MAX_DELIVERY_RADIUS_KM} km)</span>
                </div>
                <p className="text-amber-800">
                  Jarak titik terpilih adalah {metrics.distanceKm} km dari {STORE_INFO.name} ({STORE_INFO.shortAddress}). Pilih lokasi di area Malang atau gunakan mode Takeaway.
                </p>
                <button
                  type="button"
                  onClick={onFallbackTakeaway}
                  className="text-[11px] font-bold underline text-koji-green"
                >
                  Ubah ke Mode Takeaway →
                </button>
              </div>
            )}

            <div>
              <label className="block text-[10px] sm:text-xs font-semibold text-koji-ink/70 mb-1">
                Catatan untuk Kurir (Opsional)
              </label>
              <input
                type="text"
                value={courierNotes}
                onChange={(e) => setCourierNotes(e.target.value)}
                placeholder="Contoh: Pintu samping, pagar hijau, atau hubungi saat tiba..."
                className="w-full px-3 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isOutOfCoverage || !searchInput.trim()}
            className="relative z-10 w-full py-3.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover disabled:opacity-45 disabled:cursor-not-allowed text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-koji-cta/25 transition-colors"
          >
            Lanjutkan ke Menu
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

export function ShippingView() {
  const {
    addresses,
    selectedAddress,
    addOrUpdateAddress,
    setFulfillmentMethod,
    navigate,
    showToast,
  } = useKoji();

  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

  const [destination, setDestination] = useState<google.maps.LatLngLiteral>({
    lat: selectedAddress.lat || -7.9345,
    lng: selectedAddress.lng || 112.6258,
  });
  const [searchInput, setSearchInput] = useState(selectedAddress.street);
  const [courierNotes, setCourierNotes] = useState(selectedAddress.courierNotes);
  const [metrics, setMetrics] = useState({
    distanceKm: selectedAddress.distanceKm || 2.8,
    fee: selectedAddress.fee || 12000,
    etaMinutes: selectedAddress.etaMinutes || 25,
  });

  const handleUpdateDestination = useCallback(
    (coords: google.maps.LatLngLiteral, resolvedAddress?: string) => {
      setDestination(coords);
      if (resolvedAddress) {
        setSearchInput(resolvedAddress);
      }
    },
    []
  );

  const handleRouteMetrics = useCallback(
    (next: { distanceKm: number; fee: number; etaMinutes: number }) => {
      setMetrics(next);
    },
    []
  );

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (metrics.distanceKm > MAX_DELIVERY_RADIUS_KM) {
      showToast(
        `Jarak pengiriman (${metrics.distanceKm} km) melebihi batas layanan ${MAX_DELIVERY_RADIUS_KM} km`,
        'error'
      );
      return;
    }
    const updated: DeliveryAddress = {
      ...selectedAddress,
      id: `addr-${Date.now()}`,
      street: searchInput.trim() || `${destination.lat.toFixed(5)}, ${destination.lng.toFixed(5)}`,
      courierNotes,
      lat: destination.lat,
      lng: destination.lng,
      distanceKm: metrics.distanceKm,
      fee: metrics.fee,
      etaMinutes: metrics.etaMinutes,
    };
    addOrUpdateAddress(updated);
    navigate('catalog');
  };

  if (!mapsApiKey) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 pb-12">
        <div className="koji-card p-6 space-y-3 text-center">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="font-display font-bold text-lg text-koji-green">
            Google Maps Belum Terkonfigurasi
          </h2>
          <p className="text-xs sm:text-sm text-koji-ink/70">
            Kunci API Google Maps belum tersedia pada environment. Silakan pilih metode Takeaway atau hubungi administrator.
          </p>
          <button
            type="button"
            onClick={() => navigate('order_mode')}
            className="px-5 py-2.5 rounded-full bg-koji-green text-white text-xs font-bold"
          >
            Kembali ke Mode Pesanan
          </button>
        </div>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={mapsApiKey}
      language="id"
      region="ID"
      libraries={['places', 'routes', 'marker']}
    >
      <ShippingMapWorkspace
        destination={destination}
        onUpdateDestination={handleUpdateDestination}
        onRouteMetrics={handleRouteMetrics}
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        savedAddresses={addresses}
        courierNotes={courierNotes}
        setCourierNotes={setCourierNotes}
        metrics={metrics}
        onConfirm={handleConfirm}
        onBack={() => navigate('order_mode')}
        onFallbackTakeaway={() => {
          setFulfillmentMethod('takeaway');
          navigate('takeaway');
        }}
        showToast={showToast}
      />
    </APIProvider>
  );
}
