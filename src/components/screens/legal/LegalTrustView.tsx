import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Scale,
  CreditCard,
  Printer,
  CheckCircle2,
  ShieldCheck,
  Eye,
  Lock,
  Unlock,
  Building2,
  X,
  FileCheck,
  Key,
  MapPin,
  Pin,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  selectCurrentScfPostingFailuresFromState,
  showToast,
} from '../../../services/store';
import { emitGuideAction } from '../../../guide/guideStore';
import { t } from '../../../utils/i18n';
import { formatMoney } from '../../../utils/rules';
import { useLegalData } from './legalData';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { filterMattersByRole, type LegalCabinetRoleKey } from '../../../utils/legalDepth';
import { useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { LegalTimeBillingPanel } from './LegalTimeBillingPanel';
import { LegalTradeSpecialtyPanel } from './LegalTradeSpecialtyPanel';
import { ScfAccountingWorkspace } from '../../common/accounting/ScfAccountingWorkspace';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { isPhase2_5Enabled } from '../../../config/featureFlags';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import {
  LegalMatter,
  EscrowAccount,
  SCFJournalEntry,
  CashReceipt,
} from '../../../types';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import {
  validateAndBalanceSCFEntry,
  calculateArticle317Stamp,
} from '../../../utils/legalRules';
import { CashClosureModal } from '../../modals/CashClosureModal';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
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
  InspectorListItem,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const extractStr = (v: unknown): string => {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    const obj = v as { target?: { value?: unknown }; value?: unknown };
    if (obj.target?.value !== undefined) return String(obj.target.value);
    if (obj.value !== undefined) return String(obj.value);
  }
  return String(v ?? '');
};

export interface LegalTrustViewProps {
  embedded?: boolean;
}

export const LegalTrustView: React.FC<LegalTrustViewProps> = ({ embedded = false }) => {
  const {
    account,
    language,
    activeLegalRole,
    currentBusiness,
    businessConfig,
    currentBranch,
    currentUser,
    branches,
    scfPostingFailures,
    isSyncing,
    networkMode,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      activeLegalRole: s.activeLegalRole,
      currentBusiness: selectCurrentBusinessFromState(s),
      businessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
      branches: s.branches,
      scfPostingFailures: selectCurrentScfPostingFailuresFromState(s),
      isSyncing: s.isSyncing,
      networkMode: s.networkMode,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, postLegalScfEntryToLedger } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const taxContext = useTaxRegimeContext();
  const practiceMode = businessConfig?.categorySettings?.legalPracticeMode || 'Avocat';
  const cpcaAlertDays = businessConfig?.categorySettings?.cpcaAlertDays ?? 10;
  const [legalScfViewMode, setLegalScfViewMode] = useState<'shared_scf' | 'cabinet_journal'>(
    isPhase2_5Enabled() ? 'shared_scf' : 'cabinet_journal'
  );
  const scfTabTransition = useTabTransition(legalScfViewMode, { kind: 'bead' });
  const displayScfViewMode = scfTabTransition.settledTab;
  const pendingScfFailuresCount = useMemo(
    () => scfPostingFailures.filter((f) => f.status === 'pending').length,
    [scfPostingFailures]
  );
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canDeleteLegalRecords =
    !isReadOnlyAuditor &&
    !['avocat_collaborateur', 'clerc_notaire', 'premier_clerc', 'secretaire_caisse'].includes(
      String(activeLegalRole || '')
    );
  const categoryCaps = useMemo(
    () => resolveCategoryCapabilities('legal_accounting', activeLegalRole, businessConfig),
    [activeLegalRole, businessConfig]
  );
  const isCarpaEnabled = categoryCaps.isModuleEnabled('carpa_escrow');

  const {
    matters: rawMatters,
    updateMatter,
    escrowAccounts: rawEscrowAccounts,
    updateEscrowAccount,
    scfEntries,
    addSCFEntry,
    cashReceipts,
    addCashReceipt,
    dailyClosure,
    updateDailyClosure,
    timeEntries,
    feeInvoices,
    holidays,
    bailiffActs,
    arbitrationTimelines,
    clientLedgers,
    addTimeEntry,
    deleteTimeEntry,
    generateFeeInvoiceFromEntries,
    deleteFeeInvoice,
    updateFeeInvoiceStatus,
    executeGuardedEscrowRelease,
    recalculateDeadlinesByHolidays,
    addHoliday,
    deleteHoliday,
    addBailiffAct,
    addArbitrationTimeline,
    updateArbitrationTimeline,
    addClientLedger,
    updateClientLedger,
    addCPCADeadline,
  } = useLegalData();

  const { matters, escrowAccounts } = useMemo(() => {
    const visibleMatters = filterMattersByRole(
      rawMatters || [],
      activeLegalRole as LegalCabinetRoleKey
    );
    const allMatterIds = new Set((rawMatters || []).map((m) => m.id));
    const visibleMatterIds = new Set(visibleMatters.map((m) => m.id));
    return {
      matters: visibleMatters,
      escrowAccounts: (rawEscrowAccounts || []).filter(
        (e) => !e.matterId || !allMatterIds.has(e.matterId) || visibleMatterIds.has(e.matterId)
      ),
    };
  }, [rawMatters, rawEscrowAccounts, activeLegalRole]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  // Shared Collection States
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [carpaMatterToPrint, setCarpaMatterToPrint] = useState<LegalMatter | null>(null);
  const [customPrintSheet, setCustomPrintSheet] = useState<{
    title: string;
    subtitle?: string;
    pages: PrintSheetPage[];
  } | null>(null);

  const handleTogglePin = useCallback(
    (id: string) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        const nowPinned = !next.has(id);
        if (nowPinned) next.add(id);
        else next.delete(id);
        showToast(
          nowPinned
            ? isAr ? 'تم التثبيت بالأعلى' : 'Élément épinglé en tête de liste'
            : isAr ? 'تم إلغاء التثبيت' : 'Élément désépinglé',
          'info'
        );
        return next;
      });
    },
    [isAr]
  );

  // Role-specific Filters & Drawers
  const [escrowLockFilter, setEscrowLockFilter] = useState<string>('All');
  const [escrowCadastreFilter, setEscrowCadastreFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [selectedEscrow, setSelectedEscrow] = useState<EscrowAccount | null>(null);
  const [escrowTab, setEscrowTab] = useState<string>('double_lock');
  const [cadastralVolume, setCadastralVolume] = useState('');
  const [cadastralNumber, setCadastralNumber] = useState('');
  const [notaryPin, setNotaryPin] = useState('');
  const [releaseAmount, setReleaseAmount] = useState(0);

  const [scfJournalFilter, setScfJournalFilter] = useState<string>('ALL');
  const [scfPeriodFilter, setScfPeriodFilter] = useState<'all' | 'this_month' | 'earlier'>('all');
  const [scfAmountTierFilter, setScfAmountTierFilter] = useState<'all' | 'high' | 'standard'>('all');
  const [selectedSCFEntry, setSelectedSCFEntry] = useState<SCFJournalEntry | null>(null);
  const [scfTab, setScfTab] = useState<string>('lignes');
  const [isSCFModalOpen, setIsSCFModalOpen] = useState(false);
  const [scfLibelle, setScfLibelle] = useState('');
  const [scfJournal, setScfJournal] = useState<SCFJournalEntry['journalCode']>('VE');
  const [scfRefPiece, setScfRefPiece] = useState('');
  const [scfDebitAmount, setScfDebitAmount] = useState('');
  const [scfTvaRate, setScfTvaRate] = useState(() => taxContext.defaultTvaRate);

  const [receiptMethodFilter, setReceiptMethodFilter] = useState<string>('All');
  const [receiptStampFilter, setReceiptStampFilter] = useState<'all' | 'with_stamp' | 'exempt'>('all');
  const [receiptCashierFilter, setReceiptCashierFilter] = useState<string>('All');
  const [isClosureModalOpen, setIsClosureModalOpen] = useState(false);
  const [isNewReceiptModalOpen, setIsNewReceiptModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<CashReceipt | null>(null);
  const [receiptTab, setReceiptTab] = useState<string>('quittance');
  const [receiptClientName, setReceiptClientName] = useState('');
  const [receiptMatterTitle, setReceiptMatterTitle] = useState('');
  const [receiptAmountHt, setReceiptAmountHt] = useState('');

  const [carpaFilter, setCarpaFilter] = useState<string>('All');
  const [carpaCategoryFilter, setCarpaCategoryFilter] = useState<string>('All');
  const [carpaJurisdictionFilter, setCarpaJurisdictionFilter] = useState<string>('All');
  const [selectedMatter, setSelectedMatter] = useState<LegalMatter | null>(null);
  const [carpaTab, setCarpaTab] = useState<string>('sequestre');

  // Keep open inspector record synced with updates
  const activeEscrow = useMemo(() => {
    if (!selectedEscrow) return null;
    return escrowAccounts.find((a) => a.id === selectedEscrow.id) || selectedEscrow;
  }, [selectedEscrow, escrowAccounts]);

  const activeScfEntry = useMemo(() => {
    if (!selectedSCFEntry) return null;
    return scfEntries.find((e) => e.id === selectedSCFEntry.id) || selectedSCFEntry;
  }, [selectedSCFEntry, scfEntries]);

  const activeReceipt = useMemo(() => {
    if (!selectedReceipt) return null;
    return cashReceipts.find((r) => r.id === selectedReceipt.id) || selectedReceipt;
  }, [selectedReceipt, cashReceipts]);

  const activeCarpaMatter = useMemo(() => {
    if (!selectedMatter) return null;
    return matters.find((m) => m.id === selectedMatter.id) || selectedMatter;
  }, [selectedMatter, matters]);

  const currentDataset: readonly any[] =
    activeLegalRole === 'notaire_titulaire'
      ? escrowAccounts
      : activeLegalRole === 'expert_comptable'
      ? scfEntries
      : activeLegalRole === 'secretaire_caisse'
      ? cashReceipts
      : matters;

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    currentDataset.forEach((item) => {
      const b = resolveRecordBranch(item, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [currentDataset, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: currentDataset.length },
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
        count: branchCounts.get(currentBranch.id) || currentDataset.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, currentDataset.length, isAr, isEn]);

  // Handlers
  const handleVerifyCadastre = () => {
    if (!activeEscrow) return;
    if (!cadastralVolume.trim() || !cadastralNumber.trim()) {
      showToast(
        isAr
          ? 'يرجى إدخال رقم المجلد ورقم الشهر العقاري'
          : 'Veuillez saisir le volume et numéro de conservation',
        'error'
      );
      return;
    }
    const updated: EscrowAccount = {
      ...activeEscrow,
      cadastralClearanceProof: {
        volume: cadastralVolume.trim(),
        number: cadastralNumber.trim(),
        recordedAt: new Date().toISOString().split('T')[0],
      },
    };
    updateEscrowAccount(updated);
    setSelectedEscrow(updated);
  };

  const handleExecuteDoubleLockRelease = () => {
    if (!activeEscrow) return;
    const amountToRelease =
      releaseAmount > 0 ? releaseAmount : activeEscrow.currentBalanceDzd;
    const res = executeGuardedEscrowRelease({
      escrowId: activeEscrow.id,
      payoutAmountDzd: amountToRelease,
      pinEntered: notaryPin,
      actorName: currentUser?.fullName || 'Maître Notaire Titulaire',
    });
    if (!res.ok) {
      showToast(
        res.reason || (isAr ? 'فشل فك الحراسة' : 'Déblocage refusé'),
        'error'
      );
      return;
    }
    if (res.escrow) setSelectedEscrow(res.escrow);
    setNotaryPin('');
    setReleaseAmount(0);
    showToast(
      isAr ? 'تم فك الحراسة وإصدار أمر التحويل' : 'Séquestre débloqué et virement émis',
      'success'
    );
  };

  const handleSaveSCFEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scfLibelle.trim()) {
      showToast(
        isAr ? 'يرجى إدخال البيان' : "Veuillez saisir le libellé de l'écriture",
        'error'
      );
      return;
    }
    const baseAmount = parseFloat(scfDebitAmount);
    if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
      showToast(
        isAr ? 'يرجى إدخال مبلغ صحيح' : 'Veuillez saisir un montant HT valide',
        'error'
      );
      return;
    }
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const effectiveScfTvaRate = taxContext.isZeroTva ? 0 : scfTvaRate;
    const tvaAmount = Math.round(baseAmount * (effectiveScfTvaRate / 100));
    const totalTtc = baseAmount + tvaAmount;
    const lines = [
      {
        id: `l_${Date.now()}_1`,
        accountNumber: '411000',
        accountLabel: 'Clients - Créances sur prestations',
        debitDzd: totalTtc,
        creditDzd: 0,
      },
      {
        id: `l_${Date.now()}_2`,
        accountNumber: '706000',
        accountLabel: 'Prestations de services juridiques/audit',
        debitDzd: 0,
        creditDzd: baseAmount,
      },
      {
        id: `l_${Date.now()}_3`,
        accountNumber: '445700',
        accountLabel: `TVA collectée sur prestations (${effectiveScfTvaRate}%)`,
        debitDzd: 0,
        creditDzd: tvaAmount,
      },
    ];
    const balancing = validateAndBalanceSCFEntry(lines);
    if (!balancing.isBalanced) {
      showToast(balancing.error || "Erreur d'équilibrage", 'error');
      return;
    }
    const newEntry: SCFJournalEntry = {
      id: `scf_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      entryNumber: `EC-2026-${Math.floor(500 + Math.random() * 500)}`,
      journalCode: scfJournal,
      date: new Date().toISOString().split('T')[0],
      pieceJustificativeRef:
        scfRefPiece.trim() || `FAC-2026-${Math.floor(100 + Math.random() * 900)}`,
      libelle: scfLibelle.trim(),
      lines,
      totalDebitDzd: balancing.totalDebitDzd,
      totalCreditDzd: balancing.totalCreditDzd,
      isBalanced: true,
      status: 'validated',
    };
    addSCFEntry(newEntry);
    postLegalScfEntryToLedger(newEntry);
    setIsSCFModalOpen(false);
    setScfLibelle('');
    setScfDebitAmount('');
  };

  const handleSaveCashReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptClientName.trim()) {
      showToast(
        isAr ? 'يرجى إدخال اسم الموكل' : 'Veuillez saisir le nom du client',
        'error'
      );
      return;
    }
    const ht = parseFloat(receiptAmountHt);
    if (!Number.isFinite(ht) || ht <= 0) {
      showToast(
        isAr ? 'يرجى إدخال مبلغ صحيح' : 'Veuillez saisir un montant HT valide',
        'error'
      );
      return;
    }
    const activeAccountId = (currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    const tva = Math.round(ht * (taxContext.defaultTvaRate / 100));
    const ttc = ht + tva;
    const stamp = calculateArticle317Stamp(ttc, 'especes');
    const netCollected = ttc + stamp;
    const newRc: CashReceipt = {
      id: `cr_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      receiptNumber: `RC-${new Date().getFullYear()}-${String(cashReceipts.length + 1).padStart(4, '0')}`,
      clientName: receiptClientName.trim(),
      matterTitle: receiptMatterTitle.trim() || 'Provision sur honoraires et diligences',
      totalHtDzd: ht,
      tvaDzd: tva,
      paymentMethod: 'especes',
      timbreFiscalDzd: stamp,
      netCollectedDzd: netCollected,
      cashierName: currentUser?.fullName || (isAr ? 'أمين الصندوق' : 'Secrétaire Caisse'),
      createdAt: new Date().toISOString(),
    };
    addCashReceipt(newRc);
    setIsNewReceiptModalOpen(false);
    setReceiptClientName('');
    setReceiptMatterTitle('');
    setReceiptAmountHt('');
  };

  const handleReleaseTrustFunds = useCallback(
    (matter: LegalMatter) => {
      if (!matter.trustEscrowBalanceDzd || matter.trustEscrowBalanceDzd === 0) {
        showToast(
          isAr ? 'لا يوجد رصيد ودائع متبقي في هذا الحساب' : 'Aucun fond séquestre à débloquer',
          'info'
        );
        return;
      }
      const linkedEscrow = escrowAccounts.find(
        (e) => e.matterId === matter.id || e.matterReference === matter.matterNumber
      );
      if (
        linkedEscrow &&
        (linkedEscrow.isLocked ||
          !linkedEscrow.cadastralClearanceProof?.volume ||
          !linkedEscrow.releasePinHash)
      ) {
        showToast(
          isAr
            ? 'الحساب مقفل: يرجى إتمام التحقق العقاري وتعيين رمز PIN قبل الإفراج'
            : 'Compte séquestre verrouillé : complétez la publicité foncière et le code PIN dans le panneau CARPA/Notaire',
          'error'
        );
        return;
      }
      const updated: LegalMatter = {
        ...matter,
        trustEscrowBalanceDzd: 0,
      };
      updateMatter(updated);
      if (selectedMatter?.id === matter.id) setSelectedMatter(updated);
    },
    [escrowAccounts, isAr, selectedMatter, updateMatter]
  );

  const openReceiptPrintSheet = useCallback(
    (rc: CashReceipt) => {
      const rcTvaRate = rc.totalHtDzd > 0 ? Math.round((rc.tvaDzd / rc.totalHtDzd) * 100) : taxContext.defaultTvaRate;
      setCustomPrintSheet({
        title: isAr ? 'وصل قبض نقدي رسمي (المادة 317)' : 'Quittance Officielle & Timbre Fiscal Art. 317',
        subtitle: `${rc.receiptNumber} · ${rc.clientName}`,
        pages: [
          {
            id: rc.id,
            title: isAr ? `وصل قبض رقم ${rc.receiptNumber}` : `QUITTANCE DE VERSEMENT N° ${rc.receiptNumber}`,
            subtitle: rc.matterTitle,
            badgeText: 'Art. 317 Encaissé',
            qrValue: buildVerificationUrl(`ATRIUM:RCPT:${rc.receiptNumber}`),
            verifyUrl: buildVerificationUrl(`ATRIUM:RCPT:${rc.receiptNumber}`),
            barcodeValue: rc.receiptNumber,
            barcodeFormat: 'code128',
            sections: [
              {
                heading: isAr ? 'بيانات الموكل' : 'Identification du Payeur',
                rows: [
                  { label: isAr ? 'الموكل' : 'Reçu de', value: rc.clientName },
                  { label: isAr ? 'الموضوع' : 'Objet', value: rc.matterTitle },
                  { label: isAr ? 'أمين الصندوق' : 'Caissier', value: rc.cashierName },
                  { label: 'Date', value: rc.createdAt.slice(0, 10) },
                ],
              },
              {
                heading: isAr ? 'التفصيل المالي' : 'Décompte Fiscal & Timbre',
                rows: [
                  { label: 'Montant HT', value: formatMoney(rc.totalHtDzd, businessCurrency) },
                  { label: `TVA (${rcTvaRate}%)`, value: formatMoney(rc.tvaDzd, businessCurrency) },
                  { label: 'Timbre Art. 317', value: `+${formatMoney(rc.timbreFiscalDzd, businessCurrency)}` },
                  { label: 'NET ENCAISSÉ', value: formatMoney(rc.netCollectedDzd, businessCurrency) },
                ],
              },
            ],
            signatureLeft: isAr ? 'توقيع الموكل' : 'Signature Client',
            signatureRight: isAr ? 'أمانة الصندوق والختم' : 'Visa & Cachet Caisse',
          },
        ],
      });
    },
    [businessCurrency, isAr, taxContext.defaultTvaRate]
  );

  const getEscrowRowMeta = useCallback(
    (a: EscrowAccount): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(a, branchesById, currentBranch, language);
      return {
        isPinned: pinnedIds.has(a.id),
        avatarText: 'SQ',
        subline: `${a.clientName} ➔ ${a.beneficiaryName}`,
        categoryLabel: isAr ? 'حساب حراسة' : isEn ? 'Escrow' : 'Séquestre',
        statusVariant: a.isLocked ? 'blocked' : 'active',
        statusLabel: a.isLocked
          ? isAr ? 'مقفل' : isEn ? 'Locked' : 'Verrouillé'
          : isAr ? 'محرر' : isEn ? 'Released' : 'Libéré',
        metricPrimary: formatMoney(a.currentBalanceDzd, businessCurrency),
        detailCol1: {
          heading: isAr ? 'الأطراف' : isEn ? 'Parties' : 'Parties Séquestre',
          primaryText: a.clientName,
          secondaryText: `➔ ${a.beneficiaryName}`,
        },
        detailCol2: {
          heading: isAr ? 'الرصيد والمصروف' : isEn ? 'Balance & Out' : 'Solde & Débours',
          primaryText: formatMoney(a.currentBalanceDzd, businessCurrency),
          secondaryText: `${isAr ? 'مصروف' : isEn ? 'Disbursed' : 'Déboursé'}: ${formatMoney(a.totalDisbursedDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'الإشهار والفرع' : isEn ? 'Cadastre & Branch' : 'Cadastre & Branche',
          primaryText: a.cadastralClearanceProof?.volume
            ? `${a.cadastralClearanceProof.volume} / ${a.cadastralClearanceProof.number}`
            : isAr ? 'بانتظار الإشهار' : isEn ? 'Pending clearance' : 'Attente pub. foncière',
          secondaryText: branchInfo.name,
        },
      };
    },
    [pinnedIds, branchesById, currentBranch, isAr, isEn, language]
  );

  const getEscrowFanActions = useCallback(
    (a: EscrowAccount): KineticRowFanAction[] => [
      {
        id: 'double_lock',
        label: isAr ? 'فك القفل المزدوج' : 'Double-Verrou',
        icon: <Unlock size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedEscrow(a);
          setEscrowTab('double_lock');
        },
      },
      {
        id: 'virement',
        label: isAr ? 'أمر التحويل' : 'Ordre Virement',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedEscrow(a);
          setEscrowTab('virement');
        },
      },
      {
        id: 'pin',
        label: pinnedIds.has(a.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(a.id),
      },
    ],
    [isAr, pinnedIds, handleTogglePin]
  );

  const getEscrowDetailActions = useCallback(
    (a: EscrowAccount): KineticDetailAction[] => [
      {
        id: 'double_lock',
        label: isAr ? 'القفل المزدوج' : 'Double-Verrou',
        icon: <Unlock size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedEscrow(a);
          setEscrowTab('double_lock');
        },
      },
      {
        id: 'transactions',
        label: isAr ? 'المعاملات' : 'Historique',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedEscrow(a);
          setEscrowTab('transactions');
        },
      },
      {
        id: 'virement',
        label: isAr ? 'أمر التحويل' : 'Ordre Virement',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedEscrow(a);
          setEscrowTab('virement');
        },
      },
      {
        id: 'pin',
        label: pinnedIds.has(a.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(a.id),
      },
    ],
    [isAr, pinnedIds, handleTogglePin]
  );

  const getScfRowMeta = useCallback(
    (e: SCFJournalEntry): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(e, branchesById, currentBranch, language);
      return {
        isPinned: pinnedIds.has(e.id),
        avatarText: (e.journalCode || 'EC').slice(0, 2).toUpperCase(),
        subline: `${e.libelle} · Réf ${e.pieceJustificativeRef}`,
        categoryLabel: `Journal ${e.journalCode}`,
        statusVariant: 'active',
        statusLabel: isAr ? 'متوازن' : isEn ? 'Balanced' : 'Équilibré',
        metricPrimary: formatMoney(e.totalDebitDzd, businessCurrency),
        metricSecondary: e.date,
        detailCol1: {
          heading: isAr ? 'القيد والمرجع' : isEn ? 'Entry & Ref' : 'Écriture & Pièce',
          primaryText: e.entryNumber,
          secondaryText: `Réf: ${e.pieceJustificativeRef}`,
        },
        detailCol2: {
          heading: isAr ? 'المبلغ والأسطر' : isEn ? 'Debit & Lines' : 'Montant & Lignes',
          primaryText: formatMoney(e.totalDebitDzd, businessCurrency),
          secondaryText: `${e.lines.length} ${isAr ? 'أسطر' : isEn ? 'lines' : 'lignes'} · Journal ${e.journalCode}`,
        },
        detailCol3: {
          heading: isAr ? 'التاريخ والفرع' : isEn ? 'Date & Branch' : 'Date & Branche',
          primaryText: e.date,
          secondaryText: branchInfo.name,
        },
      };
    },
    [pinnedIds, branchesById, currentBranch, isAr, isEn, language]
  );

  const getScfFanActions = useCallback(
    (e: SCFJournalEntry): KineticRowFanAction[] => [
      {
        id: 'lignes',
        label: isAr ? 'تفصيل الأسطر' : 'Ventilation SCF',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (ev) => {
          setDrawerOpenerEl(ev.currentTarget);
          setSelectedSCFEntry(e);
          setScfTab('lignes');
        },
      },
      {
        id: 'justif',
        label: isAr ? 'المرجع' : 'Justificatif',
        icon: <FileCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (ev) => {
          setDrawerOpenerEl(ev.currentTarget);
          setSelectedSCFEntry(e);
          setScfTab('justif');
        },
      },
      {
        id: 'pin',
        label: pinnedIds.has(e.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(e.id),
      },
    ],
    [isAr, pinnedIds, handleTogglePin]
  );

  const getScfDetailActions = useCallback(
    (e: SCFJournalEntry): KineticDetailAction[] => [
      {
        id: 'lignes',
        label: isAr ? 'تفصيل الأسطر' : 'Ventilation SCF',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedSCFEntry(e);
          setScfTab('lignes');
        },
      },
      {
        id: 'justif',
        label: isAr ? 'المرجع' : 'Justificatif',
        icon: <FileCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedSCFEntry(e);
          setScfTab('justif');
        },
      },
      {
        id: 'pin',
        label: pinnedIds.has(e.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(e.id),
      },
    ],
    [isAr, pinnedIds, handleTogglePin]
  );

  const getReceiptRowMeta = useCallback(
    (r: CashReceipt): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(r, branchesById, currentBranch, language);
      return {
        isPinned: pinnedIds.has(r.id),
        avatarText: 'RC',
        subline: `${r.clientName} · ${r.matterTitle}`,
        categoryLabel: 'Art. 317',
        statusVariant: 'active',
        statusLabel: isAr ? 'مقبوض' : isEn ? 'Collected' : 'Encaissé',
        metricPrimary: formatMoney(r.netCollectedDzd, businessCurrency),
        metricSecondary: `+${formatMoney(r.timbreFiscalDzd, businessCurrency)}`,
        detailCol1: {
          heading: isAr ? 'الموكل والقضية' : isEn ? 'Client & Matter' : 'Client & Dossier',
          primaryText: r.clientName,
          secondaryText: r.matterTitle,
        },
        detailCol2: {
          heading: isAr ? 'الصافي والطابع' : isEn ? 'Net & Stamp' : 'Net & Timbre 317',
          primaryText: formatMoney(r.netCollectedDzd, businessCurrency),
          secondaryText: `HT ${formatMoney(r.totalHtDzd, businessCurrency)} + ${formatMoney(r.timbreFiscalDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'رقم الوصل والفرع' : isEn ? 'Receipt & Branch' : 'Quittance & Branche',
          primaryText: r.receiptNumber,
          secondaryText: branchInfo.name,
        },
      };
    },
    [pinnedIds, branchesById, currentBranch, isAr, isEn, language]
  );

  const getReceiptFanActions = useCallback(
    (r: CashReceipt): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'الوصل' : 'Quittance',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedReceipt(r);
          setReceiptTab('quittance');
        },
      },
      {
        id: 'print',
        label: isAr ? 'طباعة' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => openReceiptPrintSheet(r),
      },
      {
        id: 'pin',
        label: pinnedIds.has(r.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(r.id),
      },
    ],
    [isAr, pinnedIds, handleTogglePin, openReceiptPrintSheet]
  );

  const getReceiptDetailActions = useCallback(
    (r: CashReceipt): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'الوصل الرسمي' : 'Quittance Art. 317',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedReceipt(r);
          setReceiptTab('quittance');
        },
      },
      {
        id: 'timbre',
        label: isAr ? 'طابع م 317' : 'Calcul Timbre',
        icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedReceipt(r);
          setReceiptTab('timbre');
        },
      },
      {
        id: 'print',
        label: isAr ? 'طباعة' : 'Imprimer',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => openReceiptPrintSheet(r),
      },
      {
        id: 'pin',
        label: pinnedIds.has(r.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(r.id),
      },
    ],
    [isAr, pinnedIds, handleTogglePin, openReceiptPrintSheet]
  );

  const getCarpaRowMeta = useCallback(
    (m: LegalMatter): KineticRowMeta => {
      const hasEscrow = (m.trustEscrowBalanceDzd || 0) > 0;
      const branchInfo = resolveRecordBranch(m, branchesById, currentBranch, language);
      return {
        isPinned: pinnedIds.has(m.id),
        avatarText: 'CA',
        subline: `${m.clientName} · ${m.title}`,
        categoryLabel: m.category,
        statusVariant: hasEscrow ? 'info' : 'active',
        statusLabel: hasEscrow
          ? isAr ? 'تحت الحراسة' : isEn ? 'Escrowed' : 'Sous Séquestre'
          : isAr ? 'مصفى' : isEn ? 'Settled' : 'Soldé',
        metricPrimary: formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency),
        metricSecondary: formatMoney(m.retainerAmountDzd, businessCurrency),
        detailCol1: {
          heading: isAr ? 'الموكل والملف' : isEn ? 'Client & Matter' : 'Client & Dossier',
          primaryText: m.clientName,
          secondaryText: m.matterNumber,
        },
        detailCol2: {
          heading: isAr ? 'وديعة CARPA والأتعاب' : isEn ? 'CARPA & Retainer' : 'Séquestre & Honoraires',
          primaryText: formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency),
          secondaryText: `${isAr ? 'أتعاب' : isEn ? 'Retainer' : 'Honoraires'}: ${formatMoney(m.retainerAmountDzd, businessCurrency)}`,
        },
        detailCol3: {
          heading: isAr ? 'المحكمة والفرع' : isEn ? 'Court & Branch' : 'Juridiction & Branche',
          primaryText: m.courtJurisdiction || m.category,
          secondaryText: branchInfo.name,
        },
      };
    },
    [pinnedIds, branchesById, currentBranch, isAr, isEn, language]
  );

  const getCarpaFanActions = useCallback(
    (m: LegalMatter): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'معاينة الحساب' : 'Consulter Compte',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedMatter(m);
          setCarpaTab('sequestre');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'release',
              label: isAr ? 'إفراج' : 'Débloquer',
              icon: <Unlock size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => handleReleaseTrustFunds(m),
            },
          ]
        : []),
      {
        id: 'pin',
        label: pinnedIds.has(m.id) ? (isAr ? 'إلغاء' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(m.id),
      },
    ],
    [isAr, isReadOnlyAuditor, handleReleaseTrustFunds, pinnedIds, handleTogglePin]
  );

  const getCarpaDetailActions = useCallback(
    (m: LegalMatter): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'الوديعة' : 'Séquestre',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedMatter(m);
          setCarpaTab('sequestre');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'release',
              label: isAr ? 'إفراج عن الوديعة' : 'Débloquer Séquestre',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Unlock size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => handleReleaseTrustFunds(m),
            },
          ]
        : []),
      {
        id: 'statement',
        label: isAr ? 'كشف CARPA' : 'Relevé CARPA',
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setCarpaMatterToPrint(m),
      },
      {
        id: 'pin',
        label: pinnedIds.has(m.id) ? (isAr ? 'إلغاء التثبيت' : 'Désépingler') : (isAr ? 'تثبيت' : 'Épingler'),
        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
        onClick: () => handleTogglePin(m.id),
      },
    ],
    [isAr, isReadOnlyAuditor, handleReleaseTrustFunds, pinnedIds, handleTogglePin]
  );

  const resetModalFilters = useCallback(() => {
    setBranchFilter('All');
    setEscrowCadastreFilter('all');
    setScfPeriodFilter('all');
    setScfAmountTierFilter('all');
    setReceiptStampFilter('all');
    setReceiptCashierFilter('All');
    setCarpaCategoryFilter('All');
    setCarpaJurisdictionFilter('All');
  }, []);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setEscrowLockFilter('All');
    setScfJournalFilter('ALL');
    setReceiptMethodFilter('All');
    setCarpaFilter('All');
    resetModalFilters();
  }, [resetModalFilters]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (activeLegalRole === 'notaire_titulaire' && escrowCadastreFilter !== 'all') {
      chips.push({
        key: 'cadastre',
        label:
          escrowCadastreFilter === 'verified'
            ? isAr ? 'مشهر عقارياً' : isEn ? 'Cadastre Verified' : 'Publicité Foncière OK'
            : isAr ? 'بانتظار الإشهار' : isEn ? 'Pending Cadastre' : 'Attente Publicité',
        onRemove: () => setEscrowCadastreFilter('all'),
      });
    }
    if (activeLegalRole === 'expert_comptable') {
      if (scfPeriodFilter !== 'all') {
        chips.push({
          key: 'scfPeriod',
          label: scfPeriodFilter === 'this_month' ? (isAr ? 'هذا الشهر' : isEn ? 'This Month' : 'Ce mois-ci') : (isAr ? 'سابقة' : isEn ? 'Earlier' : 'Antérieures'),
          onRemove: () => setScfPeriodFilter('all'),
        });
      }
      if (scfAmountTierFilter !== 'all') {
        chips.push({
          key: 'scfAmount',
          label: scfAmountTierFilter === 'high' ? '≥ 100 000' : '< 100 000',
          onRemove: () => setScfAmountTierFilter('all'),
        });
      }
    }
    if (activeLegalRole === 'secretaire_caisse') {
      if (receiptStampFilter !== 'all') {
        chips.push({
          key: 'stamp',
          label: receiptStampFilter === 'with_stamp' ? 'Timbre Art. 317' : (isAr ? 'معفى' : isEn ? 'Stamp Exempt' : 'Exonéré Timbre'),
          onRemove: () => setReceiptStampFilter('all'),
        });
      }
      if (receiptCashierFilter !== 'All') {
        chips.push({
          key: 'cashier',
          label: receiptCashierFilter,
          onRemove: () => setReceiptCashierFilter('All'),
        });
      }
    }
    if (
      activeLegalRole !== 'notaire_titulaire' &&
      activeLegalRole !== 'expert_comptable' &&
      activeLegalRole !== 'secretaire_caisse'
    ) {
      if (carpaCategoryFilter !== 'All') {
        chips.push({
          key: 'carpaCat',
          label: carpaCategoryFilter,
          onRemove: () => setCarpaCategoryFilter('All'),
        });
      }
      if (carpaJurisdictionFilter !== 'All') {
        chips.push({
          key: 'carpaJurisdiction',
          label: carpaJurisdictionFilter,
          onRemove: () => setCarpaJurisdictionFilter('All'),
        });
      }
    }
    if (branchFilter !== 'All') {
      const lbl = branchOptions.find((o) => o.value === branchFilter)?.label || branchFilter;
      chips.push({
        key: 'branch',
        label: lbl,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [
    activeLegalRole,
    escrowCadastreFilter,
    scfPeriodFilter,
    scfAmountTierFilter,
    receiptStampFilter,
    receiptCashierFilter,
    carpaCategoryFilter,
    carpaJurisdictionFilter,
    branchFilter,
    branchOptions,
    isAr,
    isEn,
  ]);

  const activeAdvancedCount = activeChips.length;
  const hasAnyFilters =
    Boolean(searchQuery.trim()) ||
    activeAdvancedCount > 0 ||
    (activeLegalRole === 'notaire_titulaire' && escrowLockFilter !== 'All') ||
    (activeLegalRole === 'expert_comptable' && scfJournalFilter !== 'ALL') ||
    (activeLegalRole === 'secretaire_caisse' && receiptMethodFilter !== 'All') ||
    (activeLegalRole !== 'notaire_titulaire' &&
      activeLegalRole !== 'expert_comptable' &&
      activeLegalRole !== 'secretaire_caisse' &&
      carpaFilter !== 'All');

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: escrowAccounts.length > 0 || matters.length > 0,
  });

  if (
    showSkeleton &&
    ((escrowAccounts.length === 0 && matters.length === 0) || networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '100px', minWidth: '80px' },
        ]}
        viewMode="list"
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  // =========================================================
  // PERSONA 1: NOTAIRE TITULAIRE (ESCROW DOUBLE-LOCK)
  // =========================================================
  if (activeLegalRole === 'notaire_titulaire') {
    const totalEscrowDeposited = escrowAccounts.reduce((acc, a) => acc + a.totalDepositedDzd, 0);
    const totalEscrowBalance = escrowAccounts.reduce((acc, a) => acc + a.currentBalanceDzd, 0);
    const lockedEscrowsCount = escrowAccounts.filter((a) => a.isLocked).length;

    const filteredEscrows = escrowAccounts
      .filter((a) => {
        if (escrowLockFilter === 'Locked' && !a.isLocked) return false;
        if (escrowLockFilter === 'Released' && a.isLocked) return false;
        const hasCadastre = Boolean(a.cadastralClearanceProof?.volume);
        if (escrowCadastreFilter === 'verified' && !hasCadastre) return false;
        if (escrowCadastreFilter === 'pending' && hasCadastre) return false;
        if (branchFilter !== 'All') {
          const b = resolveRecordBranch(a, branchesById, currentBranch, language);
          if ((b.id || b.name) !== branchFilter) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (
            !a.matterReference.toLowerCase().includes(q) &&
            !a.clientName.toLowerCase().includes(q) &&
            !a.beneficiaryName.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const aPinned = pinnedIds.has(a.id);
        const bPinned = pinnedIds.has(b.id);
        if (aPinned && !bPinned) return -1;
        if (!aPinned && bPinned) return 1;
        let cmp = 0;
        if (sortBy === 'branch') {
          cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
            resolveRecordBranch(b, branchesById, currentBranch, language).name
          );
        } else if (sortBy === 'balance') {
          cmp = a.currentBalanceDzd - b.currentBalanceDzd;
        } else {
          cmp = a.matterReference.localeCompare(b.matterReference);
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });

    const escrowColumns: ColumnDefinition<EscrowAccount>[] = [
      {
        key: 'matterReference',
        header: isAr ? 'رقم الملف' : 'Réf Dossier',
        width: '1.5*',
        sortable: true,
        renderCell: (a) => (
          <div className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{a.matterReference}</div>
        ),
      },
      {
        key: 'parties',
        header: isAr ? 'المشتري ➔ البائع المستفيد' : 'Acquéreur ➔ Vendeur',
        width: '2.6*',
        renderCell: (a) => (
          <div className="t-cap min-w-0">
            <span className="font-semibold text-[var(--ink)] block truncate">
              {a.clientName}
            </span>
            <span className="t-cap text-[var(--muted)] truncate block">
              ➔ {a.beneficiaryName}
            </span>
          </div>
        ),
      },
      {
        key: 'balance',
        header: isAr ? 'الرصيد المحجوز' : 'Solde Séquestre',
        width: '1.7*',
        sortable: true,
        renderCell: (a) => (
          <div className="tabular-nums t-small font-semibold text-[var(--brand-text)]">
            {formatMoney(a.currentBalanceDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع / المكتب' : isEn ? 'Branch' : 'Branche',
        width: '1.6*',
        sortable: true,
        renderCell: (a) => (
          <span className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span className="truncate">
              {resolveRecordBranch(a, branchesById, currentBranch, language).name}
            </span>
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'حالة القفل' : 'Verrou & Cadastre',
        width: '1.6*',
        renderCell: (a) => (
          <span
            className={`t-small font-semibold px-2 py-1 rounded-full inline-flex items-center gap-1 ${
              a.isLocked
                ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
            }`}
          >
            {a.isLocked ? <Lock size={20} strokeWidth={1.8} aria-hidden="true" /> : <Unlock size={20} strokeWidth={1.8} aria-hidden="true" />}
            {a.isLocked ? (isAr ? 'مقفل' : 'Verrouillé') : isAr ? 'محرر' : 'Libéré'}
          </span>
        ),
      },
    ];

    const escrowFilters: KineticFilterSection[] = [
      {
        id: 'cadastre',
        label: isAr ? 'الإشهار العقاري' : isEn ? 'Land Registry Proof' : 'Publicité Foncière',
        value: escrowCadastreFilter,
        onChange: (v) => setEscrowCadastreFilter(v as typeof escrowCadastreFilter),
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'verified', label: isAr ? 'موثق' : isEn ? 'Verified' : 'Enregistré' },
          { value: 'pending', label: isAr ? 'قيد الانتظار' : isEn ? 'Pending' : 'En attente' },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ];

    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        {!embedded ? (
          <ScreenHeaderBar
            icon={<Lock size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={isAr ? 'الودائع' : isEn ? 'Escrow' : 'Séquestre'}
            secondaryActions={
              <AtriumButton
                variant="outline"
                onClick={() => {
                  setCustomPrintSheet({
                    title: isAr ? 'كشف حسابات الودائع العقارية' : 'Registre des Comptes Séquestres Notariaux',
                    subtitle: `${escrowAccounts.length} ${isAr ? 'حسابات' : 'mandats'}`,
                    pages: [
                      {
                        id: 'notary-escrow-register',
                        title: isAr ? 'سجل حسابات الحراسة العقارية' : 'REGISTRE DES SÉQUESTRES NOTARIAUX',
                        subtitle: new Date().toISOString().split('T')[0],
                        qrValue: buildVerificationUrl(`ATRIUM:ESCROW:REG:${new Date().toISOString().slice(0, 10)}`),
                        verifyUrl: buildVerificationUrl(`ATRIUM:ESCROW:REG:${new Date().toISOString().slice(0, 10)}`),
                        barcodeValue: `ESC-REG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
                        barcodeFormat: 'code128',
                        sections: [
                          {
                            heading: isAr ? 'أرصدة المودعين' : 'Mandats en Cours',
                            rows: filteredEscrows.map((a) => ({
                              label: `${a.matterReference} · ${a.clientName} ➔ ${a.beneficiaryName}`,
                              value: `${formatMoney(a.currentBalanceDzd, businessCurrency)} (${a.isLocked ? 'Verrouillé' : 'Libéré'})`,
                            })),
                          },
                        ],
                        signatureLeft: 'Maître Notaire Titulaire',
                        signatureRight: 'Contrôle Chambre des Notaires',
                      },
                    ],
                  });
                  emitGuideAction('legal_add_escrow');
                }}
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                data-guide-action="legal-fee"
                className="whitespace-nowrap shrink-0"
              >
                {isAr ? 'طباعة السجل' : 'Imprimer Registre'}
              </AtriumButton>
            }
          />
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AtriumButton
              variant="outline"
              size="sm"
              onClick={() => {
                setCustomPrintSheet({
                  title: isAr ? 'كشف حسابات الودائع العقارية' : 'Registre des Comptes Séquestres Notariaux',
                  subtitle: `${escrowAccounts.length} ${isAr ? 'حسابات' : 'mandats'}`,
                  pages: [
                    {
                      id: 'notary-escrow-register',
                      title: isAr ? 'سجل حسابات الحراسة العقارية' : 'REGISTRE DES SÉQUESTRES NOTARIAUX',
                      subtitle: new Date().toISOString().split('T')[0],
                      qrValue: buildVerificationUrl(`ATRIUM:ESCROW:REG:${new Date().toISOString().slice(0, 10)}`),
                      verifyUrl: buildVerificationUrl(`ATRIUM:ESCROW:REG:${new Date().toISOString().slice(0, 10)}`),
                      barcodeValue: `ESC-REG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
                      barcodeFormat: 'code128',
                      sections: [
                        {
                          heading: isAr ? 'أرصدة المودعين' : 'Mandats en Cours',
                          rows: filteredEscrows.map((a) => ({
                            label: `${a.matterReference} · ${a.clientName} ➔ ${a.beneficiaryName}`,
                            value: `${formatMoney(a.currentBalanceDzd, businessCurrency)} (${a.isLocked ? 'Verrouillé' : 'Libéré'})`,
                          })),
                        },
                      ],
                      signatureLeft: 'Maître Notaire Titulaire',
                      signatureRight: 'Contrôle Chambre des Notaires',
                    },
                  ],
                });
                emitGuideAction('legal_add_escrow');
              }}
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
              data-guide-action="legal-fee"
            >
              {isAr ? 'طباعة السجل' : 'Imprimer Registre'}
            </AtriumButton>
          </div>
        )}

        <ScreenKpiBanner
          heading={
            isAr
              ? 'مؤشرات حسابات الودائع والحراسة العقارية'
              : 'Fonds Mandants & Prix de Vente Séquestrés'
          }
          language={language}
          primaryCard={{
            label: isAr ? 'إجمالي الودائع المودعة' : 'Total Fonds Consignés',
            badgeText: isAr ? 'محرر ومفرج' : 'Libérés',
            count: totalEscrowDeposited,
            formatValue: (v) => formatMoney(v, businessCurrency),
            isActive: escrowLockFilter === 'Released',
            onToggle: () =>
              setEscrowLockFilter((p) => (p === 'Released' ? 'All' : 'Released')),
            tone: 'emerald',
          }}
          secondaryCard={{
            label: isAr ? 'بانتظار الإشهار العقاري' : 'En Attente Publicité Foncière',
            badgeText: isAr ? 'حساب مقفل' : 'verrouillés',
            count: lockedEscrowsCount,
            isActive: escrowLockFilter === 'Locked',
            onToggle: () =>
              setEscrowLockFilter((p) => (p === 'Locked' ? 'All' : 'Locked')),
            tone: 'terracotta',
          }}
          darkCard={{
            label: isAr ? 'الرصيد المحمي تحت الحراسة' : 'Solde Séquestre Actuel',
            badgeCount: escrowAccounts.length,
            badgePrefix: '',
            badgeSuffix: isAr ? 'حساب' : 'mandats',
            valueCount: totalEscrowBalance,
            valuePrefix: '',
            formatValue: (v) => formatMoney(v, businessCurrency),
            caption: isAr ? 'حساب مصرفي مخصص مستقل' : 'Sous-compte Trésor séparé',
          }}
        />

        {isCarpaEnabled && (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={
              isAr ? 'سجل حسابات الحراسة العقارية' : 'Registre des Comptes Séquestres Immobiliers'
            }
            liveRegionText={`${filteredEscrows.length}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr
                ? 'بحث برقم الملف، المشتري أو البائع...'
                : 'Rechercher dossier, acheteur, vendeur...'
            }
            statusOptions={[
              { value: 'All', label: isAr ? 'الكل' : 'Tous' },
              { value: 'Locked', label: isAr ? 'مقفل' : 'Verrouillés' },
              { value: 'Released', label: isAr ? 'محرر' : 'Libérés' },
            ]}
            statusValue={escrowLockFilter}
            onStatusChange={setEscrowLockFilter}
            hasActiveAdvancedFilters={activeAdvancedCount > 0}
            activeFiltersCount={activeAdvancedCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={() => {
              downloadCsvSafe(
                'atrium-notary-escrow.csv',
                ['Réf Dossier', 'Acquéreur', 'Vendeur', `Solde (${businessCurrency})`, 'Statut', 'Branche'],
                filteredEscrows.map((a) => [
                  a.matterReference,
                  a.clientName,
                  a.beneficiaryName,
                  a.currentBalanceDzd,
                  a.isLocked ? 'Verrouillé' : 'Libéré',
                  resolveRecordBranch(a, branchesById, currentBranch, language).name,
                ])
              );
              showToast(isAr ? 'تم تصدير السجل' : 'Export CSV généré', 'success');
            }}
            activeChips={activeChips}
            onResetAllFilters={resetAllFilters}
          />

          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
          <UniversalDataCollection<EscrowAccount>
            hideToolbar
            items={filteredEscrows}
            keyExtractor={(a) => a.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={escrowColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            openItemId={activeEscrow?.id ?? null}
            onItemClick={(a, el) => {
              setSelectedEscrow(a);
              setDrawerOpenerEl(el || null);
            }}
            onViewDetails={(a, el) => {
              setSelectedEscrow(a);
              setDrawerOpenerEl(el || null);
            }}
            getRowMeta={getEscrowRowMeta}
            getFanActions={getEscrowFanActions}
            getDetailActions={getEscrowDetailActions}
            isPinned={(a) => pinnedIds.has(a.id)}
            onTogglePin={(a) => handleTogglePin(a.id)}
            customActions={(a) => [
              {
                id: 'double_lock',
                label: isAr ? 'فك القفل المزدوج' : 'Double-Verrou',
                icon: <Unlock size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setSelectedEscrow(a);
                  setEscrowTab('double_lock');
                },
              },
              {
                id: 'virement',
                label: isAr ? 'أمر تحويل بنكي' : 'Ordre Virement',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setSelectedEscrow(a);
                  setEscrowTab('virement');
                },
              },
            ]}
            emptyTitle={isAr ? 'لا توجد حسابات حراسة' : 'Aucun compte séquestre'}
            emptyDescription={
              isAr ? 'أعد ضبط المرشحات لعرض جميع الحسابات.' : 'Réinitialisez les filtres actifs.'
            }
            hasActiveFilters={hasAnyFilters}
            onResetFilters={resetAllFilters}
          />
          </TabTransitionPanel>
        </ScreenPod>
        )}

        <KineticFilterModal
          isOpen={isFilterModalOpen}
          onClose={() => setIsFilterModalOpen(false)}
          triggerRef={filterButtonRef}
          language={language}
          displayCount={filteredEscrows.length}
          entityPluralLabel={isAr ? 'حساب' : 'séquestres'}
          hasActiveFilters={activeAdvancedCount > 0}
          onResetFilters={resetModalFilters}
          sections={escrowFilters}
        />

        <KineticSlideOverInspector<EscrowAccount>
          isOpen={Boolean(activeEscrow)}
          item={activeEscrow}
          allItems={filteredEscrows}
          keyExtractor={(a) => a.id}
          openerElement={drawerOpenerEl}
          language={language}
          title={activeEscrow?.matterReference || ''}
          subtitle={`${activeEscrow?.clientName || ''} ➔ ${activeEscrow?.beneficiaryName || ''}`}
          categoryLabel={isAr ? 'حراسة عقارية' : 'Séquestre Notarial'}
          avatarText="SQ"
          branchName={
            activeEscrow
              ? resolveRecordBranch(activeEscrow, branchesById, currentBranch, language).name
              : ''
          }
          statusLabel={activeEscrow?.isLocked ? 'Verrouillé' : 'Libéré'}
          statusClassName={
            activeEscrow?.isLocked
              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
              : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
          }
          tabs={[
            { id: 'double_lock', label: isAr ? 'القفل المزدوج' : 'Double-Verrou' },
            { id: 'transactions', label: isAr ? 'المعاملات' : 'Historique' },
            { id: 'virement', label: isAr ? 'أمر التحويل' : 'Ordre Virement' },
          ]}
          activeTab={escrowTab}
          onTabChange={setEscrowTab}
          onSelectItem={(a) => setSelectedEscrow(a)}
          onClose={() => setSelectedEscrow(null)}
          renderBody={(esc, tab) => {
            if (tab === 'transactions') {
              return (
                <InspectorSection index={0} title={isAr ? 'الحركات المصرفية والخزينة' : 'Mouvements Bancaires & Trésor'}>
                  {esc.transactions.length > 0 ? (
                    <InspectorCard>
                      {esc.transactions.map((tx, idx) => (
                        <InspectorListItem
                          key={tx.id}
                          title={tx.notes}
                          subtitle={`${tx.date} · ${tx.paymentMode} · ${tx.bankReference || ''}`}
                          metaRight={`${tx.type === 'deposit_received' ? '+' : '-'}${formatMoney(
                            tx.amountDzd,
                            businessCurrency
                          )}`}
                          badge={{
                            label: tx.type === 'deposit_received' ? 'Crédit' : 'Virement',
                            tone: tx.type === 'deposit_received' ? 'ok' : 'accent',
                          }}
                          isLast={idx === esc.transactions.length - 1}
                        />
                      ))}
                    </InspectorCard>
                  ) : (
                    <InspectorCard>
                      <InspectorKeyValue label="Historique" value="Aucun mouvement" mono={false} isLast />
                    </InspectorCard>
                  )}
                </InspectorSection>
              );
            }

            if (tab === 'virement') {
              return (
                <>
                  <InspectorSection index={0} title="Ordre de Virement Séquestre">
                    <InspectorCard>
                      <InspectorKeyValue label="Donneur d'ordre" value="Maître Notaire Titulaire" mono={false} />
                      <InspectorKeyValue label="Compte débité" value="Trésor BNA 0010 0987 6543" />
                      <InspectorKeyValue label="Bénéficiaire" value={esc.beneficiaryName} mono={false} />
                      <InspectorKeyValue
                        label="Montant"
                        value={formatMoney(esc.currentBalanceDzd, businessCurrency)}
                        tone="accent"
                      />
                      <InspectorKeyValue label="Motif" value={`Dossier ${esc.matterReference}`} mono={false} isLast />
                    </InspectorCard>
                  </InspectorSection>
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={isAr ? 'طباعة أمر التحويل' : 'Imprimer le Virement'}
                      icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() =>
                        setCustomPrintSheet({
                          title: isAr ? 'أمر التحويل البنكي من حساب الودائع' : 'Ordre de Virement Séquestre',
                          subtitle: `${esc.matterReference} · ${esc.beneficiaryName}`,
                          pages: [
                            {
                              id: `virement-${esc.id}`,
                              title: `ORDRE DE VIREMENT SÉQUESTRE — ${esc.matterReference}`,
                              subtitle: `Bénéficiaire : ${esc.beneficiaryName}`,
                              badgeText: esc.isLocked ? 'Verrouillé' : 'Libéré',
                              qrValue: buildVerificationUrl(`ATRIUM:ESCROW:${esc.matterReference}`),
                              verifyUrl: buildVerificationUrl(`ATRIUM:ESCROW:${esc.matterReference}`),
                              barcodeValue: esc.matterReference,
                              barcodeFormat: 'code128',
                              sections: [
                                {
                                  heading: 'Détails du Virement Trésor',
                                  rows: [
                                    { label: "Donneur d'ordre", value: 'Maître Notaire Titulaire' },
                                    { label: 'Compte débité', value: 'Trésor BNA 0010 0987 6543' },
                                    { label: 'Bénéficiaire', value: esc.beneficiaryName },
                                    { label: 'Montant', value: formatMoney(esc.currentBalanceDzd, businessCurrency) },
                                    { label: 'Motif', value: `Dossier ${esc.matterReference}` },
                                  ],
                                },
                              ],
                              signatureLeft: 'Maître Notaire Titulaire',
                              signatureRight: 'Visa Banque / Trésor',
                            },
                          ],
                        })
                      }
                    />
                  </InspectorSection>
                </>
              );
            }

            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(esc.currentBalanceDzd, businessCurrency)}
                    tone={esc.isLocked ? 'accent' : 'ok'}
                    caption={`Bénéficiaire : ${esc.beneficiaryName}`}
                  />
                </InspectorSection>

                <InspectorSection
                  index={1}
                  title={isAr ? 'الشرط الأول: الإشهار العقاري' : 'Verrou 1 : Publicité Foncière'}
                  action={
                    esc.cadastralClearanceProof?.volume ? (
                      <span className="t-small font-semibold text-[var(--ok-fg)] dark:text-[#5BE3A3] flex items-center gap-1">
                        <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
                        {isAr ? 'تم التحقق' : 'Conforme'}
                      </span>
                    ) : undefined
                  }
                >
                  {esc.cadastralClearanceProof?.volume ? (
                    <InspectorCard>
                      <InspectorKeyValue
                        label="Volume / Numéro"
                        value={`${esc.cadastralClearanceProof.volume} · N° ${esc.cadastralClearanceProof.number}`}
                        tone="ok"
                      />
                      <InspectorKeyValue
                        label="Enregistrement"
                        value={esc.cadastralClearanceProof.recordedAt}
                        isLast
                      />
                    </InspectorCard>
                  ) : (
                    <div
                      data-sq="card"
                      data-sq-border="none"
                      className="p-4 bg-[var(--panel)] space-y-2"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <LabelInput
                          label={isAr ? 'رقم المجلد *' : 'Volume *'}
                          placeholder="Vol. 418"
                          value={cadastralVolume}
                          onChange={setCadastralVolume}
                        />
                        <LabelInput
                          label={isAr ? 'رقم الشهر *' : 'Numéro *'}
                          placeholder="N° 22"
                          value={cadastralNumber}
                          onChange={setCadastralNumber}
                        />
                      </div>
                      {!isReadOnlyAuditor && (
                      <InspectorWideButton
                        label={isAr ? 'تأكيد الإشهار العقاري' : 'Valider la Publicité'}
                        icon={<Building2 size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={handleVerifyCadastre}
                      />
                      )}
                    </div>
                  )}
                </InspectorSection>

                {!isReadOnlyAuditor && (
                <InspectorSection index={2} title={isAr ? 'الشرط الثاني: رمز الأمان PIN' : 'Verrou 2 : Code PIN Notaire'}>
                  <div
                    data-sq="card"
                    data-sq-border="none"
                    className="p-4 bg-[var(--panel)] space-y-2"
                  >
                    {!esc.releasePinHash && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        {isAr
                          ? 'يرجى تعيين رمز PIN للموثق من لوحة CARPA والأعياد أدناه قبل الإفراج.'
                          : 'Aucun PIN configuré — définissez le PIN titulaire dans le panneau CARPA & Jours Fériés ci-dessous avant le déblocage.'}
                      </p>
                    )}
                    <LabelInput
                      label={isAr ? 'رمز الأمان PIN للموثق *' : 'Code PIN Notaire *'}
                      type="password"
                      placeholder="••••"
                      value={notaryPin}
                      onChange={setNotaryPin}
                    />
                    <LabelInput
                      label={
                        isAr
                          ? `مبلغ الإفراج (${businessCurrency})`
                          : `Montant à Débloquer (${businessCurrency})`
                      }
                      type="number"
                      placeholder={esc.currentBalanceDzd.toString()}
                      value={releaseAmount || ''}
                      onChange={(v) => setReleaseAmount(Number(v))}
                    />
                    <InspectorWideButton
                      label={isAr ? 'فك القفل المزدوج وإصدار أمر التحويل' : 'Débloquer & Émettre Virement'}
                      icon={<Key size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="dark"
                      disabled={esc.currentBalanceDzd <= 0}
                      onClick={handleExecuteDoubleLockRelease}
                    />
                  </div>
                </InspectorSection>
                )}
              </>
            );
          }}
        />

        <LegalTradeSpecialtyPanel
          language={language}
          accountId={currentBranch?.accountId || account?.id || 'acc_legal'}
          businessId={currentBusiness?.id || currentBranch?.businessId || 'biz_legal'}
          branchId={currentBranch?.id || 'branch_legal_main'}
          staffId={currentUser?.id || ''}
          activeLegalRole={activeLegalRole}
          practiceMode={practiceMode}
          cpcaAlertDays={cpcaAlertDays}
          matters={matters}
          escrowAccounts={escrowAccounts}
          holidays={holidays}
          bailiffActs={bailiffActs}
          arbitrationTimelines={arbitrationTimelines}
          clientLedgers={clientLedgers}
          onAddClientLedger={addClientLedger}
          onUpdateClientLedger={updateClientLedger}
          onAddBailiffAct={addBailiffAct}
          onAddCPCADeadline={addCPCADeadline}
          onAddArbitrationTimeline={addArbitrationTimeline}
          onUpdateArbitrationTimeline={updateArbitrationTimeline}
          onUpdateEscrowAccount={updateEscrowAccount}
          onAddHoliday={addHoliday}
          onDeleteHoliday={deleteHoliday}
          onRecalculateDeadlines={recalculateDeadlinesByHolidays}
        />

        <PrintSheetModal
          isOpen={Boolean(customPrintSheet)}
          onClose={() => setCustomPrintSheet(null)}
          language={language}
          format="a4"
          docTypeKey="legal_escrow"
          title={customPrintSheet?.title || ''}
          subtitle={customPrintSheet?.subtitle}
          pages={customPrintSheet?.pages || []}
        />
      </div>
    );
  }

  // =========================================================
  // PERSONA 2: EXPERT COMPTABLE (SCF LEDGER)
  // =========================================================
  if (activeLegalRole === 'expert_comptable') {
    const totalDebitAll = scfEntries.reduce((acc, e) => acc + e.totalDebitDzd, 0);
    const totalCreditAll = scfEntries.reduce((acc, e) => acc + e.totalCreditDzd, 0);
    const isLedgerBalanced = Math.abs(totalDebitAll - totalCreditAll) === 0;

    const currentMonthPrefix = new Date().toISOString().slice(0, 7);
    const filteredEntries = scfEntries
      .filter((e) => {
        if (scfJournalFilter !== 'ALL' && e.journalCode !== scfJournalFilter) return false;
        if (scfPeriodFilter === 'this_month' && !e.date.startsWith(currentMonthPrefix)) return false;
        if (scfPeriodFilter === 'earlier' && e.date.startsWith(currentMonthPrefix)) return false;
        if (scfAmountTierFilter === 'high' && e.totalDebitDzd < 100000) return false;
        if (scfAmountTierFilter === 'standard' && e.totalDebitDzd >= 100000) return false;
        if (branchFilter !== 'All') {
          const b = resolveRecordBranch(e, branchesById, currentBranch, language);
          if ((b.id || b.name) !== branchFilter) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (
            !e.entryNumber.toLowerCase().includes(q) &&
            !e.libelle.toLowerCase().includes(q) &&
            !e.pieceJustificativeRef.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const aPinned = pinnedIds.has(a.id);
        const bPinned = pinnedIds.has(b.id);
        if (aPinned && !bPinned) return -1;
        if (!aPinned && bPinned) return 1;
        let cmp = 0;
        if (sortBy === 'branch') {
          cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
            resolveRecordBranch(b, branchesById, currentBranch, language).name
          );
        } else if (sortBy === 'debit') {
          cmp = a.totalDebitDzd - b.totalDebitDzd;
        } else if (sortBy === 'credit') {
          cmp = a.totalCreditDzd - b.totalCreditDzd;
        } else {
          cmp = a.entryNumber.localeCompare(b.entryNumber);
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });

    const scfColumns: ColumnDefinition<SCFJournalEntry>[] = [
      {
        key: 'entryNumber',
        header: isAr ? 'رقم القيد' : 'N° Écriture',
        width: '1.5*',
        sortable: true,
        renderCell: (e) => (
          <div className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{e.entryNumber}</div>
        ),
      },
      {
        key: 'journal',
        header: 'Jrn',
        width: '0.8*',
        renderCell: (e) => (
          <span className="tabular-nums t-small font-semibold px-2 py-1 rounded-[var(--r-check,6px)] bg-[var(--chip)] text-[var(--atr-ink-2)]">
            {e.journalCode}
          </span>
        ),
      },
      {
        key: 'libelle',
        header: isAr ? 'البيان والمرجع' : 'Libellé & Justificatif',
        width: '2.8*',
        renderCell: (e) => (
          <div className="min-w-0">
            <span className="font-semibold t-small text-[var(--ink)] block truncate">
              {e.libelle}
            </span>
            <span className="t-cap text-[var(--muted)] tabular-nums">
              Réf: {e.pieceJustificativeRef} · {e.date}
            </span>
          </div>
        ),
      },
      {
        key: 'debit',
        header: isAr ? 'المدين' : 'Débit',
        width: '1.5*',
        sortable: true,
        renderCell: (e) => (
          <span className="tabular-nums t-small font-semibold text-[var(--ink)]">
            {formatMoney(e.totalDebitDzd, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '1.5*',
        sortable: true,
        renderCell: (e) => (
          <span className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span className="truncate">
              {resolveRecordBranch(e, branchesById, currentBranch, language).name}
            </span>
          </span>
        ),
      },
    ];

    const scfFilters: KineticFilterSection[] = [
      {
        id: 'scfPeriod',
        label: isAr ? 'الفترة المحاسبية' : isEn ? 'Period' : 'Période Comptable',
        value: scfPeriodFilter,
        onChange: (v) => setScfPeriodFilter(v as typeof scfPeriodFilter),
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
          { value: 'this_month', label: isAr ? 'هذا الشهر' : isEn ? 'This Month' : 'Ce mois-ci' },
          { value: 'earlier', label: isAr ? 'سابقة' : isEn ? 'Earlier' : 'Antérieures' },
        ],
      },
      {
        id: 'scfAmountTier',
        label: isAr ? 'شريحة المبلغ' : isEn ? 'Amount Tier' : 'Seuil Écriture',
        value: scfAmountTierFilter,
        onChange: (v) => setScfAmountTierFilter(v as typeof scfAmountTierFilter),
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
          { value: 'high', label: '≥ 100 000' },
          { value: 'standard', label: '< 100 000' },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ];

    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        {!embedded ? (
          <ScreenHeaderBar
            icon={<Scale size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={isAr ? 'المحاسبة' : isEn ? 'Ledger' : 'Comptabilité'}
            primaryAction={
              isReadOnlyAuditor
                ? undefined
                : {
                    label: isAr ? 'قيد محاسبي جديد' : 'Nouvelle Écriture SCF',
                    onClick: () => setIsSCFModalOpen(true),
                    dataAction: 'legal-fee',
                  }
            }
          />
        ) : !isReadOnlyAuditor ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AtriumButton
              variant="primary"
              size="sm"
              onClick={() => setIsSCFModalOpen(true)}
            >
              {isAr ? 'قيد محاسبي جديد' : 'Nouvelle Écriture SCF'}
            </AtriumButton>
          </div>
        ) : null}

        {isPhase2_5Enabled() && (
          <BeadTabs
            value={legalScfViewMode}
            onValueChange={(val) => setLegalScfViewMode(val as 'shared_scf' | 'cabinet_journal')}
            onTransitionSettle={scfTabTransition.notifySettled}
            aria-label={isAr ? 'أقسام المحاسبة القانونية' : isEn ? 'Legal Accounting Mode' : 'Mode Comptable Cabinet'}
            options={[
              {
                value: 'shared_scf',
                'data-testid': 'legal-scf-shared-tab',
                label: isAr
                  ? 'المحاسبة الموحدة SCF (07-11)'
                  : isEn
                  ? 'Shared SCF Engine (Loi 07-11)'
                  : 'Moteur Partagé SCF (Balance, Grand Livre, G50)',
                count: pendingScfFailuresCount > 0 ? pendingScfFailuresCount : undefined,
              },
              {
                value: 'cabinet_journal',
                'data-testid': 'legal-scf-cabinet-tab',
                label: isAr
                  ? 'قيود ملفات المكتب'
                  : isEn
                  ? 'Quick Practice Entries'
                  : 'Journal Rapide Cabinet',
              },
            ]}
          />
        )}

        <TabTransitionPanel
          isSwitching={scfTabTransition.isSwitching}
          revealKey={scfTabTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                legalScfViewMode === 'shared_scf'
                  ? 'finance_ledger'
                  : viewMode === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
              }
            />
          }
        >
        {isPhase2_5Enabled() && displayScfViewMode === 'shared_scf' ? (
          <ScfAccountingWorkspace sourceVerticalFilter="legal_accounting" compactHeader />
        ) : (
          <div className="space-y-6">

        <ScreenKpiBanner
          heading={
            isAr
              ? 'المؤشرات المحاسبية وميزان المراجعة'
              : 'Balance des Écritures & Conformité SCF'
          }
          language={language}
          primaryCard={{
            label: isAr ? 'إجمالي حركات المدين (Débit)' : 'Total Mouvements Débit',
            badgeText: `${scfEntries.length} ${isAr ? 'قيد' : 'écritures'}`,
            count: totalDebitAll,
            formatValue: (v) => formatMoney(v, businessCurrency),
            isActive: scfJournalFilter === 'VE',
            onToggle: () => setScfJournalFilter((p) => (p === 'VE' ? 'ALL' : 'VE')),
            tone: 'emerald',
          }}
          secondaryCard={{
            label: isAr ? 'إجمالي حركات الدائن (Crédit)' : 'Total Mouvements Crédit',
            badgeText: isLedgerBalanced ? `Δ = ${formatMoney(0, businessCurrency)}` : 'Écart',
            count: totalCreditAll,
            formatValue: (v) => formatMoney(v, businessCurrency),
            isActive: scfJournalFilter === 'CA',
            onToggle: () => setScfJournalFilter((p) => (p === 'CA' ? 'ALL' : 'CA')),
            tone: 'terracotta',
          }}
          darkCard={{
            label: isAr ? 'توازن النظام المحاسبي' : 'Statut Grand Livre SCF 07-11',
            badgeCount: scfEntries.length,
            badgePrefix: '',
            badgeSuffix: isAr ? 'قيود' : 'validées',
            valueCount: isLedgerBalanced ? 100 : 0,
            valuePrefix: '',
            valueSuffix: '%',
            caption: isAr ? 'قيود مدققة ومطابقة' : 'Zéro écart de clôture',
          }}
        />

        <ScreenPod>
          <ScreenCollectionToolbar
            title={isAr ? 'سجل القيود المحاسبية' : 'Écritures Comptables SCF'}
            liveRegionText={`${filteredEntries.length}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr
                ? 'بحث برقم القيد، البيان، المرجع...'
                : 'Rechercher N° écriture, libellé, pièce...'
            }
            statusOptions={[
              { value: 'ALL', label: isAr ? 'الكل' : 'Tous' },
              { value: 'VE', label: 'VE' },
              { value: 'CA', label: 'CA' },
              { value: 'BQ', label: 'BQ' },
            ]}
            statusValue={scfJournalFilter}
            onStatusChange={setScfJournalFilter}
            hasActiveAdvancedFilters={activeAdvancedCount > 0}
            activeFiltersCount={activeAdvancedCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={() => {
              downloadCsvSafe(
                'atrium-scf-ledger.csv',
                ['N° Écriture', 'Journal', 'Date', 'Pièce', 'Libellé', `Débit (${businessCurrency})`, `Crédit (${businessCurrency})`, 'Branche'],
                filteredEntries.map((e) => [
                  e.entryNumber,
                  e.journalCode,
                  e.date,
                  e.pieceJustificativeRef,
                  e.libelle,
                  e.totalDebitDzd,
                  e.totalCreditDzd,
                  resolveRecordBranch(e, branchesById, currentBranch, language).name,
                ])
              );
              showToast(isAr ? 'تم تصدير دفتر القيود' : 'Export Grand Livre généré', 'success');
            }}
            activeChips={activeChips}
            onResetAllFilters={resetAllFilters}
          />

          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
          <UniversalDataCollection<SCFJournalEntry>
            hideToolbar
            items={filteredEntries}
            keyExtractor={(e) => e.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={scfColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            openItemId={activeScfEntry?.id ?? null}
            onItemClick={(e, el) => {
              setSelectedSCFEntry(e);
              setDrawerOpenerEl(el || null);
            }}
            onViewDetails={(e, el) => {
              setSelectedSCFEntry(e);
              setDrawerOpenerEl(el || null);
            }}
            getRowMeta={getScfRowMeta}
            getFanActions={getScfFanActions}
            getDetailActions={getScfDetailActions}
            isPinned={(e) => pinnedIds.has(e.id)}
            onTogglePin={(e) => handleTogglePin(e.id)}
            emptyTitle={isAr ? 'لا توجد قيود مطابقة' : 'Aucune écriture comptable'}
            emptyDescription={
              isAr ? 'سجل قيداً جديداً أو عدّل المرشحات.' : 'Saisissez une écriture ou réinitialisez les filtres.'
            }
            primaryActionLabel={isReadOnlyAuditor ? undefined : isAr ? 'قيد جديد' : 'Nouvelle Écriture SCF'}
            onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsSCFModalOpen(true)}
            hasActiveFilters={hasAnyFilters}
            onResetFilters={resetAllFilters}
          />
          </TabTransitionPanel>
        </ScreenPod>
          </div>
        )}
        </TabTransitionPanel>

        <KineticFilterModal
          isOpen={isFilterModalOpen}
          onClose={() => setIsFilterModalOpen(false)}
          triggerRef={filterButtonRef}
          language={language}
          displayCount={filteredEntries.length}
          entityPluralLabel={isAr ? 'قيد' : 'écritures'}
          hasActiveFilters={activeAdvancedCount > 0}
          onResetFilters={resetModalFilters}
          sections={scfFilters}
        />

        <KineticSlideOverInspector<SCFJournalEntry>
          isOpen={Boolean(activeScfEntry)}
          item={activeScfEntry}
          allItems={filteredEntries}
          keyExtractor={(e) => e.id}
          openerElement={drawerOpenerEl}
          language={language}
          title={activeScfEntry?.entryNumber || ''}
          subtitle={`Journal ${activeScfEntry?.journalCode || ''} · ${activeScfEntry?.date || ''}`}
          categoryLabel={`Journal ${activeScfEntry?.journalCode || 'SCF'}`}
          avatarText={(activeScfEntry?.journalCode || 'EC').slice(0, 2).toUpperCase()}
          branchName={
            activeScfEntry
              ? resolveRecordBranch(activeScfEntry, branchesById, currentBranch, language).name
              : ''
          }
          statusLabel="Équilibré"
          statusClassName="bg-[var(--ok-bg)] text-[var(--ok-fg)]"
          tabs={[
            { id: 'lignes', label: isAr ? 'تفصيل الأسطر' : 'Ventilation SCF' },
            { id: 'justif', label: isAr ? 'المرجع' : 'Justificatif' },
            { id: 'audit', label: isAr ? 'المطابقة' : 'Conformité' },
          ]}
          activeTab={scfTab}
          onTabChange={setScfTab}
          onSelectItem={(e) => setSelectedSCFEntry(e)}
          onClose={() => setSelectedSCFEntry(null)}
          renderBody={(entry, tab) => {
            if (tab === 'justif') {
              return (
                <InspectorSection index={0} title={isAr ? 'البيان والمرجع' : 'Objet & Pièce Justificative'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Libellé" value={entry.libelle} mono={false} />
                    <InspectorKeyValue
                      label="Pièce Justificative"
                      value={entry.pieceJustificativeRef}
                      copyText={entry.pieceJustificativeRef}
                      onCopied={() => showToast('Référence copiée', 'info')}
                    />
                    <InspectorKeyValue label="Date" value={entry.date} isLast />
                  </InspectorCard>
                </InspectorSection>
              );
            }
            if (tab === 'audit') {
              return (
                <InspectorSection index={0} title={isAr ? 'مراقبة التوازن SCF 07-11' : 'Contrôle Partie Double SCF 07-11'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Total Débit" value={formatMoney(entry.totalDebitDzd, businessCurrency)} />
                    <InspectorKeyValue label="Total Crédit" value={formatMoney(entry.totalCreditDzd, businessCurrency)} />
                    <InspectorKeyValue label="Écart" value={formatMoney(0, businessCurrency)} tone="ok" isLast />
                  </InspectorCard>
                </InspectorSection>
              );
            }
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(entry.totalDebitDzd, businessCurrency)}
                    tone="ok"
                    caption={`Total Débit = Total Crédit · Journal ${entry.journalCode}`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'أسطر القيد المحاسبي' : 'Ventilation des Lignes Comptables'}>
                  <InspectorCard>
                    {entry.lines.map((l, idx) => (
                      <InspectorListItem
                        key={l.id}
                        title={`${l.accountNumber} · ${l.accountLabel}`}
                        metaRight={
                          l.debitDzd > 0
                            ? `D: ${formatMoney(l.debitDzd, businessCurrency)}`
                            : `C: ${formatMoney(l.creditDzd, businessCurrency)}`
                        }
                        badge={{
                          label: l.debitDzd > 0 ? 'Débit' : 'Crédit',
                          tone: l.debitDzd > 0 ? 'accent' : 'neutral',
                        }}
                        isLast={idx === entry.lines.length - 1}
                      />
                    ))}
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }}
        />

        <KineticModalShell
          isOpen={isSCFModalOpen}
          onClose={() => setIsSCFModalOpen(false)}
          maxWidthClass="max-w-lg"
          zIndexClass="z-50"
          scrimClassName="bg-black/50"
          ariaLabel={isAr ? 'تسجيل قيد محاسبي مزدوج (SCF)' : "Saisie d'une Écriture Comptable SCF"}
        >
          {(() => {
            const scfBase = parseFloat(scfDebitAmount) || 0;
            const effectivePreviewTvaRate = taxContext.isZeroTva ? 0 : scfTvaRate;
            const scfTvaAmt = Math.round(scfBase * (effectivePreviewTvaRate / 100));
            return (
              <div
                dir={isAr ? 'rtl' : 'ltr'}
                data-sq="panel"
                data-sq-border="solid"
                className="bg-[var(--atr-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col [--sq-stroke:var(--sq-stroke-pop)]"
              >
                <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Scale size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <h2 className="t-card font-semibold text-[var(--ink)] truncate">
                      {isAr
                        ? 'تسجيل قيد محاسبي مزدوج (SCF)'
                        : "Saisie d'une Écriture Comptable SCF"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    data-no-liquid="true"
                    aria-label={isAr ? 'إغلاق' : 'Fermer'}
                    onClick={() => setIsSCFModalOpen(false)}
                    className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
                  >
                    <X size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
                <form
                  id="legal-scf-form"
                  onSubmit={handleSaveSCFEntry}
                  className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LabelSelect
                      label={isAr ? 'دفتر اليومية' : 'Code Journal'}
                      value={scfJournal}
                      onChange={(v) =>
                        setScfJournal(extractStr(v) as SCFJournalEntry['journalCode'])
                      }
                      options={[
                        { value: 'VE', label: 'VE - Ventes' },
                        { value: 'CA', label: 'CA - Caisse' },
                        { value: 'BQ', label: 'BQ - Banque' },
                        { value: 'OD', label: 'OD - Opérations Diverses' },
                      ]}
                    />
                    <LabelInput
                      label={isAr ? 'مرجع الوثيقة' : 'Réf Pièce Justificative'}
                      placeholder="FAC-2026-092"
                      value={scfRefPiece}
                      onChange={setScfRefPiece}
                    />
                  </div>
                  <LabelInput
                    label={isAr ? 'البيان المحاسبي *' : "Libellé de l'écriture *"}
                    placeholder="Ex: Facturation honoraires audit légal"
                    value={scfLibelle}
                    onChange={setScfLibelle}
                    required
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--atr-divider)]">
                    <LabelInput
                      label={isAr ? 'المبلغ الصافي الخاضع (HT) *' : 'Montant HT (Prestation) *'}
                      type="number"
                      placeholder="100000"
                      value={scfDebitAmount}
                      onChange={(v) => setScfDebitAmount(extractStr(v))}
                      required
                    />
                    <LabelSelect
                      label={isAr ? 'نسبة الرسم TVA' : 'Taux TVA'}
                      value={(taxContext.isZeroTva ? 0 : scfTvaRate).toString()}
                      onChange={(v) => setScfTvaRate(Number(extractStr(v)))}
                      options={
                        taxContext.isZeroTva
                          ? [{ value: '0', label: `0% (${taxContext.shortBadge})` }]
                          : [
                              { value: '19', label: '19% (Taux Normal)' },
                              { value: '9', label: '9% (Taux Réduit)' },
                              { value: '0', label: '0% (Exonéré)' },
                            ]
                      }
                    />
                  </div>
                  <div className="pt-3 border-t border-[var(--atr-divider)] space-y-1.5 tabular-nums t-cap">
                    <div className="flex justify-between text-[var(--muted)]">
                      <span>Compte 706000 (Crédit HT):</span>
                      <span className="font-semibold text-[var(--ink)]">{formatMoney(scfBase, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between text-[var(--muted)]">
                      <span>Compte 445700 (TVA {effectivePreviewTvaRate}%):</span>
                      <span className="font-semibold text-[var(--ink)]">
                        {formatMoney(scfTvaAmt, businessCurrency)}
                      </span>
                    </div>
                  </div>
                </form>
                <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] space-y-3">
                  <div className="flex items-baseline justify-between gap-3 tabular-nums">
                    <span className="t-small font-semibold text-[var(--muted)]">Compte 411000 (Débit TTC):</span>
                    <span className="t-card font-semibold text-[var(--brand-text)]">
                      {formatMoney(scfBase + scfTvaAmt, businessCurrency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <AtriumButton
                      variant="secondary"
                      type="button"
                      onClick={() => setIsSCFModalOpen(false)}
                    >
                      {isAr ? 'إلغاء' : 'Annuler'}
                    </AtriumButton>
                    <AtriumButton variant="primary" type="submit" form="legal-scf-form">
                      {isAr ? 'تسجيل القيد' : 'Enregistrer au Grand Livre'}
                    </AtriumButton>
                  </div>
                </div>
              </div>
            );
          })()}
        </KineticModalShell>

        <LegalTradeSpecialtyPanel
          language={language}
          accountId={currentBranch?.accountId || account?.id || 'acc_legal'}
          businessId={currentBusiness?.id || currentBranch?.businessId || 'biz_legal'}
          branchId={currentBranch?.id || 'branch_legal_main'}
          staffId={currentUser?.id || ''}
          activeLegalRole={activeLegalRole}
          matters={matters}
          escrowAccounts={escrowAccounts}
          holidays={holidays}
          bailiffActs={bailiffActs}
          arbitrationTimelines={arbitrationTimelines}
          clientLedgers={clientLedgers}
          onAddClientLedger={addClientLedger}
          onUpdateClientLedger={updateClientLedger}
          onAddBailiffAct={addBailiffAct}
          onAddCPCADeadline={addCPCADeadline}
          onAddArbitrationTimeline={addArbitrationTimeline}
          onUpdateArbitrationTimeline={updateArbitrationTimeline}
          onUpdateEscrowAccount={updateEscrowAccount}
          onAddHoliday={addHoliday}
          onDeleteHoliday={deleteHoliday}
          onRecalculateDeadlines={recalculateDeadlinesByHolidays}
        />
      </div>
    );
  }

  // =========================================================
  // PERSONA 3: SECRETAIRE CAISSE (QUITTANCES & ART 317 TIMBRE)
  // =========================================================
  if (activeLegalRole === 'secretaire_caisse') {
    const filteredReceipts = cashReceipts
      .filter((r) => {
        if (receiptMethodFilter === 'especes' && r.paymentMethod !== 'especes') return false;
        if (receiptMethodFilter === 'non_cash' && r.paymentMethod === 'especes') return false;
        if (receiptStampFilter === 'with_stamp' && (r.timbreFiscalDzd || 0) <= 0) return false;
        if (receiptStampFilter === 'exempt' && (r.timbreFiscalDzd || 0) > 0) return false;
        if (receiptCashierFilter !== 'All' && r.cashierName !== receiptCashierFilter) return false;
        if (branchFilter !== 'All') {
          const b = resolveRecordBranch(r, branchesById, currentBranch, language);
          if ((b.id || b.name) !== branchFilter) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (
            !r.receiptNumber.toLowerCase().includes(q) &&
            !r.clientName.toLowerCase().includes(q) &&
            !r.matterTitle.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const aPinned = pinnedIds.has(a.id);
        const bPinned = pinnedIds.has(b.id);
        if (aPinned && !bPinned) return -1;
        if (!aPinned && bPinned) return 1;
        let cmp = 0;
        if (sortBy === 'branch') {
          cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
            resolveRecordBranch(b, branchesById, currentBranch, language).name
          );
        } else if (sortBy === 'net') {
          cmp = a.netCollectedDzd - b.netCollectedDzd;
        } else {
          cmp = a.receiptNumber.localeCompare(b.receiptNumber);
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });

    const receiptColumns: ColumnDefinition<CashReceipt>[] = [
      {
        key: 'receiptNumber',
        header: isAr ? 'رقم الوصل' : 'N° Quittance',
        width: '1.5*',
        sortable: true,
        renderCell: (r) => (
          <div className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{r.receiptNumber}</div>
        ),
      },
      {
        key: 'client',
        header: isAr ? 'الموكل والملف' : 'Client & Prestation',
        width: '2.6*',
        renderCell: (r) => (
          <div className="min-w-0">
            <span className="font-semibold t-small text-[var(--ink)] block truncate">
              {r.clientName}
            </span>
            <span className="t-cap text-[var(--muted)] truncate block">
              {r.matterTitle}
            </span>
          </div>
        ),
      },
      {
        key: 'timbre',
        header: isAr ? 'طابع م 317' : 'Timbre Art. 317',
        width: '1.4*',
        renderCell: (r) => (
          <span className="tabular-nums t-small font-semibold text-amber-600 dark:text-amber-400">
            +{formatMoney(r.timbreFiscalDzd, businessCurrency)}
          </span>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '1.5*',
        sortable: true,
        renderCell: (r) => (
          <span className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span className="truncate">
              {resolveRecordBranch(r, branchesById, currentBranch, language).name}
            </span>
          </span>
        ),
      },
      {
        key: 'net',
        header: isAr ? 'الصافي المقبوض' : 'Net Encaissé',
        width: '1.6*',
        sortable: true,
        renderCell: (r) => (
          <span className="tabular-nums t-small font-semibold text-emerald-600 dark:text-emerald-400">
            {formatMoney(r.netCollectedDzd, businessCurrency)}
          </span>
        ),
      },
    ];

    const caisseFilters: KineticFilterSection[] = [
      {
        id: 'stamp317',
        label: isAr ? 'طابع المادة 317' : isEn ? 'Art. 317 Fiscal Stamp' : 'Timbre Fiscal Art. 317',
        value: receiptStampFilter,
        onChange: (v) => setReceiptStampFilter(v as typeof receiptStampFilter),
        resetValue: 'all',
        kind: 'segmented',
        options: [
          { value: 'all', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes' },
          { value: 'with_stamp', label: isAr ? 'بطابع' : isEn ? 'Stamped' : 'Avec timbre' },
          { value: 'exempt', label: isAr ? 'معفى' : isEn ? 'Exempt' : 'Exonérées' },
        ],
      },
      {
        id: 'cashier',
        label: isAr ? 'أمين الصندوق' : isEn ? 'Cashier' : 'Caissier / Opérateur',
        value: receiptCashierFilter,
        onChange: setReceiptCashierFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الجميع' : isEn ? 'All' : 'Tous', count: cashReceipts.length },
          ...Array.from(new Set(cashReceipts.map((r) => r.cashierName).filter(Boolean))).map((c) => ({
            value: c,
            label: c,
            count: cashReceipts.filter((r) => r.cashierName === c).length,
          })),
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ];

    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        {!embedded ? (
          <ScreenHeaderBar
            icon={<CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={isAr ? 'الصندوق' : isEn ? 'Closing' : 'Caisse'}
            secondaryActions={
              !isReadOnlyAuditor ? (
                <AtriumButton
                  variant="outline"
                  onClick={() => setIsClosureModalOpen(true)}
                  icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
                >
                  {isAr ? 'محضر إغلاق الصندوق' : 'Arrêté de Caisse (PV)'}
                </AtriumButton>
              ) : undefined
            }
            primaryAction={
              isReadOnlyAuditor
                ? undefined
                : {
                    label: isAr ? 'قبض نقدي جديد' : 'Encaisser Espèces',
                    onClick: () => setIsNewReceiptModalOpen(true),
                    dataAction: 'legal-fee',
                  }
            }
          />
        ) : !isReadOnlyAuditor ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AtriumButton
              variant="outline"
              size="sm"
              onClick={() => setIsClosureModalOpen(true)}
              icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'محضر إغلاق الصندوق' : 'Arrêté de Caisse (PV)'}
            </AtriumButton>
            <AtriumButton
              variant="primary"
              size="sm"
              onClick={() => setIsNewReceiptModalOpen(true)}
            >
              {isAr ? 'قبض نقدي جديد' : 'Encaisser Espèces'}
            </AtriumButton>
          </div>
        ) : null}

        <ScreenKpiBanner
          heading={
            isAr ? 'حالة الصندوق والسيولة النقدية' : 'Situation de Caisse & Droits de Timbre'
          }
          language={language}
          primaryCard={{
            label: isAr ? 'الرصيد النظري للصندوق' : 'Solde Théorique en Caisse',
            badgeText: `${cashReceipts.length} ${isAr ? 'وصولات' : 'quittances'}`,
            count: dailyClosure.theoreticalCashDzd || 0,
            formatValue: (v) => formatMoney(v, businessCurrency),
            tone: 'emerald',
          }}
          secondaryCard={{
            label: isAr ? 'طابع المادة 317 المحصل' : 'Timbre Fiscal Art. 317 Collecté',
            badgeText: isAr ? 'مصلحة الضرائب' : 'Recette Impôts',
            count: dailyClosure.totalTimbreAccruedDzd || 0,
            formatValue: (v) => formatMoney(v, businessCurrency),
            tone: 'terracotta',
          }}
          darkCard={{
            label: isAr ? 'مطابقة الجرد الفعلي' : 'Arrêté Physique',
            badgeCount: cashReceipts.length,
            badgePrefix: '',
            badgeSuffix:
              dailyClosure.status === 'balanced'
                ? isAr
                  ? 'مطابق'
                  : 'Conforme'
                : 'Écart',
            valueCount: dailyClosure.actualPhysicalCashCountedDzd || 0,
            valuePrefix: '',
            formatValue: (v) => formatMoney(v, businessCurrency),
            caption: isAr ? 'مطابق تماماً بدون أي فارق' : `Écart = ${formatMoney(0, businessCurrency)} (Validé)`,
          }}
        />

        <ScreenPod>
          <ScreenCollectionToolbar
            title={
              isAr ? 'سجل وصولات القبض النقدية' : 'Quittances de Caisse & Timbre Fiscal'
            }
            liveRegionText={`${filteredReceipts.length}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr
                ? 'بحث برقم الوصل، الموكل أو الملف...'
                : 'Rechercher N° quittance, client, affaire...'
            }
            statusOptions={[
              { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: cashReceipts.length },
              { value: 'especes', label: isAr ? 'نقداً' : isEn ? 'Cash' : 'Espèces', count: cashReceipts.filter((r) => r.paymentMethod === 'especes').length },
              { value: 'non_cash', label: isAr ? 'تحويل / شيك' : isEn ? 'Bank / Check' : 'Virement / Chèque' },
            ]}
            statusValue={receiptMethodFilter}
            onStatusChange={setReceiptMethodFilter}
            hasActiveAdvancedFilters={activeAdvancedCount > 0}
            activeFiltersCount={activeAdvancedCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewTransitionSettle={viewTransition.notifySettled}
            onExport={() => {
              downloadCsvSafe(
                'atrium-cash-receipts.csv',
                ['N° Quittance', 'Client', 'Prestation', `HT (${businessCurrency})`, `TVA (${businessCurrency})`, 'Timbre Art.317', 'Net Encaissé', 'Branche'],
                filteredReceipts.map((r) => [
                  r.receiptNumber,
                  r.clientName,
                  r.matterTitle,
                  r.totalHtDzd,
                  r.tvaDzd,
                  r.timbreFiscalDzd,
                  r.netCollectedDzd,
                  resolveRecordBranch(r, branchesById, currentBranch, language).name,
                ])
              );
              showToast(isAr ? 'تم تصدير الوصولات' : 'Export CSV généré', 'success');
            }}
            activeChips={activeChips}
            onResetAllFilters={resetAllFilters}
          />

          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
          <UniversalDataCollection<CashReceipt>
            hideToolbar
            items={filteredReceipts}
            keyExtractor={(r) => r.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={receiptColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            openItemId={activeReceipt?.id ?? null}
            onItemClick={(r, el) => {
              setSelectedReceipt(r);
              setDrawerOpenerEl(el || null);
            }}
            onViewDetails={(r, el) => {
              setSelectedReceipt(r);
              setDrawerOpenerEl(el || null);
            }}
            getRowMeta={getReceiptRowMeta}
            getFanActions={getReceiptFanActions}
            getDetailActions={getReceiptDetailActions}
            isPinned={(r) => pinnedIds.has(r.id)}
            onTogglePin={(r) => handleTogglePin(r.id)}
            emptyTitle={isAr ? 'لا توجد وصولات نقدية' : 'Aucune quittance enregistrée'}
            emptyDescription={
              isAr ? 'قم بتسجيل قبض نقدي جديد.' : 'Enregistrez un nouvel encaissement.'
            }
            primaryActionLabel={isReadOnlyAuditor ? undefined : isAr ? 'قبض نقدي' : 'Encaisser Espèces'}
            onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsNewReceiptModalOpen(true)}
            hasActiveFilters={hasAnyFilters}
            onResetFilters={resetAllFilters}
          />
          </TabTransitionPanel>
        </ScreenPod>

        <KineticFilterModal
          isOpen={isFilterModalOpen}
          onClose={() => setIsFilterModalOpen(false)}
          triggerRef={filterButtonRef}
          language={language}
          displayCount={filteredReceipts.length}
          entityPluralLabel={isAr ? 'وصل' : 'quittances'}
          hasActiveFilters={activeAdvancedCount > 0}
          onResetFilters={resetModalFilters}
          sections={caisseFilters}
        />

        <KineticSlideOverInspector<CashReceipt>
          isOpen={Boolean(activeReceipt)}
          item={activeReceipt}
          allItems={filteredReceipts}
          keyExtractor={(r) => r.id}
          openerElement={drawerOpenerEl}
          language={language}
          title={activeReceipt?.receiptNumber || ''}
          subtitle={activeReceipt?.clientName}
          categoryLabel="Quittance Art. 317"
          avatarText="RC"
          branchName={
            activeReceipt
              ? resolveRecordBranch(activeReceipt, branchesById, currentBranch, language).name
              : ''
          }
          statusLabel="Encaissé"
          statusClassName="bg-[var(--ok-bg)] text-[var(--ok-fg)]"
          tabs={[
            { id: 'quittance', label: isAr ? 'الوصل الرسمي' : 'Quittance' },
            { id: 'timbre', label: isAr ? 'طابع م 317' : 'Timbre Art. 317' },
            { id: 'actions', label: isAr ? 'الطباعة والصندوق' : 'Caisse & Print' },
          ]}
          activeTab={receiptTab}
          onTabChange={setReceiptTab}
          onSelectItem={(r) => setSelectedReceipt(r)}
          onClose={() => setSelectedReceipt(null)}
          renderBody={(rc, tab) => {
            if (tab === 'timbre') {
              const rcTvaRate = rc.totalHtDzd > 0 ? Math.round((rc.tvaDzd / rc.totalHtDzd) * 100) : taxContext.defaultTvaRate;
              return (
                <InspectorSection index={0} title={isAr ? 'تفصيل طابع المادة 317' : 'Calcul Timbre Progressif (Art. 317)'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Montant HT" value={formatMoney(rc.totalHtDzd, businessCurrency)} />
                    <InspectorKeyValue label={`TVA ${rcTvaRate}%`} value={formatMoney(rc.tvaDzd, businessCurrency)} />
                    <InspectorKeyValue label="Timbre Art. 317" value={`+${formatMoney(rc.timbreFiscalDzd, businessCurrency)}`} tone="warn" />
                    <InspectorKeyValue label="Net Encaissé" value={formatMoney(rc.netCollectedDzd, businessCurrency)} tone="ok" isLast />
                  </InspectorCard>
                </InspectorSection>
              );
            }
            if (tab === 'actions') {
              return (
                <>
                  <InspectorSection index={0} title={isAr ? 'بيانات أمين الصندوق' : 'Traçabilité Caissier'}>
                    <InspectorCard>
                      <InspectorKeyValue label="Caissier" value={rc.cashierName} mono={false} />
                      <InspectorKeyValue label="Date" value={rc.createdAt.slice(0, 10)} isLast />
                    </InspectorCard>
                  </InspectorSection>
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={isAr ? 'طباعة وصل الموكل' : 'Imprimer Quittance Client'}
                      icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                      onClick={() => openReceiptPrintSheet(rc)}
                    />
                  </InspectorSection>
                </>
              );
            }
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatMoney(rc.netCollectedDzd, businessCurrency)}
                    tone="ok"
                    caption={`Net Encaissé · Timbre Art. 317 : +${formatMoney(rc.timbreFiscalDzd, businessCurrency)}`}
                  />
                </InspectorSection>
                <InspectorSection index={1} title={isAr ? 'وصل تسليم نقدية رسمي' : 'Quittance de Versement'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Reçu de" value={rc.clientName} mono={false} />
                    <InspectorKeyValue label="Motif" value={rc.matterTitle} mono={false} />
                    <InspectorKeyValue label="Caissier" value={rc.cashierName} mono={false} />
                    <InspectorKeyValue label="Date" value={rc.createdAt.slice(0, 10)} isLast />
                  </InspectorCard>
                </InspectorSection>
                <InspectorSection index={2}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة وصل الموكل' : 'Imprimer Quittance Client'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => openReceiptPrintSheet(rc)}
                  />
                </InspectorSection>
              </>
            );
          }}
        />

        <KineticModalShell
          isOpen={isNewReceiptModalOpen}
          onClose={() => setIsNewReceiptModalOpen(false)}
          maxWidthClass="max-w-lg"
          zIndexClass="z-50"
          scrimClassName="bg-black/50"
          ariaLabel={isAr ? 'قبض مبلغ نقدي مع طابع المادة 317' : 'Encaissement Espèces & Timbre Art. 317'}
        >
          {(() => {
            const ht = parseFloat(receiptAmountHt) || 0;
            const tva = Math.round(ht * (taxContext.defaultTvaRate / 100));
            const ttc = ht + tva;
            const stamp = calculateArticle317Stamp(ttc, 'especes');
            const netCollected = ttc + stamp;
            return (
              <div
                dir={isAr ? 'rtl' : 'ltr'}
                data-sq="panel"
                data-sq-border="solid"
                className="bg-[var(--atr-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col [--sq-stroke:var(--sq-stroke-pop)]"
              >
                <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><CreditCard size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <h2 className="t-card font-semibold text-[var(--ink)] truncate">
                      {isAr
                        ? 'قبض مبلغ نقدي مع طابع المادة 317'
                        : 'Encaissement Espèces & Timbre Art. 317'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    data-no-liquid="true"
                    aria-label={isAr ? 'إغلاق' : 'Fermer'}
                    onClick={() => setIsNewReceiptModalOpen(false)}
                    className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
                  >
                    <X size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
                <form
                  id="legal-cash-receipt-form"
                  onSubmit={handleSaveCashReceipt}
                  className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4 t-cap"
                >
                  <LabelInput
                    label={isAr ? 'اسم الموكل / الدافع *' : 'Nom du Client / Payeur *'}
                    placeholder="Ex: Hadj Amine Mansouri"
                    value={receiptClientName}
                    onChange={setReceiptClientName}
                    required
                  />
                  <LabelInput
                    label={isAr ? 'موضوع الدفعة / القضية' : 'Objet du Versement'}
                    placeholder="Ex: Provision sur honoraires dossier 26/01482"
                    value={receiptMatterTitle}
                    onChange={setReceiptMatterTitle}
                  />
                  <LabelInput
                    label={isAr ? `المبلغ الصافي الخاضع (HT) (${businessCurrency}) *` : `Montant HT (${businessCurrency}) *`}
                    type="number"
                    placeholder="50000"
                    value={receiptAmountHt}
                    onChange={(v) => setReceiptAmountHt(extractStr(v))}
                    required
                  />
                  <div className="pt-3 border-t border-[var(--atr-divider)] space-y-1.5 tabular-nums t-cap">
                    <div className="flex justify-between text-[var(--muted)]">
                      <span>Montant HT:</span>
                      <span className="text-[var(--ink)]">{formatMoney(ht, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between text-[var(--muted)]">
                      <span>TVA ({taxContext.defaultTvaRate}%):</span>
                      <span className="text-[var(--ink)]">{formatMoney(tva, businessCurrency)}</span>
                    </div>
                    <div className="flex justify-between text-amber-600 font-semibold">
                      <span>Timbre Fiscal Progressif (Art. 317):</span>
                      <span>+{formatMoney(stamp, businessCurrency)}</span>
                    </div>
                    <p className="t-cap text-[var(--muted)] font-sans pt-1">
                      Droit de timbre gradué (Art. 317) : Exonéré &lt; {formatMoney(500, businessCurrency)}, {formatMoney(20, businessCurrency)}–{formatMoney(200, businessCurrency)}, puis 1% plafonné à {formatMoney(2500, businessCurrency)}.
                    </p>
                  </div>
                </form>
                <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] space-y-3">
                  <div className="flex items-baseline justify-between gap-3 tabular-nums">
                    <span className="t-small font-semibold text-[var(--muted)]">Total Net à Encaisser en Espèces:</span>
                    <span className="t-card font-semibold text-emerald-600">
                      {formatMoney(netCollected, businessCurrency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <AtriumButton
                      variant="secondary"
                      type="button"
                      onClick={() => setIsNewReceiptModalOpen(false)}
                    >
                      {isAr ? 'إلغاء' : 'Annuler'}
                    </AtriumButton>
                    <AtriumButton variant="primary" type="submit" form="legal-cash-receipt-form">
                      {isAr ? 'توليد الوصل والقبض' : "Valider l'Encaissement"}
                    </AtriumButton>
                  </div>
                </div>
              </div>
            );
          })()}
        </KineticModalShell>

        <CashClosureModal
          isOpen={isClosureModalOpen}
          onClose={() => setIsClosureModalOpen(false)}
          closure={dailyClosure}
          cashReceipts={cashReceipts}
          onSaveClosure={(cl) => {
            updateDailyClosure(cl);
            setIsClosureModalOpen(false);
          }}
        />

        <PrintSheetModal
          isOpen={Boolean(customPrintSheet)}
          onClose={() => setCustomPrintSheet(null)}
          language={language}
          format="a4"
          docTypeKey="legal_escrow"
          title={customPrintSheet?.title || ''}
          subtitle={customPrintSheet?.subtitle}
          pages={customPrintSheet?.pages || []}
        />
      </div>
    );
  }

  // =========================================================
  // PERSONA 4: AVOCAT / DEFAULT (HONORAIRES & CARPA ESCROW)
  // =========================================================
  const totalTrust = matters.reduce((acc, m) => acc + (m.trustEscrowBalanceDzd || 0), 0);
  const totalRetainers = matters.reduce((acc, m) => acc + m.retainerAmountDzd, 0);
  const escrowedCount = matters.filter((m) => (m.trustEscrowBalanceDzd || 0) > 0).length;

  const filteredCarpaMatters = matters
    .filter((m) => {
      if (carpaFilter === 'WithEscrow' && (m.trustEscrowBalanceDzd || 0) <= 0) return false;
      if (carpaFilter === 'Settled' && (m.trustEscrowBalanceDzd || 0) > 0) return false;
      if (carpaCategoryFilter !== 'All' && m.category !== carpaCategoryFilter) return false;
      if (carpaJurisdictionFilter !== 'All' && (m.courtJurisdiction || '—') !== carpaJurisdictionFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(m, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !m.title.toLowerCase().includes(q) &&
          !m.clientName.toLowerCase().includes(q) &&
          !m.matterNumber.toLowerCase().includes(q) &&
          !(m.assignedLawyer || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      let cmp = 0;
      if (sortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else if (sortBy === 'retainer') {
        cmp = a.retainerAmountDzd - b.retainerAmountDzd;
      } else if (sortBy === 'trust') {
        cmp = (a.trustEscrowBalanceDzd || 0) - (b.trustEscrowBalanceDzd || 0);
      } else {
        cmp = a.matterNumber.localeCompare(b.matterNumber);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

  const carpaColumns: ColumnDefinition<LegalMatter>[] = [
    {
      key: 'matterNumber',
      header: isAr ? 'رقم القضية' : 'N° Dossier',
      width: '1.4*',
      sortable: true,
      renderCell: (m) => (
        <div className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{m.matterNumber}</div>
      ),
    },
    {
      key: 'matter',
      header: isAr ? 'الموضوع والعميل' : 'Affaire & Mandant',
      width: '2.6*',
      renderCell: (m) => (
        <div className="min-w-0">
          <span className="font-semibold t-small text-[var(--ink)] block truncate">
            {isAr && m.titleAr ? m.titleAr : m.title}
          </span>
          <span className="t-cap text-[var(--muted)] truncate block">
            {m.clientName} · {m.category}
          </span>
        </div>
      ),
    },
    {
      key: 'retainer',
      header: isAr ? 'أتعاب المكتب' : 'Honoraires',
      width: '1.4*',
      sortable: true,
      renderCell: (m) => (
        <span className="tabular-nums t-small font-semibold text-[var(--ink)]">
          {formatMoney(m.retainerAmountDzd, businessCurrency)}
        </span>
      ),
    },
    {
      key: 'trust',
      header: isAr ? 'رصيد CARPA' : 'Séquestre CARPA',
      width: '1.5*',
      sortable: true,
      renderCell: (m) => (
        <div className="tabular-nums t-small font-semibold text-blue-600 dark:text-blue-400">
          {formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)}
        </div>
      ),
    },
    {
      key: 'branch',
      header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      width: '1.5*',
      sortable: true,
      renderCell: (m) => (
        <span className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
          <span className="truncate">
            {resolveRecordBranch(m, branchesById, currentBranch, language).name}
          </span>
        </span>
      ),
    },
  ];

  const carpaFilters: KineticFilterSection[] = [
    {
      id: 'matterCategory',
      label: isAr ? 'التخصص / الفئة' : isEn ? 'Practice Area' : 'Domaine / Catégorie',
      value: carpaCategoryFilter,
      onChange: setCarpaCategoryFilter,
      resetValue: 'All',
      kind: 'tiles',
      columns: 2,
      options: [
        { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous', count: matters.length },
        ...Array.from(new Set(matters.map((m) => m.category).filter(Boolean))).map((cat) => ({
          value: cat,
          label: cat,
          count: matters.filter((m) => m.category === cat).length,
        })),
      ],
    },
    {
      id: 'jurisdiction',
      label: isAr ? 'الجهة القضائية' : isEn ? 'Jurisdiction' : 'Juridiction',
      value: carpaJurisdictionFilter,
      onChange: setCarpaJurisdictionFilter,
      resetValue: 'All',
      kind: 'tiles',
      columns: 2,
      options: [
        { value: 'All', label: isAr ? 'جميع المحاكم' : isEn ? 'All Courts' : 'Toutes juridictions', count: matters.length },
        ...Array.from(new Set(matters.map((m) => m.courtJurisdiction).filter(Boolean) as string[])).map((j) => ({
          value: j,
          label: j,
          count: matters.filter((m) => m.courtJurisdiction === j).length,
        })),
      ],
    },
    {
      id: 'branch',
      label: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
      value: branchFilter,
      onChange: setBranchFilter,
      resetValue: 'All',
      kind: 'tiles',
      columns: 2,
      options: branchOptions,
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'الأتعاب' : isEn ? 'Fees' : 'Honoraires'}
          secondaryActions={
            <AtriumButton
              variant="outline"
              onClick={() => {
                setCustomPrintSheet({
                  title: isAr ? 'كشف حساب الودائع CARPA' : 'Relevé Portefeuille Séquestre CARPA',
                  subtitle: `${filteredCarpaMatters.length} ${isAr ? 'ملفات' : 'dossiers'}`,
                  pages: [
                    {
                      id: 'carpa-portfolio',
                      title: isAr ? 'كشف حسابات الودائع CARPA' : 'RELEVÉ DE PORTEFEUILLE SÉQUESTRE CARPA',
                      subtitle: new Date().toISOString().split('T')[0],
                      qrValue: buildVerificationUrl(`ATRIUM:CARPA:REG:${new Date().toISOString().slice(0, 10)}`),
                      verifyUrl: buildVerificationUrl(`ATRIUM:CARPA:REG:${new Date().toISOString().slice(0, 10)}`),
                      barcodeValue: `CARPA-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
                      barcodeFormat: 'code128',
                      sections: [
                        {
                          heading: isAr ? 'وضعية الحسابات' : 'Situation des Comptes Mandants',
                          rows: filteredCarpaMatters.map((m) => ({
                            label: `${m.matterNumber} · ${m.clientName}`,
                            value: `CARPA ${formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)} · Honoraires ${formatMoney(m.retainerAmountDzd, businessCurrency)}`,
                          })),
                        },
                      ],
                      signatureLeft: 'Maître / Titulaire du Cabinet',
                      signatureRight: "Contrôle Conseil de l'Ordre / CARPA",
                    },
                  ],
                });
                emitGuideAction('legal_add_escrow');
              }}
              icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
              data-guide-action="legal-fee"
              className="whitespace-nowrap shrink-0"
            >
              {isAr ? 'كشف CARPA' : 'Relevé CARPA'}
            </AtriumButton>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <AtriumButton
            variant="outline"
            size="sm"
            onClick={() => {
              setCustomPrintSheet({
                title: isAr ? 'كشف حساب الودائع CARPA' : 'Relevé Portefeuille Séquestre CARPA',
                subtitle: `${filteredCarpaMatters.length} ${isAr ? 'ملفات' : 'dossiers'}`,
                pages: [
                  {
                    id: 'carpa-portfolio',
                    title: isAr ? 'كشف حسابات الودائع CARPA' : 'RELEVÉ DE PORTEFEUILLE SÉQUESTRE CARPA',
                    subtitle: new Date().toISOString().split('T')[0],
                    qrValue: buildVerificationUrl(`ATRIUM:CARPA:REG:${new Date().toISOString().slice(0, 10)}`),
                    verifyUrl: buildVerificationUrl(`ATRIUM:CARPA:REG:${new Date().toISOString().slice(0, 10)}`),
                    barcodeValue: `CARPA-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
                    barcodeFormat: 'code128',
                    sections: [
                      {
                        heading: isAr ? 'وضعية الحسابات' : 'Situation des Comptes Mandants',
                        rows: filteredCarpaMatters.map((m) => ({
                          label: `${m.matterNumber} · ${m.clientName}`,
                          value: `CARPA ${formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)} · Honoraires ${formatMoney(m.retainerAmountDzd, businessCurrency)}`,
                        })),
                      },
                    ],
                    signatureLeft: 'Maître / Titulaire du Cabinet',
                    signatureRight: "Contrôle Conseil de l'Ordre / CARPA",
                  },
                ],
              });
              emitGuideAction('legal_add_escrow');
            }}
            icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
            data-guide-action="legal-fee"
          >
            {isAr ? 'كشف CARPA' : 'Relevé CARPA'}
          </AtriumButton>
        </div>
      )}

      <ScreenKpiBanner
        heading={
          isAr
            ? 'إدارة أموال الموكلين والودائع القضائية'
            : 'Comptabilité des Fonds Mandants & Diligences'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'أتعاب الدفاع والخدمات' : 'Honoraires & Diligences',
          badgeText: `${matters.length} ${isAr ? 'قضية' : 'affaires'}`,
          count: totalRetainers,
          formatValue: (v) => formatMoney(v, businessCurrency),
          isActive: carpaFilter === 'Settled',
          onToggle: () => setCarpaFilter((p) => (p === 'Settled' ? 'All' : 'Settled')),
          tone: 'emerald',
        }}
        secondaryCard={{
          label: isAr ? 'قضايا مودعة تحت الحراسة' : 'Dossiers Sous Séquestre',
          badgeText: isAr ? 'مراقبة نقابية' : 'CARPA actifs',
          count: escrowedCount,
          isActive: carpaFilter === 'WithEscrow',
          onToggle: () => setCarpaFilter((p) => (p === 'WithEscrow' ? 'All' : 'WithEscrow')),
          tone: 'terracotta',
        }}
        darkCard={{
          label: isAr ? 'إجمالي الودائع (Séquestre)' : 'Fonds Séquestre Protégés',
          badgeCount: matters.length,
          badgePrefix: '',
          badgeSuffix: 'CARPA',
          valueCount: totalTrust,
          valuePrefix: '',
          formatValue: (v) => formatMoney(v, businessCurrency),
          caption: isAr ? 'حسابات مصفاة ومدققة' : 'Comptes audités sous égide du barreau',
        }}
      />

      {isCarpaEnabled && (
      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            isAr
              ? 'سجل الحسابات والودائع'
              : 'Relevé des Comptes Séquestres CARPA & Honoraires'
          }
          liveRegionText={`${filteredCarpaMatters.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث برقم القضية، الموكل، الموضوع...'
              : 'Rechercher dossier, client, affaire, CARPA...'
          }
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : 'Tous' },
            { value: 'WithEscrow', label: isAr ? 'ودائع CARPA' : 'Sous Séquestre' },
            { value: 'Settled', label: isAr ? 'مصفي' : 'Soldés' },
          ]}
          statusValue={carpaFilter}
          onStatusChange={setCarpaFilter}
          hasActiveAdvancedFilters={activeAdvancedCount > 0}
          activeFiltersCount={activeAdvancedCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={() => {
            downloadCsvSafe(
              'atrium-carpa-trust.csv',
              ['N° Dossier', 'Client', 'Affaire', `Honoraires (${businessCurrency})`, `CARPA (${businessCurrency})`, 'Branche'],
              filteredCarpaMatters.map((m) => [
                m.matterNumber,
                m.clientName,
                m.title,
                m.retainerAmountDzd,
                m.trustEscrowBalanceDzd || 0,
                resolveRecordBranch(m, branchesById, currentBranch, language).name,
              ])
            );
            showToast(isAr ? 'تم تصدير كشف CARPA' : 'Export CARPA généré', 'success');
          }}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
            />
          }
        >
        <UniversalDataCollection<LegalMatter>
          hideToolbar
          items={filteredCarpaMatters}
          keyExtractor={(m) => m.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={carpaColumns}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortDir(dir);
          }}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          openItemId={activeCarpaMatter?.id ?? null}
          onItemClick={(m, el) => {
            setSelectedMatter(m);
            setDrawerOpenerEl(el || null);
          }}
          onViewDetails={(m, el) => {
            setSelectedMatter(m);
            setDrawerOpenerEl(el || null);
          }}
          getRowMeta={getCarpaRowMeta}
          getFanActions={getCarpaFanActions}
          getDetailActions={getCarpaDetailActions}
          isPinned={(m) => pinnedIds.has(m.id)}
          onTogglePin={(m) => handleTogglePin(m.id)}
          customActions={(m) => [
            {
              id: 'inspect',
              label: isAr ? 'معاينة الحساب' : 'Consulter Compte',
              icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setSelectedMatter(m),
            },
            ...(!isReadOnlyAuditor
              ? [
                  {
                    id: 'release',
                    label: isAr ? 'إفراج عن الوديعة' : 'Débloquer Séquestre',
                    icon: <Unlock size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => handleReleaseTrustFunds(m),
                  },
                ]
              : []),
            {
              id: 'statement',
              label: isAr ? 'كشف CARPA' : 'Relevé CARPA',
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setCarpaMatterToPrint(m),
            },
          ]}
          emptyTitle={isAr ? 'لا توجد حسابات CARPA' : 'Aucun compte CARPA'}
          emptyDescription={
            isAr ? 'أعد ضبط المرشحات لعرض كافة الحسابات.' : 'Réinitialisez les filtres actifs.'
          }
          hasActiveFilters={hasAnyFilters}
          onResetFilters={resetAllFilters}
        />
        </TabTransitionPanel>
      </ScreenPod>
      )}

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={filteredCarpaMatters.length}
        entityPluralLabel={isAr ? 'حساب' : 'comptes'}
        hasActiveFilters={activeAdvancedCount > 0}
        onResetFilters={resetModalFilters}
        sections={carpaFilters}
      />

      <KineticSlideOverInspector<LegalMatter>
        isOpen={Boolean(activeCarpaMatter)}
        item={activeCarpaMatter}
        allItems={filteredCarpaMatters}
        keyExtractor={(m) => m.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeCarpaMatter?.matterNumber || ''}
        subtitle={activeCarpaMatter?.clientName}
        categoryLabel="CARPA Séquestre"
        avatarText="CA"
        branchName={
          activeCarpaMatter
            ? resolveRecordBranch(activeCarpaMatter, branchesById, currentBranch, language).name
            : ''
        }
        statusLabel={(activeCarpaMatter?.trustEscrowBalanceDzd || 0) > 0 ? 'Sous Séquestre' : 'Soldé'}
        statusClassName={
          (activeCarpaMatter?.trustEscrowBalanceDzd || 0) > 0
            ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
            : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
        }
        tabs={[
          { id: 'sequestre', label: isAr ? 'الودائع Séquestre' : 'Séquestre' },
          { id: 'honoraires', label: isAr ? 'الأتعاب والمصاريف' : 'Honoraires' },
          { id: 'deontologie', label: isAr ? 'المطابقة النقابية' : 'CARPA & Éthique' },
        ]}
        activeTab={carpaTab}
        onTabChange={setCarpaTab}
        onSelectItem={(m) => setSelectedMatter(m)}
        onClose={() => setSelectedMatter(null)}
        renderBody={(m, tab) => {
          if (tab === 'honoraires') {
            return (
              <InspectorSection index={0} title={isAr ? 'تفصيل الأتعاب والمصاريف' : "Décompte d'Honoraires & Diligences"}>
                <InspectorCard>
                  <InspectorKeyValue
                    label="Convention d'honoraires"
                    value={formatMoney(m.retainerAmountDzd, businessCurrency)}
                    tone="accent"
                  />
                  <InspectorKeyValue label="Droits de plaidoirie & timbres" value={formatMoney(12000, businessCurrency)} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }

          if (tab === 'deontologie') {
            return (
              <InspectorSection index={0} title="Conformité Ordre des Avocats">
                <InspectorCard>
                  <InspectorKeyValue label="Séparation des comptes" value="Hermétique" tone="ok" mono={false} />
                  <InspectorKeyValue label="Contrôle Conseil de l'Ordre" value="Périodique" tone="ok" mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }

          return (
            <>
              <InspectorSection index={0}>
                <InspectorBigStat
                  value={formatMoney(m.trustEscrowBalanceDzd || 0, businessCurrency)}
                  tone={(m.trustEscrowBalanceDzd || 0) > 0 ? 'accent' : 'ok'}
                  caption="Fonds Mandant Sous Séquestre CARPA (Inaliénable)"
                  action={
                    !isReadOnlyAuditor && (m.trustEscrowBalanceDzd || 0) > 0
                      ? {
                          label: isAr ? 'الإفراج عن الوديعة' : 'Débloquer Séquestre',
                          onClick: () => handleReleaseTrustFunds(m),
                          tone: 'accent',
                        }
                      : undefined
                  }
                />
              </InspectorSection>
              <InspectorSection index={1}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'release',
                            label: isAr ? 'إفراج' : 'Débloquer',
                            icon: <Unlock size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            disabled: !m.trustEscrowBalanceDzd || m.trustEscrowBalanceDzd === 0,
                            onClick: () => handleReleaseTrustFunds(m),
                          },
                        ]
                      : []),
                    {
                      id: 'statement',
                      label: isAr ? 'كشف CARPA' : 'Relevé CARPA',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setCarpaMatterToPrint(m),
                    },
                  ]}
                />
              </InspectorSection>
              <InspectorSection index={2} title={isAr ? 'بيانات الحساب' : 'Détails Séquestre'}>
                <InspectorCard>
                  <InspectorKeyValue label="Mandant" value={m.clientName} mono={false} />
                  <InspectorKeyValue label="Honoraires" value={formatMoney(m.retainerAmountDzd, businessCurrency)} isLast />
                </InspectorCard>
              </InspectorSection>
            </>
          );
        }}
      />

      <PrintSheetModal
        isOpen={Boolean(carpaMatterToPrint)}
        onClose={() => setCarpaMatterToPrint(null)}
        language={language}
        format="a4"
        docTypeKey="legal_escrow"
        title={isAr ? 'كشف حساب الودائع CARPA' : 'Relevé Officiel Compte CARPA'}
        subtitle={
          carpaMatterToPrint
            ? `${carpaMatterToPrint.matterNumber} · ${carpaMatterToPrint.clientName}`
            : undefined
        }
        pages={
          carpaMatterToPrint
            ? [
                {
                  id: carpaMatterToPrint.id,
                  title: isAr
                    ? `كشف حساب الوديعة — ${carpaMatterToPrint.matterNumber}`
                    : `RELEVÉ DE COMPTE SÉQUESTRE CARPA — ${carpaMatterToPrint.matterNumber}`,
                  subtitle: carpaMatterToPrint.title,
                  badgeText:
                    (carpaMatterToPrint.trustEscrowBalanceDzd || 0) > 0
                      ? 'Sous Séquestre'
                      : 'Soldé',
                  qrValue: buildVerificationUrl(`ATRIUM:CARPA:${carpaMatterToPrint.matterNumber}`),
                  verifyUrl: buildVerificationUrl(`ATRIUM:CARPA:${carpaMatterToPrint.matterNumber}`),
                  barcodeValue: carpaMatterToPrint.matterNumber,
                  barcodeFormat: 'code128',
                  sections: [
                    {
                      heading: isAr ? 'بيانات الموكل والملف' : 'Identification du Mandat',
                      rows: [
                        { label: isAr ? 'رقم القضية' : 'N° Dossier', value: carpaMatterToPrint.matterNumber },
                        { label: isAr ? 'الموكل' : 'Mandant', value: carpaMatterToPrint.clientName },
                        { label: isAr ? 'الجهة القضائية' : 'Juridiction', value: carpaMatterToPrint.courtJurisdiction || '—' },
                      ],
                    },
                    {
                      heading: isAr ? 'الوضعية المالية' : 'Situation Séquestre & Honoraires',
                      rows: [
                        {
                          label: isAr ? 'رصيد الوديعة CARPA' : 'Solde Séquestre CARPA (Inaliénable)',
                          value: formatMoney(carpaMatterToPrint.trustEscrowBalanceDzd || 0, businessCurrency),
                        },
                        {
                          label: isAr ? 'اتفاقية الأتعاب' : "Convention d'honoraires",
                          value: formatMoney(carpaMatterToPrint.retainerAmountDzd, businessCurrency),
                        },
                        {
                          label: isAr ? 'الرقابة النقابية' : 'Conformité Ordre',
                          value: 'Séparation hermétique · Contrôle périodique',
                        },
                      ],
                    },
                  ],
                  signatureLeft: isAr ? 'تأشيرة المحامي / أمين الودائع' : "Maître / Titulaire du Compte",
                  signatureRight: isAr ? 'رقابة مجلس المنظمة / CARPA' : "Contrôle Conseil de l'Ordre / CARPA",
                },
              ]
            : []
        }
      />

      <LegalTimeBillingPanel
        language={language}
        accountId={currentBranch?.accountId || account?.id || 'acc_legal'}
        businessId={currentBusiness?.id || currentBranch?.businessId || 'biz_legal'}
        branchId={currentBranch?.id || 'branch_legal_main'}
        staffId={currentUser?.id || ''}
        staffName={currentUser?.fullName || 'Maître Avocat'}
        matters={matters}
        timeEntries={timeEntries}
        feeInvoices={feeInvoices}
        onAddTimeEntry={addTimeEntry}
        onDeleteTimeEntry={deleteTimeEntry}
        onGenerateFeeInvoice={generateFeeInvoiceFromEntries}
        canDelete={canDeleteLegalRecords}
        onDeleteFeeInvoice={deleteFeeInvoice}
        onUpdateFeeInvoiceStatus={updateFeeInvoiceStatus}
      />

      <LegalTradeSpecialtyPanel
        language={language}
        accountId={currentBranch?.accountId || account?.id || 'acc_legal'}
        businessId={currentBusiness?.id || currentBranch?.businessId || 'biz_legal'}
        branchId={currentBranch?.id || 'branch_legal_main'}
        staffId={currentUser?.id || ''}
        activeLegalRole={activeLegalRole}
        practiceMode={practiceMode}
        cpcaAlertDays={cpcaAlertDays}
        matters={matters}
        escrowAccounts={escrowAccounts}
        holidays={holidays}
        bailiffActs={bailiffActs}
        arbitrationTimelines={arbitrationTimelines}
        clientLedgers={clientLedgers}
        onAddClientLedger={addClientLedger}
        onUpdateClientLedger={updateClientLedger}
        onAddBailiffAct={addBailiffAct}
        onAddCPCADeadline={addCPCADeadline}
        onAddArbitrationTimeline={addArbitrationTimeline}
        onUpdateArbitrationTimeline={updateArbitrationTimeline}
        onUpdateEscrowAccount={updateEscrowAccount}
        onAddHoliday={addHoliday}
        onDeleteHoliday={deleteHoliday}
        onRecalculateDeadlines={recalculateDeadlinesByHolidays}
      />

      <PrintSheetModal
        isOpen={Boolean(customPrintSheet)}
        onClose={() => setCustomPrintSheet(null)}
        language={language}
        format="a4"
        docTypeKey="legal_escrow"
        title={customPrintSheet?.title || ''}
        subtitle={customPrintSheet?.subtitle}
        pages={customPrintSheet?.pages || []}
      />
    </div>
  );
};
