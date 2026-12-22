import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Receipt,
  Printer,
  CheckCircle2,
  Send,
  Share2,
  Clock,
  Calculator,
  MapPin,
  Eye,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { emitGuideAction } from '../../../guide/guideStore';
import { formatMoney } from '../../../utils/rules';
import { buildRealEstateScfJournalDraft, formatRealEstateSequentialCode } from '../../../utils/realEstateDepth';
import { useRealEstateData } from './realEstateData';
import { AtriumButton } from '../../ui/AtriumButton';
import { RealEstateLease } from '../../../types';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { NotarySimulatorModal } from './NotarySimulatorModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import {
  buildVerificationUrl,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
} from '../../../utils/autoIdEngine';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useIsReadOnlyAuditor, useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  ScreenCollectionToolbar,
  ActiveFilterChip,
  KineticFilterModal,
  KineticFilterSection,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorWideButton,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';

export interface RealEstateFinanceViewProps {
  embedded?: boolean;
}

export const RealEstateFinanceView: React.FC<RealEstateFinanceViewProps> = ({ embedded = false }) => {
  const { language, currentBranch, branches, isSyncing, networkMode, businessConfig } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      businessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );
  const {
    retryCloudSync,
    ensurePartyForEntity,
    createUnifiedDocument,
    recordUnifiedPayment,
    postManualJournalEntry,
  } = useAtriumActions();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const managementFeePct = businessConfig.categorySettings?.defaultAgencyManagementFeePercent ?? 7;
  const managementFeeRate = managementFeePct / 100;
  const netOwnerRate = Math.max(0, 1 - managementFeeRate);

  const { leases, ownerLedger, recordOwnerPayout } = useRealEstateData();

  const [searchQuery, setSearchQuery] = useState('');
  const [settlementFilter, setSettlementFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [ownerFilter, setOwnerFilter] = useState<string>('All');
  const [frequencyFilter, setFrequencyFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('rent');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [isNotaryModalOpen, setIsNotaryModalOpen] = useState(false);
  const [selectedLease, setSelectedLease] = useState<RealEstateLease | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('quittance');
  const [sharePayload, setSharePayload] = useState<{ title: string; subtitle: string; text: string; printPage: PrintSheetPage } | null>(null);
  const [printPage, setPrintPage] = useState<PrintSheetPage | null>(null);

  const settledBailleurIds = useMemo(
    () =>
      Array.from(
        new Set(
          ownerLedger
            .filter((e) => e.entryType === 'Payout' && e.leaseId)
            .map((e) => e.leaseId as string)
        )
      ),
    [ownerLedger]
  );

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    leases.forEach((l) => {
      const b = resolveRecordBranch(l, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [leases, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: leases.length },
    ];
    const seen = new Set<string>();
    branches.forEach((b) => {
      if (!seen.has(b.id)) {
        seen.add(b.id);
        opts.push({ value: b.id, label: b.name, count: branchCounts.get(b.id) || 0 });
      }
    });
    if (seen.size === 0 && currentBranch) {
      opts.push({
        value: currentBranch.id,
        label: currentBranch.name,
        count: branchCounts.get(currentBranch.id) || leases.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, leases.length, isAr, isEn]);

  const filteredFinanceLeases = useMemo(() => {
    return leases.filter((l) => {
      if (settlementFilter === 'reversements' && !settledBailleurIds.includes(l.id)) return false;
      if (settlementFilter === 'impayes' && l.status === 'Active') return false;
      if (settlementFilter === 'loyers' && l.status !== 'Active') return false;
      if (ownerFilter !== 'All' && (l.ownerName || 'Propriétaire') !== ownerFilter) return false;
      if (frequencyFilter !== 'all' && (l.paymentFrequency || l.paymentCycle || '') !== frequencyFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(l, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(l, branchesById, currentBranch, language);
        const matches =
          l.propertyTitle.toLowerCase().includes(q) ||
          l.tenantName.toLowerCase().includes(q) ||
          (l.tenantPhone || '').toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [leases, settlementFilter, settledBailleurIds, ownerFilter, frequencyFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedFinanceLeases = useMemo(() => {
    const list = [...filteredFinanceLeases];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'rent') cmp = a.monthlyRentDzd - b.monthlyRentDzd;
      else if (sortBy === 'netOwner') cmp = a.monthlyRentDzd * netOwnerRate - b.monthlyRentDzd * netOwnerRate;
      else if (sortBy === 'property') cmp = a.propertyTitle.localeCompare(b.propertyTitle);
      else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredFinanceLeases, sortBy, sortDir, branchesById, currentBranch, language, netOwnerRate]);

  const totalMonthlyRents = useMemo(() => leases.reduce((acc, l) => acc + l.monthlyRentDzd, 0), [leases]);
  const totalCommissions = useMemo(() => leases.reduce((acc, l) => acc + l.monthlyRentDzd * managementFeeRate, 0), [leases, managementFeeRate]);
  const netOwnerDisbursal = totalMonthlyRents - totalCommissions;

  const buildReceiptPrintPage = useCallback(
    (lease: RealEstateLease): PrintSheetPage => {
      const fee = Math.round(lease.monthlyRentDzd * managementFeeRate);
      const net = lease.monthlyRentDzd - fee;
      const isSettled = settledBailleurIds.includes(lease.id);
      const token = `ATRIUM:INV:QTC:${lease.id}:${lease.leaseNumber || lease.id.slice(0, 8)}`;
      return {
        id: `qtc_${lease.id}`,
        title: `${isAr ? 'وصل إيجار وكشف حساب المالك' : 'Quittance de Loyer & Décompte Bailleur'}`,
        subtitle: `${lease.propertyTitle} · ${lease.tenantName}`,
        badgeText: isSettled ? (isAr ? 'محوّل' : 'Reversé') : isAr ? 'بانتظار التحويل' : 'En attente',
        sections: [
          {
            rows: [
              { label: isAr ? 'المستأجر' : 'Locataire', value: lease.tenantName },
              { label: isAr ? 'المالك / المؤجر' : 'Bailleur', value: lease.ownerName || 'Propriétaire' },
              { label: isAr ? 'الإيجار الشهري' : 'Loyer Quittancé', value: formatMoney(lease.monthlyRentDzd, businessCurrency) },
              { label: isAr ? `أتعاب الوكالة (${managementFeePct}%)` : `Honoraires Agence (${managementFeePct}%)`, value: formatMoney(fee, businessCurrency) },
              { label: isAr ? 'صافي مستحق المالك' : 'Net Bailleur', value: formatMoney(net, businessCurrency) },
              { label: isAr ? 'الضمان المودع' : 'Caution Séquestrée', value: formatMoney(lease.securityDepositDzd, businessCurrency) },
            ],
          },
        ],
        signatureLeft: isAr ? 'توقيع المستأجر / المالك' : 'Signature Client / Bailleur',
        signatureRight: isAr ? 'ختم الوكالة' : 'Cachet Agence',
        qrValue: token,
        verifyUrl: buildVerificationUrl(token),
        barcodeValue: lease.leaseNumber || lease.id.slice(0, 12).toUpperCase(),
        barcodeFormat: 'code128',
      };
    },
    [settledBailleurIds, isAr, businessCurrency, managementFeeRate, managementFeePct]
  );

  const handlePrintQuittance = useCallback(
    (leaseOrTenant: RealEstateLease | string, propertyTitle?: string) => {
      if (typeof leaseOrTenant !== 'string') {
        setPrintPage(buildReceiptPrintPage(leaseOrTenant));
        return;
      }
      setPrintPage({
        id: `qtc_summary_${Date.now()}`,
        title: `${isAr ? 'وصل إيجار' : 'Quittance de Loyer'} — ${leaseOrTenant}`,
        subtitle: propertyTitle,
        sections: [{ rows: [{ label: isAr ? 'العقار' : 'Bien', value: propertyTitle || '—' }] }],
      });
    },
    [buildReceiptPrintPage, isAr]
  );

  const handleOpenShareReceipt = useCallback(
    (lease: RealEstateLease) => {
      const fee = Math.round(lease.monthlyRentDzd * managementFeeRate);
      const net = lease.monthlyRentDzd - fee;
      const page = buildReceiptPrintPage(lease);
      const shareText = [
        `Atrium Immobilier — ${page.title}`,
        `Bien : ${lease.propertyTitle}`,
        `Locataire : ${lease.tenantName}`,
        `Loyer : ${formatMoney(lease.monthlyRentDzd, businessCurrency)}`,
        `Honoraires gestion (${managementFeePct}%) : ${formatMoney(fee, businessCurrency)}`,
        `Net Bailleur : ${formatMoney(net, businessCurrency)}`,
      ].join('\n');
      setSharePayload({
        title: `Quittance · ${lease.tenantName}`,
        subtitle: lease.propertyTitle,
        text: shareText,
        printPage: page,
      });
    },
    [buildReceiptPrintPage, businessCurrency, managementFeeRate, managementFeePct]
  );

  const handleDisburseToOwner = useCallback(
    (lease: RealEstateLease) => {
      if (isReadOnlyAuditor || settledBailleurIds.includes(lease.id)) return;
      const tvaRate = businessConfig.defaultTvaRate ?? 19;
      const feeHt = Math.round(lease.monthlyRentDzd * managementFeeRate);
      const feeTva = Math.round(feeHt * (tvaRate / 100));
      const net = Math.max(0, lease.monthlyRentDzd - feeHt - feeTva);
      const refCode = formatRealEstateSequentialCode('QTC', ownerLedger.map((e) => e.reference));
      const todayIso = new Date().toISOString().slice(0, 10);

      let paymentId: string | undefined;
      let journalId: string | undefined;

      try {
        const ownerParty = ensurePartyForEntity({
          businessId: lease.businessId,
          branchId: lease.branchId,
          sourceVertical: 'real_estate',
          entityType: 'owner',
          entityId: lease.ownerName || lease.id,
          displayName: lease.ownerName || 'Bailleur',
          phone: lease.ownerPhone,
        });

        const doc = createUnifiedDocument({
          docType: 'facture',
          sourceVertical: 'real_estate',
          partyId: ownerParty.party.id,
          partyName: lease.ownerName || 'Bailleur',
          partyPhone: lease.ownerPhone,
          docDate: todayIso,
          paymentMethod: 'bank_transfer',
          sourceEntityType: 're_owner_payout',
          sourceEntityId: lease.id,
          items: [
            {
              description: `Honoraires gestion locative · ${lease.propertyTitle} (${lease.leaseNumber || lease.id})`,
              isService: true,
              quantity: 1,
              unit: 'mois',
              unitPriceHt: feeHt,
              tvaPercent: tvaRate,
            },
          ],
          issueImmediately: true,
        });

        const payment = recordUnifiedPayment({
          sourceVertical: 'real_estate',
          partyId: ownerParty.party.id,
          partyName: lease.ownerName || 'Bailleur',
          method: 'bank_transfer',
          direction: 'outflow',
          amountDzd: net,
          paymentDate: todayIso,
          allocations: [{ documentId: doc.id, requestedDzd: net }],
          idempotencyKey: `re_payout_${lease.id}_${todayIso}`,
        });
        if (payment && typeof payment === 'object' && 'id' in payment) {
          paymentId = payment.id;
        }

        const scfDraft = buildRealEstateScfJournalDraft({
          reference: refCode,
          label: lease.propertyTitle,
          grossCollectedDzd: lease.monthlyRentDzd,
          agencyFeeHtDzd: feeHt,
          agencyFeeTvaDzd: feeTva,
          paymentMethod: 'Virement',
        });
        if (scfDraft.balanced) {
          const entry = postManualJournalEntry({
            journalCode: scfDraft.journalCode,
            entryDate: todayIso,
            pieceRef: refCode,
            libelle: `Reversement bailleur ${lease.ownerName || ''} · ${lease.propertyTitle}`,
            lines: scfDraft.lines.map((l) => ({
              accountCode: l.accountCode,
              accountLabel: l.accountLabel,
              debitCentimes: l.debitCentimes,
              creditCentimes: l.creditCentimes,
              partyId: ownerParty.party.id,
              partyName: lease.ownerName || 'Bailleur',
            })),
            sourceVertical: 'real_estate',
            sourceEventType: 'payment',
            sourceDocId: doc.id,
            idempotencyKey: `re_payout_scf_${lease.id}_${todayIso}`,
            silentSuccessToast: true,
          });
          if (entry && typeof entry === 'object' && 'id' in entry) {
            journalId = (entry as { id: string }).id;
          }
        }
      } catch (err: any) {
        if (err?.message) {
          showToast(err.message, 'warning');
        }
      }

      recordOwnerPayout({
        ownerName: lease.ownerName || 'Bailleur',
        propertyTitle: lease.propertyTitle,
        propertyId: lease.propertyId,
        leaseId: lease.id,
        amountDzd: net,
        reference: refCode,
        unifiedPaymentId: paymentId,
        journalEntryId: journalId,
        notes: `Reversement net bailleur après honoraires (${formatMoney(feeHt + feeTva, businessCurrency)})`,
      });
      showToast(
        isAr
          ? `تم تحويل صافي الإيجار للمالك (${formatMoney(net, businessCurrency)})`
          : isEn
          ? `Owner disbursement persisted (${formatMoney(net, businessCurrency)})`
          : `Reversement bailleur enregistré (${formatMoney(net, businessCurrency)})`,
        'success'
      );
    },
    [
      isReadOnlyAuditor,
      settledBailleurIds,
      businessConfig.defaultTvaRate,
      managementFeeRate,
      ownerLedger,
      ensurePartyForEntity,
      createUnifiedDocument,
      recordUnifiedPayment,
      postManualJournalEntry,
      recordOwnerPayout,
      isAr,
      isEn,
      businessCurrency,
    ]
  );

  const handleTogglePin = useCallback((l: RealEstateLease) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(l.id)) next.delete(l.id);
      else next.add(l.id);
      return next;
    });
  }, []);

  const handleExportCsv = useCallback(() => {
    const headers = [
      'ID Bail',
      'Bien Immobilier',
      'Locataire',
      'Téléphone',
      'Agence / Branche',
      `Loyer Quittancé (${businessCurrency})`,
      `Commission Agence ${managementFeePct}% (${businessCurrency})`,
      `Net Bailleur (${businessCurrency})`,
      'Statut Reversement',
    ];
    const rows = sortedFinanceLeases.map((l) => {
      const b = resolveRecordBranch(l, branchesById, currentBranch, language);
      const isSettled = settledBailleurIds.includes(l.id);
      return [
        l.id,
        l.propertyTitle,
        l.tenantName,
        l.tenantPhone,
        b.name,
        l.monthlyRentDzd,
        Math.round(l.monthlyRentDzd * managementFeeRate),
        Math.round(l.monthlyRentDzd * netOwnerRate),
        isSettled ? 'Reversé' : 'À reverser',
      ];
    });
    downloadCsvSafe(`quittances_bailleurs_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast(isAr ? 'تم تصدير كشف التحويلات' : 'Export CSV des règlements bailleurs généré', 'info');
  }, [sortedFinanceLeases, branchesById, currentBranch, language, settledBailleurIds, isAr, businessCurrency, managementFeePct, managementFeeRate, netOwnerRate]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (ownerFilter !== 'All' ? 1 : 0) +
    (frequencyFilter !== 'all' ? 1 : 0);
  const hasAnyFilters =
    settlementFilter !== 'all' ||
    activeFiltersCount > 0 ||
    searchQuery.trim().length > 0;

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setSettlementFilter('all');
    setBranchFilter('All');
    setOwnerFilter('All');
    setFrequencyFilter('all');
  }, []);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (ownerFilter !== 'All') {
      chips.push({ key: 'owner', label: ownerFilter, onRemove: () => setOwnerFilter('All') });
    }
    if (frequencyFilter !== 'all') {
      chips.push({ key: 'frequency', label: frequencyFilter, onRemove: () => setFrequencyFilter('all') });
    }
    if (branchFilter !== 'All') {
      const bLabel = branchOptions.find((b) => b.value === branchFilter)?.label || branchFilter;
      chips.push({ key: 'branch', label: bLabel, onRemove: () => setBranchFilter('All') });
    }
    return chips;
  }, [ownerFilter, frequencyFilter, branchFilter, branchOptions]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const ownerMap = new Map<string, number>();
    const freqMap = new Map<string, number>();
    leases.forEach((l) => {
      const owner = l.ownerName || 'Propriétaire';
      ownerMap.set(owner, (ownerMap.get(owner) || 0) + 1);
      const freq = l.paymentFrequency || l.paymentCycle;
      if (freq) freqMap.set(freq, (freqMap.get(freq) || 0) + 1);
    });
    return [
      {
        id: 'owner',
        label: isAr ? 'المالك / المؤجر' : isEn ? 'Property Owner' : 'Bailleur / Propriétaire',
        value: ownerFilter,
        onChange: setOwnerFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع الملاك' : isEn ? 'All Owners' : 'Tous les bailleurs', count: leases.length },
          ...Array.from(ownerMap.entries()).map(([o, count]) => ({ value: o, label: o, count })),
        ],
      },
      {
        id: 'frequency',
        label: isAr ? 'دورية الإيجار' : isEn ? 'Billing Cycle' : 'Périodicité Loyer',
        value: frequencyFilter,
        onChange: setFrequencyFilter,
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
          ...Array.from(freqMap.entries()).map(([f, count]) => ({ value: f, label: f, count })),
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Agence / Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ];
  }, [leases, ownerFilter, frequencyFilter, branchFilter, branchOptions, isAr, isEn]);

  const columns: ColumnDefinition<RealEstateLease>[] = useMemo(
    () => [
      {
        key: 'property',
        header: isAr ? 'العقار' : 'Bien Immobilier',
        width: '2.6*',
        sortable: true,
        renderCell: (l) => (
          <div>
            <span className="font-semibold t-small text-[var(--ink)] block truncate">{l.propertyTitle}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">
              Bail du {l.startDate} au {l.endDate}
            </span>
          </div>
        ),
      },
      {
        key: 'tenant',
        header: isAr ? 'المستأجر' : 'Locataire Titulaire',
        width: '1.8*',
        renderCell: (l) => (
          <div className="t-cap">
            <span className="font-semibold text-[var(--ink)] block truncate">{l.tenantName}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">{l.tenantPhone}</span>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الوكالة' : isEn ? 'Branch' : 'Agence',
        width: '1.5*',
        sortable: true,
        renderCell: (l) => {
          const b = resolveRecordBranch(l, branchesById, currentBranch, language);
          return (
            <div className="t-small font-medium text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'rent',
        header: isAr ? 'مبلغ الإيجار' : 'Loyer Quittancé',
        width: '1.5*',
        sortable: true,
        renderCell: (l) => <span className="tabular-nums t-small font-semibold text-[var(--ink)]">{formatMoney(l.monthlyRentDzd, businessCurrency)}</span>,
      },
      {
        key: 'commission',
        header: isAr ? 'عمولة الوكالة' : `Com. (${managementFeePct}%)`,
        width: '1.3*',
        renderCell: (l) => (
          <span className="tabular-nums t-small text-blue-600 dark:text-blue-400 font-semibold">
            {formatMoney(l.monthlyRentDzd * managementFeeRate, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'netOwner',
        header: isAr ? 'صافي المالك' : 'Net Bailleur',
        width: '1.5*',
        sortable: true,
        renderCell: (l) => (
          <span className="tabular-nums t-small font-semibold text-emerald-600 dark:text-emerald-400">
            {formatMoney(l.monthlyRentDzd * netOwnerRate, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'التسوية' : 'Reversement',
        width: '1.3*',
        renderCell: (l) => {
          const isSettled = settledBailleurIds.includes(l.id);
          return (
            <span
              className={`px-2.5 py-1 rounded-full t-small font-semibold inline-flex items-center gap-1 ${
                isSettled
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {isSettled ? <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" /> : <Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
              {isSettled ? (isAr ? 'تم التحويل' : 'Reversé') : isAr ? 'بانتظار التحويل' : 'À reverser'}
            </span>
          );
        },
      },
    ],
    [branchesById, currentBranch, language, settledBailleurIds, isAr, isEn, businessCurrency, managementFeePct, managementFeeRate, netOwnerRate]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: leases.length > 0,
  });

  if (showSkeleton && (leases.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '2*', minWidth: '140px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={140}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  const activeBranchInfo = selectedLease ? resolveRecordBranch(selectedLease, branchesById, currentBranch, language) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<Receipt size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'الوصولات' : isEn ? 'Receipts & Payouts' : 'Quittances & Bailleurs'}
          secondaryActions={
            <AtriumButton
              type="button"
              variant="outline"
              size="sm"
              data-guide-action="re-quittance"
              onClick={() => {
                if (leases[0]) {
                  setPrintPage(buildReceiptPrintPage(leases[0]));
                  emitGuideAction('re_issue_receipt');
                }
              }}
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'طباعة كشف الحسابات' : 'Bordereau Bailleurs'}
            </AtriumButton>
          }
          primaryAction={{
            label: isAr ? 'حاسبة الموثق (08-243)' : 'Simulateur Notaire (08-243)',
            onClick: () => setIsNotaryModalOpen(true),
            icon: <Calculator size={16} strokeWidth={2} aria-hidden="true" />,
            dataAction: 're-notary',
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <AtriumButton
            type="button"
            variant="outline"
            size="sm"
            data-guide-action="re-quittance"
            onClick={() => {
              if (leases[0]) {
                setPrintPage(buildReceiptPrintPage(leases[0]));
                emitGuideAction('re_issue_receipt');
              }
            }}
            icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'طباعة كشف الحسابات' : 'Bordereau Bailleurs'}
          </AtriumButton>
          <AtriumButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setIsNotaryModalOpen(true)}
            icon={<Calculator size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'حاسبة الموثق (08-243)' : 'Simulateur Notaire (08-243)'}
          </AtriumButton>
        </div>
      )}

      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات التحصيل وعمولات الوكالة' : 'Encaissement des Loyers & Reversements Bailleurs'}
        language={language}
        primaryCard={{
          label: isAr ? 'إجمالي الإيجارات المحصلة' : 'Masse des Loyers Appelée',
          badgeText: isAr ? `${leases.length} وصل سارٍ` : `${leases.length} baux quittancés`,
          count: totalMonthlyRents,
          formatValue: (v) => formatMoney(v, businessCurrency),
          tone: 'emerald',
          isActive: settlementFilter === 'loyers',
          onToggle: () => setSettlementFilter((prev) => (prev === 'loyers' ? 'all' : 'loyers')),
        }}
        secondaryCard={{
          label: isAr ? `عمولة التسيير (${managementFeePct}%)` : 'Honoraires Gestion Agence',
          badgeText: isAr ? 'إيراد الوكالة' : `Revenu agence ${managementFeePct}%`,
          count: totalCommissions,
          formatValue: (v) => formatMoney(v, businessCurrency),
          tone: 'terracotta',
          isActive: settlementFilter === 'commissions',
          onToggle: () => setSettlementFilter((prev) => (prev === 'commissions' ? 'all' : 'commissions')),
        }}
        darkCard={{
          label: isAr ? 'صافي مستحقات الملاك' : 'Reversements Net Bailleurs',
          badgeCount: settledBailleurIds.length,
          badgePrefix: '',
          badgeSuffix: isAr ? ' مسوى' : ' réglés',
          valueCount: netOwnerDisbursal,
          valuePrefix: '',
          formatValue: (v) => formatMoney(v, businessCurrency),
          caption: isAr ? 'صافي التحويل البنكي بعد خصم العمولة' : `Net propriétaire après prélèvement ${managementFeePct}%`,
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={isAr ? 'سجل الوصولات ومستحقات الملاك' : 'Registre des Quittances & Règlements Bailleurs'}
          liveRegionText={`${sortedFinanceLeases.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={isAr ? 'بحث بالعقار، المستأجر...' : 'Rechercher bien, locataire, téléphone...'}
          statusOptions={[
            { value: 'all', label: isAr ? 'الكل' : 'Toutes', count: leases.length },
            { value: 'loyers', label: isAr ? 'إيجارات' : 'Loyers', count: leases.filter((l) => l.status === 'Active').length },
            { value: 'reversements', label: isAr ? 'تحويلات' : 'Reversés', count: settledBailleurIds.length },
            { value: 'impayes', label: isAr ? 'متأخرات' : 'Impayés', count: leases.filter((l) => l.status !== 'Active').length },
          ]}
          statusValue={settlementFilter}
          onStatusChange={setSettlementFilter}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        <UniversalDataCollection
          hideToolbar
          items={sortedFinanceLeases}
          keyExtractor={(l) => l.id}
          defaultViewMode="list"
          viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
          columns={columns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortDir(dir);
          }}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          isPinned={(l) => pinnedIds.has(l.id)}
          onTogglePin={handleTogglePin}
          openItemId={selectedLease?.id}
          onItemClick={(l, el) => {
            setSelectedLease(l);
            setDrawerOpenerEl(el || null);
            setInspectorTab('quittance');
          }}
          onViewDetails={(l, el) => {
            setSelectedLease(l);
            setDrawerOpenerEl(el || null);
            setInspectorTab('quittance');
          }}
          getRowMeta={(l): Partial<KineticRowData> => {
            const bInfo = resolveRecordBranch(l, branchesById, currentBranch, language);
            const isSettled = settledBailleurIds.includes(l.id);
            return {
              title: l.propertyTitle,
              subline: `${l.tenantName} · ${l.tenantPhone}`,
              avatarText: (l.tenantName || 'QT').slice(0, 2).toUpperCase(),
              avatarColor: 'var(--pri)',
              categoryLabel: isAr ? 'وصل إيجار' : 'Quittance',
              branchName: bInfo.name,
              branchCode: bInfo.code,
              isPinned: pinnedIds.has(l.id),
              statusLabel: isSettled ? (isAr ? 'تم التحويل' : 'Reversé') : isAr ? 'بانتظار التحويل' : 'À reverser',
              statusVariant: isSettled ? 'active' : 'warning',
              metricPrimary: formatMoney(l.monthlyRentDzd, businessCurrency),
              metricSecondary: `Net: ${formatMoney(l.monthlyRentDzd * netOwnerRate, businessCurrency)}`,
              detailCol1: { heading: isAr ? 'المستأجر' : 'Locataire', primaryText: l.tenantName },
              detailCol2: { heading: `Com. ${managementFeePct}%`, primaryText: formatMoney(l.monthlyRentDzd * managementFeeRate, businessCurrency) },
              detailCol3: { heading: 'Net Bailleur', primaryText: formatMoney(l.monthlyRentDzd * netOwnerRate, businessCurrency) },
            };
          }}
          getFanActions={(l): KineticRowFanAction[] => {
            const isSettled = settledBailleurIds.includes(l.id);
            const list: KineticRowFanAction[] = [];
            if (!isSettled && !isReadOnlyAuditor) {
              list.push({
                id: 'disburse',
                label: isAr ? 'تحويل للمالك' : 'Reverser',
                icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  handleDisburseToOwner(l);
                },
              });
            }
            list.push(
              {
                id: 'print',
                label: isAr ? 'طباعة' : 'Imprimer',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  handlePrintQuittance(l);
                },
              },
              {
                id: 'inspect',
                label: isAr ? 'عرض' : 'Détails',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  setSelectedLease(l);
                  setDrawerOpenerEl(e.currentTarget);
                  setInspectorTab('quittance');
                },
              }
            );
            return list;
          }}
          getDetailActions={(l): KineticDetailAction[] => {
            const isSettled = settledBailleurIds.includes(l.id);
            return [
              ...(!isSettled && !isReadOnlyAuditor
                ? [
                    {
                      id: 'disburse',
                      label: isAr ? 'تحويل للمالك' : 'Reverser Bailleur',
                      icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleDisburseToOwner(l),
                    },
                  ]
                : []),
              {
                id: 'print',
                label: isAr ? 'طباعة Quittance' : 'Imprimer Quittance',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handlePrintQuittance(l),
              },
              {
                id: 'share',
                label: isAr ? 'مشاركة الوصل' : 'Partager Reçu',
                icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleOpenShareReceipt(l),
              },
            ];
          }}
          emptyTitle={isAr ? 'لا توجد تسويات مطابقة' : 'Aucun règlement trouvé'}
          emptyDescription={isAr ? 'أعد ضبط المرشحات للعرض' : 'Réinitialisez les filtres pour afficher les quittances'}
          onResetFilters={resetAllFilters}
          hasActiveFilters={hasAnyFilters}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedFinanceLeases.length}
        entityPluralLabel={isAr ? 'وصل' : 'quittances'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setOwnerFilter('All');
          setFrequencyFilter('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(selectedLease)}
        item={selectedLease}
        allItems={sortedFinanceLeases}
        keyExtractor={(l) => l.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={selectedLease ? `Quittance · ${selectedLease.tenantName}` : ''}
        subtitle={selectedLease?.propertyTitle}
        avatarText={(selectedLease?.tenantName || 'QT').slice(0, 2).toUpperCase()}
        avatarColor="var(--pri)"
        branchName={activeBranchInfo?.name}
        statusLabel={
          selectedLease && settledBailleurIds.includes(selectedLease.id)
            ? isAr ? 'تم التحويل' : 'Reversé'
            : isAr ? 'بانتظار التحويل' : 'À reverser'
        }
        statusClassName={
          selectedLease && settledBailleurIds.includes(selectedLease.id)
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'quittance', label: isAr ? 'الوصل والرسوم' : 'Quittance' },
          { id: 'caution', label: isAr ? 'عقد الإيجار والضمان' : 'Bail & Caution' },
          { id: 'reversement', label: isAr ? 'تحويل المالك' : 'Reversement' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(l) => setSelectedLease(l)}
        onClose={() => setSelectedLease(null)}
        renderBody={(lease, tab) => {
          const isSettled = settledBailleurIds.includes(lease.id);
          return (
            <div className="space-y-4">
              <InspectorSection index={0}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'print',
                      label: isAr ? 'طباعة الوصل' : 'Imprimer',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => handlePrintQuittance(lease),
                    },
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'disburse',
                            label: isSettled ? 'Reversé ✓' : 'Reverser Net',
                            icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                            disabled: isSettled,
                            onClick: () => handleDisburseToOwner(lease),
                          },
                        ]
                      : []),
                    {
                      id: 'share',
                      label: isAr ? 'مشاركة' : 'Partager',
                      icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handleOpenShareReceipt(lease),
                    },
                  ]}
                />
              </InspectorSection>

              {tab === 'quittance' && (
                <>
                  <InspectorSection index={1} title={isAr ? 'مبلغ الإيجار المحصل' : 'Loyer Mensuel Quittancé'}>
                    <InspectorBigStat
                      value={formatMoney(lease.monthlyRentDzd, businessCurrency)}
                      tone="ok"
                      caption="Quittance de loyer délivrée au locataire valant décharge intégrale."
                    />
                  </InspectorSection>
                  <InspectorSection index={2} title={isAr ? 'تفصيل التوزيع' : 'Détails de Répartition'}>
                    <InspectorCard>
                      <InspectorKeyValue label="Bien loué" value={lease.propertyTitle} mono={false} />
                      <InspectorKeyValue label="Locataire" value={lease.tenantName} mono={false} />
                      <InspectorKeyValue label={`Honoraires Agence (${managementFeePct}%)`} value={`-${formatMoney(lease.monthlyRentDzd * managementFeeRate, businessCurrency)}`} tone="warn" />
                      <InspectorKeyValue label="Solde Net Bailleur" value={formatMoney(lease.monthlyRentDzd * netOwnerRate, businessCurrency)} tone="ok" isLast />
                    </InspectorCard>
                  </InspectorSection>
                </>
              )}

              {tab === 'caution' && (
                <>
                  <InspectorSection index={1} title={isAr ? 'الضمان المالي' : 'Dépôt de Garantie Séquestré'}>
                    <InspectorBigStat
                      value={formatMoney(lease.securityDepositDzd, businessCurrency)}
                      tone="default"
                      caption={`${lease.paymentFrequency || lease.paymentCycle} · Échéance ${lease.endDate}`}
                    />
                  </InspectorSection>
                  <InspectorSection index={2} title={isAr ? 'بيانات العقد' : 'Paramètres du Bail'}>
                    <InspectorCard>
                      <InspectorKeyValue label="Périodicité" value={lease.paymentFrequency || lease.paymentCycle} mono={false} />
                      <InspectorKeyValue label="Date d'échéance" value={lease.endDate} isLast />
                    </InspectorCard>
                  </InspectorSection>
                </>
              )}

              {tab === 'reversement' && (
                <>
                  <InspectorSection index={1} title={isAr ? 'أمر التحويل للمالك' : 'Ordre de Virement Propriétaire'}>
                    <InspectorCard>
                      <InspectorKeyValue label="Bénéficiaire" value={lease.ownerName || 'Propriétaire du bien'} mono={false} />
                      <InspectorKeyValue label="Montant Net" value={formatMoney(lease.monthlyRentDzd * netOwnerRate, businessCurrency)} tone="ok" />
                      <InspectorKeyValue label="Statut" value={isSettled ? 'Virement exécuté' : 'En attente de virement'} mono={false} tone={isSettled ? 'ok' : 'warn'} isLast />
                    </InspectorCard>
                  </InspectorSection>
                  {!isReadOnlyAuditor && (
                    <InspectorSection index={2}>
                      <FiscalDateWarningBanner dateIso={new Date().toISOString().slice(0, 10)} compact className="mb-3" />
                      <InspectorWideButton
                        label={isSettled ? 'Virement Exécuté ✓' : 'Reverser le Net Bailleur'}
                        icon={<Send size={16} strokeWidth={2} aria-hidden="true" />}
                        tone="accent"
                        disabled={isSettled}
                        onClick={() => handleDisburseToOwner(lease)}
                      />
                    </InspectorSection>
                  )}
                </>
              )}

              <InspectorSection index={3}>
                <EntityAttachmentsPod
                  entityType="re_lease"
                  entityId={lease.id}
                  entityLabel={`${lease.propertyTitle} · ${lease.tenantName}`}
                  compact
                />
              </InspectorSection>
            </div>
          );
        }}
      />

      <ScreenPod>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="t-pod font-semibold text-[var(--ink)]">
              {isAr ? 'دفتر حسابات الملاك (التحويلات والخصومات)' : isEn ? 'Owner Ledger Entries' : 'Grand Livre Bailleurs (Reversements & Débits Travaux)'}
            </h3>
            <span className="t-cap text-[var(--muted)] tabular-nums">{ownerLedger.length}</span>
          </div>
          {ownerLedger.length > 0 && (
            <div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
              <table className="w-full text-left rtl:text-right t-cap">
                <thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
                  <tr>
                    <th className="py-2 px-3">{isAr ? 'المرجع' : 'Réf'}</th>
                    <th className="py-2 px-3">{isAr ? 'المالك' : 'Bailleur'}</th>
                    <th className="py-2 px-3">{isAr ? 'النوع' : 'Type'}</th>
                    <th className="py-2 px-3">{isAr ? 'التاريخ' : 'Date'}</th>
                    <th className="py-2 px-3 text-right">{isAr ? 'المبلغ' : 'Montant'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--atr-divider)] tabular-nums">
                  {ownerLedger.slice(0, 10).map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2 px-3 font-semibold text-[var(--ink)]">{entry.reference}</td>
                      <td className="py-2 px-3 text-[var(--ink)]">{entry.ownerName}</td>
                      <td className="py-2 px-3">{entry.entryType}</td>
                      <td className="py-2 px-3 text-[var(--muted)]">{entry.entryDate}</td>
                      <td className={`py-2 px-3 text-right font-semibold ${entry.entryType === 'MaintenanceDebit' ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {entry.entryType === 'MaintenanceDebit' ? '-' : ''}
                        {formatMoney(entry.amountDzd, businessCurrency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </ScreenPod>

      <NotarySimulatorModal isOpen={isNotaryModalOpen} onClose={() => setIsNotaryModalOpen(false)} />

      <ShareArtifactModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        language={language as 'fr' | 'en' | 'ar'}
        title={sharePayload?.title || ''}
        subtitle={sharePayload?.subtitle}
        shareText={sharePayload?.text || ''}
        verifyUrl={sharePayload?.printPage.verifyUrl}
        qrValue={sharePayload?.printPage.verifyUrl}
        pngBlobFactory={
          sharePayload
            ? () =>
                renderCardOrLabelPngBlob({
                  title: sharePayload.title,
                  subtitle: sharePayload.subtitle,
                  badgeText: sharePayload.printPage.badgeText,
                  qrValue: sharePayload.printPage.verifyUrl,
                  barcodeValue: sharePayload.printPage.barcodeValue,
                  barcodeFormat: 'code128',
                  footerText: sharePayload.printPage.verifyUrl,
                })
            : undefined
        }
        svgMarkup={
          sharePayload
            ? exportCompositeCardSvgMarkup({
                title: sharePayload.title,
                subtitle: sharePayload.subtitle,
                badgeText: sharePayload.printPage.badgeText,
                qrValue: sharePayload.printPage.verifyUrl,
                barcodeValue: sharePayload.printPage.barcodeValue,
                barcodeFormat: 'code128',
                footerText: sharePayload.printPage.verifyUrl,
              })
            : undefined
        }
        filenameBase={sharePayload?.printPage.id || 'quittance'}
        onOpenPrintPdf={sharePayload ? () => setPrintPage(sharePayload.printPage) : undefined}
      />

      <PrintSheetModal
        isOpen={Boolean(printPage)}
        onClose={() => setPrintPage(null)}
        language={language}
        format="a4"
        title={printPage?.title || 'Quittance'}
        subtitle={printPage?.subtitle}
        pages={printPage ? [printPage] : []}
      />
    </div>
  );
};
