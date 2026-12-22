import { useCallback, useEffect, useState } from 'react';

export type AuthBackdropConcept =
  | 'daylight'
  | 'silk'
  | 'grid'
  | 'fluted'
  | 'fluted_prism'
  | 'fluted_wave'
  | 'fluted_ref'
  | 'fluted_optical'
  | 'fluted_silk'
  | 'fluted_pro'
  | 'fluted_silk3';
export type AuthBackdropTone = 'warm' | 'cool';
export type ShowcaseFrameConcept =
  | 'classic'
  | 'frameless'
  | 'frosted'
  | 'fluted'
  | 'aperture'
  | 'ember';

export interface AuthBackdropPreferences {
  concept: AuthBackdropConcept;
  tone: AuthBackdropTone;
  showcaseFrame: ShowcaseFrameConcept;
}

export interface AuthBackdropConceptMeta {
  id: AuthBackdropConcept;
  shortLabel: string;
  label: string;
  description: string;
}

export const AUTH_BACKDROP_CONCEPTS: ReadonlyArray<AuthBackdropConceptMeta> = [
  {
    id: 'daylight',
    shortLabel: 'Daylight',
    label: 'A · Architectural Daylight',
    description: 'Calm alabaster canvas with soft directional skylight.',
  },
  {
    id: 'silk',
    shortLabel: 'Silk',
    label: 'B · Luminous Silk Shader',
    description: 'OKLab porcelain & warm mist WebGL ribbons.',
  },
  {
    id: 'grid',
    shortLabel: 'Grid',
    label: 'C · Swiss Drafting Grid',
    description: 'Hairline coordinate grid masked cleanly behind forms.',
  },
  {
    id: 'fluted',
    shortLabel: 'Fluted',
    label: 'D · Fluted Daylight Glass',
    description: 'Vertical skylight flutes diffusing soft perimeter light.',
  },
  {
    id: 'fluted_prism',
    shortLabel: 'Prism',
    label: 'E · Fluted Frosted Prism',
    description: '4K OKLab sculpted gradient refracted through frosted reeded glass.',
  },
  {
    id: 'fluted_wave',
    shortLabel: 'Wave',
    label: 'F · Fluted Glass Wave',
    description: '44 cylindrical ribs refracting a warm flame-to-coral wave on #F5F3F2.',
  },
  {
    id: 'fluted_ref',
    shortLabel: 'Ref 4',
    label: 'G · Fluted Glass (HTML Ref)',
    description: 'Exact glass(cv, flow) shader from Fluted.dc.html with smooth morph & RTL.',
  },
  {
    id: 'fluted_optical',
    shortLabel: 'Optical',
    label: 'H · Wave Optical (Prism + Caustics)',
    description: 'Lenticular slicing, two-plane parallax, prism dispersion, warm caustics & crisp Fresnel ribs.',
  },
  {
    id: 'fluted_silk',
    shortLabel: 'Silk 2',
    label: 'I · Wave Editorial Silk',
    description: 'Soft lenticular blend, backlit ivory-apricot bloom, glass echo & creamy IGN satin frost.',
  },
  {
    id: 'fluted_pro',
    shortLabel: 'Wave Pro',
    label: 'J · Wave Pro (Full Upgrade)',
    description: 'All upgrades combined: slicing, parallax, dispersion, caustics, backlit bloom & 4K satin glass.',
  },
  {
    id: 'fluted_silk3',
    shortLabel: 'Silk 3',
    label: 'K · Silk 3 · Liquid Satin Glass',
    description: 'Zero-speckle analytical blur, warped silk folds, OKLCH hue path, rib SSS & pearlescent sheen.',
  },
];

export interface ShowcaseFrameConceptMeta {
  id: ShowcaseFrameConcept;
  shortLabel: string;
  label: string;
  description: string;
}

export const SHOWCASE_FRAME_CONCEPTS: ReadonlyArray<ShowcaseFrameConceptMeta> = [
  {
    id: 'classic',
    shortLabel: 'Mat',
    label: '1 · White Mat (Current)',
    description: 'Solid alabaster mat border with soft neutral ground shadow.',
  },
  {
    id: 'frameless',
    shortLabel: 'Bleed',
    label: '2 · Frameless Bleed',
    description: 'Zero outer cadre — pure artwork floating on the glass with a hairline specular rim.',
  },
  {
    id: 'frosted',
    shortLabel: 'Glass',
    label: '3 · Liquid Frosted Bezel',
    description: 'Translucent blurred glass rim letting the animated backdrop tint the frame edge.',
  },
  {
    id: 'fluted',
    shortLabel: 'Fluted',
    label: '4 · Reeded Skylight Bezel',
    description: 'Vertical fluted-glass ribs wrapping the image to echo the background lens.',
  },
  {
    id: 'aperture',
    shortLabel: 'Plate',
    label: '5 · Swiss Registration Plate',
    description: 'Warm alabaster drafting frame with corner L-brackets and recessed hairline bevel.',
  },
  {
    id: 'ember',
    shortLabel: 'Atelier',
    label: '6 · Atelier Double Frame',
    description: 'Cream gallery mat with a fine warm keyline and subtle terracotta ambient glow.',
  },
];

const STORAGE_CONCEPT_KEY = 'atrium_auth_bg_concept';
const STORAGE_TONE_KEY = 'atrium_auth_bg_tone';
const STORAGE_FRAME_KEY = 'atrium_auth_showcase_frame';
const CHANGE_EVENT = 'atrium:auth-bg-change';

const VALID_CONCEPTS = new Set<AuthBackdropConcept>([
  'daylight',
  'silk',
  'grid',
  'fluted',
  'fluted_prism',
  'fluted_wave',
  'fluted_ref',
  'fluted_optical',
  'fluted_silk',
  'fluted_pro',
  'fluted_silk3',
]);
const VALID_TONES = new Set<AuthBackdropTone>(['warm', 'cool']);
const VALID_FRAMES = new Set<ShowcaseFrameConcept>([
  'classic',
  'frameless',
  'frosted',
  'fluted',
  'aperture',
  'ember',
]);

export function getAuthBackdropPreferences(): AuthBackdropPreferences {
  if (typeof window === 'undefined') {
    return { concept: 'daylight', tone: 'warm', showcaseFrame: 'classic' };
  }
  try {
    const rawConcept = window.localStorage.getItem(STORAGE_CONCEPT_KEY) as AuthBackdropConcept | null;
    const rawTone = window.localStorage.getItem(STORAGE_TONE_KEY) as AuthBackdropTone | null;
    const rawFrame = window.localStorage.getItem(STORAGE_FRAME_KEY) as ShowcaseFrameConcept | null;
    return {
      concept: rawConcept && VALID_CONCEPTS.has(rawConcept) ? rawConcept : 'daylight',
      tone: rawTone && VALID_TONES.has(rawTone) ? rawTone : 'warm',
      showcaseFrame: rawFrame && VALID_FRAMES.has(rawFrame) ? rawFrame : 'classic',
    };
  } catch {
    return { concept: 'daylight', tone: 'warm', showcaseFrame: 'classic' };
  }
}

export function setAuthBackdropPreferences(patch: Partial<AuthBackdropPreferences>): AuthBackdropPreferences {
  const current = getAuthBackdropPreferences();
  const next: AuthBackdropPreferences = {
    concept: patch.concept && VALID_CONCEPTS.has(patch.concept) ? patch.concept : current.concept,
    tone: patch.tone && VALID_TONES.has(patch.tone) ? patch.tone : current.tone,
    showcaseFrame:
      patch.showcaseFrame && VALID_FRAMES.has(patch.showcaseFrame)
        ? patch.showcaseFrame
        : current.showcaseFrame,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_CONCEPT_KEY, next.concept);
      window.localStorage.setItem(STORAGE_TONE_KEY, next.tone);
      window.localStorage.setItem(STORAGE_FRAME_KEY, next.showcaseFrame);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent<AuthBackdropPreferences>(CHANGE_EVENT, { detail: next }));
  }
  return next;
}

export function getAuthBackdropBaseHex(tone: AuthBackdropTone): string {
  return tone === 'cool' ? '#F5F7FA' : '#F6F4F1';
}

export function useAuthBackdropPreferences(): {
  concept: AuthBackdropConcept;
  tone: AuthBackdropTone;
  showcaseFrame: ShowcaseFrameConcept;
  setConcept: (concept: AuthBackdropConcept) => void;
  setTone: (tone: AuthBackdropTone) => void;
  setShowcaseFrame: (frame: ShowcaseFrameConcept) => void;
} {
  const [prefs, setPrefs] = useState<AuthBackdropPreferences>(() => getAuthBackdropPreferences());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = (e: Event) => {
      const detail = (e as CustomEvent<AuthBackdropPreferences>).detail;
      if (detail) {
        setPrefs(detail);
      } else {
        setPrefs(getAuthBackdropPreferences());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (
        e.key === STORAGE_CONCEPT_KEY ||
        e.key === STORAGE_TONE_KEY ||
        e.key === STORAGE_FRAME_KEY
      ) {
        setPrefs(getAuthBackdropPreferences());
      }
    };
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setConcept = useCallback((concept: AuthBackdropConcept) => {
    setAuthBackdropPreferences({ concept });
  }, []);

  const setTone = useCallback((tone: AuthBackdropTone) => {
    setAuthBackdropPreferences({ tone });
  }, []);

  const setShowcaseFrame = useCallback((showcaseFrame: ShowcaseFrameConcept) => {
    setAuthBackdropPreferences({ showcaseFrame });
  }, []);

  return {
    concept: prefs.concept,
    tone: prefs.tone,
    showcaseFrame: prefs.showcaseFrame,
    setConcept,
    setTone,
    setShowcaseFrame,
  };
}
