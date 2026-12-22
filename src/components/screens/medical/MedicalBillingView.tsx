import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  CreditCard,
  CheckCircle2,
  ShieldCheck,
  Printer,
  Download,
  Pin,
  Receipt,
  Users,
  Send,
  Coins,
  Check,
  Building2,
  Trash2,
  Plus,
  Edit3,
  Lock,
  X,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  useAtriumActions,
} from '../../../services/store';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { MedicalConsultation, ClinicConsumableItem, DailyCashClosure } from '../../../types';
import { useMedicalData } from './medicalData';
import { Button } from '@/atrium/core';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { buildVerificationUrl, signAutoIdWithServer } from '../../../utils/autoIdEngine';
import { centimesToDzd } from '../../../utils/money';
import {
  aggregatePractitionerTurnovers,
  evaluateConsumableExpiryAlerts,
  getNormalizedConsumableLots,
  reconcileMedicalDailyCash,
} from '../../../utils/medicalDepth';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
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
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

const getInitials2 = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (name || 'FC').slice(0, 2).toUpperCase();
};

const MEMBER_PILL_OK =
  'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
const MEMBER_PILL_WARN =
  'bg-[var(--warn-bg)] text-[var(--warn-fg)]';

export interface MedicalBillingViewProps {
  embedded?: boolean;
}

export const MedicalBillingView: React.FC<MedicalBillingViewProps> = ({ embedded = false }) => {
  const { language, currentBranch, currentBusinessConfig, branches, currentUser, isSyncing, networkMode, activeMedicalRole } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      branches: s.branches,
      currentUser: s.currentUser,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      activeMedicalRole: s.activeMedicalRole,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const categoryCaps = useMemo(
    () => resolveCategoryCapabilities('medical_clinic', activeMedicalRole, currentBusinessConfig),
    [activeMedicalRole, currentBusinessConfig]
  );
  const isChifaPackEnabled = categoryCaps.isModuleEnabled('chifa_claims');
  const isPractitionerSplitsEnabled = categoryCaps.isModuleEnabled('practitioner_splits');
  const cnasEnabled = (currentBusinessConfig?.categorySettings?.cnasChifaEnabled ?? true) && isChifaPackEnabled;
  const isAr = language === 'ar';
  const isFr = language === 'fr';

  const {
    consultations,
    markConsultationPaid,
    practitioners,
    chifaClaims,
    chifaBordereaux,
    transmitChifaBordereau,
    settleChifaBordereau,
    doctorPayouts,
    issueDoctorPayout,
    dailyClosures,
    addDailyClosure,
    updateCashClosureNotes,
    deleteCashClosure,
    consumables,
    addConsumable,
    updateConsumable,
    restockConsumable,
    depleteConsumable,
    deleteConsumable,
  } = useMedicalData();

  const [billingMainTab, setBillingMainTab] = useState<
    'invoices' | 'bordereau' | 'honoraires' | 'caisse' | 'consumables'
  >('invoices');
  React.useEffect(() => {
    if (!cnasEnabled && billingMainTab === 'bordereau') {
      setBillingMainTab('invoices');
    } else if (!isPractitionerSplitsEnabled && billingMainTab === 'honoraires') {
      setBillingMainTab('invoices');
    }
  }, [cnasEnabled, isPractitionerSplitsEnabled, billingMainTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [coverageFilter, setCoverageFilter] = useState<'All' | '100' | '80'>('All');
  const [practitionerFilter, setPractitionerFilter] = useState<string>('All');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [sortBy, setSortBy] = useState<string>('consultationDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['cons_02']));
  const [pinnedClaimIds, setPinnedClaimIds] = useState<Set<string>>(() => new Set<string>());
  const [bordereauSearch, setBordereauSearch] = useState('');
  const [bordereauStatusFilter, setBordereauStatusFilter] = useState<'all' | 'transmitted' | 'pending'>('all');
  const [bordereauCoverageFilter, setBordereauCoverageFilter] = useState<'All' | '80' | '100'>('All');
  const [bordereauNgapFilter, setBordereauNgapFilter] = useState<string>('All');
  const [bordereauBranchFilter, setBordereauBranchFilter] = useState<string>('All');
  const [bordereauViewMode, setBordereauViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const bordereauViewTransition = useTabTransition(bordereauViewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayBordereauViewMode = bordereauViewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [isBordereauFilterModalOpen, setIsBordereauFilterModalOpen] = useState(false);
  const bordereauFilterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [inspectedConsultation, setInspectedConsultation] = useState<MedicalConsultation | null>(
    null
  );
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeInspectorTab, setActiveInspectorTab] = useState<string>('decompte');

  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Dahabia' | 'BaridiMob'>('Cash');
  const [countedCash, setCountedCash] = useState('');
  const [closureNotes, setClosureNotes] = useState('');
  const [cnasPrintPages, setCnasPrintPages] = useState<PrintSheetPage[] | null>(null);
  const [cnasPrintTitle, setCnasPrintTitle] = useState('Bordereau Chifa / CNAS');
  const [receiptToPrint, setReceiptToPrint] = useState<MedicalConsultation | null>(null);
  const [signedReceiptToken, setSignedReceiptToken] = useState('');
  const [restockLotById, setRestockLotById] = useState<Record<string, string>>({});
  const [restockExpiryById, setRestockExpiryById] = useState<Record<string, string>>({});

  const countedCashContainerRef = useRef<HTMLDivElement | null>(null);
  const [isConsumableModalOpen, setIsConsumableModalOpen] = useState(false);
  const [editingConsumable, setEditingConsumable] = useState<ClinicConsumableItem | null>(null);
  const [isSavingConsumable, setIsSavingConsumable] = useState(false);
  const [consumableForm, setConsumableForm] = useState<{
    itemCode: string;
    name: string;
    category: ClinicConsumableItem['category'];
    unit: string;
    currentStock: string;
    minStockAlert: string;
    unitCostDzd: string;
    lotNumber: string;
    expiryDate: string;
  }>({
    itemCode: '',
    name: '',
    category: 'Injection',
    unit: 'unités',
    currentStock: '0',
    minStockAlert: '10',
    unitCostDzd: '0',
    lotNumber: '',
    expiryDate: '',
  });

  const [editingClosure, setEditingClosure] = useState<DailyCashClosure | null>(null);
  const [editingClosureNotes, setEditingClosureNotes] = useState('');

  const openCreateConsumableModal = useCallback(() => {
    setEditingConsumable(null);
    setConsumableForm({
      itemCode: '',
      name: '',
      category: 'Injection',
      unit: 'unités',
      currentStock: '0',
      minStockAlert: '10',
      unitCostDzd: '0',
      lotNumber: '',
      expiryDate: '',
    });
    setIsConsumableModalOpen(true);
  }, []);

  const openEditConsumableModal = useCallback((item: ClinicConsumableItem) => {
    setEditingConsumable(item);
    const lots = getNormalizedConsumableLots(item);
    const firstLot = lots[0];
    setConsumableForm({
      itemCode: item.itemCode || '',
      name: item.name || '',
      category: item.category || 'Injection',
      unit: item.unit || 'unités',
      currentStock: String(item.currentStockUnits ?? item.currentStock ?? 0),
      minStockAlert: String(item.reorderThresholdUnits ?? item.minStockAlert ?? 10),
      unitCostDzd: String(item.unitCostDzd ?? 0),
      lotNumber: item.lotNumber || firstLot?.lotNumber || '',
      expiryDate: item.expiryDate || firstLot?.expiryDate || '',
    });
    setIsConsumableModalOpen(true);
  }, []);

  const handleSaveConsumable = useCallback(() => {
    if (isSavingConsumable || isReadOnlyAuditor) return;
    const name = consumableForm.name.trim();
    const itemCode = consumableForm.itemCode.trim().toUpperCase();
    if (!name || !itemCode) {
      showToast({
        type: 'error',
        title: isAr ? 'حقول مطلوبة' : isFr ? 'Champs requis' : 'Required fields',
        message: isAr
          ? 'يرجى إدخال رمز المستهلك (SKU) واسمه'
          : isFr
          ? 'Saisissez le code article (SKU) et la désignation.'
          : 'Enter both SKU code and item name.',
      });
      return;
    }
    const currentStock = Number(consumableForm.currentStock);
    const minStockAlert = Number(consumableForm.minStockAlert);
    const unitCostDzd = Number(consumableForm.unitCostDzd);
    if (
      !Number.isFinite(currentStock) || currentStock < 0 ||
      !Number.isFinite(minStockAlert) || minStockAlert < 0 ||
      !Number.isFinite(unitCostDzd) || unitCostDzd < 0
    ) {
      showToast({
        type: 'error',
        title: isAr ? 'قيم رقمية غير صالحة' : isFr ? 'Valeurs invalides' : 'Invalid numbers',
        message: isAr
          ? 'المخزون، الحد الأدنى والتكلفة يجب أن تكون ≥ 0'
          : isFr
          ? 'Stock, seuil d’alerte et coût unitaire doivent être ≥ 0.'
          : 'Stock, alert threshold, and unit cost must be ≥ 0.',
      });
      return;
    }
    setIsSavingConsumable(true);
    try {
      const payload: ClinicConsumableItem = {
        id: editingConsumable ? editingConsumable.id : `cons_item_${crypto.randomUUID()}`,
        itemCode,
        name,
        category: consumableForm.category,
        unit: consumableForm.unit.trim() || 'unités',
        currentStock,
        currentStockUnits: currentStock,
        minStockAlert,
        reorderThresholdUnits: minStockAlert,
        unitCostDzd,
        lotNumber: consumableForm.lotNumber.trim() || undefined,
        expiryDate: consumableForm.expiryDate || undefined,
        lots: editingConsumable?.lots,
        version: editingConsumable?.version,
      };
      if (editingConsumable) {
        updateConsumable(payload);
      } else {
        addConsumable(payload);
      }
      setIsConsumableModalOpen(false);
      setEditingConsumable(null);
    } finally {
      setIsSavingConsumable(false);
    }
  }, [
    isSavingConsumable,
    isReadOnlyAuditor,
    consumableForm,
    editingConsumable,
    addConsumable,
    updateConsumable,
    isAr,
    isFr,
  ]);

  const focusCashClosureInput = useCallback(() => {
    setTimeout(() => {
      countedCashContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = countedCashContainerRef.current?.querySelector('input');
      input?.focus();
    }, 60);
  }, []);

  React.useEffect(() => {
    if (!receiptToPrint) {
      setSignedReceiptToken('');
      return;
    }
    let cancelled = false;
    signAutoIdWithServer({
      tokenType: 'inv',
      businessId: currentBranch?.businessId || 'biz_medical',
      entityId: receiptToPrint.id,
      subjectId: receiptToPrint.ticketNumber || receiptToPrint.id,
    }).then((res) => {
      if (!cancelled && res.token) setSignedReceiptToken(res.token);
    });
    return () => {
      cancelled = true;
    };
  }, [receiptToPrint, currentBranch?.businessId]);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeConsultation = useMemo(() => {
    if (!inspectedConsultation) return null;
    return consultations.find((c) => c.id === inspectedConsultation.id) || null;
  }, [inspectedConsultation, consultations]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    consultations.forEach((c) => {
      const bName = resolveRecordBranch(c, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [consultations, branchesById, currentBranch, language]);

  const billingCounts = useMemo(
    () => ({
      all: consultations.length,
      paid: consultations.filter((c) => c.isPaid).length,
      pending: consultations.filter((c) => !c.isPaid).length,
    }),
    [consultations]
  );

  const filtered = useMemo(() => {
    return consultations.filter((c) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(c, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (practitionerFilter !== 'All') {
        if (c.staffId !== practitionerFilter && c.doctorName !== practitionerFilter) return false;
      }
      if (paymentMethodFilter !== 'All') {
        if ((c.paymentMethod || 'Cash') !== paymentMethodFilter) return false;
      }
      if (coverageFilter === '100' && (c.copayAmountDzd || 0) !== 0) return false;
      if (coverageFilter === '80' && (c.copayAmountDzd || 0) === 0) return false;
      if (statusFilter === 'paid' && !c.isPaid) return false;
      if (statusFilter === 'pending' && c.isPaid) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !(
            c.patientName.toLowerCase().includes(q) ||
            c.chiefComplaint.toLowerCase().includes(q) ||
            c.id.toLowerCase().includes(q)
          )
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    consultations,
    branchFilter,
    practitionerFilter,
    paymentMethodFilter,
    coverageFilter,
    statusFilter,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedConsultations = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      const isPinnedA = pinnedIds.has(a.id);
      const isPinnedB = pinnedIds.has(b.id);
      if (isPinnedA && !isPinnedB) return -1;
      if (!isPinnedA && isPinnedB) return 1;
      if (sortBy === 'consultationFeeDzd') {
        return sortDir === 'asc'
          ? a.consultationFeeDzd - b.consultationFeeDzd
          : b.consultationFeeDzd - a.consultationFeeDzd;
      }
      if (sortBy === 'patientName') {
        return sortDir === 'asc'
          ? a.patientName.localeCompare(b.patientName)
          : b.patientName.localeCompare(a.patientName);
      }
      if (sortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortBy === 'isPaid') {
        const cmp = Number(a.isPaid) - Number(b.isPaid);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return sortDir === 'asc'
        ? a.consultationDate.localeCompare(b.consultationDate)
        : b.consultationDate.localeCompare(a.consultationDate);
    });
    return list;
  }, [filtered, pinnedIds, sortBy, sortDir, branchesById, currentBranch, language]);

  const totalFee = useMemo(
    () => consultations.reduce((acc, c) => acc + c.consultationFeeDzd, 0),
    [consultations]
  );
  const totalPaid = useMemo(
    () => consultations.reduce((acc, c) => acc + (c.isPaid ? c.consultationFeeDzd : 0), 0),
    [consultations]
  );
  const totalInsurance = useMemo(
    () => consultations.reduce((acc, c) => acc + c.insuranceShareDzd, 0),
    [consultations]
  );
  const dailyCashSummary = useMemo(() => {
    const parsedCounted = parseFloat(countedCash.trim());
    return reconcileMedicalDailyCash({
      consultations,
      countedCashDzd:
        countedCash.trim() !== '' && Number.isFinite(parsedCounted)
          ? parsedCounted
          : undefined,
    });
  }, [consultations, countedCash]);

  const expectedCashTotal = dailyCashSummary.expectedCashDzd;

  const practitionerTurnovers = useMemo(
    () =>
      aggregatePractitionerTurnovers({
        practitioners,
        consultations,
        payouts: doctorPayouts,
      }),
    [practitioners, consultations, doctorPayouts]
  );

  const totalClaimsCount = chifaClaims.length;
  const totalClaimsFeeDzd = chifaClaims.reduce(
    (acc, cl) => acc + Number(cl.totalAmountDzd || 0),
    0
  );
  const totalCnasShare = chifaClaims.reduce(
    (acc, cl) => acc + (cl.cnasShareDzd ?? cl.chifaShareDzd ?? 0),
    0
  );
  const totalTicketModerateur = chifaClaims.reduce(
    (acc, cl) => acc + (cl.ticketModerateurDzd ?? cl.copayPaidDzd ?? 0),
    0
  );
  const transmittedCount = chifaClaims.filter(
    (cl) => (cl.isTransmitted ?? cl.status === 'Submitted') || cl.status === 'Reimbursed'
  ).length;

  const handleTogglePin = useCallback(
    (id: string) => {
      setPinnedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      showToast({
        type: 'info',
        title: isAr ? 'التثبيت' : 'Épinglage',
        message: isAr ? 'تم تحديث التثبيت' : 'Statut épinglé mis à jour',
      });
    },
    [isAr]
  );

  const handleTogglePinClaim = useCallback(
    (id: string) => {
      setPinnedClaimIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      showToast({
        type: 'info',
        title: isAr ? 'التثبيت' : 'Épinglage',
        message: isAr ? 'تم تحديث تثبيت الملف' : 'Dossier CNAS mis à jour',
      });
    },
    [isAr]
  );

  const bordereauBranchCounts = useMemo(() => {
    const map = new Map<string, number>();
    chifaClaims.forEach((cl) => {
      const bName = resolveRecordBranch(cl, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [chifaClaims, branchesById, currentBranch, language]);

  const bordereauNgapCounts = useMemo(() => {
    const map = new Map<string, number>();
    chifaClaims.forEach((cl) => {
      if (cl.ngapCode) map.set(cl.ngapCode, (map.get(cl.ngapCode) || 0) + 1);
    });
    return map;
  }, [chifaClaims]);

  const sortedChifaClaims = useMemo(() => {
    const q = bordereauSearch.trim().toLowerCase();
    const list = chifaClaims.filter((cl) => {
      const transmitted = cl.isTransmitted ?? (cl.status === 'Submitted' || cl.status === 'Reimbursed');
      if (bordereauStatusFilter === 'transmitted' && !transmitted) return false;
      if (bordereauStatusFilter === 'pending' && transmitted) return false;
      const rate = cl.coverageRate ?? cl.chifaCoveragePercent ?? 80;
      if (bordereauCoverageFilter === '100' && rate !== 100) return false;
      if (bordereauCoverageFilter === '80' && rate !== 80) return false;
      if (bordereauNgapFilter !== 'All' && cl.ngapCode !== bordereauNgapFilter) return false;
      if (bordereauBranchFilter !== 'All') {
        const bName = resolveRecordBranch(cl, branchesById, currentBranch, language).name;
        if (bName !== bordereauBranchFilter) return false;
      }
      if (!q) return true;
      return (
        cl.id.toLowerCase().includes(q) ||
        cl.patientName.toLowerCase().includes(q) ||
        cl.chifaNumber.toLowerCase().includes(q) ||
        cl.ngapCode.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      const ap = pinnedClaimIds.has(a.id);
      const bp = pinnedClaimIds.has(b.id);
      if (ap && !bp) return -1;
      if (!ap && bp) return 1;
      return a.id.localeCompare(b.id);
    });
    return list;
  }, [
    chifaClaims,
    bordereauSearch,
    bordereauStatusFilter,
    bordereauCoverageFilter,
    bordereauNgapFilter,
    bordereauBranchFilter,
    pinnedClaimIds,
    branchesById,
    currentBranch,
    language,
  ]);

  const handleSelectConsultation = useCallback(
    (c: MedicalConsultation, opener?: HTMLElement | null) => {
      if (opener) setDrawerOpenerEl(opener);
      setInspectedConsultation(c);
      setActiveInspectorTab('decompte');
    },
    []
  );

  const handlePay = useCallback(
    (c: MedicalConsultation) => {
      const normalizedMethod: 'Cash' | 'BaridiMob' | 'Card' =
        paymentMethod === 'BaridiMob'
          ? 'BaridiMob'
          : paymentMethod === 'Dahabia'
          ? 'Card'
          : 'Cash';
      markConsultationPaid(c.id, normalizedMethod);
      setInspectedConsultation({ ...c, isPaid: true, paymentMethod: normalizedMethod });
    },
    [markConsultationPaid, paymentMethod]
  );

  const handlePrintReceipt = useCallback((c: MedicalConsultation) => {
    setReceiptToPrint(c);
  }, []);

  const handleTransmitBordereau = () => {
    transmitChifaBordereau();
  };

  const handleSaveCashClosure = () => {
    const trimmed = countedCash.trim();
    const counted = parseFloat(trimmed);
    if (!trimmed || !Number.isFinite(counted) || counted < 0) {
      showToast({
        type: 'warning',
        title: isAr ? 'مبلغ مطلوب' : isFr ? 'Montant requis' : 'Amount Required',
        message: isAr
          ? 'يرجى إدخال المبلغ النقدي المعدود في الصندوق'
          : isFr
          ? 'Veuillez saisir le montant des espèces comptées en caisse.'
          : 'Please enter the physically counted cash drawer amount.',
      });
      return;
    }
    const recon = reconcileMedicalDailyCash({
      consultations,
      countedCashDzd: counted,
    });
    const todayIso = new Date().toISOString().slice(0, 10);
    const existingToday = dailyClosures.find(
      (cl) => (cl.date || cl.closureDate || '').slice(0, 10) === todayIso
    );
    if (existingToday) {
      showToast({
        type: 'warning',
        title: isAr ? 'تم إغلاق الصندوق لهذا اليوم مسبقاً' : isFr ? 'Clôture déjà enregistrée' : 'Closure already exists',
        message: isAr
          ? 'يوجد إغلاق مسجل بتاريخ اليوم. يمكنك تعديل ملاحظاته من السجل أدناه.'
          : isFr
          ? 'Une clôture existe déjà pour aujourd’hui. Modifiez ses observations dans l’historique.'
          : 'A closure already exists for today. Edit its notes in the history list.',
      });
      if (!existingToday.journalEntryId && existingToday.source !== 'legacy') {
        setEditingClosure(existingToday);
        setEditingClosureNotes(existingToday.notes || '');
      }
      return;
    }
    const closure = {
      id: `closure_${crypto.randomUUID()}`,
      date: todayIso,
      closureDate: todayIso,
      closedByStaffName:
        currentUser?.fullName || (isAr ? 'الأمانة' : isFr ? 'Secrétariat' : 'Front Desk'),
      closedBySecretary:
        currentUser?.fullName || (isAr ? 'الأمانة' : isFr ? 'Secrétariat' : 'Front Desk'),
      totalConsultationsCount: recon.paidConsultationsCount,
      expectedCashDzd: recon.expectedCashDzd,
      countedCashDzd: counted,
      totalCashCollectedDzd: centimesToDzd(recon.totalCashCollectedCentimes),
      totalBaridiMobDzd: centimesToDzd(recon.totalBaridiMobCentimes),
      totalCardDzd: centimesToDzd(recon.totalCardCentimes),
      totalChifaVouchersDzd: centimesToDzd(recon.totalChifaVouchersCentimes),
      discrepancyDzd: recon.discrepancyDzd,
      status: recon.status,
      isClosed: true,
      notes: closureNotes.trim(),
      verifiedAt: new Date().toLocaleTimeString(),
      source: 'normalized' as const,
    };
    addDailyClosure(closure as any);
    setCountedCash('');
    setClosureNotes('');
  };

  const handleExportCSV = useCallback(() => {
    const headers = [
      'ID',
      'Date',
      'Ticket',
      'Patient',
      'Branch',
      'NGAP',
      `Total Fee (${businessCurrency})`,
      `Copay (${businessCurrency})`,
      `Chifa Share (${businessCurrency})`,
      'Status',
    ];
    const rows = sortedConsultations.map((c) => [
      c.id,
      c.consultationDate.split('T')[0],
      c.ticketNumber || '',
      c.patientName,
      resolveRecordBranch(c, branchesById, currentBranch, language).name,
      c.ngapCode || 'C',
      c.consultationFeeDzd,
      c.copayAmountDzd || 0,
      c.insuranceShareDzd || 0,
      c.isPaid ? 'Encaissé' : 'En attente',
    ]);
    downloadCsvSafe(`medical_billing_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast({
      type: 'info',
      title: isAr ? 'تم التصدير' : isFr ? 'Export terminé' : 'Export Complete',
      message: isAr ? 'تم تصدير سجل الفواتير' : 'Journal de facturation CSV exporté',
    });
  }, [sortedConsultations, branchesById, currentBranch, language, isAr, isFr]);

  const handleResetModalFilters = useCallback(() => {
    setBranchFilter('All');
    setCoverageFilter('All');
    setPractitionerFilter('All');
    setPaymentMethodFilter('All');
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('all');
    handleResetModalFilters();
  }, [handleResetModalFilters]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (coverageFilter !== 'All' ? 1 : 0) +
    (practitionerFilter !== 'All' ? 1 : 0) +
    (paymentMethodFilter !== 'All' ? 1 : 0);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (practitionerFilter !== 'All') {
      const doc = practitioners.find((p) => p.id === practitionerFilter);
      chips.push({
        key: 'practitioner',
        label: doc?.fullName || practitionerFilter,
        onRemove: () => setPractitionerFilter('All'),
      });
    }
    if (paymentMethodFilter !== 'All') {
      chips.push({
        key: 'paymentMethod',
        label: paymentMethodFilter === 'Card' ? 'CIB / Dahabia' : paymentMethodFilter === 'Cash' ? (isAr ? 'نقداً' : 'Espèces') : paymentMethodFilter,
        onRemove: () => setPaymentMethodFilter('All'),
      });
    }
    if (coverageFilter !== 'All') {
      chips.push({
        key: 'coverage',
        label: coverageFilter === '100' ? 'ALD 100%' : 'Régime 80%',
        onRemove: () => setCoverageFilter('All'),
      });
    }
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    return chips;
  }, [practitionerFilter, paymentMethodFilter, coverageFilter, branchFilter, practitioners, isAr, isFr]);

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'practitioner',
        label: isAr ? 'الطبيب المعالج' : isFr ? 'Praticien' : 'Practitioner',
        value: practitionerFilter,
        resetValue: 'All',
        onChange: setPractitionerFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع الأطباء' : isFr ? 'Tous' : 'All Doctors', count: consultations.length },
          ...practitioners.map((doc) => ({
            value: doc.id,
            label: doc.fullName || doc.name || doc.id,
            sublabel: doc.specialty,
          })),
        ],
      },
      {
        id: 'paymentMethod',
        label: isAr ? 'وسيلة الدفع' : isFr ? "Mode d'Encaissement" : 'Payment Method',
        value: paymentMethodFilter,
        resetValue: 'All',
        onChange: setPaymentMethodFilter,
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous' },
          { value: 'Cash', label: isAr ? 'نقداً' : 'Espèces' },
          { value: 'Card', label: 'CIB / Dahabia' },
          { value: 'BaridiMob', label: 'BaridiMob' },
        ],
      },
      ...(cnasEnabled
        ? [
            {
              id: 'coverage',
              label: isAr ? 'نسبة التأمين Chifa' : isFr ? 'Régime Chifa' : 'Chifa Tier',
              value: coverageFilter,
              resetValue: 'All',
              onChange: (val: string) => setCoverageFilter(val as 'All' | '100' | '80'),
              kind: 'segmented' as const,
              options: [
                { value: 'All', label: isAr ? 'الكل' : 'Tous' },
                { value: '80', label: '80% Standard' },
                { value: '100', label: '100% ALD' },
              ],
            },
          ]
        : []),
      {
        id: 'branch',
        label: isAr ? 'الفرع / العيادة' : isFr ? 'Branche / Clinique' : 'Branch / Clinic',
        value: branchFilter,
        resetValue: 'All',
        onChange: setBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          {
            value: 'All',
            label: isAr ? 'جميع الفروع' : isFr ? 'Toutes' : 'All Branches',
            count: consultations.length,
          },
          ...Array.from(branchCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
    ],
    [
      practitionerFilter,
      paymentMethodFilter,
      branchFilter,
      coverageFilter,
      practitioners,
      consultations.length,
      branchCounts,
      isAr,
      isFr,
      cnasEnabled,
    ]
  );

  const handleResetBordereauModalFilters = useCallback(() => {
    setBordereauCoverageFilter('All');
    setBordereauNgapFilter('All');
    setBordereauBranchFilter('All');
  }, []);

  const handleResetBordereauFilters = useCallback(() => {
    setBordereauSearch('');
    setBordereauStatusFilter('all');
    handleResetBordereauModalFilters();
  }, [handleResetBordereauModalFilters]);

  const bordereauActiveFiltersCount =
    (bordereauCoverageFilter !== 'All' ? 1 : 0) +
    (bordereauNgapFilter !== 'All' ? 1 : 0) +
    (bordereauBranchFilter !== 'All' ? 1 : 0);

  const bordereauActiveChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (bordereauCoverageFilter !== 'All') {
      chips.push({
        key: 'bordereauCoverage',
        label: bordereauCoverageFilter === '100' ? '100% ALD' : '80% Standard',
        onRemove: () => setBordereauCoverageFilter('All'),
      });
    }
    if (bordereauNgapFilter !== 'All') {
      chips.push({
        key: 'bordereauNgap',
        label: `NGAP: ${bordereauNgapFilter}`,
        onRemove: () => setBordereauNgapFilter('All'),
      });
    }
    if (bordereauBranchFilter !== 'All') {
      chips.push({
        key: 'bordereauBranch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${bordereauBranchFilter}`,
        onRemove: () => setBordereauBranchFilter('All'),
      });
    }
    return chips;
  }, [bordereauCoverageFilter, bordereauNgapFilter, bordereauBranchFilter, isAr, isFr]);

  const bordereauFilterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'bordereauCoverage',
        label: isAr ? 'نسبة التأمين Chifa' : isFr ? 'Taux Chifa' : 'Chifa Tier',
        value: bordereauCoverageFilter,
        resetValue: 'All',
        onChange: (val) => setBordereauCoverageFilter(val as 'All' | '80' | '100'),
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous' },
          { value: '80', label: '80% Standard' },
          { value: '100', label: '100% ALD' },
        ],
      },
      {
        id: 'bordereauNgap',
        label: isAr ? 'رمز العمل الطبي NGAP' : isFr ? 'Cotation NGAP' : 'NGAP Code',
        value: bordereauNgapFilter,
        resetValue: 'All',
        onChange: setBordereauNgapFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'كل الأعمال' : isFr ? 'Tous les actes' : 'All Acts', count: chifaClaims.length },
          ...Array.from(bordereauNgapCounts.entries()).map(([code, count]) => ({
            value: code,
            label: code,
            count,
          })),
        ],
      },
      {
        id: 'bordereauBranch',
        label: isAr ? 'الفرع / العيادة' : isFr ? 'Branche / Clinique' : 'Branch / Clinic',
        value: bordereauBranchFilter,
        resetValue: 'All',
        onChange: setBordereauBranchFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'جميع الفروع' : isFr ? 'Toutes' : 'All Branches', count: chifaClaims.length },
          ...Array.from(bordereauBranchCounts.entries()).map(([name, count]) => ({
            value: name,
            label: name,
            count,
          })),
        ],
      },
    ],
    [
      bordereauCoverageFilter,
      bordereauNgapFilter,
      bordereauBranchFilter,
      chifaClaims.length,
      bordereauNgapCounts,
      bordereauBranchCounts,
      isAr,
      isFr,
    ]
  );

  const columns: ColumnDefinition<MedicalConsultation>[] = useMemo(
    () => [
      {
        key: 'patientName',
        header: isAr ? 'المريض / الفحص' : 'Patient & Acte Médical',
        sortable: true,
        width: '2.4*',
        renderCell: (c) => {
          const isPinned = pinnedIds.has(c.id);
          return (
            <div className="flex items-center gap-3 min-w-0">
              <div data-sq="tile" data-sq-border="none" className="w-9 h-9 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-semibold t-small shrink-0">
                <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold t-small text-[var(--ink)] flex items-center gap-2 truncate">
                  {c.patientName}
                  {isPinned && <span className="t-small text-amber-500 font-semibold">PIN</span>}
                </div>
                <div className="t-cap text-[var(--muted)] tabular-nums truncate">
                  {c.ticketNumber ? `Ticket: ${c.ticketNumber} · ` : ''}
                  {c.ngapCode || 'C'} · {c.consultationDate.split('T')[0]}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        sortable: true,
        width: '1.5*',
        renderCell: (c) => (
          <span className="t-small font-medium text-[var(--atr-ink-2)] truncate block max-w-[140px]">
            {resolveRecordBranch(c, branchesById, currentBranch, language).name}
          </span>
        ),
      },
      {
        key: 'consultationFeeDzd',
        header: isAr ? 'الأتعاب الإجمالية' : 'Total Honoraires',
        sortable: true,
        width: '1.4*',
        renderCell: (c) => (
          <div className="tabular-nums font-semibold t-small text-[var(--ink)]">
            {formatMoney(c.consultationFeeDzd, businessCurrency)}
          </div>
        ),
      },
      {
        key: 'copayAmountDzd',
        header: isAr ? 'حصة المريض' : cnasEnabled ? 'Part Patient (TM)' : 'Part Patient',
        width: '1.4*',
        renderCell: (c) => (
          <div className="tabular-nums t-cap text-[var(--atr-ink-2)]">
            {formatMoney(c.copayAmountDzd || 0, businessCurrency)}
          </div>
        ),
      },
      ...(cnasEnabled
        ? [
            {
              key: 'insuranceShareDzd',
              header: isAr ? 'تغطية Chifa' : 'Tiers Payant Chifa',
              width: '1.4*',
              renderCell: (c: MedicalConsultation) => (
                <div className="tabular-nums t-small text-blue-600 dark:text-blue-400 font-semibold">
                  {formatMoney(c.insuranceShareDzd || 0, businessCurrency)}
                </div>
              ),
            },
          ]
        : []),
      {
        key: 'isPaid',
        header: isAr ? 'حالة التحصيل' : 'Statut Recouvrement',
        sortable: true,
        width: '1.3*',
        renderCell: (c) => (
          <span
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-semibold ${
              c.isPaid
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            {c.isPaid ? (isAr ? 'مدفوع' : 'Encaissé') : isAr ? 'معلق' : 'En attente'}
          </span>
        ),
      },
    ],
    [pinnedIds, branchesById, currentBranch, language, isAr, isFr, businessCurrency, cnasEnabled]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: consultations.length > 0,
  });

  if (showSkeleton && (consultations.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2*', minWidth: '140px' },
          { width: '2*', minWidth: '140px' },
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn={false}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {!embedded ? (
        <ScreenHeaderBar
          icon={<CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />}
          title={isAr ? 'الفوترة' : language === 'en' ? 'Billing' : 'Facturation'}
          primaryAction={
            isReadOnlyAuditor
              ? undefined
              : billingMainTab === 'bordereau' && cnasEnabled
              ? {
                  label: isAr ? 'إرسال جدول CNAS' : isFr ? 'Transmettre Bordereau' : 'Transmit Batch',
                  icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: handleTransmitBordereau,
                  dataAction: 'med-transmit-bordereau',
                }
              : billingMainTab === 'caisse'
              ? {
                  label: isAr ? 'إغلاق الصندوق' : isFr ? 'Clôturer la Caisse' : 'Close Cash Drawer',
                  icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: focusCashClosureInput,
                  dataAction: 'med-close-cash',
                }
              : billingMainTab === 'consumables'
              ? {
                  label: isAr ? 'مستهلك جديد' : isFr ? 'Nouveau Consommable' : 'New Consumable',
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: openCreateConsumableModal,
                  dataAction: 'med-new-consumable',
                }
              : undefined
          }
          secondaryActions={
            <div data-sq="ctl" data-sq-border="none" className="flex flex-wrap items-center p-[3px] bg-[var(--pod)] gap-1">
              {(
                [
                  { id: 'invoices', label: isAr ? 'الفواتير والتحصيل' : cnasEnabled ? 'Factures & Tiers-Payant' : 'Factures & Encaissements' },
                  ...(cnasEnabled ? [{ id: 'bordereau' as const, label: isAr ? 'جدول CNAS' : 'Bordereau CNAS' }] : []),
                  ...(isPractitionerSplitsEnabled ? [{ id: 'honoraires' as const, label: isAr ? 'أتعاب الأطباء' : 'Honoraires' }] : []),
                  { id: 'caisse', label: isAr ? 'إغلاق الصندوق' : 'Clôture Caisse' },
                  { id: 'consumables', label: isAr ? 'المستهلكات' : 'Consommables' },
                ] satisfies Array<{ id: 'invoices' | 'bordereau' | 'honoraires' | 'caisse' | 'consumables'; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-no-liquid="true"
                  data-sq="thumb"
                  data-sq-border="none"
                  onClick={() => setBillingMainTab(t.id)}
                  className={`px-3 py-2 t-small font-semibold cursor-pointer transition-all ${
                    billingMainTab === t.id
                      ? 'bg-[var(--card)] text-[var(--brand-text)] font-semibold'
                      : 'text-[var(--atr-ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div data-sq="ctl" data-sq-border="none" className="flex flex-wrap items-center p-[3px] bg-[var(--pod)] gap-1">
            {(
              [
                { id: 'invoices', label: isAr ? 'الفواتير والتحصيل' : cnasEnabled ? 'Factures & Tiers-Payant' : 'Factures & Encaissements' },
                ...(cnasEnabled ? [{ id: 'bordereau' as const, label: isAr ? 'جدول CNAS' : 'Bordereau CNAS' }] : []),
                ...(isPractitionerSplitsEnabled ? [{ id: 'honoraires' as const, label: isAr ? 'أتعاب الأطباء' : 'Honoraires' }] : []),
                { id: 'caisse', label: isAr ? 'إغلاق الصندوق' : 'Clôture Caisse' },
                { id: 'consumables', label: isAr ? 'المستهلكات' : 'Consommables' },
              ] satisfies Array<{ id: 'invoices' | 'bordereau' | 'honoraires' | 'caisse' | 'consumables'; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-no-liquid="true"
                data-sq="thumb"
                data-sq-border="none"
                onClick={() => setBillingMainTab(t.id)}
                className={`px-3 py-2 t-small font-semibold cursor-pointer transition-all ${
                  billingMainTab === t.id
                    ? 'bg-[var(--card)] text-[var(--brand-text)] font-semibold'
                    : 'text-[var(--atr-ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {!isReadOnlyAuditor && billingMainTab === 'bordereau' && cnasEnabled && (
            <AtriumButton
              type="button"
              variant="primary"
              size="md"
              icon={<Send size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={handleTransmitBordereau}
              data-action="med-transmit-bordereau"
            >
              {isAr ? 'إرسال جدول CNAS' : isFr ? 'Transmettre Bordereau' : 'Transmit Batch'}
            </AtriumButton>
          )}
          {!isReadOnlyAuditor && billingMainTab === 'caisse' && (
            <AtriumButton
              type="button"
              variant="primary"
              size="md"
              icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={focusCashClosureInput}
              data-action="med-close-cash"
            >
              {isAr ? 'إغلاق الصندوق' : isFr ? 'Clôturer la Caisse' : 'Close Cash Drawer'}
            </AtriumButton>
          )}
          {!isReadOnlyAuditor && billingMainTab === 'consumables' && (
            <AtriumButton
              type="button"
              variant="primary"
              size="md"
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={openCreateConsumableModal}
              data-action="med-new-consumable"
            >
              {isAr ? 'مستهلك جديد' : isFr ? 'Nouveau Consommable' : 'New Consumable'}
            </AtriumButton>
          )}
        </div>
      )}

      <ScreenKpiBanner
        heading={
          isAr ? 'مؤشرات التحصيل الطبي والتأمين' : cnasEnabled ? 'Indicateurs de Recouvrement & Tiers-Payant' : 'Indicateurs de Recouvrement Médical'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'فواتير محصلة' : 'Factures Encaissées',
          badgeText: isAr ? 'محصل' : 'Encaissé',
          count: billingCounts.paid,
          tone: 'emerald',
          isActive: statusFilter === 'paid' && billingMainTab === 'invoices',
          onToggle: () => {
            setBillingMainTab('invoices');
            setStatusFilter((prev) => (prev === 'paid' ? 'all' : 'paid'));
          },
        }}
        secondaryCard={{
          label: isAr ? 'قيد الانتظار' : 'En Attente de Règlement',
          badgeText: isAr ? 'معلق' : 'Attente',
          count: billingCounts.pending,
          tone: 'terracotta',
          isActive: statusFilter === 'pending' && billingMainTab === 'invoices',
          onToggle: () => {
            setBillingMainTab('invoices');
            setStatusFilter((prev) => (prev === 'pending' ? 'all' : 'pending'));
          },
        }}
        darkCard={{
          label: isAr ? 'المتحصلات الفعلية' : cnasEnabled ? 'Encaissements & Chifa' : 'Encaissements Réels',
          badgeCount: cnasEnabled ? totalInsurance : billingCounts.paid,
          badgeSuffix: cnasEnabled ? ` ${businessCurrency} Chifa` : ` ${isAr ? 'مدفوعة' : 'encaissées'}`,
          valueCount: totalPaid,
          valueSuffix: ` ${businessCurrency}`,
          caption: `${isAr ? 'المتبقي' : 'Reste à percevoir'}: ${formatMoney(
            Math.max(0, totalFee - totalPaid),
            businessCurrency
          )}`,
        }}
      />

      {billingMainTab === 'invoices' && (
        <ScreenPod>
          <ScreenCollectionToolbar
            title={isAr ? 'دفتر الفواتير والتحصيل الطبي' : 'Journal de Facturation & Recouvrement'}
            liveRegionText={`${sortedConsultations.length} ${isAr ? 'فاتورة' : 'factures'}`}
            language={language}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={
              isAr ? 'بحث برقم الفاتورة أو اسم المريض...' : 'Rechercher facture, patient...'
            }
            statusValue={statusFilter}
            onStatusChange={(val) => setStatusFilter(val as 'all' | 'paid' | 'pending')}
            statusOptions={[
              {
                value: 'all',
                label: isAr ? 'الكل' : isFr ? 'Toutes' : 'All',
                count: billingCounts.all,
              },
              {
                value: 'paid',
                label: isAr ? 'محصل' : isFr ? 'Encaissées' : 'Paid',
                count: billingCounts.paid,
              },
              {
                value: 'pending',
                label: isAr ? 'منتظر' : isFr ? 'Attente' : 'Pending',
                count: billingCounts.pending,
              },
            ]}
            hasActiveAdvancedFilters={activeFiltersCount > 0}
            activeFiltersCount={activeFiltersCount}
            isFilterModalOpen={isFilterModalOpen}
            filterButtonRef={filterButtonRef}
            onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewTransitionSettle={viewTransition.notifySettled}
            showViewToggle
            onExport={handleExportCSV}
            activeChips={activeChips}
            onResetAllFilters={handleResetFilters}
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
          <UniversalDataCollection
            hideToolbar
            items={sortedConsultations}
            keyExtractor={(c) => c.id}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            columns={columns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortBy(key);
              setSortDir(dir);
            }}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            isPinned={(c) => pinnedIds.has(c.id)}
            onTogglePin={(c) => handleTogglePin(c.id)}
            openItemId={activeConsultation?.id ?? null}
            onItemClick={handleSelectConsultation}
            onViewDetails={handleSelectConsultation}
            bulkSecondaryAction={{
              label: isAr ? 'تصدير' : 'Exporter CSV',
              icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: handleExportCSV,
            }}
            getRowMeta={(c): KineticRowMeta => ({
              title: c.patientName,
              subline: `${c.ticketNumber ? `${c.ticketNumber} · ` : ''}${c.ngapCode || 'C'} · ${
                c.consultationDate.split('T')[0]
              }`,
              avatarText: getInitials2(c.patientName),
              categoryLabel: c.ngapCode || 'NGAP',
              statusLabel: c.isPaid ? (isAr ? 'مدفوع' : 'Encaissé') : isAr ? 'معلق' : 'En attente',
              statusVariant: c.isPaid ? 'active' : 'warning',
              metricPrimary: formatMoney(c.consultationFeeDzd, businessCurrency),
              metricSecondary: cnasEnabled
                ? `TM: ${formatMoney(c.copayAmountDzd || 0, businessCurrency)} · Chifa: ${formatMoney(
                    c.insuranceShareDzd || 0,
                    businessCurrency
                  )}`
                : `Patient: ${formatMoney(c.copayAmountDzd || 0, businessCurrency)}`,
              isPinned: pinnedIds.has(c.id),
              detailCol1: { heading: 'NGAP', primaryText: c.ngapCode || 'C' },
              detailCol2: { heading: cnasEnabled ? 'Ticket Modérateur' : 'Part Patient', primaryText: formatMoney(c.copayAmountDzd || 0, businessCurrency) },
              detailCol3: cnasEnabled
                ? { heading: 'Part Chifa', primaryText: formatMoney(c.insuranceShareDzd || 0, businessCurrency) }
                : { heading: 'Total Honoraires', primaryText: formatMoney(c.consultationFeeDzd, businessCurrency) },
            })}
            getFanActions={(c): KineticRowFanAction<MedicalConsultation>[] => [
              ...(!isReadOnlyAuditor && !c.isPaid
                ? [
                    {
                      id: 'pay',
                      label: isAr ? 'تحصيل' : 'Encaisser',
                      icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handlePay(c),
                    },
                  ]
                : []),
              {
                id: 'print',
                label: isAr ? 'إيصال' : 'Quittance',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handlePrintReceipt(c),
              },
              {
                id: 'pin',
                label: pinnedIds.has(c.id) ? 'Détacher' : 'Épingler',
                icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handleTogglePin(c.id),
              },
            ]}
            getDetailActions={(c): KineticDetailAction[] => [
              ...(!isReadOnlyAuditor && !c.isPaid
                ? [
                    {
                      id: 'pay',
                      label: isAr ? 'تحصيل' : 'Encaisser',
                      icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => handlePay(c),
                    },
                  ]
                : []),
              {
                id: 'print',
                label: isAr ? 'إيصال' : 'Quittance',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => handlePrintReceipt(c),
              },
            ]}
            emptyTitle={isAr ? 'لا توجد فواتير' : 'Aucune consultation facturée'}
            emptyDescription={
              isAr
                ? 'تظهر الفواتير بمجرد إتمام الفحص'
                : 'Les consultations terminées apparaissent automatiquement dans ce journal'
            }
            onResetFilters={handleResetFilters}
            hasActiveFilters={searchQuery.length > 0 || activeFiltersCount > 0}
          />
          </TabTransitionPanel>
        </ScreenPod>
      )}

      {cnasEnabled && billingMainTab === 'bordereau' && (
        <ScreenPod>
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-[var(--atr-divider)]">
              <h2 className="t-label font-semibold text-[var(--ink)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>Bordereau Mensuel de Télétransmission Chifa / CNAS</span>
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={() => {
                    setCnasPrintTitle(isAr ? 'جدول CNAS / Chifa الشهري' : 'Bordereau Mensuel Chifa / CNAS');
                    setCnasPrintPages([
                      {
                        id: 'cnas_bordereau',
                        title: 'BORDEREAU DE TÉLÉTRANSMISSION CHIFA / CNAS',
                        subtitle: 'Centre de Paiement CNAS 1601 · BOR-2026-05-ALGER',
                        badgeText: `${totalClaimsCount} dossiers`,
                        qrValue: buildVerificationUrl('ATRIUM:CERT:CNAS-BOR-2026-05-ALGER'),
                        verifyUrl: buildVerificationUrl('ATRIUM:CERT:CNAS-BOR-2026-05-ALGER'),
                        barcodeValue: 'BOR-2026-05-ALGER',
                        barcodeFormat: 'code128',
                        tableHeaders: ['Dossier', 'Assuré(e)', 'Chifa', 'NGAP', 'Part CNAS', 'Ticket Mod.'],
                        tableRows: sortedChifaClaims.map((cl) => [
                          cl.id,
                          cl.patientName,
                          cl.chifaNumber,
                          `${cl.ngapCode} (${cl.coverageRate ?? cl.chifaCoveragePercent ?? 80}%)`,
                          formatMoney(cl.cnasShareDzd ?? cl.chifaShareDzd ?? 0, businessCurrency),
                          formatMoney(cl.ticketModerateurDzd ?? cl.copayPaidDzd ?? 0, businessCurrency),
                        ]),
                        footerNote: `Total Créance CNAS: ${formatMoney(totalCnasShare, businessCurrency)} · Ticket Modérateur: ${formatMoney(totalTicketModerateur, businessCurrency)}`,
                        signatureLeft: 'Direction Polyclinique',
                        signatureRight: 'Visa Centre CNAS 1601',
                      },
                    ]);
                  }}
                  className="px-3 py-2 bg-[var(--chip)] hover:bg-[var(--hover)] transition-colors t-small font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Download size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Exporter PDF CNAS</span>
                </button>
                {!isReadOnlyAuditor && (
                  <AtriumButton
                    variant="primary"
                    size="md"
                    icon={<Send size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={handleTransmitBordereau}
                  >
                    <span>Télétransmettre à la CNAS</span>
                  </AtriumButton>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] h-full">
                  <span className="t-small text-[var(--muted)] font-semibold">
                    Total Fiches Chifa
                  </span>
                  <div className="t-dialog font-semibold tabular-nums text-[var(--ink)] mt-1">
                    {totalClaimsCount} dossiers
                  </div>
                  <span className="t-small text-emerald-600 font-medium">
                    {transmittedCount} télétransmis
                  </span>
                </div>
              </div>
              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] h-full">
                  <span className="t-small text-[var(--muted)] font-semibold">
                    Total Honoraires NGAP
                  </span>
                  <div className="t-dialog font-semibold tabular-nums text-[var(--ink)] mt-1">
                    {formatMoney(totalClaimsFeeDzd, businessCurrency)}
                  </div>
                  <span className="t-cap text-[var(--muted)] tabular-nums">
                    Tarifs conventionnels
                  </span>
                </div>
              </div>
              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] h-full">
                  <span className="t-small text-[var(--muted)] font-semibold">
                    Créance Due par la CNAS
                  </span>
                  <div className="t-dialog font-semibold tabular-nums text-blue-600 dark:text-blue-400 mt-1">
                    {formatMoney(totalCnasShare, businessCurrency)}
                  </div>
                  <span className="t-small text-blue-500 font-medium">
                    À virer au compte polyclinique
                  </span>
                </div>
              </div>
              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] h-full">
                  <span className="t-small text-[var(--muted)] font-semibold">
                    Ticket Modérateur Encaissé
                  </span>
                  <div className="t-dialog font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                    {formatMoney(totalTicketModerateur, businessCurrency)}
                  </div>
                  <span className="t-cap text-[var(--muted)]">
                    Payé par les assurés
                  </span>
                </div>
              </div>
            </div>

            {chifaBordereaux.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {chifaBordereaux.map((b) => {
                  const isSettled = b.status === 'Reimbursed' || b.status === 'Settled';
                  return (
                    <div key={b.id} className="sq-elev-card">
                      <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold t-small text-[var(--ink)] tabular-nums">
                            {b.bordereauNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-[var(--r-check,6px)] t-cap font-semibold ${
                              isSettled
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                            }`}
                          >
                            {isSettled ? 'Remboursé CNAS ✓' : 'Transmis · En attente virement'}
                          </span>
                        </div>
                        <div className="t-cap text-[var(--muted)] tabular-nums flex items-center justify-between">
                          <span>{b.claimsCount} dossier(s) · Centre {b.cnasCenterCode}</span>
                          <strong className="text-blue-600 dark:text-blue-400">
                            {formatMoney(centimesToDzd(b.totalCnasCentimes), businessCurrency)}
                          </strong>
                        </div>
                        {isSettled ? (
                          <div className="t-cap text-emerald-700 dark:text-emerald-300 tabular-nums">
                            Réf: {b.settlementReference || b.bordereauNumber}
                            {b.journalEntryId ? ' · SCF 512000/411000 ✓' : ''}
                          </div>
                        ) : !isReadOnlyAuditor ? (
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              data-no-liquid="true"
                              data-sq="ctl-sm"
                              data-sq-border="none"
                              onClick={() => settleChifaBordereau(b.id)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold t-small cursor-pointer transition-colors"
                            >
                              Encaisser Virement CNAS
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <ScreenCollectionToolbar
              title={isAr ? 'كشوفات CNAS / Chifa' : 'Fiches de Télétransmission Chifa'}
              liveRegionText={`${sortedChifaClaims.length} dossiers`}
              language={language}
              searchQuery={bordereauSearch}
              onSearchChange={setBordereauSearch}
              searchPlaceholder="Rechercher assuré, N° Chifa, acte NGAP..."
              statusValue={bordereauStatusFilter}
              onStatusChange={(val) => setBordereauStatusFilter(val as 'all' | 'transmitted' | 'pending')}
              statusOptions={[
                { value: 'all', label: isAr ? 'الكل' : 'Tous', count: totalClaimsCount },
                { value: 'transmitted', label: isAr ? 'مرسلة' : 'Transmis', count: transmittedCount },
                { value: 'pending', label: isAr ? 'جاهزة' : 'Prêt envoi', count: Math.max(0, totalClaimsCount - transmittedCount) },
              ]}
              hasActiveAdvancedFilters={bordereauActiveFiltersCount > 0}
              activeFiltersCount={bordereauActiveFiltersCount}
              isFilterModalOpen={isBordereauFilterModalOpen}
              filterButtonRef={bordereauFilterButtonRef}
              onToggleFilterModal={() => setIsBordereauFilterModalOpen((prev) => !prev)}
              viewMode={bordereauViewMode}
              onViewModeChange={setBordereauViewMode}
              onViewTransitionSettle={bordereauViewTransition.notifySettled}
              showViewToggle
              onExport={() => {
                const headers = ['N° Dossier', 'Assuré(e)', 'N° Carte Chifa', 'NGAP', 'Taux %', 'Part CNAS', 'Ticket Modérateur', 'Statut'];
                const rows = sortedChifaClaims.map((claim) => {
                  const rate = claim.coverageRate ?? claim.chifaCoveragePercent ?? 80;
                  const transmitted = claim.isTransmitted ?? claim.status === 'Submitted';
                  return [
                    claim.id,
                    claim.patientName,
                    claim.chifaNumber,
                    claim.ngapCode,
                    `${rate}%`,
                    claim.cnasShareDzd ?? claim.chifaShareDzd ?? 0,
                    claim.ticketModerateurDzd ?? claim.copayPaidDzd ?? 0,
                    transmitted ? 'Transmis' : "Prêt à l'envoi",
                  ];
                });
                downloadCsvSafe(`bordereau_cnas_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
                showToast({ type: 'info', title: 'Export CNAS', message: 'Bordereau CNAS exporté en CSV' });
              }}
              activeChips={bordereauActiveChips}
              onResetAllFilters={handleResetBordereauFilters}
            />

            <TabTransitionPanel
              isSwitching={bordereauViewTransition.isSwitching}
              revealKey={bordereauViewTransition.revealKey}
              skeleton={
                <VerticalTabSkeleton
                  preset={bordereauViewMode === 'grid' ? 'collection_grid' : 'collection_table'}
                />
              }
            >
            <UniversalDataCollection
              hideToolbar
              items={sortedChifaClaims}
              keyExtractor={(claim) => claim.id}
              viewMode={displayBordereauViewMode === 'grid' ? 'grid' : 'list'}
              defaultViewMode={displayBordereauViewMode === 'grid' ? 'grid' : 'list'}
              isPinned={(claim) => pinnedClaimIds.has(claim.id)}
              onTogglePin={(claim) => handleTogglePinClaim(claim.id)}
              columns={[
                {
                  key: 'id',
                  header: 'N° Dossier',
                  width: '1.1*',
                  renderCell: (claim) => (
                    <span className="tabular-nums font-semibold t-small text-[var(--ink)]">{claim.id}</span>
                  ),
                },
                {
                  key: 'patientName',
                  header: 'Assuré(e) & Chifa',
                  width: '2.2*',
                  renderCell: (claim) => (
                    <div className="min-w-0">
                      <div className="font-semibold t-small text-[var(--ink)] truncate">{claim.patientName}</div>
                      <div className="t-cap tabular-nums text-[var(--muted)] truncate">{claim.chifaNumber}</div>
                    </div>
                  ),
                },
                {
                  key: 'ngapCode',
                  header: 'Cotation & Taux',
                  width: '1.4*',
                  renderCell: (claim) => {
                    const rate = claim.coverageRate ?? claim.chifaCoveragePercent ?? 80;
                    return (
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-semibold t-small text-[var(--brand-text)]">{claim.ngapCode}</span>
                        <span
                          className={`px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${
                            rate === 100
                              ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300'
                              : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                          }`}
                        >
                          {rate}% {rate === 100 ? 'ALD' : ''}
                        </span>
                      </div>
                    );
                  },
                },
                {
                  key: 'cnasShare',
                  header: 'Part CNAS',
                  width: '1.3*',
                  renderCell: (claim) => (
                    <span className="tabular-nums font-semibold t-small text-blue-600">
                      {formatMoney(claim.cnasShareDzd ?? claim.chifaShareDzd ?? 0, businessCurrency)}
                    </span>
                  ),
                },
                {
                  key: 'tm',
                  header: 'Ticket Mod.',
                  width: '1.2*',
                  renderCell: (claim) => (
                    <span className="tabular-nums t-cap text-[var(--atr-ink-2)]">
                      {formatMoney(claim.ticketModerateurDzd ?? claim.copayPaidDzd ?? 0, businessCurrency)}
                    </span>
                  ),
                },
                {
                  key: 'status',
                  header: 'Statut',
                  width: '1.2*',
                  renderCell: (claim) => {
                    const transmitted = claim.isTransmitted ?? claim.status === 'Submitted';
                    return (
                      <span
                        className={`px-2 py-1 rounded-[var(--r-check,6px)] t-small font-semibold ${
                          transmitted
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        }`}
                      >
                        {transmitted ? 'Transmis ✓' : "Prêt à l'envoi"}
                      </span>
                    );
                  },
                },
              ]}
              getRowMeta={(claim): KineticRowMeta => {
                const rate = claim.coverageRate ?? claim.chifaCoveragePercent ?? 80;
                const transmitted = claim.isTransmitted ?? claim.status === 'Submitted';
                const cnasShare = claim.cnasShareDzd ?? claim.chifaShareDzd ?? 0;
                const tm = claim.ticketModerateurDzd ?? claim.copayPaidDzd ?? 0;
                return {
                  title: claim.patientName,
                  subline: `${claim.id} · Chifa ${claim.chifaNumber}`,
                  avatarText: getInitials2(claim.patientName),
                  categoryLabel: `${claim.ngapCode} · ${rate}%`,
                  statusLabel: transmitted ? 'Transmis ✓' : "Prêt à l'envoi",
                  statusVariant: transmitted ? 'active' : 'warning',
                  metricPrimary: formatMoney(cnasShare, businessCurrency),
                  metricSecondary: `TM ${formatMoney(tm, businessCurrency)}`,
                  isPinned: pinnedClaimIds.has(claim.id),
                  detailCol1: {
                    heading: 'Assuré & Chifa',
                    primaryText: claim.patientName,
                    secondaryText: `Chifa ${claim.chifaNumber}`,
                  },
                  detailCol2: {
                    heading: 'Cotation NGAP & Taux',
                    primaryText: `NGAP ${claim.ngapCode} · ${rate}%`,
                    secondaryText: claim.id,
                  },
                  detailCol3: {
                    heading: 'Décompte CNAS / TM',
                    primaryText: `CNAS ${formatMoney(cnasShare, businessCurrency)}`,
                    secondaryText: `TM ${formatMoney(tm, businessCurrency)}`,
                  },
                };
              }}
              getFanActions={(claim): KineticRowFanAction[] => [
                {
                  id: 'transmit',
                  label: 'Télétransmettre',
                  icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: handleTransmitBordereau,
                },
                {
                  id: 'pdf-cnas',
                  label: 'PDF CNAS',
                  icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => {
                    const rate = claim.coverageRate ?? claim.chifaCoveragePercent ?? 80;
                    const cnasShare = claim.cnasShareDzd ?? claim.chifaShareDzd ?? 0;
                    const tm = claim.ticketModerateurDzd ?? claim.copayPaidDzd ?? 0;
                    setCnasPrintTitle(`Fiche Chifa / CNAS — ${claim.id}`);
                    setCnasPrintPages([
                      {
                        id: claim.id,
                        title: `FICHE CHIFA / CNAS — ${claim.id}`,
                        subtitle: `${claim.patientName} · Carte Chifa ${claim.chifaNumber}`,
                        badgeText: `${claim.ngapCode} · ${rate}%`,
                        qrValue: buildVerificationUrl(`ATRIUM:CERT:CHIFA-${claim.id}`),
                        verifyUrl: buildVerificationUrl(`ATRIUM:CERT:CHIFA-${claim.id}`),
                        barcodeValue: claim.id,
                        barcodeFormat: 'code128',
                        sections: [
                          {
                            heading: 'Identification Assuré(e)',
                            rows: [
                              { label: 'N° Dossier', value: claim.id },
                              { label: 'Assuré(e)', value: claim.patientName },
                              { label: 'N° Carte Chifa', value: claim.chifaNumber },
                              { label: 'Cotation NGAP', value: `${claim.ngapCode} (${rate}%)` },
                            ],
                          },
                          {
                            heading: 'Décompte Tiers-Payant',
                            rows: [
                              { label: 'Part CNAS', value: formatMoney(cnasShare, businessCurrency) },
                              { label: 'Ticket Modérateur', value: formatMoney(tm, businessCurrency) },
                              {
                                label: 'Statut',
                                value: (claim.isTransmitted ?? claim.status === 'Submitted') ? 'Transmis' : "Prêt à l'envoi",
                              },
                            ],
                          },
                        ],
                        signatureLeft: 'Cachet Polyclinique',
                        signatureRight: 'Signature Assuré(e)',
                      },
                    ]);
                  },
                },
                {
                  id: 'pin',
                  label: pinnedClaimIds.has(claim.id) ? 'Détacher' : 'Épingler',
                  icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleTogglePinClaim(claim.id),
                },
              ]}
              getDetailActions={(claim): KineticDetailAction[] => [
                {
                  id: 'transmit',
                  label: 'Télétransmettre',
                  icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: handleTransmitBordereau,
                },
                {
                  id: 'pdf-cnas',
                  label: 'PDF CNAS',
                  icon: <Download size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => {
                    const rate = claim.coverageRate ?? claim.chifaCoveragePercent ?? 80;
                    const cnasShare = claim.cnasShareDzd ?? claim.chifaShareDzd ?? 0;
                    const tm = claim.ticketModerateurDzd ?? claim.copayPaidDzd ?? 0;
                    setCnasPrintTitle(`Fiche Chifa / CNAS — ${claim.id}`);
                    setCnasPrintPages([
                      {
                        id: claim.id,
                        title: `FICHE CHIFA / CNAS — ${claim.id}`,
                        subtitle: `${claim.patientName} · Carte Chifa ${claim.chifaNumber}`,
                        badgeText: `${claim.ngapCode} · ${rate}%`,
                        qrValue: buildVerificationUrl(`ATRIUM:CERT:CHIFA-${claim.id}`),
                        verifyUrl: buildVerificationUrl(`ATRIUM:CERT:CHIFA-${claim.id}`),
                        barcodeValue: claim.id,
                        barcodeFormat: 'code128',
                        sections: [
                          {
                            heading: 'Identification Assuré(e)',
                            rows: [
                              { label: 'N° Dossier', value: claim.id },
                              { label: 'Assuré(e)', value: claim.patientName },
                              { label: 'N° Carte Chifa', value: claim.chifaNumber },
                              { label: 'Cotation NGAP', value: `${claim.ngapCode} (${rate}%)` },
                            ],
                          },
                          {
                            heading: 'Décompte Tiers-Payant',
                            rows: [
                              { label: 'Part CNAS', value: formatMoney(cnasShare, businessCurrency) },
                              { label: 'Ticket Modérateur', value: formatMoney(tm, businessCurrency) },
                              {
                                label: 'Statut',
                                value: (claim.isTransmitted ?? claim.status === 'Submitted') ? 'Transmis' : "Prêt à l'envoi",
                              },
                            ],
                          },
                        ],
                        signatureLeft: 'Cachet Polyclinique',
                        signatureRight: 'Signature Assuré(e)',
                      },
                    ]);
                  },
                },
                {
                  id: 'pin',
                  label: pinnedClaimIds.has(claim.id) ? 'Détacher' : 'Épingler',
                  icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => handleTogglePinClaim(claim.id),
                },
              ]}
              emptyTitle="Aucun dossier Chifa"
              emptyDescription="Aucune fiche ne correspond à votre recherche"
              onResetFilters={handleResetBordereauFilters}
              hasActiveFilters={bordereauSearch.trim().length > 0 || bordereauStatusFilter !== 'all' || bordereauActiveFiltersCount > 0}
            />
            </TabTransitionPanel>
          </div>
        </ScreenPod>
      )}

      {isPractitionerSplitsEnabled && billingMainTab === 'honoraires' && (
        <ScreenPod>
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-[var(--atr-divider)]">
              <h2 className="t-label font-semibold text-[var(--ink)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>Rétrocession des Honoraires Médicaux &amp; Quotes-parts Polyclinique</span>
              </h2>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl-sm"
                  data-sq-border="none"
                  onClick={handleExportCSV}
                  className="px-3 py-2 bg-[var(--chip)] hover:bg-[var(--hover)] transition-colors t-small font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Download size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Bordereau Comptable CSV</span>
                </button>
                <ListAdvancedMenuButton language={language} />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {practitionerTurnovers.map((row) => {
                const doc = row.practitioner;
                const docName = doc.fullName || doc.name || 'Dr. Praticien';
                const docRoom = doc.roomNumber || doc.cabinetRoom || 'Cabinet 1';
                const docShare = row.commissionRatePercent;
                const grossTurnover = centimesToDzd(row.grossTurnoverCentimes);
                const doctorPayout = centimesToDzd(row.doctorPayoutCentimes);
                const polyclinicRetention = centimesToDzd(row.polyclinicShareCentimes);
                const alreadyPaidDzd = centimesToDzd(row.alreadyPaidCentimes);
                const pendingDzd = centimesToDzd(row.pendingPayoutCentimes);
                const canIssue = !isReadOnlyAuditor && row.pendingPayoutCentimes > 0;
                return (
                  <div key={doc.id} className="sq-elev-card">
                    <div
                      data-sq="card"
                      data-sq-border="none"
                      className="p-4 bg-[var(--card)] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-semibold t-small text-[var(--ink)] truncate">
                            {docName}
                          </h3>
                          <p className="t-cap text-[var(--muted)] truncate">
                            {doc.specialty} · {row.consultationsCount} acte(s)
                          </p>
                        </div>
                        <span className="px-2 py-1 rounded-full bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold t-small tabular-nums shrink-0">
                          {docShare}% Rétrocession
                        </span>
                      </div>
                      <div data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--panel)] space-y-2 t-cap tabular-nums">
                        <div className="flex justify-between text-[var(--muted)]">
                          <span>Chiffre d&apos;affaires brut:</span>
                          <span className="font-semibold text-[var(--ink)]">
                            {formatMoney(grossTurnover, businessCurrency)}
                          </span>
                        </div>
                        <div className="flex justify-between text-emerald-600">
                          <span>Net Médecin ({docShare}%):</span>
                          <span className="font-semibold">{formatMoney(doctorPayout, businessCurrency)}</span>
                        </div>
                        <div className="flex justify-between text-[var(--muted)] t-cap">
                          <span>Quote-part Polyclinique:</span>
                          <span>{formatMoney(polyclinicRetention, businessCurrency)}</span>
                        </div>
                        <div className="flex justify-between text-[var(--muted)] t-cap border-t border-[var(--atr-divider)] pt-1.5">
                          <span>Déjà réglé / Reste à payer:</span>
                          <span className="font-semibold">
                            {formatMoney(alreadyPaidDzd, businessCurrency)} / {formatMoney(pendingDzd, businessCurrency)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="t-cap text-[var(--muted)] tabular-nums">
                          Cabinet: {docRoom}
                        </span>
                        <button
                          type="button"
                          disabled={!canIssue}
                          data-no-liquid="true"
                          data-sq="ctl-sm"
                          data-sq-border="none"
                          onClick={() => issueDoctorPayout({ practitionerId: doc.id })}
                          className={`px-2.5 py-1 font-semibold t-small transition-colors ${
                            canIssue
                              ? 'bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] cursor-pointer'
                              : 'bg-[var(--chip)] text-[var(--muted)] cursor-not-allowed'
                          }`}
                        >
                          {canIssue
                            ? 'Émettre Règlement'
                            : alreadyPaidDzd > 0
                            ? 'Réglé ✓'
                            : 'Aucun solde'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </ScreenPod>
      )}

      {billingMainTab === 'caisse' && (
        <ScreenPod>
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 pb-2 border-b border-[var(--atr-divider)]">
              <h2 className="t-label font-semibold text-[var(--ink)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><Coins size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>Feuille de Caisse Journalière &amp; Clôture Secrétariat</span>
              </h2>
              <ListAdvancedMenuButton language={language} />
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--panel)]">
                <span className="t-cap text-[var(--muted)] block">Espèces Attendues</span>
                <strong className="t-label font-semibold tabular-nums text-[var(--ink)]">
                  {formatMoney(centimesToDzd(dailyCashSummary.totalCashCollectedCentimes), businessCurrency)}
                </strong>
              </div>
              <div data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--panel)]">
                <span className="t-cap text-[var(--muted)] block">BaridiMob</span>
                <strong className="t-label font-semibold tabular-nums text-[var(--ink)]">
                  {formatMoney(centimesToDzd(dailyCashSummary.totalBaridiMobCentimes), businessCurrency)}
                </strong>
              </div>
              <div data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--panel)]">
                <span className="t-cap text-[var(--muted)] block">Carte / Dahabia</span>
                <strong className="t-label font-semibold tabular-nums text-[var(--ink)]">
                  {formatMoney(centimesToDzd(dailyCashSummary.totalCardCentimes), businessCurrency)}
                </strong>
              </div>
              {cnasEnabled && (
                <div data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--panel)]">
                  <span className="t-cap text-[var(--muted)] block">Tiers-Payant Chifa</span>
                  <strong className="t-label font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                    {formatMoney(centimesToDzd(dailyCashSummary.totalChifaVouchersCentimes), businessCurrency)}
                  </strong>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] space-y-4 t-cap">
                  <h3 className="font-semibold text-[var(--ink)] t-small">
                    Comptage Physique du Tiroir Caisse (Aujourd&apos;hui)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--panel)]">
                      <span className="t-small text-[var(--muted)] font-semibold">
                        Espèces Attendues (Système)
                      </span>
                      <div className="t-dialog font-semibold tabular-nums text-[var(--ink)] mt-1">
                        {formatMoney(expectedCashTotal, businessCurrency)}
                      </div>
                      <span className="t-cap text-[var(--muted)]">
                        {dailyCashSummary.paidConsultationsCount} consultation(s) réglée(s)
                      </span>
                    </div>
                    <div ref={countedCashContainerRef} data-sq="ctl" data-sq-border="none" className="p-3 bg-[var(--panel)] space-y-2">
                      <LabelInput
                        field="countedCash"
                        width="100%"
                        height={40}
                        corner={12}
                        label={`Espèces Comptées Physiquement (${businessCurrency})`}
                        type="number"
                        placeholder={String(Math.round(expectedCashTotal))}
                        value={countedCash}
                        onChange={setCountedCash}
                      />
                      {countedCash.trim() !== '' && Number.isFinite(parseFloat(countedCash)) && (() => {
                        const diff = parseFloat(countedCash) - expectedCashTotal;
                        return (
                          <span
                            className={`t-small font-semibold block ${
                              diff === 0
                                ? 'text-emerald-600'
                                : diff > 0
                                ? 'text-blue-600'
                                : 'text-rose-600'
                            }`}
                          >
                            Écart: {diff >= 0 ? `+${diff}` : diff} {businessCurrency}{' '}
                            {diff === 0
                              ? '(Caisse Juste ✓)'
                              : diff > 0
                              ? '(Excédent)'
                              : '(Déficit de caisse)'}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                  <LabelTextarea
                    field="closureNotes"
                    width="100%"
                    corner={12}
                    label="Observations et Justificatifs"
                    placeholder={isAr ? 'ملاحظات وإثباتات الإغلاق...' : isFr ? 'Observations et justificatifs (ex: Caisse équilibrée)...' : 'Cash closure observations and notes...'}
                    value={closureNotes}
                    onChange={setClosureNotes}
                    rows={3}
                  />
                  {!isReadOnlyAuditor && (
                    <div className="flex justify-end pt-2">
                      <Button
                        tone="accent"
                        size={40}
                        leading={<Check size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={handleSaveCashClosure}
                      >
                        Valider &amp; Signer la Clôture de Caisse
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] space-y-3 t-cap">
                  <h3 className="font-semibold text-[var(--ink)] t-small">
                    Historique des Clôtures de Caisse
                  </h3>
                  <div className="space-y-2">
                    {dailyClosures.map((cl) => {
                      const isLockedClosure = Boolean(cl.journalEntryId) || cl.source === 'legacy';
                      return (
                      <div
                        key={cl.id}
                        data-sq="ctl"
                        data-sq-border="none"
                        className="p-3 bg-[var(--panel)] space-y-1.5 t-cap"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[var(--ink)] tabular-nums">
                              {cl.date || cl.closureDate}
                            </span>
                            {isLockedClosure && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--chip)] text-[var(--muted)] text-[10px] font-semibold"
                                title={
                                  cl.source === 'legacy'
                                    ? isAr ? 'أرشيف قديم للقراءة فقط' : 'Archive historique en lecture seule'
                                    : isAr ? 'مقيد محاسبياً' : 'Écriture comptable générée'
                                }
                              >
                                <Lock size={10} strokeWidth={2.2} aria-hidden="true" />
                                {cl.source === 'legacy' ? 'Legacy' : 'SCF'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="t-cap text-[var(--muted)] tabular-nums">
                              {cl.verifiedAt || '17:30'}
                            </span>
                            {!isReadOnlyAuditor && !isLockedClosure && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingClosure(cl);
                                    setEditingClosureNotes(cl.notes || '');
                                  }}
                                  className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] cursor-pointer"
                                  aria-label={isAr ? 'تعديل الملاحظات' : 'Modifier les observations'}
                                  title={isAr ? 'تعديل الملاحظات' : 'Modifier les observations'}
                                >
                                  <Edit3 size={12} strokeWidth={2} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteCashClosure(cl.id)}
                                  className="p-1 rounded-md text-[var(--danger-fg)] hover:bg-[var(--danger-bg)] cursor-pointer"
                                  aria-label={isAr ? 'حذف الإغلاق' : 'Supprimer la clôture'}
                                  title={isAr ? 'حذف الإغلاق' : 'Supprimer la clôture'}
                                >
                                  <Trash2 size={12} strokeWidth={2} aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between t-cap tabular-nums text-[var(--atr-ink-2)]">
                          <span>
                            Compté:{' '}
                            {formatMoney(
                              cl.countedCashDzd ?? cl.actualCashInDrawerDzd ?? 0,
                              businessCurrency
                            )}
                          </span>
                          <span
                            className={
                              cl.discrepancyDzd === 0
                                ? 'text-emerald-600 font-semibold'
                                : 'text-rose-600 font-semibold'
                            }
                          >
                            Écart:{' '}
                            {cl.discrepancyDzd >= 0
                              ? `+${cl.discrepancyDzd}`
                              : cl.discrepancyDzd}{' '}
                            {businessCurrency}
                          </span>
                        </div>
                        <p className="t-cap text-[var(--muted)] italic">
                          &ldquo;{cl.notes || 'Clôture normale'}&rdquo; —{' '}
                          {cl.closedBySecretary || cl.closedByStaffName || 'Secrétariat'}
                        </p>
                      </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ScreenPod>
      )}

      {billingMainTab === 'consumables' && (
        <ScreenPod>
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h3 className="font-semibold t-label text-[var(--ink)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {isAr
                    ? 'المخزون والمستهلكات السريرية'
                    : 'Pharmacie Interne & Consommables de Soins'}
                </span>
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <span className="t-small font-semibold px-3 py-1 rounded-full bg-[var(--chip)] text-[var(--atr-ink-2)]">
                  {consumables.length} {isAr ? 'عنصر مراقب' : 'fournitures tracées'}
                </span>
                <ListAdvancedMenuButton language={language} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {consumables.map((item) => {
                const currentStock = item.currentStockUnits ?? item.currentStock ?? 0;
                const threshold = item.reorderThresholdUnits ?? item.minStockAlert ?? 10;
                const isCritical = currentStock <= threshold;
                const code = item.itemCode ?? item.id;
                const expiryInfo = evaluateConsumableExpiryAlerts(item);
                const lotsList = getNormalizedConsumableLots(item);
                const lotInput = restockLotById[item.id] ?? '';
                const expiryInput = restockExpiryById[item.id] ?? '';
                return (
                  <div key={item.id} className="sq-elev-card">
                    <div
                      data-sq="card"
                      data-sq-border="none"
                      className="p-4 bg-[var(--card)] flex flex-col justify-between space-y-3 transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="t-small tabular-nums text-[var(--muted)] block font-semibold">
                            {code} · {item.category}
                          </span>
                          <h4 className="font-semibold t-label text-[var(--ink)] mt-0.5">
                            {item.name}
                          </h4>
                        </div>
                        {expiryInfo.expiredStockUnits > 0 ? (
                          <span className="t-small font-semibold px-2 py-1 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                            Lot Périmé ({expiryInfo.expiredStockUnits})
                          </span>
                        ) : expiryInfo.expiringSoonLots.length > 0 ? (
                          <span className="t-small font-semibold px-2 py-1 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300">
                            DLC Proche
                          </span>
                        ) : isCritical ? (
                          <span className="t-small font-semibold px-2 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 animate-pulse">
                            Seuil Critique
                          </span>
                        ) : (
                          <span className="t-small font-semibold px-2 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                            Stock FEFO OK
                          </span>
                        )}
                      </div>
                      <div data-sq="ctl" data-sq-border="none" className="grid grid-cols-2 gap-2 p-3 bg-[var(--panel)] t-cap">
                        <div>
                          <span className="t-small text-[var(--muted)] font-semibold block">
                            Stock Valide FEFO
                          </span>
                          <div className="flex items-baseline gap-1 mt-0.5">
                            <span
                              className={`t-dialog font-semibold tabular-nums ${
                                isCritical ? 'text-rose-600' : 'text-[var(--ink)]'
                              }`}
                            >
                              {expiryInfo.validStockUnits}
                            </span>
                            <span className="t-cap text-[var(--muted)]">
                              {item.unit}
                            </span>
                          </div>
                        </div>
                        <div>
                          <span className="t-small text-[var(--muted)] font-semibold block">
                            DLC Prochaine / Seuil
                          </span>
                          <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
                            <span className="t-small font-semibold text-[var(--atr-ink-2)]">
                              {expiryInfo.nearestValidExpiryDate || '—'}
                            </span>
                            <span className="t-cap text-[var(--muted)]">
                              (min {threshold})
                            </span>
                          </div>
                        </div>
                      </div>
                      {lotsList.length > 0 && (
                        <div className="t-cap text-[var(--muted)] tabular-nums flex flex-wrap gap-1.5">
                          {lotsList.slice(0, 3).map((lot, idx) => (
                            <span
                              key={`${lot.lotNumber}-${idx}`}
                              className="px-2 py-0.5 bg-[var(--chip)] rounded-[var(--r-check,6px)]"
                            >
                              {lot.lotNumber}: {lot.quantity} ({lot.expiryDate || 'N/A'})
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          aria-label={`Numéro de lot ${item.name}`}
                          placeholder="Lot réappro..."
                          value={lotInput}
                          onChange={(e) =>
                            setRestockLotById((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 t-cap bg-[var(--pod)] rounded-[var(--r-ctl-sm,10px)] text-[var(--ink)] outline-none"
                        />
                        <input
                          type="date"
                          aria-label={`Date d'expiration ${item.name}`}
                          value={expiryInput}
                          onChange={(e) =>
                            setRestockExpiryById((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 t-cap bg-[var(--pod)] rounded-[var(--r-ctl-sm,10px)] text-[var(--ink)] outline-none tabular-nums"
                        />
                      </div>
                      <div className="w-full bg-[var(--chip)] h-1.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            isCritical ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(8, (currentStock / (threshold * 2.5)) * 100)
                            )}%`,
                          }}
                        />
                      </div>
                      {!isReadOnlyAuditor && (
                        <div className="pt-2 border-t border-[var(--atr-divider)] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              data-no-liquid="true"
                              data-sq="ctl-sm"
                              data-sq-border="none"
                              onClick={() => {
                                depleteConsumable(code, 1);
                              }}
                              className="px-2 py-1 t-cap bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                              title="Déduire selon priorité FEFO"
                            >
                              -1 FEFO
                            </button>
                            <button
                              type="button"
                              data-no-liquid="true"
                              data-sq="ctl-sm"
                              data-sq-border="none"
                              onClick={() => openEditConsumableModal(item)}
                              className="p-1.5 t-cap bg-[var(--chip)] text-[var(--atr-ink-2)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                              aria-label={isAr ? 'تعديل المستهلك' : isFr ? 'Modifier le consommable' : 'Edit consumable'}
                              title={isAr ? 'تعديل' : isFr ? 'Modifier' : 'Edit'}
                            >
                              <Edit3 size={14} strokeWidth={2} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              data-no-liquid="true"
                              data-sq="ctl-sm"
                              data-sq-border="none"
                              onClick={() => deleteConsumable(item.id)}
                              className="p-1.5 t-cap bg-[var(--chip)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)] transition-colors cursor-pointer"
                              aria-label={isAr ? 'حذف المستهلك' : 'Supprimer le consommable'}
                              title={isAr ? 'حذف' : 'Supprimer'}
                            >
                              <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                          <button
                            type="button"
                            data-no-liquid="true"
                            data-sq="ctl-sm"
                            data-sq-border="none"
                            onClick={() => {
                              restockConsumable(code, 50, {
                                lotNumber: lotInput || undefined,
                                expiryDate: expiryInput || undefined,
                              });
                              setRestockLotById((prev) => ({ ...prev, [item.id]: '' }));
                              setRestockExpiryById((prev) => ({ ...prev, [item.id]: '' }));
                            }}
                            className="px-2.5 py-1 t-small bg-[var(--pri)] text-[var(--on-pri)] font-semibold hover:bg-[#b0674b] transition-colors cursor-pointer"
                          >
                            +50 Réappro
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </ScreenPod>
      )}

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={sortedConsultations.length}
        entityPluralLabel={isAr ? 'فاتورة' : 'factures'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={handleResetModalFilters}
        sections={filterSections}
      />

      <KineticFilterModal
        isOpen={isBordereauFilterModalOpen}
        onClose={() => setIsBordereauFilterModalOpen(false)}
        triggerRef={bordereauFilterButtonRef}
        language={language}
        displayCount={sortedChifaClaims.length}
        entityPluralLabel={isAr ? 'ملفات شفاء' : 'dossiers Chifa'}
        hasActiveFilters={bordereauActiveFiltersCount > 0}
        onResetFilters={handleResetBordereauModalFilters}
        sections={bordereauFilterSections}
      />

      <KineticSlideOverInspector
        isOpen={!!activeConsultation}
        item={activeConsultation}
        allItems={sortedConsultations}
        keyExtractor={(c) => c.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeConsultation?.patientName || ''}
        subtitle={
          activeConsultation
            ? `Réf: ${activeConsultation.id} · ${activeConsultation.ngapCode || 'C'}`
            : ''
        }
        avatarText={activeConsultation ? getInitials2(activeConsultation.patientName) : 'FC'}
        avatarColor="var(--pri)"
        categoryLabel={isAr ? 'فوترة طبية' : isFr ? 'FACTURATION CLINIQUE' : 'MEDICAL BILLING'}
        branchName={
          activeConsultation
            ? resolveRecordBranch(activeConsultation, branchesById, currentBranch, language).name
            : ''
        }
        statusLabel={
          activeConsultation?.isPaid
            ? isAr
              ? 'مدفوع'
              : 'Encaissé'
            : isAr
            ? 'معلق'
            : 'En attente'
        }
        statusClassName={activeConsultation?.isPaid ? MEMBER_PILL_OK : MEMBER_PILL_WARN}
        tabs={[
          { id: 'decompte', label: isAr ? 'البيان المالي' : isFr ? 'Décompte' : 'Breakdown' },
          ...(cnasEnabled ? [{ id: 'tiers_payant', label: isAr ? 'الشفاء Chifa' : 'Chifa & NGAP' }] : []),
          { id: 'actions', label: isAr ? 'الإجراءات' : 'Actions' },
        ]}
        activeTab={activeInspectorTab}
        onTabChange={setActiveInspectorTab}
        onSelectItem={(c) => handleSelectConsultation(c)}
        onClose={() => setInspectedConsultation(null)}
        renderBody={(consultation, tab) => (
          <div className="space-y-5">
            {tab === 'decompte' && (
              <>
                <InspectorSection
                  title={isAr ? 'إجراءات سريعة' : 'Actions rapides'}
                  index={0}
                >
                  <InspectorQuickActions
                    actions={[
                      ...(!isReadOnlyAuditor && !consultation.isPaid
                        ? [
                            {
                              id: 'pay',
                              label: isAr ? 'تحصيل' : `Encaisser (${paymentMethod})`,
                              icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => handlePay(consultation),
                            },
                          ]
                        : []),
                      {
                        id: 'print',
                        label: isAr ? 'إيصال' : 'Quittance',
                        icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => handlePrintReceipt(consultation),
                      },
                      {
                        id: 'pin',
                        label: pinnedIds.has(consultation.id) ? 'Détacher' : 'Épingler',
                        icon: <Pin size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: () => handleTogglePin(consultation.id),
                      },
                    ]}
                  />
                </InspectorSection>

                <InspectorSection
                  title={isAr ? 'تفاصيل الأتعاب' : 'Ventilation des Honoraires'}
                  index={1}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'المبلغ الإجمالي' : 'Montant Total Acte'}
                      value={formatMoney(consultation.consultationFeeDzd, businessCurrency)}
                      mono
                    />
                    <InspectorKeyValue
                      label={isAr ? 'حصة المريض' : cnasEnabled ? 'Ticket Modérateur (Part Patient)' : 'Part Patient'}
                      value={formatMoney(consultation.copayAmountDzd ?? 0, businessCurrency)}
                      mono
                    />
                    {cnasEnabled && (
                      <InspectorKeyValue
                        label={isAr ? 'تغطية CNAS / Chifa' : 'Prise en charge CNAS/CASNOS'}
                        value={formatMoney(consultation.insuranceShareDzd ?? 0, businessCurrency)}
                        mono
                      />
                    )}
                    <InspectorKeyValue
                      label={isAr ? 'حالة التحصيل' : "Statut d'encaissement"}
                      value={consultation.isPaid ? 'Règlement effectué ✓' : 'Solde débiteur'}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection
                  title={isAr ? 'وسيلة الدفع' : "Mode d'encaissement"}
                  index={2}
                >
                  <div className="grid grid-cols-3 gap-2">
                    {(['Cash', 'Dahabia', 'BaridiMob'] as const).map((method) => (
                      <button
                        key={method}
                        type="button"
                        data-no-liquid="true"
                        data-sq="ctl"
                        data-sq-border="none"
                        onClick={() => setPaymentMethod(method)}
                        className={`py-2 px-2 text-center t-small font-semibold transition-all cursor-pointer ${
                          paymentMethod === method
                            ? 'bg-[var(--atr-hl)] text-[var(--brand-text)]'
                            : 'bg-[var(--chip)] text-[var(--atr-ink-2)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                  {!isReadOnlyAuditor && !consultation.isPaid && (
                    <div className="mt-3">
                      <InspectorWideButton
                        label={`Encaisser via ${paymentMethod}`}
                        icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                        tone="accent"
                        onClick={() => handlePay(consultation)}
                      />
                    </div>
                  )}
                </InspectorSection>
              </>
            )}

            {tab === 'tiers_payant' && (
              <InspectorSection
                title="Convention Tiers-Payant Chifa"
                index={0}
              >
                <InspectorCard>
                  <InspectorKeyValue
                    label="Protocole"
                    value="Télétransmission dématérialisée CNAS Algérie"
                  />
                  <InspectorKeyValue
                    label="Cotation NGAP"
                    value={consultation.ngapCode || 'C (Médecine Générale)'}
                    mono
                  />
                  <InspectorKeyValue
                    label="Numéro Ticket Triage"
                    value={consultation.ticketNumber || 'T-102'}
                    mono
                  />
                  <InspectorKeyValue
                    label="Taux de couverture"
                    value={
                      consultation.copayAmountDzd === 0
                        ? '100% (ALD Exonéré)'
                        : '80% Régime Standard'
                    }
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            )}

            {tab === 'actions' && (
              <InspectorSection
                title={isAr ? 'الطباعة والإجراءات' : 'Quittance & Suivi'}
                index={0}
              >
                <div className="space-y-2">
                  <InspectorWideButton
                    label="Imprimer quittance patient"
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="accent"
                    onClick={() => handlePrintReceipt(consultation)}
                  />
                  <InspectorWideButton
                    label={pinnedIds.has(consultation.id) ? 'Détacher' : 'Épingler la facture'}
                    icon={<Pin size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => handleTogglePin(consultation.id)}
                  />
                </div>
                <div className="pt-3">
                  <EntityAttachmentsPod
                    entityType="medical_patient"
                    entityId={consultation.patientId || consultation.id}
                    entityLabel={consultation.patientName}
                    compact
                  />
                </div>
              </InspectorSection>
            )}
          </div>
        )}
      />

      <PrintSheetModal
        isOpen={Boolean(cnasPrintPages)}
        onClose={() => setCnasPrintPages(null)}
        language={language}
        format="a4"
        docTypeKey="med_consult"
        title={cnasPrintTitle}
        pages={cnasPrintPages || []}
      />

      <PrintSheetModal
        isOpen={Boolean(receiptToPrint)}
        onClose={() => setReceiptToPrint(null)}
        language={language}
        format="80mm"
        docTypeKey="med_consult"
        title={isAr ? 'إيصال الدفع الطبي' : 'Quittance d’Honoraires Médicaux'}
        subtitle={receiptToPrint ? `${receiptToPrint.ticketNumber || receiptToPrint.id} · ${receiptToPrint.patientName}` : undefined}
        pages={
          receiptToPrint
            ? [
                {
                  id: receiptToPrint.id,
                  title: `QUITTANCE ${receiptToPrint.ticketNumber || receiptToPrint.id}`,
                  subtitle: receiptToPrint.patientName,
                  badgeText: receiptToPrint.isPaid ? (isAr ? 'مسدد' : 'Encaissé') : (isAr ? 'معلق' : 'En attente'),
                  qrValue: buildVerificationUrl(signedReceiptToken || `ATRIUM:INV:${receiptToPrint.id}`),
                  verifyUrl: buildVerificationUrl(signedReceiptToken || `ATRIUM:INV:${receiptToPrint.id}`),
                  barcodeValue: receiptToPrint.ticketNumber || receiptToPrint.id,
                  barcodeFormat: 'code128',
                  sections: [
                    {
                      heading: isAr ? 'تفاصيل الأتعاب' : 'Ventilation Financière',
                      rows: [
                        { label: 'Acte NGAP', value: receiptToPrint.ngapCode || 'C' },
                        { label: 'Date', value: receiptToPrint.consultationDate.split('T')[0] },
                        { label: 'Honoraires Totaux', value: formatMoney(receiptToPrint.consultationFeeDzd, businessCurrency) },
                        { label: cnasEnabled ? 'Ticket Modérateur' : 'Part Patient', value: formatMoney(receiptToPrint.copayAmountDzd || 0, businessCurrency) },
                        ...(cnasEnabled ? [{ label: 'Tiers-Payant Chifa', value: formatMoney(receiptToPrint.insuranceShareDzd || 0, businessCurrency) }] : []),
                      ],
                    },
                  ],
                  footerNote: isAr ? 'وثيقة محررة إلكترونياً وقابلة للتحقق عبر QR' : 'Quittance certifiée vérifiable par QR code.',
                },
              ]
            : []
        }
      />
      <KineticModalShell
        isOpen={isConsumableModalOpen}
        onClose={() => {
          if (!isSavingConsumable) {
            setIsConsumableModalOpen(false);
            setEditingConsumable(null);
          }
        }}
        maxWidthClass="max-w-xl"
      >
        <div className="flex flex-col max-h-[90dvh] bg-[var(--atr-pop)] text-[var(--ink)]">
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <h3 className="t-h3 font-bold">
              {editingConsumable
                ? isAr ? 'تعديل المستهلك الطبي' : isFr ? 'Modifier le Consommable' : 'Edit Consumable'
                : isAr ? 'مستهلك طبي جديد' : isFr ? 'Nouveau Consommable' : 'New Consumable'}
            </h3>
            <button
              type="button"
              onClick={() => setIsConsumableModalOpen(false)}
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] cursor-pointer"
              aria-label={isAr ? 'إغلاق' : isFr ? 'Fermer' : 'Close'}
            >
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <LabelInput
                field={isAr ? 'رمز SKU' : isFr ? 'Code Article (SKU)' : 'Item Code (SKU)'}
                value={consumableForm.itemCode}
                onChange={(v) => setConsumableForm((p) => ({ ...p, itemCode: v }))}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelInput
                field={isAr ? 'الاسم / الوصف' : isFr ? 'Désignation' : 'Item Name'}
                value={consumableForm.name}
                onChange={(v) => setConsumableForm((p) => ({ ...p, name: v }))}
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelSelect
                field={isAr ? 'الفئة' : isFr ? 'Catégorie' : 'Category'}
                value={consumableForm.category}
                onChange={(v) =>
                  setConsumableForm((p) => ({
                    ...p,
                    category: v as ClinicConsumableItem['category'],
                  }))
                }
                options={[
                  { value: 'Injection', label: 'Injection' },
                  { value: 'Pansement & Suture', label: 'Pansement & Suture' },
                  { value: 'Hygiène & Protection', label: 'Hygiène & Protection' },
                  { value: 'Diagnostics Rapides', label: 'Diagnostics Rapides' },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'وحدة القياس' : isFr ? 'Unité' : 'Unit'}
                value={consumableForm.unit}
                onChange={(v) => setConsumableForm((p) => ({ ...p, unit: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'المخزون الحالي' : isFr ? 'Stock Actuel' : 'Current Stock'}
                type="number"
                value={consumableForm.currentStock}
                onChange={(v) => setConsumableForm((p) => ({ ...p, currentStock: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'حد التنبيه الأدنى' : isFr ? 'Seuil d’Alerte' : 'Alert Threshold'}
                type="number"
                value={consumableForm.minStockAlert}
                onChange={(v) => setConsumableForm((p) => ({ ...p, minStockAlert: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? `تكلفة الوحدة (${businessCurrency})` : `Coût Unitaire (${businessCurrency})`}
                type="number"
                value={consumableForm.unitCostDzd}
                onChange={(v) => setConsumableForm((p) => ({ ...p, unitCostDzd: v }))}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field={isAr ? 'رقم الدفعة (Lot)' : isFr ? 'N° de Lot (FEFO)' : 'Lot Number (FEFO)'}
                value={consumableForm.lotNumber}
                onChange={(v) => setConsumableForm((p) => ({ ...p, lotNumber: v }))}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              field={isAr ? 'تاريخ انتهاء الصلاحية' : isFr ? 'Date de Péremption (DLC)' : 'Expiry Date'}
              type="date"
              value={consumableForm.expiryDate}
              onChange={(v) => setConsumableForm((p) => ({ ...p, expiryDate: v }))}
              width="100%"
              height={40}
              corner={12}
            />
          </div>
          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <Button
              type="button"
              tone="soft"
              size={40}
              disabled={isSavingConsumable}
              onClick={() => {
                setIsConsumableModalOpen(false);
                setEditingConsumable(null);
              }}
            >
              {isAr ? 'إلغاء' : isFr ? 'Annuler' : 'Cancel'}
            </Button>
            <Button
              type="button"
              tone="accent"
              size={40}
              disabled={isSavingConsumable}
              onClick={handleSaveConsumable}
            >
              {editingConsumable
                ? isAr ? 'حفظ التعديلات' : isFr ? 'Enregistrer' : 'Save Changes'
                : isAr ? 'إضافة المستهلك' : isFr ? 'Ajouter' : 'Add Consumable'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(editingClosure)}
        onClose={() => setEditingClosure(null)}
        maxWidthClass="max-w-md"
      >
        {editingClosure && (
          <div className="bg-[var(--atr-pop)] text-[var(--ink)] p-6 space-y-4">
            <h3 className="t-h3 font-bold">
              {isAr
                ? `تعديل ملاحظات إغلاق ${editingClosure.date || editingClosure.closureDate}`
                : isFr
                ? `Observations — Clôture ${editingClosure.date || editingClosure.closureDate}`
                : `Closure Notes — ${editingClosure.date || editingClosure.closureDate}`}
            </h3>
            <LabelTextarea
              field="editingClosureNotes"
              width="100%"
              corner={12}
              label={isAr ? 'الملاحظات والتبريرات' : isFr ? 'Observations et justificatifs' : 'Observations and notes'}
              value={editingClosureNotes}
              onChange={setEditingClosureNotes}
              rows={3}
            />
            <div className="flex items-center justify-end gap-2">
              <Button type="button" tone="soft" size={38} onClick={() => setEditingClosure(null)}>
                {isAr ? 'إلغاء' : isFr ? 'Annuler' : 'Cancel'}
              </Button>
              <Button
                type="button"
                tone="accent"
                size={38}
                onClick={() => {
                  updateCashClosureNotes(editingClosure.id, editingClosureNotes.trim());
                  setEditingClosure(null);
                }}
              >
                {isAr ? 'حفظ' : isFr ? 'Enregistrer' : 'Save'}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>
    </div>
  );
};
