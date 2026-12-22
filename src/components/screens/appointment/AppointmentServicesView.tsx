import React, { useCallback, useMemo, useState } from 'react';
import {
  Scissors,
  Plus,
  X,
  Gift,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentServicesFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentProductsFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import type { ServiceConsumableItem, ServiceItem } from '../../../types/index';
import { SalonPackagesConsentPanel } from './SalonPackagesConsentPanel';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button } from '@/atrium/core';
import { KineticModalShell } from '../../ui/kinetic';
import {
  resolveInitialDisclosureState,
  formatDisclosureSummary,
} from '../../../utils/modalDisclosure';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { BoutiqueWorkspace } from '../../shared/boutique/BoutiqueWorkspace';
import { resolveBoutiquePermissions } from '../../shared/boutique/boutiqueRbac';
import type {
  BoutiqueCatalogItem,
  BoutiqueVerticalTabSpec,
} from '../../shared/boutique/boutiqueTypes';

const CATEGORY_LABELS: Record<string, string> = {
  Hair: 'Coiffure',
  Color: 'Colorimétrie',
  Spa: 'Soins & Spa',
  Nails: 'Onglerie Russe',
  Facial: 'Soins Visage',
  Bridal: 'Haute Mariée',
  Massage: 'Massages & Corps',
  Barber: 'Barbier',
};

export const AppointmentServicesView: React.FC = React.memo(() => {
  const {
    account,
    currentUser,
    servicesCatalog,
    products,
    currentBranch,
    activeAppointmentRole,
    currentBusinessConfig,
    language,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentUser: s.currentUser,
      servicesCatalog: selectCurrentServicesFromState(s),
      products: selectCurrentProductsFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      activeAppointmentRole: s.activeAppointmentRole || 'owner',
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );

  const {
    addServiceItem,
    updateServiceItem,
    deleteServiceItem,
    batchDeleteServiceItems,
  } = useAtriumActions();

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const perms = useMemo(
    () =>
      resolveBoutiquePermissions('appointment_service', {
        currentUser,
        accountId: account?.id,
        branchId: currentBranch?.id,
        activeAppointmentRole,
        businessConfig: currentBusinessConfig,
      }),
    [currentUser, account?.id, currentBranch?.id, activeAppointmentRole, currentBusinessConfig]
  );

  // Service Modal State (preserved 100% with consumables, allergyKeywords, requiresConsent, commission)
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<ServiceItem['category']>('Hair');
  const [formDuration, setFormDuration] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formCostPrice, setFormCostPrice] = useState('');
  const [formCommission, setFormCommission] = useState('');
  const [formBuffer, setFormBuffer] = useState('');
  const [formColor, setFormColor] = useState('#d4522f');
  const [formDescription, setFormDescription] = useState('');
  const [formAllergyKeywords, setFormAllergyKeywords] = useState('');
  const [formRequiresConsent, setFormRequiresConsent] = useState(false);
  const [formConsumables, setFormConsumables] = useState<ServiceConsumableItem[]>([]);
  const [consumableProductId, setConsumableProductId] = useState('');
  const [consumableQty, setConsumableQty] = useState('1');
  const [showServiceExtras, setShowServiceExtras] = useState(false);

  // Combine Salon Services + Retail Boutique Products into Unified Catalog Items
  const catalogItems: BoutiqueCatalogItem[] = useMemo(() => {
    const svcItems: BoutiqueCatalogItem[] = servicesCatalog.map((s) => ({
      id: s.id,
      kind: 'service',
      name: s.name,
      sku: `SVC-${s.durationMinutes}M`,
      category: CATEGORY_LABELS[s.category] || s.category,
      priceDzd: Number(s.price || 0),
      costDzd: Number(s.costPrice || 0),
      stockQuantity: 999,
      reorderLevel: 0,
      unit: `${s.durationMinutes} min`,
      isActive: s.isActive !== false,
      branchId: s.branchId,
      facilityId: s.facilityId,
      description: s.description,
      durationMinutes: s.durationMinutes,
      rawService: s,
    }));

    const prodItems: BoutiqueCatalogItem[] = products.map((p) => ({
      id: p.id,
      kind: 'product',
      name: p.name,
      sku: p.sku || p.id,
      barcode: p.barcode,
      category: p.category || 'Boutique',
      priceDzd: Number(p.price?.amount || 0),
      costDzd: Number(p.costPrice ?? p.cost?.amount ?? Math.round((p.price?.amount || 0) * 0.6)),
      stockQuantity: Number(p.stockQuantity || 0),
      reorderLevel: Number(p.reorderLevel ?? 5),
      unit: p.unit || 'pcs',
      taxRate: p.taxRate,
      isActive: p.isActive !== false,
      branchId: p.branchId,
      facilityId: p.facilityId,
      description: p.description,
      rawProduct: p,
    }));

    return [...svcItems, ...prodItems];
  }, [servicesCatalog, products]);

  const defaultCommissionPercent = currentBusinessConfig?.categorySettings?.defaultCommissionPercent ?? 35;

  const handleOpenCreateModal = useCallback(() => {
    setEditingService(null);
    setFormName('');
    setFormCategory('Hair');
    setFormDuration('45');
    setFormPrice('');
    setFormCostPrice('');
    setFormCommission(String(defaultCommissionPercent));
    setFormBuffer('10');
    setFormColor('#d4522f');
    setFormDescription('');
    setFormAllergyKeywords('');
    setFormRequiresConsent(false);
    setFormConsumables([]);
    setConsumableProductId(products[0]?.id || '');
    setConsumableQty('1');
    setShowServiceExtras(false);
    setIsServiceModalOpen(true);
  }, [products, defaultCommissionPercent]);

  const handleOpenEditModal = useCallback(
    (service: ServiceItem) => {
      setEditingService(service);
      setFormName(service.name);
      setFormCategory(service.category);
      setFormDuration(String(service.durationMinutes));
      setFormPrice(String(service.price));
      setFormCostPrice(String(service.costPrice ?? ''));
      setFormCommission(String(service.commissionRate ?? ''));
      setFormBuffer(String(service.bufferMinutes ?? ''));
      setFormColor(service.color || '#d4522f');
      setFormDescription(service.description || '');
      setFormAllergyKeywords((service.allergyKeywords || []).join(', '));
      setFormRequiresConsent(Boolean(service.requiresConsent));
      setFormConsumables(service.consumables || []);
      setConsumableProductId(products[0]?.id || '');
      setConsumableQty('1');
      setShowServiceExtras(
        resolveInitialDisclosureState(true, [
          service.costPrice,
          service.bufferMinutes,
          service.allergyKeywords?.length,
          service.requiresConsent,
          service.consumables?.length,
          service.description,
        ])
      );
      setIsServiceModalOpen(true);
    },
    [products]
  );

  const handleAddConsumable = useCallback(() => {
    const prod = products.find((p) => p.id === consumableProductId);
    const qty = Math.max(0.1, parseFloat(consumableQty) || 1);
    if (!prod) return;
    setFormConsumables((prev) => {
      const existing = prev.find((c) => c.productId === prod.id);
      if (existing) {
        return prev.map((c) =>
          c.productId === prod.id ? { ...c, quantity: c.quantity + qty } : c
        );
      }
      return [
        ...prev,
        { productId: prod.id, productName: prod.name, quantity: qty, unit: 'unit' },
      ];
    });
  }, [products, consumableProductId, consumableQty]);

  const handleSaveService = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!perms.canManageCatalogue) return;
      if (!formName.trim()) {
        showToast?.({
          type: 'error',
          title: 'Nom requis',
          message: 'Saisissez le nom du soin.',
        });
        return;
      }
      const parsedDuration = parseInt(formDuration, 10);
      const parsedPrice = parseFloat(formPrice);
      if (
        !Number.isFinite(parsedDuration) ||
        parsedDuration <= 0 ||
        !Number.isFinite(parsedPrice) ||
        parsedPrice < 0
      ) {
        showToast?.({
          type: 'error',
          title: 'Saisie invalide',
          message: 'Saisissez une durée et un tarif valides.',
        });
        return;
      }
      const parsedCost = formCostPrice.trim() ? parseFloat(formCostPrice) || 0 : 0;
      const parsedComm = formCommission.trim() ? parseFloat(formCommission) || 0 : 0;
      const parsedBuf = formBuffer.trim() ? parseInt(formBuffer, 10) || 0 : 0;
      const allergyKeywords = formAllergyKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);

      if (editingService) {
        updateServiceItem(editingService.id, {
          name: formName.trim(),
          category: formCategory,
          durationMinutes: parsedDuration,
          price: parsedPrice,
          costPrice: parsedCost,
          commissionRate: parsedComm,
          bufferMinutes: parsedBuf,
          color: formColor,
          description: formDescription.trim(),
          allergyKeywords,
          requiresConsent: formRequiresConsent,
          consumables: formConsumables,
        });
      } else {
        const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
        const activeBranchId = (currentBranch?.id || '').trim();
        if (!activeAccountId || !activeBranchId) {
          showToast?.({
            type: 'error',
            title: t('tenant_context_missing_title', language),
            message: t('tenant_context_missing_msg', language),
          });
          return;
        }
        addServiceItem({
          tenantId: activeAccountId,
          name: formName.trim(),
          category: formCategory,
          durationMinutes: parsedDuration,
          price: parsedPrice,
          costPrice: parsedCost,
          commissionRate: parsedComm,
          bufferMinutes: parsedBuf,
          color: formColor,
          colorCode: formColor,
          description: formDescription.trim(),
          allergyKeywords,
          requiresConsent: formRequiresConsent,
          consumables: formConsumables,
          isActive: true,
        });
      }
      setIsServiceModalOpen(false);
    },
    [
      perms.canManageCatalogue,
      formName,
      editingService,
      formCategory,
      formDuration,
      formPrice,
      formCostPrice,
      formCommission,
      formBuffer,
      formColor,
      formDescription,
      formAllergyKeywords,
      formRequiresConsent,
      formConsumables,
      account,
      currentBranch,
      language,
      updateServiceItem,
      addServiceItem,
    ]
  );

  const appointmentCapabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'appointment_service',
        activeAppointmentRole,
        currentBusinessConfig
      ),
    [activeAppointmentRole, currentBusinessConfig]
  );

  // Specialized Salon Vertical Tabs (Forfaits & Consentement)
  const verticalTabs: BoutiqueVerticalTabSpec[] = useMemo(() => {
    const tabs: BoutiqueVerticalTabSpec[] = [
      {
        id: 'packages',
        label: L('Packages & Gift Cards', 'Forfaits & Cartes Cadeaux', 'الباقات والهدايا'),
        icon: <Gift size={20} strokeWidth={1.8} aria-hidden="true" />,
        renderContent: () => <SalonPackagesConsentPanel mode="packages" />,
      },
    ];
    if (appointmentCapabilities.isModuleEnabled('consent_signatures')) {
      tabs.push({
        id: 'consent',
        label: L('Tattoo & Laser Consent', 'Consentement & Photos', 'الموافقة الطبية'),
        icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
        renderContent: () => <SalonPackagesConsentPanel mode="consent" />,
      });
    }
    return tabs;
  }, [appointmentCapabilities, isAr, isEn]);

  const extraCatalogueToolbarActions = perms.canManageCatalogue ? (
    <button
      type="button"
      data-no-liquid="true"
      data-sq="ctl"
      data-sq-border="solid"
      onClick={handleOpenCreateModal}
      data-guide-action="add-service"
      className="w-[var(--btn-h,40px)] h-[var(--btn-h,40px)] bg-[var(--card)] hover:bg-[var(--hover)] text-[var(--ink)] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
      title={L('New Service', 'Nouvelle Prestation', 'خدمة جديدة')}
      aria-label={L('New Service', 'Nouvelle Prestation', 'خدمة جديدة')}
    >
      <Plus size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  ) : undefined;

  return (
    <>
      <BoutiqueWorkspace
        category="appointment_service"
        headerTitle={L('Services', 'Prestations', 'الخدمات')}
        headerSubtitle={currentBranch?.name}
        headerIcon={<Scissors size={20} strokeWidth={1.8} aria-hidden="true" />}
        catalogItems={catalogItems}
        initialTab="catalogue"
        verticalTabs={verticalTabs}
        extraCatalogueToolbarActions={extraCatalogueToolbarActions}
        onEditCustomCatalogItem={
          perms.canManageCatalogue
            ? (it) => {
                if (it.rawService) {
                  handleOpenEditModal(it.rawService);
                  return true;
                }
                return false;
              }
            : undefined
        }
        onDeleteCustomCatalogItem={
          perms.canManageCatalogue
            ? (it) => {
                if (it.rawService) {
                  deleteServiceItem(it.rawService.id);
                }
              }
            : undefined
        }
        onBulkDeleteCustomCatalogItems={
          perms.canManageCatalogue
            ? (items) => {
                const svcIds = items
                  .map((it) => it.rawService?.id)
                  .filter((id): id is string => Boolean(id));
                if (svcIds.length > 0) batchDeleteServiceItems(svcIds);
              }
            : undefined
        }
      />

      {/* Salon Service Form Modal */}
      <KineticModalShell
        isOpen={isServiceModalOpen}
        onClose={() => setIsServiceModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/45"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] w-full border-0 [--sq-stroke:var(--sq-stroke-pop)] max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] text-start">
              {editingService ? 'Modifier la Prestation' : 'Nouvelle Prestation'}
            </h3>
            <button
              type="button"
              onClick={() => setIsServiceModalOpen(false)}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="p-2 rounded-full text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="salon-service-form" onSubmit={handleSaveService} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4">
            <LabelInput
              field="Name"
              label="Intitulé du Soin"
              required
              value={formName}
              onChange={setFormName}
              placeholder="Ex: Balayage Californien & Gloss..."
              width="100%"
              height={40}
              corner={12}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelSelect
                field="Category"
                width="100%"
                label="Catégorie"
                value={formCategory}
                onChange={(val) => {
                  const nextCat = val as ServiceItem['category'];
                  setFormCategory(nextCat);
                  if (nextCat === 'Tattoo' || nextCat === 'Laser') {
                    setFormRequiresConsent(true);
                  }
                }}
                options={[
                  { value: 'Hair', label: 'Coiffure & Lissage' },
                  { value: 'Nails', label: 'Onglerie Russe' },
                  { value: 'Facial', label: 'Soins Visage' },
                  { value: 'Bridal', label: 'Haute Mariée' },
                  { value: 'Massage', label: 'Massages & Corps' },
                  { value: 'Barber', label: 'Barbier' },
                  { value: 'Hammam', label: 'Hammam & Spa' },
                  { value: 'Laser', label: 'Épilation Laser' },
                  { value: 'Tattoo', label: 'Tatouage / Dermopigmentation' },
                ]}
                height={40}
                corner={12}
              />
              <LabelInput
                field="Duration"
                label="Durée cabine (minutes)"
                type="number"
                placeholder="60"
                required
                value={formDuration}
                onChange={setFormDuration}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="Price"
                label="Tarif Client (DZD)"
                type="number"
                placeholder="5000"
                required
                value={formPrice}
                onChange={setFormPrice}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="Commission"
                label="Commission Styliste (%)"
                type="number"
                placeholder="40"
                value={formCommission}
                onChange={setFormCommission}
                width="100%"
                height={40}
                corner={12}
              />
            </div>

            <div className="pt-4 border-t border-[var(--atr-divider)]">
              <button
                type="button"
                onClick={() => setShowServiceExtras((prev) => !prev)}
                aria-expanded={showServiceExtras}
                className="w-full flex items-center justify-between gap-3 py-1 text-start cursor-pointer group"
              >
                <div className="min-w-0">
                  <span className="t-small font-semibold text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors block">
                    {L('Costs, allergens, consumables & protocol', 'Coûts, allergènes, consommables & protocole', 'التكاليف، التحسس، المواد المستهلكة والبروتوكول')}
                  </span>
                  {!showServiceExtras && (
                    <span className="t-cap text-[var(--muted)] block truncate">
                      {formatDisclosureSummary(
                        [
                          formCostPrice ? `${formCostPrice} DZD` : null,
                          formRequiresConsent ? L('Consent required', 'Décharge requise', 'موافقة مطلوبة') : null,
                          formConsumables.length > 0 ? `${formConsumables.length} ${L('items', 'produits', 'مواد')}` : null,
                          formAllergyKeywords || null,
                        ],
                        L('Optional clinical & stock options', 'Options avancées et déstockage', 'خيارات إضافية والمخزون')
                      )}
                    </span>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showServiceExtras ? 'rotate-180' : ''}`}
                />
              </button>

              {showServiceExtras && (
                <div className="space-y-4 pt-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LabelInput
                      field="CostPrice"
                      label={L('Consumables Cost (DZD)', 'Coût matière (DZD)', 'تكلفة المواد (دج)')}
                      type="number"
                      placeholder="800"
                      value={formCostPrice}
                      onChange={setFormCostPrice}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                    <LabelInput
                      field="BufferMinutes"
                      label={L('Buffer Time (min)', 'Temps tampon (min)', 'وقت التجهيز (دقائق)')}
                      type="number"
                      placeholder="10"
                      value={formBuffer}
                      onChange={setFormBuffer}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  </div>
                  <LabelInput
                    field="AllergyKeywords"
                    label={L(
                      'Allergy Keywords (comma-separated)',
                      'Allergènes (séparés par virgule)',
                      'كلمات التحسس (مفصولة بفاصلة)'
                    )}
                    value={formAllergyKeywords}
                    onChange={setFormAllergyKeywords}
                    placeholder="ammonia, peroxide, latex..."
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <label className="flex items-center gap-2.5 t-small font-medium text-[var(--ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formRequiresConsent}
                      onChange={(e) => setFormRequiresConsent(e.target.checked)}
                      className="rounded border-black/30"
                    />
                    {L(
                      'Requires signed consent form (Tattoo / Laser)',
                      'Consentement médical signé requis (Tatouage / Laser)',
                      'يتطلب نموذج موافقة موقع (ليزر/تاتو)'
                    )}
                  </label>

                  {products.length > 0 && (
                    <div className="p-3 rounded-xl bg-[var(--panel)] border border-[var(--atr-divider)] space-y-2">
                      <p className="t-small font-semibold text-[var(--ink)]">
                        {L(
                          'Consumables Stock Mapping',
                          'Consommables déduits du stock',
                          'ربط المواد المستهلكة من المخزون'
                        )}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_90px_auto] gap-2 items-end">
                        <LabelSelect
                          field="ConsumableProduct"
                          label={L('Stock Product', 'Produit stock', 'المنتج')}
                          value={consumableProductId}
                          onChange={setConsumableProductId}
                          options={products.map((p) => ({
                            value: p.id,
                            label: `${p.name} (${p.stockQuantity})`,
                          }))}
                          width="100%"
                          height={36}
                          corner={10}
                        />
                        <LabelInput
                          field="ConsumableQty"
                          label={L('Qty', 'Qté', 'الكمية')}
                          type="number"
                          value={consumableQty}
                          onChange={setConsumableQty}
                          width="100%"
                          height={36}
                          corner={10}
                        />
                        <Button type="button" tone="soft" size={36} onClick={handleAddConsumable}>
                          <Plus size={16} strokeWidth={2} aria-hidden="true" />
                        </Button>
                      </div>
                      {formConsumables.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {formConsumables.map((c) => (
                            <span
                              key={c.productId}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--atr-divider)] t-cap font-semibold"
                            >
                              {c.productName} × {c.quantity}
                              <button
                                type="button"
                                onClick={() =>
                                  setFormConsumables((prev) =>
                                    prev.filter((item) => item.productId !== c.productId)
                                  )
                                }
                                className="text-rose-600 hover:text-rose-700 cursor-pointer"
                              >
                                <X size={16} strokeWidth={2} aria-hidden="true" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <LabelInput
                    field="Description"
                    label="Description & Protocole"
                    value={formDescription}
                    onChange={setFormDescription}
                    placeholder="Précisions techniques..."
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
              )}
            </div>
          </form>
          <div className="px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => setIsServiceModalOpen(false)}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <Button type="submit" form="salon-service-form" tone="accent" size={40}>
              {L('Save', 'Enregistrer', 'حفظ')}
            </Button>
          </div>
        </div>
      </KineticModalShell>
    </>
  );
});

AppointmentServicesView.displayName = 'AppointmentServicesView';
