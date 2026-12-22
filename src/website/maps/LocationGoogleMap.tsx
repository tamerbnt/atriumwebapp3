import React, { useEffect, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';
import type { SiteLocationRecord, WebsiteLanguage } from '../../types';
import { getWebsiteStrings } from '../resources/i18n';

import {
  buildGoogleMapsDirectionsUrl,
  DEFAULT_ALGIERS_CENTER,
  getGoogleMapsApiKey,
  GMP_ATTRIBUTION_ID,
  type MapPinKind,
  type MapPinMarker,
} from './mapUtils';

export { buildGoogleMapsDirectionsUrl, getGoogleMapsApiKey, type MapPinKind, type MapPinMarker };

function resolvePinStyle(
  pinKind: MapPinKind | undefined,
  accentHex: string
): { background: string; borderColor: string; glyphText: string } {
  switch (pinKind) {
    case 'emergency':
      return { background: '#C23B3B', borderColor: '#7F1D1D', glyphText: '+' };
    case 'property':
      return { background: accentHex, borderColor: '#144D31', glyphText: 'P' };
    case 'neighborhood':
      return { background: '#D97706', borderColor: '#92400E', glyphText: 'Z' };
    case 'hub':
      return { background: '#0E9AA7', borderColor: '#0A5E66', glyphText: 'H' };
    case 'relay':
      return { background: '#5A5FD6', borderColor: '#3730A3', glyphText: 'R' };
    default:
      return { background: accentHex, borderColor: '#14110F', glyphText: '•' };
  }
}

interface MarkerWithInfoProps {
  pin: MapPinMarker;
  isSelected: boolean;
  isInfoOpen: boolean;
  accentHex: string;
  directionsLabel: string;
  onSelect: () => void;
  onCloseInfo: () => void;
}

const MarkerWithInfo: React.FC<MarkerWithInfoProps> = ({
  pin,
  isSelected,
  isInfoOpen,
  accentHex,
  directionsLabel,
  onSelect,
  onCloseInfo,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const pinStyle = resolvePinStyle(pin.pinKind, accentHex);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: pin.lat, lng: pin.lng }}
        title={pin.label}
        onClick={onSelect}
      >
        <Pin
          background={pinStyle.background}
          borderColor={pinStyle.borderColor}
          glyphColor="#FFFFFF"
          glyph={pinStyle.glyphText}
          scale={isSelected ? 1.2 : 1}
        />
      </AdvancedMarker>
      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={240} onCloseClick={onCloseInfo}>
          <div className="text-xs text-[#14110F] max-w-[220px] space-y-1 p-1">
            <div className="font-semibold">{pin.label}</div>
            {pin.subLabel && <div className="opacity-75">{pin.subLabel}</div>}
            {pin.address && <div>{pin.address}</div>}
            <a
              href={buildGoogleMapsDirectionsUrl(pin)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
              style={{ color: accentHex }}
            >
              {directionsLabel}
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface LocationGoogleMapProps {
  locations: SiteLocationRecord[];
  pins?: MapPinMarker[];
  activeLocationId?: string;
  onSelectLocation?: (id: string) => void;
  lang: WebsiteLanguage;
  accentHex: string;
  heightPx?: number;
}

export const LocationGoogleMap: React.FC<LocationGoogleMapProps> = ({
  locations,
  pins: extraPins,
  activeLocationId,
  onSelectLocation,
  lang,
  accentHex,
  heightPx = 360,
}) => {
  const s = getWebsiteStrings(lang);
  const apiKey = getGoogleMapsApiKey();
  const [quotaBlocked, setQuotaBlocked] = useState(false);
  const [infoOpenId, setInfoOpenId] = useState<string | null>(null);

  useEffect(() => {
    const onQuota = () => setQuotaBlocked(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const validPins = useMemo<MapPinMarker[]>(() => {
    const fromLocations: MapPinMarker[] = locations
      .filter(
        (loc) =>
          Number.isFinite(loc.lat) &&
          Number.isFinite(loc.lng) &&
          Math.abs(loc.lat) <= 90 &&
          Math.abs(loc.lng) <= 180
      )
      .map((loc) => ({
        id: loc.id,
        label: loc.name || loc.labelFr || loc.addressFr || s.addressLabel,
        subLabel: loc.pinKind ? loc.pinKind.toUpperCase() : undefined,
        address: loc.formattedAddress || loc.address || loc.addressFr,
        lat: loc.lat,
        lng: loc.lng,
        placeId: loc.placeId,
        pinKind: loc.pinKind || 'branch',
      }));

    const seen = new Set(fromLocations.map((p) => p.id));
    for (const p of extraPins || []) {
      if (
        !seen.has(p.id) &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lng) &&
        Math.abs(p.lat) <= 90 &&
        Math.abs(p.lng) <= 180
      ) {
        seen.add(p.id);
        fromLocations.push(p);
      }
    }
    return fromLocations;
  }, [locations, extraPins, s.addressLabel]);

  const primaryPin =
    validPins.find((p) => p.id === activeLocationId) ||
    validPins[0];
  const fallbackLoc = locations[0];

  const center = primaryPin
    ? { lat: primaryPin.lat, lng: primaryPin.lng }
    : DEFAULT_ALGIERS_CENTER;

  const directionsHref = buildGoogleMapsDirectionsUrl(primaryPin || fallbackLoc);

  if (!apiKey || quotaBlocked || validPins.length === 0) {
    const displayTitle = primaryPin?.label || fallbackLoc?.name || s.addressLabel;
    const displayAddr =
      primaryPin?.address ||
      fallbackLoc?.formattedAddress ||
      fallbackLoc?.address ||
      s.mapFallbackNote;
    const lat = primaryPin?.lat ?? fallbackLoc?.lat;
    const lng = primaryPin?.lng ?? fallbackLoc?.lng;

    return (
      <div
        className="w-full rounded-[14px] border p-6 flex flex-col justify-between gap-4 relative overflow-hidden"
        style={{
          height: `${heightPx}px`,
          borderColor: 'rgba(255, 255, 255, 0.12)',
          background: '#0E0B0A',
          color: '#FFFFFF',
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 320 220"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-45"
        >
          <circle cx="160" cy="110" r="34" fill="none" stroke="rgba(255,255,255,0.28)" strokeDasharray="4 4" />
          <circle cx="160" cy="110" r="68" fill="none" stroke="rgba(255,255,255,0.18)" strokeDasharray="4 4" />
          <circle cx="160" cy="110" r="102" fill="none" stroke="rgba(255,255,255,0.1)" />
          <circle cx="160" cy="110" r="8" fill={accentHex} />
        </svg>

        <div className="space-y-2 text-start relative z-10">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white/80">
            <MapPin size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{displayTitle}</span>
          </div>
          <p className="text-sm leading-relaxed text-white">
            {displayAddr}
          </p>
          {typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && (
            <p className="text-xs font-mono text-white/75 tabular-nums">
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </p>
          )}
        </div>

        <a
          href={directionsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="btn b1 inv sm inline-flex items-center gap-2 self-start no-underline relative z-10"
        >
          <Navigation size={20} strokeWidth={1.8} aria-hidden="true" />
          <span>{s.directionsCta}</span>
        </a>
      </div>
    );
  }

  return (
    <div
      className="w-full rounded-[14px] overflow-hidden border relative"
      style={{
        height: `${heightPx}px`,
        borderColor: 'var(--mod-line, #E4DCD5)',
      }}
    >
      <APIProvider
        apiKey={apiKey}
        libraries={['marker', 'places']}
        language={lang}
        region="DZ"
      >
        <GoogleMap
          style={{ width: '100%', height: '100%' }}
          defaultCenter={center}
          center={center}
          defaultZoom={validPins.length > 1 ? 12 : 14}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
          gestureHandling="cooperative"
          disableDefaultUI={false}
        >
          {validPins.map((pin) => (
            <MarkerWithInfo
              key={pin.id}
              pin={pin}
              isSelected={pin.id === activeLocationId || pin.id === infoOpenId}
              isInfoOpen={infoOpenId === pin.id}
              accentHex={accentHex}
              directionsLabel={s.directionsCta}
              onSelect={() => {
                setInfoOpenId(pin.id);
                onSelectLocation?.(pin.id);
              }}
              onCloseInfo={() => setInfoOpenId(null)}
            />
          ))}
        </GoogleMap>
      </APIProvider>
    </div>
  );
};
