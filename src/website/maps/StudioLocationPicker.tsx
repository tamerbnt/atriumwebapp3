/// <reference types="google.maps" />
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin, Plus, RotateCw, Search, Trash2 } from 'lucide-react';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../components/ui/LabelInput';
import type {
  BusinessCategory,
  SiteLocationRecord,
  WebsiteLanguage,
} from '../../types';
import { getWebsiteStrings } from '../resources/i18n';
import { getGoogleMapsApiKey, type MapPinKind } from './LocationGoogleMap';

const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const DEFAULT_ALGIERS = { lat: 36.7538, lng: 3.0588 };

function isQuotaError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('429')
  );
}

function serializeLatLngVal(
  pt: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): string {
  if (!pt) return '';
  const lat = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
  const lng = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
  return `${lat},${lng}`;
}

function serializeAutocompleteOptions(
  opts: Partial<google.maps.places.AutocompleteRequest>
): string {
  let biasKey = '';
  const b = opts.locationBias;
  if (b) {
    if (typeof b === 'string') {
      biasKey = b;
    } else if ('radius' in b && b.center) {
      biasKey = `c:${serializeLatLngVal(b.center)}:${b.radius}`;
    } else if ('getRadius' in b && typeof b.getRadius === 'function') {
      biasKey = `ci:${serializeLatLngVal(b.getCenter())}:${b.getRadius()}`;
    } else if ('getNorthEast' in b && typeof b.getNorthEast === 'function') {
      const ne = serializeLatLngVal(b.getNorthEast());
      const sw = serializeLatLngVal(b.getSouthWest());
      biasKey = `bi:${ne}:${sw}`;
    } else if ('east' in b) {
      biasKey = `b:${b.north},${b.south},${b.east},${b.west}`;
    } else if ('lat' in b) {
      biasKey = `p:${serializeLatLngVal(b)}`;
    }
  }
  let restrictKey = '';
  const r = opts.locationRestriction;
  if (r) {
    if ('east' in r) {
      restrictKey = `rb:${r.north},${r.south},${r.east},${r.west}`;
    } else if ('getNorthEast' in r && typeof r.getNorthEast === 'function') {
      const ne = serializeLatLngVal(r.getNorthEast());
      const sw = serializeLatLngVal(r.getSouthWest());
      restrictKey = `rbounds:${ne}:${sw}`;
    }
  }
  return [
    opts.language ?? '',
    opts.region ?? '',
    String(opts.inputOffset ?? ''),
    String(opts.futureOpeningBusinessesIncluded ?? ''),
    String(opts.pureServiceAreaBusinessesIncluded ?? ''),
    opts.includedPrimaryTypes?.join(',') ?? '',
    opts.includedRegionCodes?.join(',') ?? '',
    serializeLatLngVal(opts.origin),
    biasKey,
    restrictKey,
  ].join('|');
}

function useAutocompleteSuggestions(
  inputString: string,
  requestOptions: Partial<google.maps.places.AutocompleteRequest> = {}
) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const requestOptionsRef = useRef(requestOptions);

  useEffect(() => {
    requestOptionsRef.current = requestOptions;
  });

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const optionsKey = serializeAutocompleteOptions(requestOptions);

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${optionsKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!AutocompleteSessionToken || !AutocompleteSuggestion) return;

      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        ...requestOptionsRef.current,
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions || []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          setError(err instanceof Error ? err : new Error(String(err)));
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          console.error('Autocomplete request failed:', err);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, optionsKey, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return {
    suggestions,
    isLoading,
    error,
    retry,
    resetSession,
  };
}

interface PlacesAutocompleteFieldProps {
  placeholder: string;
  lang: WebsiteLanguage;
  onPlacePicked: (picked: {
    placeId: string;
    name: string;
    formattedAddress: string;
    lat: number;
    lng: number;
  }) => void;
}

const PlacesAutocompleteField: React.FC<PlacesAutocompleteFieldProps> = ({
  placeholder,
  lang,
  onPlacePicked,
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const requestOptions = useMemo<Partial<google.maps.places.AutocompleteRequest>>(
    () => ({ language: lang, region: 'dz' }),
    [lang]
  );
  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query, requestOptions);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!pred) return;
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location'],
        });
        const lat = place.location?.lat();
        const lng = place.location?.lng();
        if (typeof lat === 'number' && typeof lng === 'number') {
          const fallbackAddr = `${pred.mainText?.text || pred.text?.text || ''}${
            pred.secondaryText?.text ? `, ${pred.secondaryText.text}` : ''
          }`;
          onPlacePicked({
            placeId: place.id || pred.placeId,
            name: place.displayName || pred.mainText?.text || '',
            formattedAddress: place.formattedAddress || fallbackAddr,
            lat,
            lng,
          });
          setQuery(place.formattedAddress || pred.mainText?.text || '');
        }
        resetSession();
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Place detail fetch halted:', err);
      } finally {
        setOpen(false);
      }
    },
    [onPlacePicked, resetSession]
  );

  useEffect(() => {
    if (suggestions.length > 0) setOpen(true);
  }, [suggestions.length]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (ev: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="relative flex items-center">
        <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Search size={20} strokeWidth={1.8} aria-hidden="true" className="absolute start-3 pointer-events-none" /></span>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder={placeholder}
          className="w-full h-9 ps-8 pe-3 text-xs rounded-[8px] border border-[var(--atr-divider)] bg-[var(--card)] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--pri)]"
        />
        {isLoading && (
          <span className="absolute end-3 text-[10px] text-[var(--muted)]">...</span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] bg-amber-500/10 border border-amber-500/30 text-[var(--ink)] text-[11px]"
        >
          <span>Places suggestion unavailable.</span>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-1 font-semibold underline shrink-0"
          >
            <RotateCw size={16} strokeWidth={2} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {open && suggestions.length > 0 && (
        <ul className="absolute z-50 mt-1 w-full max-h-48 overflow-y-auto rounded-[10px] border border-[var(--atr-divider)] bg-[var(--card)] shadow-lg divide-y divide-[var(--atr-divider)]">
          {suggestions.map((item) => {
            const pred = item.placePrediction;
            if (!pred) return null;
            const mainText = pred.mainText?.text || pred.text?.text || '';
            const secondaryText = pred.secondaryText?.text || '';
            return (
              <li key={pred.placeId || mainText}>
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(item)}
                  className="w-full text-start px-3 py-2 text-xs text-[var(--ink)] hover:bg-[var(--hover)] flex flex-col transition-colors"
                >
                  <span className="font-semibold">{mainText}</span>
                  {secondaryText && (
                    <span className="text-[11px] text-[var(--muted)]">{secondaryText}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

interface StudioLocationPickerProps {
  locations: SiteLocationRecord[];
  onChange: (nextLocations: SiteLocationRecord[]) => void;
  lang: WebsiteLanguage;
  category?: BusinessCategory;
}

export const StudioLocationPicker: React.FC<StudioLocationPickerProps> = ({
  locations,
  onChange,
  lang,
  category,
}) => {
  const s = getWebsiteStrings(lang);
  const apiKey = getGoogleMapsApiKey();
  const [selectedId, setSelectedId] = useState<string>(locations[0]?.id || '');
  const [quotaBlocked, setQuotaBlocked] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaBlocked(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    if (locations.length > 0 && !locations.some((l) => l.id === selectedId)) {
      setSelectedId(locations[0].id);
    }
  }, [locations, selectedId]);

  const activeLocation = useMemo(
    () => locations.find((l) => l.id === selectedId) || locations[0],
    [locations, selectedId]
  );

  const patchLocation = useCallback(
    (id: string, patch: Partial<SiteLocationRecord>) => {
      onChange(
        locations.map((loc) => (loc.id === id ? { ...loc, ...patch } : loc))
      );
    },
    [locations, onChange]
  );

  const pinKindChoices = useMemo<Array<{ id: MapPinKind; label: string }>>(() => {
    if (category === 'real_estate') {
      return [
        { id: 'branch', label: lang === 'ar' ? 'وكالة' : lang === 'en' ? 'Agency' : 'Agence' },
        { id: 'property', label: lang === 'ar' ? 'عقار' : lang === 'en' ? 'Property' : 'Bien' },
        { id: 'neighborhood', label: lang === 'ar' ? 'حي' : lang === 'en' ? 'Neighborhood' : 'Quartier' },
      ];
    }
    if (category === 'logistics_delivery') {
      return [
        { id: 'hub', label: lang === 'ar' ? 'مركز رئيسي' : lang === 'en' ? 'Hub' : 'Hub' },
        { id: 'relay', label: lang === 'ar' ? 'نقطة تسليم' : lang === 'en' ? 'Relay Zone' : 'Point Relais' },
      ];
    }
    if (category === 'medical_clinic') {
      return [
        { id: 'branch', label: lang === 'ar' ? 'العيادة' : lang === 'en' ? 'Clinic' : 'Clinique' },
        { id: 'emergency', label: lang === 'ar' ? 'الطوارئ' : lang === 'en' ? 'Emergency' : 'Urgences' },
      ];
    }
    return [];
  }, [category, lang]);

  const addBranch = useCallback(() => {
    const id = `loc-${Date.now().toString(36)}`;
    const defaultPinKind: MapPinKind =
      category === 'logistics_delivery' ? 'hub' : 'branch';
    const next: SiteLocationRecord = {
      id,
      name: `Site ${locations.length + 1}`,
      address: '',
      lat: activeLocation?.lat ?? DEFAULT_ALGIERS.lat,
      lng: activeLocation?.lng ?? DEFAULT_ALGIERS.lng,
      pinKind: defaultPinKind,
    };
    onChange([...locations, next]);
    setSelectedId(id);
  }, [locations, activeLocation, category, onChange]);

  const removeBranch = useCallback(
    (id: string) => {
      const next = locations.filter((l) => l.id !== id);
      onChange(next);
      if (selectedId === id && next[0]) setSelectedId(next[0].id);
    },
    [locations, selectedId, onChange]
  );

  const center =
    activeLocation && Number.isFinite(activeLocation.lat)
      ? { lat: activeLocation.lat, lng: activeLocation.lng }
      : DEFAULT_ALGIERS;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {locations.map((loc) => {
            const isSel = loc.id === activeLocation?.id;
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => setSelectedId(loc.id)}
                className={`px-2.5 py-1.5 rounded-[8px] text-xs font-medium border flex items-center gap-1.5 transition-colors ${
                  isSel
                    ? 'border-[var(--pri)] bg-[var(--atr-hl)] text-[var(--ink)]'
                    : 'border-[var(--atr-divider)] bg-[var(--chip)] text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <MapPin size={16} strokeWidth={2} aria-hidden="true" />
                <span>{loc.name || loc.address || 'Site'}</span>
              </button>
            );
          })}
        </div>
        <Button
          type="button"
          tone="soft"
          size="sm"
          leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
          onClick={addBranch}
        >
          {s.branchSwitcher}
        </Button>
      </div>

      {activeLocation && (
        <div className="space-y-3 p-3 rounded-xl border border-[var(--atr-divider)] bg-[var(--panel)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <LabelInput
              label={s.addressLabel}
              value={activeLocation.name || ''}
              onChange={(val) => patchLocation(activeLocation.id, { name: val })}
              height={36}
            />
            <LabelInput
              label={s.phoneLabel}
              value={activeLocation.phone || ''}
              onChange={(val) => patchLocation(activeLocation.id, { phone: val })}
              height={36}
            />
          </div>

          {pinKindChoices.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {pinKindChoices.map((choice) => {
                const isActive =
                  (activeLocation.pinKind || pinKindChoices[0].id) === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() =>
                      patchLocation(activeLocation.id, { pinKind: choice.id })
                    }
                    className={`px-2.5 py-1 rounded-[7px] text-[11px] font-medium border transition-colors ${
                      isActive
                        ? 'border-[var(--pri)] bg-[var(--atr-hl)] text-[var(--ink)]'
                        : 'border-[var(--atr-divider)] bg-[var(--chip)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          )}

          <LabelInput
            label={s.studioLocationSearch}
            value={activeLocation.address || ''}
            onChange={(val) => patchLocation(activeLocation.id, { address: val })}
            height={36}
          />

          {apiKey && !quotaBlocked ? (
            <APIProvider
              apiKey={apiKey}
              libraries={['marker', 'places']}
              language={lang}
              region="DZ"
            >
              <PlacesAutocompleteField
                placeholder={s.studioLocationSearch}
                lang={lang}
                onPlacePicked={(picked) => {
                  patchLocation(activeLocation.id, {
                    name: activeLocation.name || picked.name,
                    address: picked.formattedAddress,
                    formattedAddress: picked.formattedAddress,
                    placeId: picked.placeId,
                    lat: picked.lat,
                    lng: picked.lng,
                  });
                }}
              />

              <div className="w-full h-[240px] rounded-xl overflow-hidden border border-[var(--atr-divider)] mt-2">
                <GoogleMap
                  style={{ width: '100%', height: '100%' }}
                  defaultCenter={center}
                  center={center}
                  defaultZoom={14}
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
                  gestureHandling="greedy"
                  onClick={(ev) => {
                    const latLng = ev.detail?.latLng;
                    if (!latLng) return;
                    patchLocation(activeLocation.id, {
                      lat: latLng.lat,
                      lng: latLng.lng,
                    });
                  }}
                >
                  <AdvancedMarker
                    position={center}
                    draggable
                    onDragEnd={(ev) => {
                      const pos = ev.latLng;
                      if (!pos) return;
                      const rawLat = pos.lat;
                      const rawLng = pos.lng;
                      const nextLat = typeof rawLat === 'function' ? rawLat.call(pos) : rawLat;
                      const nextLng = typeof rawLng === 'function' ? rawLng.call(pos) : rawLng;
                      if (typeof nextLat === 'number' && typeof nextLng === 'number') {
                        patchLocation(activeLocation.id, {
                          lat: nextLat,
                          lng: nextLng,
                        });
                      }
                    }}
                  >
                    <Pin
                      background="#E8643F"
                      borderColor="#14110F"
                      glyphColor="#FFFFFF"
                    />
                  </AdvancedMarker>
                </GoogleMap>
              </div>
            </APIProvider>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <LabelInput
                label="Lat"
                type="number"
                step="0.0001"
                value={String(activeLocation.lat)}
                onChange={(val) =>
                  patchLocation(activeLocation.id, {
                    lat: Number(val) || DEFAULT_ALGIERS.lat,
                  })
                }
                height={36}
              />
              <LabelInput
                label="Lng"
                type="number"
                step="0.0001"
                value={String(activeLocation.lng)}
                onChange={(val) =>
                  patchLocation(activeLocation.id, {
                    lng: Number(val) || DEFAULT_ALGIERS.lng,
                  })
                }
                height={36}
              />
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] pt-1 text-[var(--muted)]">
            <span className="flex items-center gap-1 font-mono tabular-nums">
              <Crosshair size={20} strokeWidth={1.8} aria-hidden="true" />
              {s.studioLocationCoords}: {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
            </span>
            {locations.length > 1 && (
              <Button
                type="button"
                tone="soft"
                size="sm"
                leading={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => removeBranch(activeLocation.id)}
                className="text-rose-600 dark:text-rose-400"
              >
                {s.studioRemoveAvatar}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
