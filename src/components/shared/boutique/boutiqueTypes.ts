import React from 'react';
import type {
  PosOrderChannel,
  PosSelectedModifier,
  Product,
  ServiceItem,
} from '../../../types/index';

export interface BoutiqueCatalogItem {
  id: string;
  kind: 'product' | 'service';
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  priceDzd: number;
  costDzd: number;
  stockQuantity: number;
  reorderLevel: number;
  unit?: string;
  taxRate?: number;
  isActive: boolean;
  isWeighted?: boolean;
  pluCode?: string;
  branchId?: string;
  facilityId?: string;
  supplier?: string;
  description?: string;
  durationMinutes?: number;
  rawProduct?: Product;
  rawService?: ServiceItem;
}

export interface BoutiqueTicketLine {
  lineKey: string;
  item: BoutiqueCatalogItem;
  quantity: number;
  /** Percentage discount on this line (0..100). 100 = Offert (free). */
  lineDiscountPct: number;
  /** Fixed discount amount in DZD (when restored from legacy held order). */
  lineDiscountFixedDzd?: number;
  variantId?: string;
  variantLabel?: string;
  modifiers?: PosSelectedModifier[];
  modifiersUnitDeltaDzd?: number;
  unitPriceOverride?: number;
  weightKg?: number;
  pluCode?: string;
  notes?: string;
}

export interface BoutiqueCustomerOption {
  id: string;
  name: string;
  subtitle: string;
  mono: string;
  tone: 'o' | 'b' | 'g' | 'y' | 'z';
  phone?: string;
  walletBalanceDzd?: number;
  loyaltyPoints?: number;
}

export interface BoutiqueRolePermissions {
  normalizedRole: string;
  isExecutive: boolean;
  isReadOnlyAuditor: boolean;
  canUseCaisse: boolean;
  canSettleCash: boolean;
  canViewCatalogue: boolean;
  canManageCatalogue: boolean;
  canViewSuppliers: boolean;
  canManageSuppliers: boolean;
  canViewTablesKds: boolean;
  canEditReceiptSettings: boolean;
  requiresPinForSensitive: boolean;
}

export interface BoutiqueVerticalTabSpec {
  id: string;
  label: string;
  icon: React.ReactNode;
  count?: number | string;
  disabled?: boolean;
  onHover?: () => void;
  renderContent: () => React.ReactNode;
}

export type BoutiquePaymentMode =
  | 'Cash'
  | 'Card'
  | 'BankTransfer'
  | 'MemberBalance'
  | 'Credit'
  | 'Split';

export interface BoutiqueHeldTicketLocal {
  id: string;
  referenceName: string;
  customerId: string;
  ticketDiscountPct: number;
  note: string;
  lines: BoutiqueTicketLine[];
  createdAt: string;
}

export interface BoutiqueReceiptSnapshot {
  id: string;
  ticketNo: string;
  createdAt: string;
  customerName: string;
  customerPhone?: string;
  paymentMethod: BoutiquePaymentMode;
  amountTendered?: number;
  changeGiven?: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  note?: string;
  cashierName?: string;
  orderChannel?: PosOrderChannel;
  tableLabel?: string;
  items: Array<{
    productName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    variantLabel?: string;
    discountLabel?: string;
  }>;
}
