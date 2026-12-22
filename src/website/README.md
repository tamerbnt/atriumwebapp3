# Atrium 16-Category Website Template System

Shared modular website architecture driving both the live Studio Preview (`WebsitePreviewStudio`) and public SSR websites (`/s/:slug`).

## Architecture

- **Resources (`/src/website/resources/`)**
  - `motionTokens.ts`: Canonical motion timing (`150/240/480/700ms`, `620ms` nav blob, `60ms` reveal stagger capped at 6 items, `0.1` scroll lerp, `40px` header compact threshold, `25%` hero parallax, `1200ms` quartic count-up, `3200ms` toast bar, `360ms` shake/bump) scoped under `[data-atrium-site="true"]`.
  - `themePresets.ts`: Surface tokens (`#FBF8F5`, `#14110F`, `#0E0B0A`, `#E4DCD5`, `#F2B632`), 6 global background presets, per-module surface resolver, and WCAG AA contrast helpers (`ensureAccessibleAccent`, `ensureAccessibleInk`).
  - `svgRecipes.ts`: Spectral 8-stop palette, verbatim reference `<symbol id="m0..m5">` sprite, and 16 category 64-unit geometric focal artwork paths.
  - `categoryBlueprints.ts`: Complete composition recipes across all 16 business categories (`membership_session`, `appointment_service`, `pos_inventory`, `project_milestone`, `rental_booking`, `education_cohort`, `freelance_solo`, `trading_commercial`, `medical_clinic`, `legal_accounting`, `auto_garage`, `real_estate`, `manufacturing_production`, `logistics_delivery`, `construction_contractor`, `agriculture_farming`).
  - `i18n.ts`: Complete FR / AR (RTL) / EN UI dictionaries and currency formatting (`DZD` / `EUR`).
  - `fixtures/index.ts`: QA & test fixtures extracted from the 16 category mockups (tests only; never used as production defaults).

- **Illustrations (`/src/website/illustrations/generator.ts`)**
  - Deterministic SVG generator producing byte-reproducible hero artwork (`<25KB`), card motifs, and strict XSS sanitization (`sanitizeSvgMarkup`).
  - Users can switch hero visuals in Studio between generated SVG (motif/seed/hue), uploaded photos (`jpg/jpeg/png/webp/avif/svg`, max 10 MB), or sanitized custom SVG, and reset to the generated category default at any time.

- **Motion Engine (`/src/website/motion/`)**
  - `LenisScrollController`, `NavBlobBar`, `TabUnderlineBar`, `MagneticButton`, `RevealObserver`, `CountUpStat`, `FloatingField`, `AccordionRow`, `MarqueeStrip`, `CartDrawer`, `LightboxModal`, `ModalDialog`, `ToastBanner`, `LoadingMorphButton`, `SwapContainer`, `MotionReducedProvider`.

- **Maps (`/src/website/maps/`)**
  - `LocationGoogleMap` & `StudioLocationPicker` powered by `@vis.gl/react-google-maps` (`Maps JavaScript API` & `Places API (New)`), with safe fallback to Google Maps links & branch hours when API keys are absent or offline.

- **Modular Sections & Footer (`/src/website/sections/` + `/src/website/SiteRenderer.tsx`)**
  - 21 shared section modules supporting toggle on/off, reorder (with locked `header`, `hero`, `final_cta`, `footer`), inline copy overrides, per-module background overrides, and data-volume adaptation (12-item reveal above 8 items; 20-item pagination + search/filter at 25+ items).
  - Prominent inline SVG `"by Atrium"` signature footer (`[data-by-atrium-signature="true"]`, `viewBox="0 0 2098.5 847"`) rendered at the bottom of every template in Studio and `/s/:slug`.

## Verification

Run the dedicated test suite:

```bash
npm run test:atrium
```
