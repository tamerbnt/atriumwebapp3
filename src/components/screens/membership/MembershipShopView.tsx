import React, { useMemo } from 'react';
import { ShoppingBag } from 'lucide-react';
import {
  selectCurrentProductsFromState,
  shallowEqualObjects,
  useAtriumSelector,
} from '../../../services/store';
import { BoutiqueWorkspace } from '../../shared/boutique/BoutiqueWorkspace';
import type { BoutiqueCatalogItem } from '../../shared/boutique/boutiqueTypes';

export const MembershipShopView: React.FC = React.memo(() => {
  const { products, language } = useAtriumSelector(
    (s) => ({
      products: selectCurrentProductsFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );

  const isAr = language === 'ar';
  const isEn = language === 'en';

  const catalogItems: BoutiqueCatalogItem[] = useMemo(
    () =>
      products.map((p) => ({
        id: p.id,
        kind: 'product',
        name: p.name,
        sku: p.sku || p.id.slice(-6).toUpperCase(),
        barcode: p.barcode,
        category: p.category || 'Pro-Shop',
        priceDzd: p.price?.amount ?? 0,
        costDzd: Number(p.costPrice ?? p.cost?.amount ?? Math.round((p.price?.amount ?? 0) * 0.6)),
        stockQuantity: p.stockQuantity ?? 0,
        reorderLevel: p.reorderLevel ?? 5,
        unit: p.unit || 'pcs',
        taxRate: p.taxRate,
        isActive: p.isActive !== false,
        isWeighted: p.isWeighted,
        pluCode: p.pluCode,
        branchId: p.branchId,
        facilityId: p.facilityId,
        description: p.description,
        rawProduct: p,
      })),
    [products]
  );

  return (
    <BoutiqueWorkspace
      category="membership_session"
      headerIcon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
      headerTitle={
        isAr
          ? 'المتجر'
          : isEn
          ? 'Shop'
          : 'Boutique'
      }
      headerSubtitle={
        isAr
          ? 'المكملات والمعدات والبيع السريع للأعضاء'
          : isEn
          ? 'Supplements, gear & fast member counter checkout'
          : 'Compléments, équipements & encaissement rapide adhérents'
      }
      catalogItems={catalogItems}
    />
  );
});

MembershipShopView.displayName = 'MembershipShopView';
