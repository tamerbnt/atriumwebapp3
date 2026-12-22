export interface OnboardingShowcaseSlide {
  readonly id: string;
  readonly src: string;
  readonly srcSm: string;
  readonly srcSet: string;
  readonly sizes: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly lqip: string;
}

export const ONBOARDING_SHOWCASE_SIZES = '(max-width: 768px) 90vw, 42vw';

export const ONBOARDING_SHOWCASE_SLIDES: ReadonlyArray<OnboardingShowcaseSlide> = [
  {
    id: 'chaos_archives',
    src: '/assets/aistudio/chaos_archives.webp',
    srcSm: '/assets/aistudio/chaos_archives-480.webp',
    srcSet:
      '/assets/aistudio/chaos_archives-480.webp 480w, /assets/aistudio/chaos_archives.webp 800w',
    sizes: ONBOARDING_SHOWCASE_SIZES,
    width: 800,
    height: 1200,
    alt: 'Chaos des archives et paperasse manuelle',
    lqip: 'data:image/webp;base64,UklGRrYAAABXRUJQVlA4IKoAAAAwBgCdASoYACQAPt1epkyopSOiMBqqqRAbiWYAqScOQpgUazzz+mxKWfDxuNI85Zh6hq5NknqVZ6iAAP4Ujb31UWGuj7X4uDJ80rH7QH+pi7mzKUmAmUkQnvsBLUUUtuXUEvbTbBRhPNLxatWIAegKQecXRMaTlXhk4hijqIGc7b5FmjmXc3D46Dt6GX68dQjoTIEEQcXn5xFb7VhDxymtUwDIYv8O7MAAAA==',
  },
  {
    id: 'souvenirs_velours',
    src: '/assets/aistudio/souvenirs_velours.webp',
    srcSm: '/assets/aistudio/souvenirs_velours-480.webp',
    srcSet:
      '/assets/aistudio/souvenirs_velours-480.webp 480w, /assets/aistudio/souvenirs_velours.webp 800w',
    sizes: ONBOARDING_SHOWCASE_SIZES,
    width: 800,
    height: 1200,
    alt: 'Surcharge et processus administratifs fragmentés',
    lqip: 'data:image/webp;base64,UklGRrIAAABXRUJQVlA4IKYAAACQBgCdASoYACQAPs1UoUynpKMrOrZoAWAZiWQAnTNiegAvujhpMim0A73Y5kiZ05BDnpRrwrQgm65oBY2AAP70jDSIRBgLzQoKQNEzgrvZHXzdzo7RHdKkm8zUNwCRj4GUYk1pNbMN1PIaeecN64WdghhGpDoa+aoocNM3Q9KXO/TsoWHuj/MGUwvXZ57FQlLECQbfyjUKI1kLLkuWRxFmkx6zVOAA',
  },
  {
    id: 'chaos_vers_serenite',
    src: '/assets/aistudio/du_chaos_vers_serenite.webp',
    srcSm: '/assets/aistudio/du_chaos_vers_serenite-480.webp',
    srcSet:
      '/assets/aistudio/du_chaos_vers_serenite-480.webp 480w, /assets/aistudio/du_chaos_vers_serenite.webp 800w',
    sizes: ONBOARDING_SHOWCASE_SIZES,
    width: 800,
    height: 1200,
    alt: 'Du chaos vers la sérénité avec Atrium OS',
    lqip: 'data:image/webp;base64,UklGRrYAAABXRUJQVlA4IKoAAACQBgCdASoYACQAPt1UqUyopCQiMBqqqRAbiWUAt+va+38ImGAAhaVtaHrAD8tZZLTtAliyWAjMdoRWB0GAAP6l3Fv55Cp+g51ZEttZuLHpT+4wdxoRC9EM00COEhkC8VTBPwI92Hi+7nrpmSvHB5+oqYscX61i24u+xNRyEPqIFGFKj2V899Djk3p0M2n1SxcTSoRXNe89HQEypupRSrmlvmHtnoMVk2HwAA==',
  },
  {
    id: 'reseau_futuriste',
    src: '/assets/aistudio/reseau_futuriste.webp',
    srcSm: '/assets/aistudio/reseau_futuriste-480.webp',
    srcSet:
      '/assets/aistudio/reseau_futuriste-480.webp 480w, /assets/aistudio/reseau_futuriste.webp 800w',
    sizes: ONBOARDING_SHOWCASE_SIZES,
    width: 800,
    height: 1200,
    alt: 'Réseau futuriste d’espaces de travail interconnectés',
    lqip: 'data:image/webp;base64,UklGRsYAAABXRUJQVlA4ILoAAADwBgCdASoYACQAPt1crE+opKQiKrgKARAbiWQArDlBUd4JTqhlwGqwDzLHRmUsIOJ1t/Z9erMph8euxlmsKshgAP7ZWCWPIyOOLkzXlOKCvcGPkSRrwUUZlQQE4O3jH87XD9vAL4zzQJL0kM3vbCIApD1n7tOxCjXPj1cF5RjRz8zV0hjLpnqJaYAbytGK230f0lip2TKF0/9qXyPkYbk2O6RuuNkHDWglQmx/PhGEAlH+sBqVVvPIAAA=',
  },
];

let preloadStarted = false;
const decodedSlideIds = new Set<string>();

function shouldUseSmallCandidate(): boolean {
  if (typeof window === 'undefined') return false;
  const dpr = window.devicePixelRatio || 1;
  const effectiveWidth = window.innerWidth * 0.42 * dpr;
  return effectiveWidth <= 520;
}

/**
 * Starts parallel preloading and off-thread decoding for all onboarding showcase slides.
 * Safe to call repeatedly (idempotent singleton).
 */
export function preloadOnboardingShowcaseImages(): void {
  if (preloadStarted || typeof window === 'undefined' || typeof Image === 'undefined') {
    return;
  }
  preloadStarted = true;

  const useSmall = shouldUseSmallCandidate();

  ONBOARDING_SHOWCASE_SLIDES.forEach((slide, index) => {
    const img = new Image();
    img.decoding = 'async';
    if ('fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority =
        index === 0 ? 'high' : 'low';
    }
    img.sizes = slide.sizes;
    img.srcset = slide.srcSet;
    img.src = useSmall ? slide.srcSm : slide.src;

    const markReady = () => {
      decodedSlideIds.add(slide.id);
    };

    if (typeof img.decode === 'function') {
      void img.decode().then(markReady, () => {
        if (img.complete && img.naturalWidth > 0) markReady();
      });
    } else {
      img.onload = markReady;
    }
  });
}

export function isShowcaseSlideDecoded(id: string): boolean {
  return decodedSlideIds.has(id);
}
