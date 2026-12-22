import type { SiteLocationRecord } from '../../types';

export const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
export const DEFAULT_ALGIERS_CENTER = { lat: 36.7538, lng: 3.0588 };

export type MapPinKind =
  | 'branch'
  | 'property'
  | 'neighborhood'
  | 'hub'
  | 'relay'
  | 'emergency';

export interface MapPinMarker {
  id: string;
  label: string;
  subLabel?: string;
  address?: string;
  lat: number;
  lng: number;
  placeId?: string;
  pinKind?: MapPinKind;
}

export function getGoogleMapsApiKey(): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (metaEnv?.VITE_GOOGLE_MAPS_API_KEY || '').trim();
}

export function buildGoogleMapsDirectionsUrl(
  loc?: Partial<SiteLocationRecord> | Partial<MapPinMarker> | null
): string {
  if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)) {
    const query = encodeURIComponent(`${loc.lat},${loc.lng}`);
    const pid = loc.placeId ? `&query_place_id=${encodeURIComponent(loc.placeId)}` : '';
    return `https://www.google.com/maps/search/?api=1&query=${query}${pid}`;
  }
  const fallbackName =
    loc && 'name' in loc && loc.name
      ? loc.name
      : loc && 'label' in loc && loc.label
        ? loc.label
        : 'Algiers Algeria';
  const addressQuery = encodeURIComponent(loc?.address || fallbackName);
  return `https://www.google.com/maps/search/?api=1&query=${addressQuery}`;
}
