import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  isShowcaseSlideDecoded,
  ONBOARDING_SHOWCASE_SLIDES,
  preloadOnboardingShowcaseImages,
} from './onboardingShowcaseAssets';
import { subscribeMotionTierChange } from '../../utils/motionCoordinator';
import {
  useAuthBackdropPreferences,
  type ShowcaseFrameConcept,
} from './authBackdropConcepts';

const SLIDE_DURATION_MS = 5000;
const WIPE_DURATION_MS = 780;
const WIPE_EASING = 'cubic-bezier(0.72, 0, 0.22, 1)';
const SEAM_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

export interface OnboardingShowcaseCardProps {
  isAr: boolean;
}

function getIsReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  return (
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    document.documentElement.getAttribute('data-atr-motion') === 'off'
  );
}

function cancelSlideAnims(list: Array<Animation | undefined>) {
  for (const anim of list) {
    anim?.cancel();
  }
  list.length = 0;
}

export const OnboardingShowcaseCard: React.FC<OnboardingShowcaseCardProps> = React.memo(
  ({ isAr }) => {
    const { showcaseFrame } = useAuthBackdropPreferences();
    const slideCount = ONBOARDING_SHOWCASE_SLIDES.length;

    const [activeIndex, setActiveIndex] = useState(0);
    const [prevIndex, setPrevIndex] = useState<number | null>(null);
    const [direction, setDirection] = useState<1 | -1>(1);
    const [transitionId, setTransitionId] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [isPageHidden, setIsPageHidden] = useState(false);
    const [progress, setProgress] = useState(0);
    const [reducedMotion, setReducedMotion] = useState<boolean>(false);
    const [loadedSlides, setLoadedSlides] = useState<Record<string, boolean>>(() => {
      const initial: Record<string, boolean> = {};
      for (const slide of ONBOARDING_SHOWCASE_SLIDES) {
        if (isShowcaseSlideDecoded(slide.id)) {
          initial[slide.id] = true;
        }
      }
      return initial;
    });

    const elapsedRef = useRef(0);
    const lastTickRef = useRef<number | null>(null);
    const dragStartXRef = useRef<number | null>(null);
    const imgRefs = useRef<Array<HTMLImageElement | null>>([]);
    const slideLayerRefs = useRef<Array<HTMLDivElement | null>>([]);
    const slideInnerRefs = useRef<Array<HTMLDivElement | null>>([]);
    const slideDimRefs = useRef<Array<HTMLDivElement | null>>([]);
    const slideSeamRefs = useRef<Array<HTMLDivElement | null>>([]);
    const runningAnimsRef = useRef<Array<Animation | undefined>>([]);
    const activeIndexRef = useRef(activeIndex);
    activeIndexRef.current = activeIndex;

    // Ensure parallel preload has started (usually kicked off earlier during App boot)
    useEffect(() => {
      preloadOnboardingShowcaseImages();
      return () => {
        cancelSlideAnims(runningAnimsRef.current);
      };
    }, []);

    // Sync reduced motion preference safely on client (reacts live to unified motion tier)
    useEffect(() => {
      setReducedMotion(getIsReducedMotion());
      const unsubTier = subscribeMotionTierChange(() => {
        setReducedMotion(getIsReducedMotion());
      });
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return unsubTier;
      }
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = () => setReducedMotion(getIsReducedMotion());
      mq.addEventListener?.('change', onChange);
      return () => {
        unsubTier();
        mq.removeEventListener?.('change', onChange);
      };
    }, []);

    // Hydrate already-complete cached images on mount so LQIP hides immediately
    useEffect(() => {
      const alreadyReady: Record<string, boolean> = {};
      let found = false;
      ONBOARDING_SHOWCASE_SLIDES.forEach((slide, idx) => {
        const el = imgRefs.current[idx];
        if (el && el.complete && el.naturalWidth > 0) {
          alreadyReady[slide.id] = true;
          found = true;
        }
      });
      if (found) {
        setLoadedSlides((prev) => ({ ...prev, ...alreadyReady }));
      }
    }, []);

    // Pause autoplay when tab is hidden
    useEffect(() => {
      if (typeof document === 'undefined') return;
      const onVisibility = () => {
        setIsPageHidden(document.hidden);
        lastTickRef.current = null;
      };
      document.addEventListener('visibilitychange', onVisibility);
      return () => document.removeEventListener('visibilitychange', onVisibility);
    }, []);

    // Run compositor-only parallax clip-path wipe directly on persistent DOM nodes (zero <img> remounts)
    useLayoutEffect(() => {
      if (transitionId === 0 || prevIndex === null || prevIndex === activeIndex) return;
      cancelSlideAnims(runningAnimsRef.current);

      const inLayer = slideLayerRefs.current[activeIndex];
      const inInner = slideInnerRefs.current[activeIndex];
      const inSeam = slideSeamRefs.current[activeIndex];
      const outLayer = slideLayerRefs.current[prevIndex];
      const outInner = slideInnerRefs.current[prevIndex];
      const outDim = slideDimRefs.current[prevIndex];

      if (!inLayer || !outLayer || typeof inLayer.animate !== 'function') return;

      const anims = runningAnimsRef.current;

      if (reducedMotion) {
        inLayer.style.opacity = '1';
        inLayer.style.clipPath = '';
        if (inInner) inInner.style.transform = '';
        if (outLayer) outLayer.style.opacity = '';
        if (outInner) outInner.style.transform = '';
        if (outDim) outDim.style.opacity = '0';
        if (inSeam) inSeam.style.opacity = '0';
        return;
      }

      // Direction mirrored cleanly for RTL Arabic layout
      const visualDir = isAr ? -direction : direction;
      const clipFrom =
        visualDir >= 0 ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)';
      const inShiftFrom = visualDir >= 0 ? '9%' : '-9%';
      const outShiftTo = visualDir >= 0 ? '-15%' : '15%';

      anims.push(
        inLayer.animate(
          [
            { clipPath: clipFrom, opacity: 1 },
            { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 },
          ],
          { duration: WIPE_DURATION_MS, easing: WIPE_EASING, fill: 'both' }
        )
      );

      if (inInner) {
        anims.push(
          inInner.animate(
            [
              { transform: `translate3d(${inShiftFrom}, 0, 0) scale(1.07)` },
              { transform: 'translate3d(0%, 0, 0) scale(1)' },
            ],
            { duration: WIPE_DURATION_MS, easing: WIPE_EASING, fill: 'both' }
          )
        );
      }

      if (outInner) {
        anims.push(
          outInner.animate(
            [
              { transform: 'translate3d(0%, 0, 0) scale(1)' },
              { transform: `translate3d(${outShiftTo}, 0, 0) scale(0.955)` },
            ],
            { duration: WIPE_DURATION_MS, easing: WIPE_EASING, fill: 'both' }
          )
        );
      }

      if (outDim) {
        anims.push(
          outDim.animate([{ opacity: 0 }, { opacity: 0.44 }], {
            duration: WIPE_DURATION_MS * 0.9,
            easing: WIPE_EASING,
            fill: 'forwards',
          })
        );
      }

      if (inSeam) {
        anims.push(
          inSeam.animate([{ opacity: 0.85 }, { opacity: 0 }], {
            duration: WIPE_DURATION_MS,
            easing: SEAM_EASING,
            fill: 'both',
          })
        );
      }
    }, [transitionId, activeIndex, prevIndex, direction, isAr, reducedMotion]);

    const goToSlide = useCallback(
      (targetIndex: number, explicitDir?: 1 | -1) => {
        const normalized = ((targetIndex % slideCount) + slideCount) % slideCount;
        const current = activeIndexRef.current;
        if (normalized === current) return;

        const inferredDir: 1 | -1 = explicitDir ?? (normalized > current ? 1 : -1);

        setPrevIndex(current);
        setDirection(inferredDir);
        setActiveIndex(normalized);
        setTransitionId((id) => id + 1);
        elapsedRef.current = 0;
        lastTickRef.current = null;
        setProgress(0);
      },
      [slideCount]
    );

    const effectivePaused = isPaused || isPageHidden || reducedMotion;

    // Smooth rAF-driven progress bar synced to auto-advance with seamless pause/resume
    useEffect(() => {
      if (effectivePaused || typeof window === 'undefined') {
        lastTickRef.current = null;
        return;
      }

      let rafId = 0;
      const tick = (now: number) => {
        if (lastTickRef.current === null) {
          lastTickRef.current = now;
        }
        const delta = Math.min(250, Math.max(0, now - lastTickRef.current));
        lastTickRef.current = now;

        elapsedRef.current += delta;
        if (elapsedRef.current >= SLIDE_DURATION_MS) {
          elapsedRef.current = 0;
          lastTickRef.current = now;
          const next = (activeIndexRef.current + 1) % slideCount;
          setPrevIndex(activeIndexRef.current);
          setDirection(1);
          setActiveIndex(next);
          setTransitionId((id) => id + 1);
          setProgress(0);
        } else {
          setProgress(elapsedRef.current / SLIDE_DURATION_MS);
        }
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
      return () => {
        window.cancelAnimationFrame(rafId);
        lastTickRef.current = null;
      };
    }, [effectivePaused, slideCount]);

    const handleMarkLoaded = useCallback((id: string) => {
      setLoadedSlides((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
    }, []);

    // Pointer swipe scoped strictly to the card (prevents bubbling to onboarding step swipe)
    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      dragStartXRef.current = e.clientX;
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragStartXRef.current === null) return;
      const deltaX = e.clientX - dragStartXRef.current;
      dragStartXRef.current = null;
      if (Math.abs(deltaX) > 42) {
        const swipeForward = isAr ? deltaX > 0 : deltaX < 0;
        goToSlide(activeIndex + (swipeForward ? 1 : -1), swipeForward ? 1 : -1);
      }
    };

    const handleTouchStop = (e: React.TouchEvent<HTMLDivElement>) => {
      e.stopPropagation();
    };

    const visualDir = isAr ? -direction : direction;

    const frameStyles: Record<
      ShowcaseFrameConcept,
      {
        shadow: string;
        outer: string;
        inner: string;
        innerRadius: string;
        outerDataSq: 'panel' | 'none';
      }
    > = {
      classic: {
        shadow: '[filter:drop-shadow(0_20px_44px_rgba(23,19,15,0.11))]',
        outer:
          'bg-white rounded-[var(--r-panel,28px)] [--sq-stroke:rgba(23,19,15,0.09)] p-3',
        inner:
          'rounded-[var(--r-card,16px)] bg-[#ECE8E2] [--sq-stroke:rgba(23,19,15,0.08)]',
        innerRadius: 'rounded-[var(--r-card,16px)]',
        outerDataSq: 'panel',
      },
      frameless: {
        shadow:
          '[filter:drop-shadow(0_24px_52px_rgba(23,19,15,0.16))_drop-shadow(0_8px_22px_rgba(201,70,31,0.12))]',
        outer: 'bg-transparent rounded-[26px] p-0',
        inner:
          'rounded-[26px] bg-[#17130F] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28)]',
        innerRadius: 'rounded-[26px]',
        outerDataSq: 'none',
      },
      frosted: {
        shadow:
          '[filter:drop-shadow(0_24px_50px_rgba(23,19,15,0.12))_drop-shadow(0_6px_18px_rgba(201,70,31,0.08))]',
        outer:
          'bg-white/38 backdrop-blur-xl rounded-[30px] p-2.5 border border-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),inset_0_0_0_1px_rgba(255,255,255,0.36),0_0_0_1px_rgba(23,19,15,0.06)]',
        inner:
          'rounded-[20px] bg-[#17130F] shadow-[0_8px_24px_rgba(23,19,15,0.18),inset_0_0_0_1px_rgba(255,255,255,0.22)]',
        innerRadius: 'rounded-[20px]',
        outerDataSq: 'none',
      },
      fluted: {
        shadow:
          '[filter:drop-shadow(0_24px_50px_rgba(23,19,15,0.14))_drop-shadow(0_6px_18px_rgba(201,70,31,0.09))]',
        outer:
          'showcase-fluted-bezel rounded-[30px] p-3.5 border border-white/75',
        inner:
          'rounded-[18px] bg-[#17130F] shadow-[0_10px_28px_rgba(23,19,15,0.22),inset_0_0_0_1px_rgba(255,255,255,0.26)]',
        innerRadius: 'rounded-[18px]',
        outerDataSq: 'none',
      },
      aperture: {
        shadow: '[filter:drop-shadow(0_20px_42px_rgba(23,19,15,0.10))]',
        outer:
          'bg-[#FAF7F4]/92 backdrop-blur-md rounded-[22px] p-3.5 border border-[#17130F]/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]',
        inner:
          'rounded-[12px] bg-[#17130F] ring-1 ring-[#17130F]/12 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]',
        innerRadius: 'rounded-[12px]',
        outerDataSq: 'none',
      },
      ember: {
        shadow:
          '[filter:drop-shadow(0_24px_48px_rgba(23,19,15,0.13))_drop-shadow(0_10px_28px_rgba(201,70,31,0.16))]',
        outer:
          'bg-gradient-to-b from-[#FFFDFB] to-[#F7F1EB] rounded-[28px] p-2.5 border border-[#C9461F]/22 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.85),inset_0_1px_2px_rgba(201,70,31,0.08)]',
        inner:
          'rounded-[18px] bg-[#17130F] ring-1 ring-[#C9461F]/24 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]',
        innerRadius: 'rounded-[18px]',
        outerDataSq: 'none',
      },
    };
    const activeFrame = frameStyles[showcaseFrame];
    const bottomScrimRadius =
      showcaseFrame === 'frameless'
        ? 'rounded-b-[26px]'
        : showcaseFrame === 'frosted'
        ? 'rounded-b-[20px]'
        : showcaseFrame === 'fluted' || showcaseFrame === 'ember'
        ? 'rounded-b-[18px]'
        : showcaseFrame === 'aperture'
        ? 'rounded-b-[12px]'
        : 'rounded-b-[var(--r-card,16px)]';

    return (
      <div
        data-showcase-frame={showcaseFrame}
        className={`h-full min-h-0 max-h-[min(100%,calc(42vw*1.5))] aspect-[2/3] w-auto max-w-full transition-[filter] duration-300 ${activeFrame.shadow}`}
      >
        <div
          {...(activeFrame.outerDataSq === 'panel'
            ? { 'data-sq': 'panel', 'data-sq-border': 'solid' }
            : {})}
          className={`flex flex-col justify-between w-full h-full min-h-0 overflow-hidden relative group/card transition-all duration-300 ${activeFrame.outer}`}
        >
          {/* Precision corner registration ticks for the Swiss Registration Plate concept */}
          {showcaseFrame === 'aperture' && (
            <>
              <span aria-hidden="true" className="pointer-events-none absolute top-[6px] left-[6px] w-2.5 h-2.5 border-t-[1.5px] border-l-[1.5px] border-[#C9461F]/70 rounded-tl-[3px] z-20" />
              <span aria-hidden="true" className="pointer-events-none absolute top-[6px] right-[6px] w-2.5 h-2.5 border-t-[1.5px] border-r-[1.5px] border-[#C9461F]/70 rounded-tr-[3px] z-20" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-[6px] left-[6px] w-2.5 h-2.5 border-b-[1.5px] border-l-[1.5px] border-[#C9461F]/70 rounded-bl-[3px] z-20" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-[6px] right-[6px] w-2.5 h-2.5 border-b-[1.5px] border-r-[1.5px] border-[#C9461F]/70 rounded-br-[3px] z-20" />
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-[5px] -translate-y-1/2 w-[5px] h-px bg-[#17130F]/22 z-20" />
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-[5px] -translate-y-1/2 w-[5px] h-px bg-[#17130F]/22 z-20" />
            </>
          )}

          {/* Main Image Viewport — all 4 slides stay mounted to eliminate re-decode flicker */}
          <div
            {...(showcaseFrame === 'classic'
              ? { 'data-sq': 'card', 'data-sq-border': 'solid' }
              : {})}
            className={`relative flex-1 min-h-0 w-full h-full overflow-hidden select-none touch-pan-y cursor-grab active:cursor-grabbing transition-[border-radius,box-shadow] duration-300 ${activeFrame.inner}`}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => {
              setIsPaused(false);
              dragStartXRef.current = null;
            }}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onTouchStart={handleTouchStop}
            onTouchEnd={handleTouchStop}
          >
            {ONBOARDING_SHOWCASE_SLIDES.map((slide, idx) => {
              const isActive = idx === activeIndex;
              const isPrevious = idx === prevIndex && prevIndex !== activeIndex;
              const isLoaded = Boolean(loadedSlides[slide.id]);

              const zIndex = isActive ? 3 : isPrevious ? 2 : 1;

              return (
                <div
                  key={slide.id}
                  ref={(el) => {
                    slideLayerRefs.current[idx] = el;
                  }}
                  aria-hidden={!isActive}
                  style={{
                    zIndex,
                    visibility: isActive || isPrevious ? 'visible' : 'hidden',
                    opacity: isActive || isPrevious ? 1 : 0,
                    willChange: isActive || isPrevious ? 'clip-path, opacity' : 'auto',
                  }}
                  className="absolute inset-0 w-full h-full overflow-hidden bg-[#100D0B]"
                >
                  {/* Inner parallax layer animated directly via WAAPI */}
                  <div
                    ref={(el) => {
                      slideInnerRefs.current[idx] = el;
                    }}
                    style={{
                      willChange: isActive || isPrevious ? 'transform' : 'auto',
                    }}
                    className="relative w-full h-full"
                  >
                    {/* Tiny inline blur-up placeholder shown only until full WebP loads */}
                    {!isLoaded && (
                      <img
                        src={slide.lqip}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-xl pointer-events-none"
                      />
                    )}

                    <img
                      ref={(el) => {
                        imgRefs.current[idx] = el;
                      }}
                      src={slide.src}
                      srcSet={slide.srcSet}
                      sizes={slide.sizes}
                      alt={slide.alt || 'Atrium OS Showcase'}
                      width={slide.width}
                      height={slide.height}
                      className={`relative w-full h-full object-cover object-center pointer-events-none transition-opacity duration-300 ${
                        isLoaded ? 'opacity-100' : 'opacity-0'
                      }`}
                      loading="eager"
                      decoding={idx === 0 ? 'sync' : 'async'}
                      fetchPriority={idx === 0 ? 'high' : 'low'}
                      draggable={false}
                      onLoad={() => handleMarkLoaded(slide.id)}
                    />
                  </div>

                  {/* Depth darkening overlay on outgoing slide behind the wipe */}
                  <div
                    ref={(el) => {
                      slideDimRefs.current[idx] = el;
                    }}
                    style={{ opacity: 0 }}
                    className="absolute inset-0 bg-black pointer-events-none"
                  />

                  {/* Subtle incoming wipe curtain seam highlight */}
                  <div
                    ref={(el) => {
                      slideSeamRefs.current[idx] = el;
                    }}
                    style={{ opacity: 0 }}
                    className={`absolute inset-y-0 w-px bg-gradient-to-b from-transparent via-white/60 to-transparent pointer-events-none ${
                      visualDir >= 0 ? 'left-0' : 'right-0'
                    }`}
                  />
                </div>
              );
            })}

            {/* Luxury Edge Lighting Vignette */}
            <div className={`absolute inset-0 pointer-events-none shadow-[inset_0_0_32px_rgba(0,0,0,0.42)] z-10 ${activeFrame.innerRadius}`} />

            {/* Subtle top glass specular highlight for optical depth */}
            {showcaseFrame !== 'classic' && (
              <div
                aria-hidden="true"
                className={`absolute inset-0 pointer-events-none z-10 shadow-[inset_0_1px_0_rgba(255,255,255,0.34)] ${activeFrame.innerRadius}`}
              />
            )}

            {/* Subtle Bottom Scrim for Progress Bar Legibility */}
            <div className={`absolute inset-x-0 bottom-0 h-16 pointer-events-none bg-gradient-to-t from-black/60 via-black/20 to-transparent z-10 ${bottomScrimRadius}`} />

            {/* Synced Clickable Progress Indicators */}
            <div
              role="tablist"
              aria-label="Showcase slides"
              className="absolute bottom-[var(--s3,12px)] inset-x-4 flex items-center justify-center gap-[var(--s2,8px)] z-20"
            >
              {ONBOARDING_SHOWCASE_SLIDES.map((slide, idx) => {
                const isActive = idx === activeIndex;
                const isPast = idx < activeIndex;
                const fillScale = isPast ? 1 : isActive ? progress : 0;

                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={slide.alt}
                    onClick={(e) => {
                      e.stopPropagation();
                      goToSlide(idx);
                    }}
                    className="group/dot py-2 flex-1 max-w-[44px] cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--brand-on-dark,#FF8F63)] rounded-full"
                  >
                    <span className="block h-[3px] w-full rounded-full bg-white/30 overflow-hidden transition-colors group-hover/dot:bg-white/45">
                      <span
                        className={`block h-full w-full rounded-full ${
                          isAr ? 'origin-right' : 'origin-left'
                        } ${
                          isActive
                            ? 'bg-[var(--brand-on-dark,#FF8F63)] shadow-[0_0_8px_rgba(255,138,76,0.75)]'
                            : 'bg-white/80'
                        }`}
                        style={{
                          transform: `scaleX(${fillScale})`,
                        }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }
);

OnboardingShowcaseCard.displayName = 'OnboardingShowcaseCard';
