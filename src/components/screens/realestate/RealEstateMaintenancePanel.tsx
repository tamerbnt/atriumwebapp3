import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, Plus, Wrench, X } from 'lucide-react';
import type {
  RealEstateLease,
  RealEstateMaintenanceTicket,
  RealEstateOwnerLedgerEntry,
  RealEstateProperty,
} from '../../../types/index';
import { formatRealEstateSequentialCode } from '../../../utils/realEstateDepth';
import { formatDisclosureSummary } from '../../../utils/modalDisclosure';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import {
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  showToast,
  useAtriumSelector,
} from '../../../services/store';
import { ScreenPod } from '../../ui/kinetic/ScreenPod';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { EmptyState } from '../../../atrium/components/EmptyState';

export interface RealEstateMaintenancePanelProps {
  tickets: RealEstateMaintenanceTicket[];
  properties: RealEstateProperty[];
  leases: RealEstateLease[];
  ownerLedger: RealEstateOwnerLedgerEntry[];
  onAddTicket: (ticket: RealEstateMaintenanceTicket) => void;
  onUpdateTicket: (ticket: RealEstateMaintenanceTicket) => void;
}

export const RealEstateMaintenancePanel: React.FC<RealEstateMaintenancePanelProps> = ({
  tickets,
  properties,
  leases,
  ownerLedger,
  onAddTicket,
  onUpdateTicket,
}) => {
  const { account, currentBusiness, currentBranch, currentUser, language } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
      language: s.language,
    }),
    shallowEqualObjects
  );

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showVendorSection, setShowVendorSection] = useState(false);
  const [propertyId, setPropertyId] = useState(() => properties[0]?.id || '');
  const [category, setCategory] = useState<RealEstateMaintenanceTicket['category']>('Plumbing');
  const [priority, setPriority] = useState<RealEstateMaintenanceTicket['priority']>('Medium');
  const [chargeTarget, setChargeTarget] = useState<RealEstateMaintenanceTicket['chargeTarget']>('Owner');
  const [title, setTitle] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorPhone, setVendorPhone] = useState('');
  const [estimatedCostDzd, setEstimatedCostDzd] = useState('');

  const ownerDebitsTotal = useMemo(
    () =>
      ownerLedger
        .filter((e) => e.entryType === 'MaintenanceDebit')
        .reduce((sum, e) => sum + Number(e.amountDzd || 0), 0),
    [ownerLedger]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor) return;
    const prop = properties.find((p) => p.id === propertyId) || properties[0];
    if (!prop || !title.trim()) {
      showToast(L('Select property and enter issue title.', 'Sélectionnez le bien et décrivez le sinistre.', 'اختر العقار وأدخل وصف العطل.'), 'warning');
      return;
    }

    const activeLease = leases.find((l) => l.propertyId === prop.id && l.status === 'Active');
    const nowIso = new Date().toISOString();
    const ticketNumber = formatRealEstateSequentialCode(
      'MTK',
      tickets.map((t) => t.ticketNumber)
    );

    const ticket: RealEstateMaintenanceTicket = {
      id: `mtk_${Date.now()}`,
      accountId: prop.accountId || currentBranch?.accountId || account.id || '',
      businessId: currentBusiness?.id || prop.businessId || '',
      branchId: currentBranch?.id || prop.branchId || '',
      staffId: currentUser?.id || '',
      ticketNumber,
      propertyId: prop.id,
      propertyTitle: prop.title,
      leaseId: activeLease?.id,
      ownerName: prop.ownerName,
      tenantName: activeLease?.tenantName,
      category,
      priority,
      title: title.trim(),
      vendorName: vendorName.trim() || undefined,
      vendorPhone: vendorPhone.trim() || undefined,
      estimatedCostDzd: Math.max(0, Number(estimatedCostDzd) || 0),
      actualCostDzd: Math.max(0, Number(estimatedCostDzd) || 0),
      chargeTarget,
      status: 'Open',
      reportedAt: nowIso.slice(0, 10),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onAddTicket(ticket);
    setTitle('');
    setVendorName('');
    setVendorPhone('');
    setIsModalOpen(false);
    showToast(
      chargeTarget === 'Owner'
        ? L(`Ticket ${ticketNumber} logged & Owner ledger debited.`, `Ticket ${ticketNumber} créé & imputé au grand livre bailleur.`, `تم تسجيل التذكرة ${ticketNumber} وخصمها من حساب المالك.`)
        : L(`Ticket ${ticketNumber} logged.`, `Ticket ${ticketNumber} enregistré.`, `تم تسجيل التذكرة ${ticketNumber}.`),
      'success'
    );
  };

  const handleResolve = (t: RealEstateMaintenanceTicket) => {
    if (isReadOnlyAuditor) return;
    onUpdateTicket({
      ...t,
      status: 'Resolved',
      resolvedAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    });
    showToast(L(`Ticket ${t.ticketNumber} resolved.`, `Ticket ${t.ticketNumber} clôturé.`, `تم إغلاق التذكرة ${t.ticketNumber}.`), 'success');
  };

  return (
    <ScreenPod>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="t-pod font-semibold text-[var(--ink)] flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Wrench size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span>{L('Maintenance Tickets & Owner Chargebacks', 'Sinistres, Travaux & Imputation Bailleur', 'تذاكر الصيانة والخصم على الملاك')}</span>
          </h2>
          {!isReadOnlyAuditor && (
            <AtriumButton variant="primary" size="sm" icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />} onClick={() => setIsModalOpen(true)}>
              {L('New Maintenance Ticket', 'Nouveau Ticket Travaux', 'تذكرة صيانة جديدة')}
            </AtriumButton>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">{L('Open / Active Tickets', 'Tickets Actifs', 'التذاكر النشطة')}</span>
            <span className="t-card font-semibold text-[var(--ink)]">
              {tickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed').length}
            </span>
          </div>
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">{L('Total Tickets', 'Total Interventions', 'إجمالي التذاكر')}</span>
            <span className="t-card font-semibold text-[var(--ink)]">{tickets.length}</span>
          </div>
          <div data-sq="card" data-sq-border="solid" className="p-3.5 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)]">
            <span className="t-cap text-[var(--muted)] block">{L('Owner Ledger Debits', 'Débits Imputés Bailleurs', 'خصومات حسابات الملاك')}</span>
            <span className="t-card font-semibold text-amber-700 dark:text-amber-400">{formatMoney(ownerDebitsTotal, businessCurrency)}</span>
          </div>
        </div>

        {tickets.length === 0 ? (
          <EmptyState
            variant="compact"
            icon={<Wrench size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={L('No maintenance tickets logged', 'Aucun ticket de maintenance', 'لا توجد تذاكر صيانة')}
            description={L('Log a repair ticket and assign cost responsibility.', 'Enregistrez une intervention technique et son imputation.', 'سجل طلباً للصيانة وحدد جهة التحمل.')}
          />
        ) : (
          <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
            <table className="w-full text-left rtl:text-right t-cap">
              <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                <tr>
                  <th className="py-2 px-3">{L('Ticket', 'Ticket', 'التذكرة')}</th>
                  <th className="py-2 px-3">{L('Property / Owner', 'Bien / Bailleur', 'العقار / المالك')}</th>
                  <th className="py-2 px-3">{L('Vendor', 'Prestataire', 'المقاول')}</th>
                  <th className="py-2 px-3">{L('Imputation', 'Imputation', 'التحمل')}</th>
                  <th className="py-2 px-3 text-right">{L('Cost', 'Coût', 'التكلفة')}</th>
                  <th className="py-2 px-3">{L('Status', 'Statut', 'الحالة')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                {tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-[var(--hover)]">
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-[var(--brand-text)] block">{t.ticketNumber}</span>
                      <span className="text-[var(--ink)] font-medium">{t.title}</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-[var(--ink)] block">{t.propertyTitle}</span>
                      <span className="text-[var(--muted)]">{t.ownerName}</span>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--atr-ink-2)]">{t.vendorName || '—'}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 font-semibold">
                        {t.chargeTarget}
                      </span>
                      {t.ownerLedgerEntryId && (
                        <span className="block text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                          {L('Ledger debited', 'Débit enregistré', 'مقيد بالدفتر')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[var(--ink)]">
                      {formatMoney(t.actualCostDzd || t.estimatedCostDzd, businessCurrency)}
                    </td>
                    <td className="py-2.5 px-3">
                      {t.status === 'Resolved' || t.status === 'Closed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                          <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />
                          {t.status}
                        </span>
                      ) : !isReadOnlyAuditor ? (
                        <AtriumButton variant="secondary" size="sm" onClick={() => handleResolve(t)}>
                          {L('Mark Resolved', 'Clôturer', 'إغلاق')}
                        </AtriumButton>
                      ) : (
                        <span className="text-[var(--muted)]">{t.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <KineticModalShell
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={L('Log Maintenance Ticket', 'Nouveau Ticket Travaux', 'تسجيل تذكرة صيانة')}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h2 className="t-card font-semibold text-[var(--ink)]">{L('Log Maintenance Ticket', 'Nouveau Ticket Travaux', 'تسجيل تذكرة صيانة')}</h2>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label={L('Close', 'Fermer', 'إغلاق')}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="maintenance-ticket-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap">
            <LabelSelect
              label={L('Property *', 'Bien *', 'العقار *')}
              value={propertyId}
              onChange={setPropertyId}
              options={properties.map((p) => ({ value: p.id, label: p.title }))}
            />
            <LabelInput label={L('Issue Title *', 'Objet des travaux *', 'عنوان العطل *')} value={title} onChange={setTitle} required />
            <div className="grid grid-cols-2 gap-3">
              <LabelSelect
                label={L('Category', 'Catégorie', 'الفئة')}
                value={category}
                onChange={(v) => setCategory(v as RealEstateMaintenanceTicket['category'])}
                options={[
                  { value: 'Plumbing', label: L('Plumbing', 'Plomberie', 'ترصيص') },
                  { value: 'Electrical', label: L('Electrical', 'Électricité', 'كهرباء') },
                  { value: 'Hvac', label: 'HVAC / Clim' },
                  { value: 'Elevator', label: L('Elevator', 'Ascenseur', 'مصعد') },
                  { value: 'Structural', label: L('Structural', 'Gros œuvre', 'أشغال') },
                  { value: 'General', label: L('General', 'Général', 'عام') },
                ]}
              />
              <LabelSelect
                label={L('Charge To', 'Imputé à', 'تحمل التكلفة')}
                value={chargeTarget}
                onChange={(v) => setChargeTarget(v as RealEstateMaintenanceTicket['chargeTarget'])}
                options={[
                  { value: 'Owner', label: L('Owner (Ledger Debit)', 'Bailleur (Débit Livre)', 'المالك (خصم)') },
                  { value: 'Tenant', label: L('Tenant', 'Locataire', 'المستأجر') },
                  { value: 'Agency', label: L('Agency', 'Agence', 'الوكالة') },
                ]}
              />
            </div>
            <div className="border-t border-[var(--atr-divider)] pt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <LabelSelect
                  label={L('Priority', 'Priorité', 'الأولوية')}
                  value={priority}
                  onChange={(v) => setPriority(v as RealEstateMaintenanceTicket['priority'])}
                  options={[
                    { value: 'Low', label: L('Low', 'Basse', 'منخفضة') },
                    { value: 'Medium', label: L('Medium', 'Moyenne', 'متوسطة') },
                    { value: 'High', label: L('High', 'Haute', 'عالية') },
                    { value: 'Urgent', label: L('Urgent', 'Urgente', 'عاجل') },
                  ]}
                />
                <LabelInput type="number" label={L(`Cost (${businessCurrency})`, `Coût (${businessCurrency})`, `التكلفة (${businessCurrency})`)} value={estimatedCostDzd} onChange={setEstimatedCostDzd} />
              </div>
            </div>
            <div className="border-t border-[var(--atr-divider)] pt-3">
              <button
                type="button"
                aria-expanded={showVendorSection}
                onClick={() => setShowVendorSection((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 py-1.5 text-start cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)]">
                    {L('Vendor & Contractor (Optional)', 'Prestataire & Contact (Optionnel)', 'المقاول والاتصال (اختياري)')}
                  </div>
                  {!showVendorSection && (
                    <div className="t-cap text-[var(--muted)] truncate">
                      {formatDisclosureSummary(
                        [
                          { label: L('Vendor', 'Prestataire', 'المقاول'), value: vendorName },
                          { label: L('Phone', 'Tél', 'الهاتف'), value: vendorPhone },
                        ],
                        L('No vendor assigned yet', 'Aucun prestataire renseigné', 'لم يُحدد مقاول بعد')
                      )}
                    </div>
                  )}
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`shrink-0 text-[var(--muted)] transition-transform ${showVendorSection ? 'rotate-180' : ''}`}
                />
              </button>
              {showVendorSection && (
                <div className="grid grid-cols-2 gap-3 pt-3">
                  <LabelInput label={L('Vendor Name', 'Prestataire', 'المقاول')} value={vendorName} onChange={setVendorName} />
                  <LabelInput label={L('Vendor Phone', 'Tél. Prestataire', 'هاتف المقاول')} value={vendorPhone} onChange={setVendorPhone} />
                </div>
              )}
            </div>
          </form>
          <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <AtriumButton type="button" variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton type="submit" form="maintenance-ticket-form" variant="primary" size="sm">
              {L('Save Ticket', 'Enregistrer Ticket', 'حفظ التذكرة')}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>
    </ScreenPod>
  );
};
