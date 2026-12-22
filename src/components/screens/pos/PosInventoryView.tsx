import React, { useCallback, useMemo, useState } from 'react';
import {
  Boxes,
  Barcode,
  ChevronDown,
  Layers,
  ArrowDownUp,
} from 'lucide-react';
import {
  formatDisclosureSummary,
  resolveInitialDisclosureState,
} from '../../../utils/modalDisclosure';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentProductsFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type {
  Product,
  ProductRecipeIngredient,
  ProductVariant,
} from '../../../types/index';
import { useTranslation } from '../../../utils/useTranslation';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button } from '@/atrium/core';
import { WmsBarcodePrintModal, BarcodeLabelTarget } from '../../common/wms/WmsBarcodePrintModal';
import { WmsWorkspace } from '../../common/wms/WmsWorkspace';
import { PosStockMovementsPanel } from './PosStockMovementsPanel';
import { BoutiqueWorkspace } from '../../shared/boutique/BoutiqueWorkspace';
import { resolveBoutiquePermissions } from '../../shared/boutique/boutiqueRbac';
import type {
  BoutiqueCatalogItem,
  BoutiqueVerticalTabSpec,
} from '../../shared/boutique/boutiqueTypes';

export interface PosInventoryViewProps {
  initialTab?: 'catalogue' | 'fournisseurs' | 'movements' | 'wms';
}

export const PosInventoryView: React.FC<PosInventoryViewProps> = ({
  initialTab = 'catalogue',
}) => {
  const { t, language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const {
    account,
    currentUser,
    products,
    currentBranch,
    currentBusinessConfig,
    activePosRole,
    activePosSubRole,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      products: selectCurrentProductsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      activePosRole: s.activePosRole || 'owner',
      activePosSubRole: s.activePosSubRole || 'cashier',
    }),
    shallowEqualObjects
  );

  const { addProduct, updateProduct } = useAtriumActions();

  const perms = useMemo(
    () =>
      resolveBoutiquePermissions('pos_inventory', {
        currentUser,
        accountId: account?.id,
        branchId: currentBranch?.id,
        activePosRole,
        activePosSubRole,
        businessConfig: currentBusinessConfig,
      }),
    [currentUser, account?.id, currentBranch?.id, activePosRole, activePosSubRole, currentBusinessConfig]
  );

  const taxContext = useTaxRegimeContext();
  const businessCurrency = useBusinessCurrency();
  const configuredDefaultTva = taxContext.isZeroTva ? 0 : (currentBusinessConfig.defaultTvaRate ?? 19);
  const lowStockThreshold = Math.max(
    0,
    currentBusinessConfig?.categorySettings?.lowStockThreshold ?? 10
  );
  const isStaff = !perms.canManageCatalogue;

  // Complex Product Form Modal state (variants, BOM, PLU scale, expiryDate)
  const [isProductFormModalOpen, setIsProductFormModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('Beverage');
  const [formSku, setFormSku] = useState('');
  const [formBarcode, setFormBarcode] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formCost, setFormCost] = useState('');
  const [formStock, setFormStock] = useState('');
  const [formReorder, setFormReorder] = useState('');
  const [formUnit, setFormUnit] = useState('pcs');
  const [formTaxRate, setFormTaxRate] = useState(configuredDefaultTva);
  const [formPluCode, setFormPluCode] = useState('');
  const [formIsWeighted, setFormIsWeighted] = useState(false);
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [formVariants, setFormVariants] = useState<ProductVariant[]>([]);
  const [formRecipeBom, setFormRecipeBom] = useState<ProductRecipeIngredient[]>([]);
  const [showScaleAndExpiry, setShowScaleAndExpiry] = useState(false);
  const [showVariantsAndBom, setShowVariantsAndBom] = useState(false);

  // Batch barcode labels modal
  const [barcodePrintTargets, setBarcodePrintTargets] = useState<BarcodeLabelTarget[] | null>(
    null
  );

  const catalogItems: BoutiqueCatalogItem[] = useMemo(
    () =>
      products.map((p) => ({
        id: p.id,
        kind: 'product',
        name: p.name,
        sku: p.sku || p.id,
        barcode: p.barcode,
        category: p.category || 'General',
        priceDzd: Number(p.price?.amount || 0),
        costDzd: Number(
          p.costPrice ?? p.cost?.amount ?? Math.round((p.price?.amount || 0) * 0.6)
        ),
        stockQuantity: Number(p.stockQuantity || 0),
        reorderLevel: Number(p.reorderLevel ?? lowStockThreshold),
        unit: p.unit || 'pcs',
        taxRate: taxContext.isZeroTva ? 0 : (p.taxRate ?? configuredDefaultTva),
        isActive: p.isActive !== false,
        isWeighted: Boolean(p.isWeighted),
        pluCode: p.pluCode,
        branchId: p.branchId,
        facilityId: p.facilityId,
        description: p.description,
        rawProduct: p,
      })),
    [products, configuredDefaultTva, lowStockThreshold, taxContext.isZeroTva]
  );

  const handleOpenAddProduct = useCallback(() => {
    setEditingProductId(null);
    setFormName('');
    setFormCategory('Beverage');
    setFormSku('');
    setFormBarcode('');
    setFormPrice('');
    setFormCost('');
    setFormStock('');
    setFormReorder(String(lowStockThreshold));
    setFormUnit('pcs');
    setFormTaxRate(configuredDefaultTva);
    setFormPluCode('');
    setFormIsWeighted(false);
    setFormExpiryDate('');
    setFormVariants([]);
    setFormRecipeBom([]);
    setShowScaleAndExpiry(false);
    setShowVariantsAndBom(false);
    setIsProductFormModalOpen(true);
  }, [configuredDefaultTva, lowStockThreshold]);

  const handleOpenEditProduct = useCallback(
    (prod: Product) => {
      setEditingProductId(prod.id);
      setFormName(prod.name);
      setFormCategory(prod.category || 'Beverage');
      setFormSku(prod.sku || '');
      setFormBarcode(prod.barcode || '');
      setFormPrice(String(prod.price.amount));
      setFormCost(
        String(prod.costPrice || prod.cost?.amount || Math.round(prod.price.amount * 0.6))
      );
      setFormStock(String(prod.stockQuantity));
      setFormReorder(String(prod.reorderLevel ?? lowStockThreshold));
      setFormUnit(prod.unit || 'pcs');
      setFormTaxRate(taxContext.isZeroTva ? 0 : (prod.taxRate ?? configuredDefaultTva));
      setFormPluCode(prod.pluCode || '');
      setFormIsWeighted(Boolean(prod.isWeighted));
      setFormExpiryDate(prod.expiryDate || '');
      const vars = Array.isArray(prod.variants) ? prod.variants.map((v) => ({ ...v })) : [];
      const boms = Array.isArray(prod.recipeBom) ? prod.recipeBom.map((r) => ({ ...r })) : [];
      setFormVariants(vars);
      setFormRecipeBom(boms);
      setShowScaleAndExpiry(
        resolveInitialDisclosureState(true, [prod.pluCode, prod.expiryDate, prod.isWeighted || undefined])
      );
      setShowVariantsAndBom(
        resolveInitialDisclosureState(true, [vars.length > 0 ? vars.length : undefined, boms.length > 0 ? boms.length : undefined])
      );
      setIsProductFormModalOpen(true);
    },
    [configuredDefaultTva, lowStockThreshold, taxContext.isZeroTva]
  );

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canManageCatalogue) return;
    const priceNum = parseFloat(formPrice);
    const costNum = formCost === '' ? 0 : parseFloat(formCost);
    const stockNum = parseInt(formStock, 10);
    const reorderNum = formReorder === '' ? lowStockThreshold : parseInt(formReorder, 10);
    if (!formName.trim() || isNaN(priceNum) || priceNum <= 0 || isNaN(stockNum) || stockNum < 0) {
      return;
    }
    const cleanedVariants = formVariants.filter((v) => v.label.trim().length > 0);
    const cleanedBom = formRecipeBom.filter(
      (r) => r.ingredientProductId && r.quantityPerUnit > 0
    );

    if (editingProductId) {
      updateProduct(editingProductId, {
        name: formName.trim(),
        category: formCategory,
        sku: formSku.trim(),
        barcode: formBarcode.trim() || undefined,
        price: { amount: priceNum, currency: businessCurrency },
        cost: { amount: isNaN(costNum) ? 0 : costNum, currency: businessCurrency },
        costPrice: isNaN(costNum) ? 0 : costNum,
        stockQuantity: stockNum,
        reorderLevel: isNaN(reorderNum) ? lowStockThreshold : reorderNum,
        unit: formUnit,
        taxRate: taxContext.isZeroTva ? 0 : formTaxRate,
        pluCode: formPluCode.trim() || undefined,
        isWeighted: formIsWeighted,
        expiryDate: formExpiryDate || undefined,
        variants: cleanedVariants.length > 0 ? cleanedVariants : undefined,
        recipeBom: cleanedBom.length > 0 ? cleanedBom : undefined,
      });
    } else {
      addProduct({
        name: formName.trim(),
        description: `${formCategory} article in ${currentBranch.name}`,
        category: formCategory,
        sku: formSku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
        barcode: formBarcode.trim() || `6131100${Date.now().toString().slice(-6)}`,
        price: { amount: priceNum, currency: businessCurrency },
        cost: { amount: isNaN(costNum) ? 0 : costNum, currency: businessCurrency },
        costPrice: isNaN(costNum) ? 0 : costNum,
        stockQuantity: stockNum,
        reorderLevel: isNaN(reorderNum) ? lowStockThreshold : reorderNum,
        unit: formUnit,
        taxRate: taxContext.isZeroTva ? 0 : formTaxRate,
        pluCode: formPluCode.trim() || undefined,
        isWeighted: formIsWeighted,
        expiryDate: formExpiryDate || undefined,
        variants: cleanedVariants.length > 0 ? cleanedVariants : undefined,
        recipeBom: cleanedBom.length > 0 ? cleanedBom : undefined,
        isActive: true,
        isPinned: false,
      });
    }
    setIsProductFormModalOpen(false);
    setEditingProductId(null);
  };

  const verticalTabs: BoutiqueVerticalTabSpec[] = useMemo(() => {
    const tabs: BoutiqueVerticalTabSpec[] = [
      {
        id: 'movements',
        label: L('Stock Movements', 'Mouvements de stock', 'حركات المخزون'),
        icon: <ArrowDownUp size={20} strokeWidth={1.8} aria-hidden="true" />,
        renderContent: () => <PosStockMovementsPanel />,
      },
    ];
    if (perms.canViewSuppliers && isPhase2_5Enabled()) {
      tabs.push({
        id: 'wms',
        label: 'WMS / FEFO',
        icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
        renderContent: () => <WmsWorkspace onOpenCatalog={handleOpenAddProduct} />,
      });
    }
    return tabs;
  }, [perms.canViewSuppliers, isAr, isEn, handleOpenAddProduct]);

  const extraCatalogueToolbarActions = products.length > 0 ? (
    <button
      type="button"
      data-no-liquid="true"
      data-sq="ctl"
      data-sq-border="solid"
      onClick={() =>
        setBarcodePrintTargets(
          products.slice(0, 24).map((p) => ({
            code: p.barcode || p.sku || p.id,
            productName: p.name,
            sku: p.sku,
            expiryDate: p.expiryDate,
            priceDzd: p.price?.amount,
          }))
        )
      }
      className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--card)] hover:bg-[var(--hover)] text-[var(--ink)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
      title={L('Print Labels', 'Étiquettes', 'طباعة الملصقات')}
      aria-label={L('Print Labels', 'Étiquettes', 'طباعة الملصقات')}
    >
      <Barcode size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  ) : undefined;

  return (
    <>
      <BoutiqueWorkspace
        category="pos_inventory"
        headerTitle={L('Inventory', 'Stock', 'المخزون')}
        headerSubtitle={currentBranch?.name}
        headerIcon={<Boxes size={20} strokeWidth={1.8} aria-hidden="true" />}
        catalogItems={catalogItems}
        initialTab={initialTab}
        verticalTabs={verticalTabs}
        extraCatalogueToolbarActions={extraCatalogueToolbarActions}
        onAddCustomCatalogItem={perms.canManageCatalogue ? handleOpenAddProduct : undefined}
        onEditCustomCatalogItem={
          perms.canManageCatalogue
            ? (it) => {
                if (it.rawProduct) {
                  handleOpenEditProduct(it.rawProduct);
                  return true;
                }
                return false;
              }
            : undefined
        }
      />

      {/* Complex Product Creation / Edit Modal (Variants, BOM, PLU, Expiry) */}
      <Modal
        isOpen={isProductFormModalOpen}
        onClose={() => setIsProductFormModalOpen(false)}
        title={
          editingProductId
            ? L('Edit Product', 'Modifier le Produit', 'تعديل بيانات المنتج')
            : L('Add New Product', 'Ajouter un Nouveau Produit', 'إضافة منتج جديد للكتالوج')
        }
      >
        <form onSubmit={handleSaveProduct} className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
          <div className="space-y-3">
            <LabelInput
              field="ProdName"
              label={L('Product name', 'Nom de l’article / désignation', 'اسم المنتج أو الصنف')}
              required
              value={formName}
              onChange={setFormName}
              placeholder={L('e.g. Roasted Arabica Coffee 1kg', 'Ex: Café Torréfié Arabica 1kg', 'مثال: قهوة أرابيكا 1 كغ')}
              width="100%"
              height={40}
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelSelect
                field="ProdCategory"
                label={L('Category', 'Catégorie', 'التصنيف')}
                value={formCategory}
                onChange={setFormCategory}
                options={[
                  { value: 'Beverage', label: L('Beverages & Coffee', 'Boissons & Cafés', 'مشروبات وقهوة') },
                  { value: 'Grocery', label: L('Grocery & Oils', 'Épicerie Fine & Huiles', 'بقالة وزيوت') },
                  { value: 'Bakery', label: L('Bakery & Pastry', 'Boulangerie & Pâtisserie', 'مخبوزات وحلويات') },
                  { value: 'Supplement', label: L('Supplements', 'Compléments & Diététique', 'مكملات غذائية') },
                  { value: 'Equipment', label: L('Equipment & Accessories', 'Équipements & Accessoires', 'معدات وإكسسوارات') },
                  { value: 'General', label: L('General Items', 'Articles Généraux', 'منتجات عامة') },
                ]}
                height={40}
                corner={12}
              />
              <LabelSelect
                field="ProdUnit"
                label={L('Sales Unit', 'Unité de vente', 'وحدة القياس')}
                value={formUnit}
                onChange={setFormUnit}
                options={[
                  { value: 'pcs', label: L('Piece (pcs)', 'Pièce (pcs)', 'قطعة (pcs)') },
                  { value: 'pack', label: L('Pack / Lot', 'Paquet / Lot', 'حزمة / علبة') },
                  { value: 'box', label: L('Box', 'Boîte', 'صندوق') },
                  { value: 'kg', label: L('Kilogram (kg)', 'Kilogramme (kg)', 'كيلوغرام (kg)') },
                  { value: 'l', label: L('Liter (l)', 'Litre (l)', 'لتر (l)') },
                ]}
                height={40}
                corner={12}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="ProdSku"
                label="SKU"
                required
                value={formSku}
                onChange={setFormSku}
                placeholder="POS-COF-01"
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="ProdBarcode"
                label={L('EAN-13 Barcode', 'Code-Barres EAN-13', 'الباركود EAN')}
                value={formBarcode}
                onChange={setFormBarcode}
                placeholder="6131100200101"
                width="100%"
                height={40}
                corner={12}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
            <div className="t-small font-semibold text-[var(--brand-text)]">
              {L('Pricing & Inventory', 'Tarifs & Stock Initial', 'الأسعار والمخزون')}
            </div>
            <div className={`grid ${isStaff ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'} gap-3 tabular-nums`}>
              <LabelInput
                field="ProdRetail"
                label={L(`Retail Price TTC (${businessCurrency})`, `Prix de Vente TTC (${businessCurrency})`, `سعر البيع للعموم (${businessCurrency})`)}
                type="number"
                placeholder="1500"
                required
                value={formPrice}
                onChange={setFormPrice}
                width="100%"
                height={40}
                corner={12}
              />
              {!isStaff && (
                <LabelInput
                  field="ProdCost"
                  label={L(`Cost Price HT (${businessCurrency})`, `Coût d’Achat HT (${businessCurrency})`, `سعر التكلفة / الشراء (${businessCurrency})`)}
                  type="number"
                  placeholder="900"
                  required
                  value={formCost}
                  onChange={setFormCost}
                  width="100%"
                  height={40}
                  corner={12}
                />
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
              <LabelInput
                field="ProdStock"
                label={L('Initial Stock', 'Stock Initial Réel', 'الكمية المتوفرة حالياً')}
                type="number"
                placeholder="25"
                required
                value={formStock}
                onChange={setFormStock}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="ProdReorder"
                label={L('Reorder Threshold', 'Seuil d’Alerte Réassort', 'حد التنبيه بالنقص')}
                type="number"
                placeholder={String(lowStockThreshold)}
                required
                value={formReorder}
                onChange={setFormReorder}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--atr-divider)] space-y-3">
            <button
              type="button"
              aria-expanded={showScaleAndExpiry}
              onClick={() => setShowScaleAndExpiry((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
            >
              <div className="min-w-0">
                <div className="t-small font-semibold text-[var(--ink)]">
                  {L('Scale PLU, Expiry & Weight', 'Balance PLU, Péremption & Poids', 'رمز الميزان والصلاحية')}
                </div>
                {!showScaleAndExpiry && (
                  <div className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [
                        formPluCode.trim() ? `PLU ${formPluCode.trim()}` : null,
                        formExpiryDate || null,
                        formIsWeighted ? L('Weighted', 'Au poids', 'بالوزن') : null,
                      ],
                      L('Optional scale & lot flags', 'PLU, DLVO, vente au poids', 'اختياري للميزان والصلاحية')
                    )}
                  </div>
                )}
              </div>
              <ChevronDown
                size={16}
                className={`shrink-0 text-[var(--muted)] transition-transform ${showScaleAndExpiry ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {showScaleAndExpiry && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <LabelInput
                  field="ProdPlu"
                  label={L('Scale PLU Code', 'Code PLU Balance', 'رمز الميزان (PLU)')}
                  value={formPluCode}
                  onChange={setFormPluCode}
                  placeholder="104"
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="ProdExpiry"
                  label={L('Expiry Date', 'Date péremption', 'تاريخ الصلاحية')}
                  type="date"
                  value={formExpiryDate}
                  onChange={setFormExpiryDate}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <label className="flex items-center gap-2 pt-2 sm:pt-5 t-small font-semibold text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsWeighted}
                    onChange={(e) => setFormIsWeighted(e.target.checked)}
                    className="w-4 h-4 accent-[var(--pri)]"
                  />
                  <span>{L('Sold by Weight', 'Vente au poids (kg)', 'يباع بالوزن (كغ)')}</span>
                </label>
              </div>
            )}

            <button
              type="button"
              aria-expanded={showVariantsAndBom}
              onClick={() => setShowVariantsAndBom((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--r-ctl,12px)] bg-[var(--pod)] hover:bg-[var(--hover)] transition-colors text-start cursor-pointer"
            >
              <div className="min-w-0">
                <div className="t-small font-semibold text-[var(--ink)]">
                  {L('Variants & Recipe BOM', 'Variantes & Fiche Technique (BOM)', 'المتغيرات ومكونات الوصفة')}
                </div>
                {!showVariantsAndBom && (
                  <div className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [
                        formVariants.length > 0 ? `${formVariants.length} ${L('variants', 'variantes', 'متغيرات')}` : null,
                        formRecipeBom.length > 0 ? `${formRecipeBom.length} ${L('ingredients', 'ingrédients', 'مكونات')}` : null,
                      ],
                      L('Sizes, flavors & BOM composition', 'Tailles, formats et recette', 'الأحجام والنكهات والمكونات')
                    )}
                  </div>
                )}
              </div>
              <ChevronDown
                size={16}
                className={`shrink-0 text-[var(--muted)] transition-transform ${showVariantsAndBom ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {showVariantsAndBom && (
              <div className="space-y-3">
                {/* Variants Editor */}
                <div className="p-3 rounded-xl bg-[var(--chip)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="t-cap font-semibold text-[var(--ink)]/80">
                      {L('Variants (Sizes / Colors)', 'Variantes (Tailles / Formats)', 'المتغيرات (أحجام / نكهات)')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFormVariants((prev) => [
                          ...prev,
                          {
                            id: `var_${Date.now()}_${prev.length}`,
                            sku: `${(formSku || 'SKU').trim()}-V${prev.length + 1}`,
                            label: `Size ${prev.length + 1}`,
                            priceDzd: parseFloat(formPrice) || 0,
                            stockQuantity: 10,
                            isActive: true,
                          },
                        ])
                      }
                      className="t-cap font-semibold text-[var(--brand-text)] cursor-pointer hover:underline"
                    >
                      + {L('Add Variant', 'Ajouter variante', 'إضافة متغير')}
                    </button>
                  </div>
                  {formVariants.map((v, idx) => (
                    <div key={v.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={v.label}
                        onChange={(e) =>
                          setFormVariants((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                          )
                        }
                        placeholder="Label"
                        className="col-span-5 h-8 px-2 rounded bg-[var(--card)] text-[var(--ink)] t-cap"
                      />
                      <input
                        type="number"
                        value={v.priceDzd}
                        onChange={(e) =>
                          setFormVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, priceDzd: parseFloat(e.target.value) || 0 } : item
                            )
                          )
                        }
                        placeholder={businessCurrency}
                        className="col-span-3 h-8 px-2 rounded bg-[var(--card)] text-[var(--ink)] t-cap tabular-nums"
                      />
                      <input
                        type="number"
                        value={v.stockQuantity}
                        onChange={(e) =>
                          setFormVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, stockQuantity: parseInt(e.target.value, 10) || 0 }
                                : item
                            )
                          )
                        }
                        placeholder="Qty"
                        className="col-span-3 h-8 px-2 rounded bg-[var(--card)] text-[var(--ink)] t-cap tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setFormVariants((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-rose-500 t-cap cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                {/* Recipe BOM Editor */}
                <div className="p-3 rounded-xl bg-[var(--chip)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="t-cap font-semibold text-[var(--ink)]/80">
                      {L('Recipe / BOM Ingredients', 'Recette / Fiche Technique (BOM)', 'مكونات الوصفة (BOM)')}
                    </span>
                    {products.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstIng =
                            products.find((pr) => pr.id !== editingProductId) || products[0];
                          if (!firstIng) return;
                          setFormRecipeBom((prev) => [
                            ...prev,
                            {
                              ingredientProductId: firstIng.id,
                              ingredientName: firstIng.name,
                              quantityPerUnit: 1,
                              unit: firstIng.unit || 'pcs',
                            },
                          ]);
                        }}
                        className="t-cap font-semibold text-[var(--brand-text)] cursor-pointer hover:underline"
                      >
                        + {L('Add Ingredient', 'Ajouter ingrédient', 'إضافة مكون')}
                      </button>
                    )}
                  </div>
                  {formRecipeBom.map((r, idx) => (
                    <div key={`${r.ingredientProductId}-${idx}`} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-7">
                        <LabelSelect
                          field={`RecipeIng-${idx}`}
                          label={L('Ingredient', 'Ingrédient', 'المكون')}
                          value={r.ingredientProductId}
                          onChange={(val) => {
                            const ing = products.find((p) => p.id === val);
                            if (!ing) return;
                            setFormRecipeBom((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      ingredientProductId: ing.id,
                                      ingredientName: ing.name,
                                      unit: ing.unit || 'pcs',
                                    }
                                  : item
                              )
                            );
                          }}
                          options={products.map((p) => ({
                            value: p.id,
                            label: `${p.name} (${p.unit || 'pcs'})`,
                          }))}
                          height={36}
                          corner={10}
                        />
                      </div>
                      <input
                        type="number"
                        step="0.05"
                        min="0.01"
                        value={r.quantityPerUnit}
                        onChange={(e) =>
                          setFormRecipeBom((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, quantityPerUnit: parseFloat(e.target.value) || 0.1 }
                                : item
                            )
                          )
                        }
                        className="col-span-4 h-8 px-2 rounded bg-[var(--card)] text-[var(--ink)] t-cap tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setFormRecipeBom((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-rose-500 t-cap cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center justify-end gap-3">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsProductFormModalOpen(false)}
            >
              {t('action_cancel')}
            </Button>
            <Button type="submit" tone="accent" size={40}>
              {editingProductId
                ? L('Save Changes', 'Enregistrer', 'حفظ التعديلات')
                : L('Create Product', 'Créer l’Article', 'إضافة الصنف')}
            </Button>
          </div>
        </form>
      </Modal>

      <WmsBarcodePrintModal
        isOpen={Boolean(barcodePrintTargets && barcodePrintTargets.length > 0)}
        onClose={() => setBarcodePrintTargets(null)}
        target={null}
        targets={barcodePrintTargets || undefined}
      />
    </>
  );
};
