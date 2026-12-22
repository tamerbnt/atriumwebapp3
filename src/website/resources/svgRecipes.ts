/**
 * Exact byte-for-byte SVG motif <symbol id="m0">..`m5` definitions
 * extracted verbatim from the Interaction-Library HTML reference, plus
 * 8-stop spectral palette, per-category spectral windows from the 16 PDF
 * mockups, and 64-unit geometric hero focal artwork primitives.
 */

export const SPECTRAL_PALETTE = [
  '#E8473F',
  '#F28A2E',
  '#F2C23A',
  '#8FCB6B',
  '#3DB9A8',
  '#4A86E6',
  '#8E5BE3',
  '#E0589B',
] as const;

export const HERO_STAGE_VIEWBOX = '0 0 560 440';
export const HERO_STAGE_BG = '#0E0B0A';
export const MAX_SVG_BYTES = 25 * 1024; // 25 KB strict guardrail

/**
 * Exact inner <symbol> string matching `/.gmp_cache/ref_svg_symbols.svg` verbatim.
 * Separated into individual symbol strings so hash verification can prove byte identity
 * for both the entire sprite block and individual m0..m5 motifs.
 */
export const REF_SYMBOL_M0 =
  '<symbol id="m0" viewBox="0 0 100 100"><ellipse cx="50.0" cy="50.0" rx="46.0" ry="46.0" fill="none" stroke="#E8473F" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="41.7" ry="41.7" fill="none" stroke="#EF7633" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="37.4" ry="37.4" fill="none" stroke="#F2A033" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="33.0" ry="33.0" fill="none" stroke="#E8C33F" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="28.7" ry="28.7" fill="none" stroke="#A3C961" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="24.4" ry="24.4" fill="none" stroke="#66C28A" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="20.1" ry="20.1" fill="none" stroke="#40AFB4" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="15.7" ry="15.7" fill="none" stroke="#498BE0" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="11.4" ry="11.4" fill="none" stroke="#736CE4" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="7.1" ry="7.1" fill="none" stroke="#A75ACD" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="50.0" rx="2.8" ry="2.8" fill="none" stroke="#E0589B" stroke-width="0.9" opacity="0.9"></ellipse></symbol>';

export const REF_SYMBOL_M1 =
  '<symbol id="m1" viewBox="0 0 100 100"><path d="M60.0 50.0L98.0 50.0" stroke="#E8473F" stroke-width="1" opacity=".85" fill="none"></path><path d="M59.9 51.6L97.4 57.5" stroke="#EA533C" stroke-width="1" opacity=".85" fill="none"></path><path d="M59.5 53.1L95.7 64.8" stroke="#EC5E39" stroke-width="1" opacity=".85" fill="none"></path><path d="M58.9 54.5L92.8 71.8" stroke="#ED6A36" stroke-width="1" opacity=".85" fill="none"></path><path d="M58.1 55.9L88.8 78.2" stroke="#EF7633" stroke-width="1" opacity=".85" fill="none"></path><path d="M57.1 57.1L83.9 83.9" stroke="#F18230" stroke-width="1" opacity=".85" fill="none"></path><path d="M55.9 58.1L78.2 88.8" stroke="#F28D2F" stroke-width="1" opacity=".85" fill="none"></path><path d="M54.5 58.9L71.8 92.8" stroke="#F29731" stroke-width="1" opacity=".85" fill="none"></path><path d="M53.1 59.5L64.8 95.7" stroke="#F2A033" stroke-width="1" opacity=".85" fill="none"></path><path d="M51.6 59.9L57.5 97.4" stroke="#F2AA35" stroke-width="1" opacity=".85" fill="none"></path><path d="M50.0 60.0L50.0 98.0" stroke="#F2B437" stroke-width="1" opacity=".85" fill="none"></path><path d="M48.4 59.9L42.5 97.4" stroke="#F2BE39" stroke-width="1" opacity=".85" fill="none"></path><path d="M46.9 59.5L35.2 95.7" stroke="#E8C33F" stroke-width="1" opacity=".85" fill="none"></path><path d="M45.5 58.9L28.2 92.8" stroke="#D7C447" stroke-width="1" opacity=".85" fill="none"></path><path d="M44.1 58.1L21.8 88.8" stroke="#C5C650" stroke-width="1" opacity=".85" fill="none"></path><path d="M42.9 57.1L16.1 83.9" stroke="#B4C859" stroke-width="1" opacity=".85" fill="none"></path><path d="M41.9 55.9L11.2 78.2" stroke="#A3C961" stroke-width="1" opacity=".85" fill="none"></path><path d="M41.1 54.5L7.2 71.8" stroke="#91CB6A" stroke-width="1" opacity=".85" fill="none"></path><path d="M40.5 53.1L4.3 64.8" stroke="#83C874" stroke-width="1" opacity=".85" fill="none"></path><path d="M40.1 51.6L2.6 57.5" stroke="#74C57F" stroke-width="1" opacity=".85" fill="none"></path><path d="M40.0 50.0L2.0 50.0" stroke="#66C28A" stroke-width="1" opacity=".85" fill="none"></path><path d="M40.1 48.4L2.6 42.5" stroke="#58BF94" stroke-width="1" opacity=".85" fill="none"></path><path d="M40.5 46.9L4.3 35.2" stroke="#49BC9F" stroke-width="1" opacity=".85" fill="none"></path><path d="M41.1 45.5L7.2 28.2" stroke="#3DB8AA" stroke-width="1" opacity=".85" fill="none"></path><path d="M41.9 44.1L11.2 21.8" stroke="#40AFB4" stroke-width="1" opacity=".85" fill="none"></path><path d="M42.9 42.9L16.1 16.1" stroke="#42A6BF" stroke-width="1" opacity=".85" fill="none"></path><path d="M44.1 41.9L21.8 11.2" stroke="#449DCA" stroke-width="1" opacity=".85" fill="none"></path><path d="M45.5 41.1L28.2 7.2" stroke="#4694D5" stroke-width="1" opacity=".85" fill="none"></path><path d="M46.9 40.5L35.2 4.3" stroke="#498BE0" stroke-width="1" opacity=".85" fill="none"></path><path d="M48.4 40.1L42.5 2.6" stroke="#4F83E6" stroke-width="1" opacity=".85" fill="none"></path><path d="M50.0 40.0L50.0 2.0" stroke="#5B7BE5" stroke-width="1" opacity=".85" fill="none"></path><path d="M51.6 40.1L57.5 2.6" stroke="#6774E5" stroke-width="1" opacity=".85" fill="none"></path><path d="M53.1 40.5L64.8 4.3" stroke="#736CE4" stroke-width="1" opacity=".85" fill="none"></path><path d="M54.5 41.1L71.8 7.2" stroke="#7F65E4" stroke-width="1" opacity=".85" fill="none"></path><path d="M55.9 41.9L78.2 11.2" stroke="#8B5DE3" stroke-width="1" opacity=".85" fill="none"></path><path d="M57.1 42.9L83.9 16.1" stroke="#985BDA" stroke-width="1" opacity=".85" fill="none"></path><path d="M58.1 44.1L88.8 21.8" stroke="#A75ACD" stroke-width="1" opacity=".85" fill="none"></path><path d="M58.9 45.5L92.8 28.2" stroke="#B55AC1" stroke-width="1" opacity=".85" fill="none"></path><path d="M59.5 46.9L95.7 35.2" stroke="#C359B4" stroke-width="1" opacity=".85" fill="none"></path><path d="M59.9 48.4L97.4 42.5" stroke="#D259A8" stroke-width="1" opacity=".85" fill="none"></path></symbol>';

export const REF_SYMBOL_M2 =
  '<symbol id="m2" viewBox="0 0 100 100"><rect x="6.0" y="14.0" width="88.0" height="72.0" rx="9" fill="none" stroke="#E8473F" stroke-width=".9"></rect><rect x="10.5" y="17.6" width="79.0" height="64.8" rx="8" fill="none" stroke="#F18230" stroke-width=".9"></rect><rect x="15.0" y="21.2" width="70.0" height="57.6" rx="7" fill="none" stroke="#F2B437" stroke-width=".9"></rect><rect x="19.5" y="24.8" width="61.0" height="50.4" rx="6" fill="none" stroke="#B4C859" stroke-width=".9"></rect><rect x="24.0" y="28.4" width="52.0" height="43.2" rx="5" fill="none" stroke="#66C28A" stroke-width=".9"></rect><rect x="28.5" y="32.0" width="43.0" height="36.0" rx="4" fill="none" stroke="#42A6BF" stroke-width=".9"></rect><rect x="33.0" y="35.6" width="34.0" height="28.8" rx="3" fill="none" stroke="#5B7BE5" stroke-width=".9"></rect><rect x="37.5" y="39.2" width="25.0" height="21.6" rx="2" fill="none" stroke="#985BDA" stroke-width=".9"></rect><rect x="42.0" y="42.8" width="16.0" height="14.4" rx="2" fill="none" stroke="#E0589B" stroke-width=".9"></rect></symbol>';

export const REF_SYMBOL_M3 =
  '<symbol id="m3" viewBox="0 0 100 100"><path d="M50.0 10.0A40 40 0 1 1 12.4 36.3" fill="none" stroke="#E8473F" stroke-width="5" stroke-linecap="round"></path><path d="M50.0 24.0A26 26 0 1 1 37.0 72.5" fill="none" stroke="#66C28A" stroke-width="5" stroke-linecap="round"></path><path d="M50.0 38.0A12 12 0 0 1 59.2 57.7" fill="none" stroke="#E0589B" stroke-width="5" stroke-linecap="round"></path></symbol>';

export const REF_SYMBOL_M4 =
  '<symbol id="m4" viewBox="0 0 100 100"><ellipse cx="50.0" cy="24.0" rx="17.0" ry="17.0" fill="none" stroke="#E8473F" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="24.0" rx="13.8" ry="13.8" fill="none" stroke="#EB5A3A" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="24.0" rx="10.6" ry="10.6" fill="none" stroke="#EE6D35" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="24.0" rx="7.4" ry="7.4" fill="none" stroke="#F07F31" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="24.0" rx="4.2" ry="4.2" fill="none" stroke="#F2912F" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="50.0" cy="24.0" rx="1.0" ry="1.0" fill="none" stroke="#F2A033" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="74.7" cy="42.0" rx="17.0" ry="17.0" fill="none" stroke="#F2A033" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="74.7" cy="42.0" rx="13.8" ry="13.8" fill="none" stroke="#F2B036" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="74.7" cy="42.0" rx="10.6" ry="10.6" fill="none" stroke="#F2C03A" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="74.7" cy="42.0" rx="7.4" ry="7.4" fill="none" stroke="#DAC446" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="74.7" cy="42.0" rx="4.2" ry="4.2" fill="none" stroke="#BFC753" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="74.7" cy="42.0" rx="1.0" ry="1.0" fill="none" stroke="#A3C961" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="65.3" cy="71.0" rx="17.0" ry="17.0" fill="none" stroke="#A3C961" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="65.3" cy="71.0" rx="13.8" ry="13.8" fill="none" stroke="#88CA70" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="65.3" cy="71.0" rx="10.6" ry="10.6" fill="none" stroke="#71C581" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="65.3" cy="71.0" rx="7.4" ry="7.4" fill="none" stroke="#5BBF92" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="65.3" cy="71.0" rx="4.2" ry="4.2" fill="none" stroke="#44BAA3" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="65.3" cy="71.0" rx="1.0" ry="1.0" fill="none" stroke="#40AFB4" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="34.7" cy="71.0" rx="17.0" ry="17.0" fill="none" stroke="#40AFB4" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="34.7" cy="71.0" rx="13.8" ry="13.8" fill="none" stroke="#43A1C6" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="34.7" cy="71.0" rx="10.6" ry="10.6" fill="none" stroke="#4792D7" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="34.7" cy="71.0" rx="7.4" ry="7.4" fill="none" stroke="#4D84E6" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="34.7" cy="71.0" rx="4.2" ry="4.2" fill="none" stroke="#6078E5" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="34.7" cy="71.0" rx="1.0" ry="1.0" fill="none" stroke="#736CE4" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="25.3" cy="42.0" rx="17.0" ry="17.0" fill="none" stroke="#736CE4" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="25.3" cy="42.0" rx="13.8" ry="13.8" fill="none" stroke="#8660E3" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="25.3" cy="42.0" rx="10.6" ry="10.6" fill="none" stroke="#9B5BD7" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="25.3" cy="42.0" rx="7.4" ry="7.4" fill="none" stroke="#B25AC3" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="25.3" cy="42.0" rx="4.2" ry="4.2" fill="none" stroke="#C959AF" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="25.3" cy="42.0" rx="1.0" ry="1.0" fill="none" stroke="#E0589B" stroke-width="0.9" opacity="0.9"></ellipse></symbol>';

export const REF_SYMBOL_M5 =
  '<symbol id="m5" viewBox="0 0 100 100"><ellipse cx="36.0" cy="50.0" rx="32.0" ry="32.0" fill="none" stroke="#E8473F" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="28.7" ry="28.7" fill="none" stroke="#EC6138" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="25.3" ry="25.3" fill="none" stroke="#F07B32" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="22.0" ry="22.0" fill="none" stroke="#F29330" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="18.6" ry="18.6" fill="none" stroke="#F2A935" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="15.3" ry="15.3" fill="none" stroke="#F2BF39" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="11.9" ry="11.9" fill="none" stroke="#D1C54A" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="8.6" ry="8.6" fill="none" stroke="#AAC85D" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="5.3" ry="5.3" fill="none" stroke="#86C972" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="36.0" cy="50.0" rx="1.9" ry="1.9" fill="none" stroke="#66C28A" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="32.0" ry="32.0" fill="none" stroke="#66C28A" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="28.7" ry="28.7" fill="none" stroke="#46BBA1" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="25.3" ry="25.3" fill="none" stroke="#41ABB9" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="22.0" ry="22.0" fill="none" stroke="#4697D1" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="18.6" ry="18.6" fill="none" stroke="#4E84E6" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="15.3" ry="15.3" fill="none" stroke="#6873E5" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="11.9" ry="11.9" fill="none" stroke="#8362E4" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="8.6" ry="8.6" fill="none" stroke="#A05AD3" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="5.3" ry="5.3" fill="none" stroke="#C059B7" stroke-width="0.9" opacity="0.9"></ellipse><ellipse cx="64.0" cy="50.0" rx="1.9" ry="1.9" fill="none" stroke="#E0589B" stroke-width="0.9" opacity="0.9"></ellipse></symbol>';

/**
 * Exact outer SVG symbol sheet matching `Interaction-library` HTML byte-for-byte.
 */
export const REF_SVG_SYMBOLS_SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${REF_SYMBOL_M0}${REF_SYMBOL_M1}${REF_SYMBOL_M2}${REF_SYMBOL_M3}${REF_SYMBOL_M4}${REF_SYMBOL_M5}</defs></svg>`;

export type MotifId = 'm0' | 'm1' | 'm2' | 'm3' | 'm4' | 'm5';

export const MOTIF_LABELS: Record<MotifId, string> = {
  m0: 'Anneaux concentriques',
  m1: 'Soleil rayonnant',
  m2: 'Rectangles imbriqués',
  m3: 'Arcs d’orbite',
  m4: 'Fleur à 5 pétales',
  m5: 'Deux disques imbriqués',
};

/**
 * Per-category spectral hue window & default motif extracted from the 16 PDF mockups.
 */
export const CATEGORY_HUE_WINDOWS: Record<
  string,
  {
    motif: MotifId;
    stops: readonly string[];
    objectKind: string;
  }
> = {
  membership_session: {
    motif: 'm0',
    stops: ['#E8473F', '#ED6A36', '#F28D2F', '#F2AA35', '#E8C33F', '#B4C859', '#83C874', '#58BF94', '#40AFB4'],
    objectKind: 'barbell_rings',
  },
  appointment_service: {
    motif: 'm4',
    stops: ['#EA533C', '#EF7633', '#F29731', '#F2B437', '#D7C447', '#A3C961', '#74C57F', '#49BC9F', '#42A6BF'],
    objectKind: 'mirror_botanical',
  },
  pos_inventory: {
    motif: 'm2',
    stops: ['#EC5E39', '#F18230', '#F2A033', '#F2BE39', '#C5C650', '#91CB6A', '#66C289', '#3DB8AA', '#449DCA'],
    objectKind: 'tote_parcel',
  },
  project_milestone: {
    motif: 'm3',
    stops: ['#ED6A36', '#F28D2F', '#F2AA35', '#E8C33F', '#B4C859', '#83C874', '#58BF94', '#40AFB4', '#4694D5'],
    objectKind: 'milestone_nodes',
  },
  rental_booking: {
    motif: 'm1',
    stops: ['#EF7633', '#F29731', '#F2B437', '#D7C447', '#A3C961', '#74C57F', '#49BC9F', '#42A6BF', '#498BE0'],
    objectKind: 'key_calendar',
  },
  education_cohort: {
    motif: 'm5',
    stops: ['#F18230', '#F2A033', '#F2BE39', '#C5C650', '#91CB6A', '#66C28A', '#3DB8AA', '#449DCA', '#4F83E6'],
    objectKind: 'open_book_compass',
  },
  freelance_solo: {
    motif: 'm4',
    stops: ['#F28D2F', '#F2AA35', '#E8C33F', '#B4C859', '#83C874', '#58BF94', '#40AFB4', '#4694D5', '#5B7BE5'],
    objectKind: 'pen_nib_prism',
  },
  trading_commercial: {
    motif: 'm2',
    stops: ['#F29731', '#F2B437', '#D7C447', '#A3C961', '#74C57F', '#49BC9F', '#42A6BF', '#498BE0', '#6774E5'],
    objectKind: 'stacked_crates',
  },
  medical_clinic: {
    motif: 'm0',
    stops: ['#F2A033', '#F2BE39', '#C5C650', '#91CB6A', '#66C28A', '#3DB8AA', '#449DCA', '#4F83E6', '#736CE4'],
    objectKind: 'cross_pulse',
  },
  legal_accounting: {
    motif: 'm2',
    stops: ['#F2AA35', '#E8C33F', '#B4C859', '#83C874', '#58BF94', '#40AFB4', '#4694D5', '#5B7BE5', '#7F65E4'],
    objectKind: 'balance_ledger',
  },
  auto_garage: {
    motif: 'm1',
    stops: ['#F2B437', '#D7C447', '#A3C961', '#74C57F', '#49BC9F', '#42A6BF', '#498BE0', '#6774E5', '#8B5DE3'],
    objectKind: 'wheel_wrench',
  },
  real_estate: {
    motif: 'm5',
    stops: ['#F2BE39', '#C5C650', '#91CB6A', '#66C28A', '#3DB8AA', '#449DCA', '#4F83E6', '#736CE4', '#985BDA'],
    objectKind: 'roofline_arch',
  },
  manufacturing_production: {
    motif: 'm1',
    stops: ['#E8C33F', '#B4C859', '#83C874', '#58BF94', '#40AFB4', '#4694D5', '#5B7BE5', '#7F65E4', '#A75ACD'],
    objectKind: 'gear_caliper',
  },
  logistics_delivery: {
    motif: 'm3',
    stops: ['#D7C447', '#A3C961', '#74C57F', '#49BC9F', '#42A6BF', '#498BE0', '#6774E5', '#8B5DE3', '#B55AC1'],
    objectKind: 'route_parcel',
  },
  construction_contractor: {
    motif: 'm2',
    stops: ['#C5C650', '#91CB6A', '#66C28A', '#3DB8AA', '#449DCA', '#4F83E6', '#736CE4', '#985BDA', '#C359B4'],
    objectKind: 'crane_beam',
  },
  agriculture_farming: {
    motif: 'm4',
    stops: ['#B4C859', '#83C874', '#58BF94', '#40AFB4', '#4694D5', '#5B7BE5', '#7F65E4', '#A75ACD', '#D259A8'],
    objectKind: 'olive_harvest',
  },
};

/**
 * 64-unit grid focal center artwork for each of the 16 categories.
 * Scaled cleanly into the hero oval dark window centered at (280, 220).
 */
export function buildFocalObjectPaths(
  category: string,
  primary: string,
  secondary: string,
  highlight = '#FFE9A8'
): string {
  switch (category) {
    case 'membership_session':
      return `
        <line x1="16" y1="32" x2="48" y2="32" stroke="${primary}" stroke-width="3.2" stroke-linecap="round"/>
        <rect x="10" y="21" width="6" height="22" rx="2" fill="none" stroke="${secondary}" stroke-width="2.2"/>
        <rect x="48" y="21" width="6" height="22" rx="2" fill="none" stroke="${secondary}" stroke-width="2.2"/>
        <rect x="6" y="25" width="4" height="14" rx="1.5" fill="none" stroke="${highlight}" stroke-width="1.6"/>
        <rect x="54" y="25" width="4" height="14" rx="1.5" fill="none" stroke="${highlight}" stroke-width="1.6"/>
        <circle cx="32" cy="32" r="22" fill="none" stroke="${highlight}" stroke-width="1" opacity="0.55"/>`;
    case 'appointment_service':
      return `
        <ellipse cx="32" cy="29" rx="15" ry="20" fill="none" stroke="${primary}" stroke-width="2.4"/>
        <ellipse cx="32" cy="29" rx="10" ry="14" fill="none" stroke="${secondary}" stroke-width="1.4"/>
        <line x1="32" y1="49" x2="32" y2="57" stroke="${highlight}" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="23" y1="57" x2="41" y2="57" stroke="${primary}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M26 22 C28 19, 32 19, 34 22" fill="none" stroke="${highlight}" stroke-width="1.6" stroke-linecap="round"/>`;
    case 'pos_inventory':
      return `
        <rect x="15" y="24" width="34" height="28" rx="4" fill="none" stroke="${primary}" stroke-width="2.4"/>
        <path d="M23 24 V18 A9 9 0 0 1 41 18 V24" fill="none" stroke="${secondary}" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="23" y1="34" x2="41" y2="34" stroke="${highlight}" stroke-width="1.6"/>
        <line x1="27" y1="41" x2="37" y2="41" stroke="${secondary}" stroke-width="1.6"/>`;
    case 'project_milestone':
      return `
        <path d="M12 44 L24 26 L38 36 L52 16" fill="none" stroke="${primary}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="12" cy="44" r="3.6" fill="#0E0B0A" stroke="${secondary}" stroke-width="2.2"/>
        <circle cx="24" cy="26" r="3.6" fill="#0E0B0A" stroke="${highlight}" stroke-width="2.2"/>
        <circle cx="38" cy="36" r="3.6" fill="#0E0B0A" stroke="${secondary}" stroke-width="2.2"/>
        <circle cx="52" cy="16" r="4.5" fill="${primary}" stroke="${highlight}" stroke-width="2"/>`;
    case 'rental_booking':
      return `
        <circle cx="23" cy="32" r="10" fill="none" stroke="${primary}" stroke-width="2.4"/>
        <circle cx="23" cy="32" r="3.5" fill="none" stroke="${highlight}" stroke-width="1.6"/>
        <line x1="33" y1="32" x2="53" y2="32" stroke="${secondary}" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="44" y1="32" x2="44" y2="40" stroke="${secondary}" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="50" y1="32" x2="50" y2="38" stroke="${highlight}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'education_cohort':
      return `
        <path d="M10 18 L32 24 L54 18 V46 L32 52 L10 46 Z" fill="none" stroke="${primary}" stroke-width="2.2" stroke-linejoin="round"/>
        <line x1="32" y1="24" x2="32" y2="52" stroke="${secondary}" stroke-width="2"/>
        <line x1="16" y1="27" x2="26" y2="30" stroke="${highlight}" stroke-width="1.5"/>
        <line x1="38" y1="30" x2="48" y2="27" stroke="${highlight}" stroke-width="1.5"/>
        <circle cx="32" cy="14" r="3" fill="${highlight}"/>`;
    case 'freelance_solo':
      return `
        <polygon points="32,10 46,32 38,50 26,50 18,32" fill="none" stroke="${primary}" stroke-width="2.2" stroke-linejoin="round"/>
        <line x1="32" y1="10" x2="32" y2="31" stroke="${secondary}" stroke-width="1.8"/>
        <circle cx="32" cy="33" r="3" fill="${highlight}"/>
        <line x1="25" y1="54" x2="39" y2="54" stroke="${secondary}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'trading_commercial':
      return `
        <polygon points="32,12 52,22 32,32 12,22" fill="none" stroke="${primary}" stroke-width="2.2" stroke-linejoin="round"/>
        <polyline points="12,22 12,42 32,52 52,42 52,22" fill="none" stroke="${secondary}" stroke-width="2.2" stroke-linejoin="round"/>
        <line x1="32" y1="32" x2="32" y2="52" stroke="${highlight}" stroke-width="1.8"/>`;
    case 'medical_clinic':
      return `
        <rect x="26" y="13" width="12" height="38" rx="3" fill="none" stroke="${primary}" stroke-width="2.2"/>
        <rect x="13" y="26" width="38" height="12" rx="3" fill="none" stroke="${secondary}" stroke-width="2.2"/>
        <polyline points="17,32 25,32 29,25 34,39 38,32 47,32" fill="none" stroke="${highlight}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'legal_accounting':
      return `
        <line x1="32" y1="13" x2="32" y2="51" stroke="${primary}" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="15" y1="21" x2="49" y2="21" stroke="${secondary}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M12 34 L17 21 L22 34 Z" fill="none" stroke="${highlight}" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M42 34 L47 21 L52 34 Z" fill="none" stroke="${highlight}" stroke-width="1.8" stroke-linejoin="round"/>
        <line x1="22" y1="51" x2="42" y2="51" stroke="${primary}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'auto_garage':
      return `
        <circle cx="32" cy="32" r="19" fill="none" stroke="${primary}" stroke-width="2.6"/>
        <circle cx="32" cy="32" r="10" fill="none" stroke="${secondary}" stroke-width="2"/>
        <circle cx="32" cy="32" r="3" fill="${highlight}"/>
        <line x1="32" y1="13" x2="32" y2="22" stroke="${highlight}" stroke-width="1.6"/>
        <line x1="16" y1="42" x2="23" y2="37" stroke="${highlight}" stroke-width="1.6"/>
        <line x1="48" y1="42" x2="41" y2="37" stroke="${highlight}" stroke-width="1.6"/>`;
    case 'real_estate':
      return `
        <polyline points="11,31 32,14 53,31" fill="none" stroke="${primary}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="17,28 17,50 47,50 47,28" fill="none" stroke="${secondary}" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="27" y="36" width="10" height="14" rx="1.5" fill="none" stroke="${highlight}" stroke-width="1.8"/>`;
    case 'manufacturing_production':
      return `
        <circle cx="32" cy="32" r="14" fill="none" stroke="${primary}" stroke-width="2.6" stroke-dasharray="6 4"/>
        <circle cx="32" cy="32" r="7.5" fill="none" stroke="${secondary}" stroke-width="2"/>
        <rect x="29" y="10" width="6" height="6" rx="1" fill="${highlight}"/>
        <rect x="29" y="48" width="6" height="6" rx="1" fill="${highlight}"/>
        <rect x="10" y="29" width="6" height="6" rx="1" fill="${highlight}"/>
        <rect x="48" y="29" width="6" height="6" rx="1" fill="${highlight}"/>`;
    case 'logistics_delivery':
      return `
        <path d="M12 44 C20 18, 44 46, 52 20" fill="none" stroke="${primary}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4 3"/>
        <circle cx="12" cy="44" r="4" fill="none" stroke="${secondary}" stroke-width="2.2"/>
        <path d="M52 14 A6 6 0 1 1 46 20 C46 24, 52 29, 52 29 C52 29, 58 24, 58 20 A6 6 0 0 1 52 14 Z" fill="none" stroke="${highlight}" stroke-width="2"/>`;
    case 'construction_contractor':
      return `
        <line x1="20" y1="52" x2="20" y2="14" stroke="${primary}" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="14" y1="20" x2="52" y2="20" stroke="${secondary}" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="20" y1="14" x2="46" y2="20" stroke="${highlight}" stroke-width="1.6"/>
        <line x1="44" y1="20" x2="44" y2="34" stroke="${highlight}" stroke-width="1.8"/>
        <rect x="38" y="34" width="12" height="10" rx="1.5" fill="none" stroke="${primary}" stroke-width="2"/>`;
    case 'agriculture_farming':
    default:
      return `
        <path d="M18 46 C18 26, 36 16, 50 18 C48 34, 38 46, 18 46 Z" fill="none" stroke="${primary}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M14 50 L42 24" fill="none" stroke="${secondary}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="28" cy="30" r="3" fill="none" stroke="${highlight}" stroke-width="1.6"/>
        <circle cx="37" cy="25" r="2.2" fill="${highlight}"/>`;
  }
}
