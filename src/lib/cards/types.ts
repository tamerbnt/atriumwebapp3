export type CardSeries = 0 | 1 | 2 | 3 | 4;

export type CardBaseLayout = 'cla' | 'ban' | 'tra' | 'her';

export type CardBaseSurface = 'cla' | 'som' | 'cou' | 'duo';

export type CardLogoStyle =
  | 'square_mono'
  | 'round_color'
  | 'wide_mono'
  | 'tall_color'
  | 'wide_color'
  | 'none';

export type CardTypographyPreset =
  | 'atrium'
  | 'serif'
  | 'geometric'
  | 'slab'
  | 'arabic_rtl';

export type CardFinish = 'print' | 'foil';

export type CardBrandBehavior = 'accent' | 'surface' | 'material';

export type CardContrastTarget = 'lines' | 'text';

export interface CardTemplateDefinition {
  key: string; // 'base-cla-cla', 's1-roman', 's2-egy', 's3-ama', 's4-cun'
  cssClass: string; // 'k-b-cla k-s-cla', 'k-roman', 'k-s4neo', 'k-marb'
  series: CardSeries;
  order: number; // 1..16 within series
  name: string;
  nameFr: string;
  nameAr: string;
  era: string;
  material: string;
  version: number; // immutable once released
  fontFamilies: string[]; // for subsetting & PDF embedding
  arabicFallbackFont: 'Amiri' | 'Cairo' | 'Noto Sans Arabic';
  needsArabicFallback: boolean;
  finish: 'print'; // 'foil' only as explicit off-by-default print export option
  supportsFoil: boolean;
  brandBehavior: CardBrandBehavior;
  surfaceHex: string; // dominant card surface behind brand rules/shapes/text
  contrastTarget: CardContrastTarget; // 'lines' = 3:1, 'text' = 4.5:1
  defaultSampleKind: string;
  defaultSampleBusinessName: string;
  defaultFor?: string[]; // vertical keys
  baseLayout?: CardBaseLayout;
  baseSurface?: CardBaseSurface;
}

export type CardLocale = 'fr' | 'ar' | 'en';

export interface CardRenderInput {
  templateKey: string;
  side: 'front' | 'back';
  brandHex: string;
  brandEffectiveHex?: string;
  logo?: {
    url: string;
    hasTransparency?: boolean;
    engraved?: boolean;
  } | null;
  businessName: string;
  clientName: string;
  clientNumber: string; // e.g. '100201' or 12-digit card_number
  kindLabel: string;
  validUntil?: string;
  returnAddress?: string;
  returnPhone?: string;
  qrSvg: string;
  barcodeSvg?: string;
  nfc: { fitted: boolean };
  locale: CardLocale;
  showGuides?: boolean;
  showBleed?: boolean;
  instanceId?: string;
  baseLogoStyle?: CardLogoStyle;
  baseTypography?: CardTypographyPreset;
  baseUppercase?: boolean;
}

export interface CardRenderResult {
  html: string;
  template: CardTemplateDefinition;
  effectiveBrandHex: string;
  brandWasAdjusted: boolean;
  textOnBrandHex: '#0A0A0A' | '#FFFFFF';
  clientNameFontUnits: number;
  clientNameTruncated: boolean;
  businessNameTruncated: boolean;
  isRtl: boolean;
}

export interface CardColorSwatch {
  hex: string;
  name: string;
  nameFr: string;
}

export interface CardContrastEvaluation {
  brandHex: string;
  brandEffectiveHex: string;
  wasAdjusted: boolean;
  darkShadeHex: string;
  lightTintHex: string;
  textOnBrandHex: '#0A0A0A' | '#FFFFFF';
  onBrandContrast: number;
  onBrandGrade: 'AAA' | 'AA' | 'LOW';
  surfaceHex: string;
  requiredSurfaceContrast: number;
  originalSurfaceContrast: number;
  effectiveSurfaceContrast: number;
  passesSurface: boolean;
}

export type CardStatus = 'draft' | 'active' | 'suspended' | 'lost' | 'revoked' | 'expired';

export type CardEventType =
  | 'issued'
  | 'printed'
  | 'scanned_qr'
  | 'scanned_barcode'
  | 'scanned_nfc'
  | 'revoked'
  | 'reissued';

export interface CardRecord {
  id: string;
  tenantId: string;
  businessId: string;
  clientId: string;
  clientName: string;
  vertical: string;
  templateKey: string;
  templateVersion: number;
  brandHex: string;
  brandEffectiveHex: string;
  logoAssetId?: string | null;
  logoUrl?: string | null;
  logoHasTransparency?: boolean;
  logoEngraved?: boolean;
  baseLogoStyle?: CardLogoStyle;
  baseTypography?: CardTypographyPreset;
  baseUppercase?: boolean;
  displayName: string;
  kindLabel?: string;
  cardNumber: string; // 12 numeric digits
  tokenHash: string; // SHA-256 hex (never store plaintext token in DB)
  rotation: number;
  nfcUid?: string | null;
  nfcFitted: boolean;
  nfcNdefWrittenAt?: string | null;
  status: CardStatus;
  validUntil?: string | null;
  printBatchId?: string | null;
  createdAt: string;
  activatedAt?: string | null;
  revokedAt?: string | null;
  // Transient client/API session URL (derived server-side on issue/reissue)
  qrShortUrl?: string;
}

export interface CardEventRecord {
  id: string;
  cardId: string;
  tenantId: string;
  type: CardEventType;
  actorId?: string | null;
  meta?: Record<string, unknown>;
  at: string;
}

export interface CardBrandingPalette {
  id: string;
  name: string;
  hex: string;
}

export interface TenantCardBrandingConfig {
  defaultTemplateKey: string;
  brandHex: string;
  logoUrl?: string;
  logoAssetId?: string;
  logoHasTransparency?: boolean;
  logoEngraved?: boolean;
  baseLogoStyle?: CardLogoStyle;
  baseTypography?: CardTypographyPreset;
  baseUppercase?: boolean;
  displayName: string;
  returnAddress?: string;
  returnPhone?: string;
  savedPalettes: CardBrandingPalette[];
  proofAcknowledgedAt?: string;
}

export type CardSlotId =
  | 'logo'
  | 'business-name'
  | 'qr'
  | 'nfc'
  | 'client-name'
  | 'client-id'
  | 'kind-label'
  | 'atrium-signature'
  | 'barcode'
  | 'nfc-hint'
  | 'return-info'
  | 'cli';

export interface CardSlotBox {
  slot: CardSlotId;
  x: number;
  y: number;
  width: number;
  height: number;
  lockedEdgeExempt?: boolean;
}
