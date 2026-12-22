import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  FileText,
  Plus,
  Printer,
  CheckCircle,
  Clock,
  Send,
  X,
  Trash2,
  AlertTriangle,
  Eye,
  Edit2,
  RefreshCw,
  BellRing,
  Link2,
  CreditCard,
  Share2,
  Lock,
  Repeat,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  useDashboardShellState,
  shallowEqualObjects,
  selectCurrentFreelanceInvoicesFromState,
  selectCurrentFreelanceClientsFromState,
  selectCurrentTimeLogsFromState,
  selectCurrentBranchFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentFormulesFromState,
  showToast,
} from '../../../services/store';
import { runUndoBatch } from '../../../services/undoEngine';
import { notifyModalValidationError } from '@/atrium/core';
import { formatCurrencyAmount } from '../../../utils/rules';
import {
  computeInvoiceDzdEquivalent,
  computeNextRecurrenceDate,
  convertFreelanceAmountToTarget,
  getConfiguredFreelanceFxRates,
  normalizeFreelanceRecurrenceInterval,
  resolveFreelanceFxRate,
  validateInvoiceCurrencyUpdate,
} from '../../../utils/freelanceDepth';
import { InvoicePreviewModal } from './InvoicePreviewModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import { useBusinessNumberingSeries, useTaxRegimeContext } from '../../../hooks/useOrganizationGovernance';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { FreelanceProposalsView } from './FreelanceProposalsView';
import { FreelanceFinanceView } from './FreelanceFinanceView';
import {
  FreelanceInvoice,
  FreelanceRecurrenceInterval,
  InvoiceStatus,
  CurrencyCode,
} from '../../../types/index';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { useTranslation } from '../../../utils/useTranslation';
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
  useRetainedModalValue,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export interface FreelanceInvoicesViewProps {
  initialTab?: 'invoices' | 'proposals' | 'taxes';
}

export const FreelanceInvoicesView: React.FC<FreelanceInvoicesViewProps> = ({ initialTab }) => {
  const { t, language } = useTranslation();
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessFinance = useCanAccessScreen('finance');
  const canAccessInvoices = useCanAccessScreen('shop');
  const businessCurrency = useBusinessCurrency();

  const {
    freelanceInvoices,
    freelanceClients,
    timeLogs,
    branches,
    currentBranch,
    currentBusiness,
    currentBusinessConfig,
    categoryFormules,
    currentUser,
    account,
  } = useAtriumSelector(
    (s) => ({
      freelanceInvoices: selectCurrentFreelanceInvoicesFromState(s),
      freelanceClients: selectCurrentFreelanceClientsFromState(s),
      timeLogs: selectCurrentTimeLogsFromState(s),
      branches: s.branches,
      currentBranch: selectCurrentBranchFromState(s),
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      categoryFormules: selectCurrentFormulesFromState(s),
      currentUser: s.currentUser,
      account: s.account,
    }),
    shallowEqualObjects
  );
  const activeFreelanceFormules = useMemo(
    () => categoryFormules.filter((f) => f.isActive),
    [categoryFormules]
  );
  const [selectedFormuleId, setSelectedFormuleId] = useState('');
  const { isSyncing, networkMode, retryCloudSync, lastSyncedAt, isSyncTimeout } =
    useDashboardShellState();
  const {
    createFreelanceInvoice,
    updateFreelanceInvoice,
    updateInvoiceStatus,
    deleteFreelanceInvoice,
    billUnbilledHours,
    generateRecurringFreelanceInvoice,
    sendFreelanceInvoiceReminder,
    createFreelanceUnifiedInvoice,
    recordFreelanceInvoicePayment,
    allocateDocumentNumber,
  } = useAtriumActions();
  const taxContext = useTaxRegimeContext();
  const { previewFor } = useBusinessNumberingSeries();

  const tenantFxRates = useMemo(
    () => getConfiguredFreelanceFxRates(currentBusinessConfig.categorySettings),
    [currentBusinessConfig.categorySettings]
  );
  const paymentTermsDays = Math.max(
    0,
    Number(currentBusinessConfig.categorySettings?.invoicePaymentTermsDays ?? 15)
  );
  const defaultDueDateStr = useCallback(
    () => new Date(Date.now() + paymentTermsDays * 86400000).toISOString().split('T')[0],
    [paymentTermsDays]
  );

  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedInvoiceIds, setPinnedInvoiceIds] = useState<Set<string>>(() => new Set<string>());
  const [invoiceSortBy, setInvoiceSortBy] = useState<string>('invoiceNumber');
  const [invoiceSortDir, setInvoiceSortDir] = useState<'asc' | 'desc'>('desc');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [currencyFilter, setCurrencyFilter] = useState<string>('All');
  const [activeMainTab, setActiveMainTab] = useState<'invoices' | 'proposals' | 'taxes'>(() => {
    if (initialTab === 'proposals' || !canAccessInvoices) return 'proposals';
    if (initialTab === 'taxes' && canAccessFinance) return 'taxes';
    return 'invoices';
  });
  useEffect(() => {
    if (initialTab === 'proposals') {
      setActiveMainTab('proposals');
    } else if (initialTab === 'taxes' && canAccessFinance) {
      setActiveMainTab('taxes');
    } else if (initialTab === 'invoices' && canAccessInvoices) {
      setActiveMainTab('invoices');
    }
  }, [initialTab, canAccessFinance, canAccessInvoices]);
  useEffect(() => {
    if (!canAccessFinance && activeMainTab === 'taxes') {
      setActiveMainTab(canAccessInvoices ? 'invoices' : 'proposals');
    } else if (!canAccessInvoices && activeMainTab === 'invoices') {
      setActiveMainTab('proposals');
    }
  }, [canAccessFinance, canAccessInvoices, activeMainTab]);
  const mainTabTransition = useTabTransition(activeMainTab, { kind: 'bead' });
  const displayMainTab = mainTabTransition.settledTab;

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedInvoice, setSelectedInvoice] = useState<FreelanceInvoice | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState<string>('summary');
  const [previewInvoice, setPreviewInvoice] = useState<FreelanceInvoice | null>(null);
  const [invoiceToDelete, setInvoiceToDelete] = useState<FreelanceInvoice | null>(null);
  const [invoiceToEdit, setInvoiceToEdit] = useState<FreelanceInvoice | null>(null);
  const [invoiceForPayment, setInvoiceForPayment] = useState<FreelanceInvoice | null>(null);
  const [invoiceToShare, setInvoiceToShare] = useState<FreelanceInvoice | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const defaultCurrency = (businessCurrency as CurrencyCode) || 'DZD';
  const [targetClientId, setTargetClientId] = useState(freelanceClients[0]?.id || '');
  const [currency, setCurrency] = useState<CurrencyCode>(() => defaultCurrency);
  const [fxRateToDzd, setFxRateToDzd] = useState<number>(() => tenantFxRates[defaultCurrency] ?? 1);
  const [initialStatus, setInitialStatus] = useState<'Draft' | 'Sent'>('Sent');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceInterval, setRecurrenceInterval] =
    useState<FreelanceRecurrenceInterval>('monthly');
  const [dueDate, setDueDate] = useState(() => defaultDueDateStr());
  useEffect(() => {
    if (!isCreateModalOpen) {
      setDueDate(defaultDueDateStr());
    }
  }, [defaultDueDateStr, isCreateModalOpen]);
  const [taxPercent, setTaxPercent] = useState(0);
  const [notes, setNotes] = useState(() => t('free_inv_default_terms', language));
  const [items, setItems] = useState(() => [
    {
      description: t('free_inv_default_item_desc', language),
      quantity: 1,
      unitRate: 1500,
    },
  ]);

  const [editDueDate, setEditDueDate] = useState('');
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>(() => defaultCurrency);
  const [editFxRateToDzd, setEditFxRateToDzd] = useState<number>(() => tenantFxRates[defaultCurrency] ?? 1);
  const [editTaxPercent, setEditTaxPercent] = useState(0);
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState<InvoiceStatus>('Draft');
  const [editIsRecurring, setEditIsRecurring] = useState(false);
  const [editRecurrenceInterval, setEditRecurrenceInterval] =
    useState<FreelanceRecurrenceInterval>('monthly');
  const [editError, setEditError] = useState<string | null>(null);

  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<'bank_transfer' | 'ccp' | 'cash' | 'baridimob'>(
    'bank_transfer'
  );
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [payNotes, setPayNotes] = useState<string>('');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    freelanceInvoices.forEach((inv) => {
      const bName = resolveRecordBranch(inv, branchesById, currentBranch, language).name;
      map.set(bName, (map.get(bName) || 0) + 1);
    });
    return map;
  }, [freelanceInvoices, branchesById, currentBranch, language]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return freelanceInvoices.filter((inv) => {
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(inv, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (currencyFilter !== 'All' && inv.currency !== currencyFilter) return false;
      if (selectedStatus !== 'all' && inv.status.toLowerCase() !== selectedStatus.toLowerCase()) {
        return false;
      }
      if (q) {
        const matchesSearch =
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.clientName.toLowerCase().includes(q) ||
          (inv.clientCompany && inv.clientCompany.toLowerCase().includes(q));
        if (!matchesSearch) return false;
      }
      return true;
    });
  }, [
    freelanceInvoices,
    branchFilter,
    currencyFilter,
    selectedStatus,
    searchQuery,
    branchesById,
    currentBranch,
    language,
  ]);

  const sortedInvoices = useMemo(() => {
    return [...filteredInvoices].sort((a, b) => {
      const aPinned = pinnedInvoiceIds.has(a.id);
      const bPinned = pinnedInvoiceIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      if (invoiceSortBy === 'invoiceNumber') {
        const cmp = a.invoiceNumber.localeCompare(b.invoiceNumber);
        return invoiceSortDir === 'asc' ? cmp : -cmp;
      }
      if (invoiceSortBy === 'client') {
        const cmp = a.clientName.localeCompare(b.clientName);
        return invoiceSortDir === 'asc' ? cmp : -cmp;
      }
      if (invoiceSortBy === 'branch') {
        const cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
        return invoiceSortDir === 'asc' ? cmp : -cmp;
      }
      if (invoiceSortBy === 'amount') {
        return invoiceSortDir === 'asc'
          ? a.totalAmount - b.totalAmount
          : b.totalAmount - a.totalAmount;
      }
      if (invoiceSortBy === 'status') {
        const cmp = a.status.localeCompare(b.status);
        return invoiceSortDir === 'asc' ? cmp : -cmp;
      }
      if (invoiceSortBy === 'date') {
        const cmp = a.issueDate.localeCompare(b.issueDate);
        return invoiceSortDir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [
    filteredInvoices,
    pinnedInvoiceIds,
    invoiceSortBy,
    invoiceSortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const activeInspectorInvoice = useMemo(() => {
    if (!selectedInvoice) return null;
    return freelanceInvoices.find((i) => i.id === selectedInvoice.id) || selectedInvoice;
  }, [selectedInvoice, freelanceInvoices]);

  const handleAddItemRow = () => {
    setItems([...items, { description: '', quantity: 1, unitRate: 100 }]);
  };

  const handleRemoveItemRow = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (
    index: number,
    field: 'description' | 'quantity' | 'unitRate',
    value: any
  ) => {
    const updated: any[] = [...items];
    updated[index][field] = value;
    setItems(updated);
  };

  const openEditModal = useCallback((inv: FreelanceInvoice) => {
    setInvoiceToEdit(inv);
    setEditDueDate(inv.dueDate);
    setEditCurrency(inv.currency);
    setEditFxRateToDzd(resolveFreelanceFxRate(inv.currency, inv.fxRateToDzd, currentBusinessConfig.categorySettings));
    setEditTaxPercent(inv.taxPercent);
    setEditNotes(inv.notes || '');
    setEditStatus(inv.status);
    setEditIsRecurring(Boolean(inv.isRecurring));
    setEditRecurrenceInterval(normalizeFreelanceRecurrenceInterval(inv.recurrenceInterval));
    setEditError(null);
  }, [currentBusinessConfig.categorySettings]);

  const openPaymentModal = useCallback((inv: FreelanceInvoice) => {
    setInvoiceForPayment(inv);
    setPayAmount(inv.totalAmount);
    setPayMethod(inv.currency === 'DZD' ? 'ccp' : 'bank_transfer');
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayNotes('');
  }, []);

  const handleEditInvoiceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceToEdit) return;
    const fxCheck = validateInvoiceCurrencyUpdate(
      invoiceToEdit,
      editCurrency,
      editCurrency === 'DZD' ? 1 : Number(editFxRateToDzd)
    );
    if (!fxCheck.allowed) {
      setEditError(
        fxCheck.code === 'NON_DRAFT_INVOICE_CURRENCY_LOCKED'
          ? t('free_depth_inv_fx_locked_msg', language)
          : t('free_depth_inv_fx_rate', language)
      );
      notifyModalValidationError();
      return;
    }
    const effectiveTaxPct = taxContext.isZeroTva ? 0 : Number(editTaxPercent || 0);
    const taxAmt = (invoiceToEdit.subtotal * effectiveTaxPct) / 100;
    const totalAmt = invoiceToEdit.subtotal + taxAmt;
    updateFreelanceInvoice(invoiceToEdit.id, {
      dueDate: editDueDate,
      currency: editCurrency,
      fxRateToDzd: editCurrency === 'DZD' ? 1 : Number(editFxRateToDzd),
      taxPercent: effectiveTaxPct,
      taxAmount: taxAmt,
      totalAmount: totalAmt,
      notes: editNotes,
      status: editStatus,
      isRecurring: editIsRecurring,
      recurrenceInterval: editIsRecurring ? editRecurrenceInterval : undefined,
      nextRecurrenceDate: editIsRecurring
        ? computeNextRecurrenceDate(invoiceToEdit.issueDate, editRecurrenceInterval)
        : undefined,
    });
    setInvoiceToEdit(null);
  };

  const handleRecordPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceForPayment) return;
    recordFreelanceInvoicePayment(invoiceForPayment.id, {
      amount: Number(payAmount) || invoiceForPayment.totalAmount,
      method: payMethod,
      paymentDate: payDate,
      notes: payNotes || undefined,
    });
    setInvoiceForPayment(null);
  };

  const createSubtotalPreview = useMemo(
    () =>
      items.reduce(
        (acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unitRate) || 0),
        0
      ),
    [items]
  );
  const createTotalPreview = useMemo(
    () =>
      createSubtotalPreview +
      (createSubtotalPreview * (taxContext.isZeroTva ? 0 : Number(taxPercent || 0))) / 100,
    [createSubtotalPreview, taxPercent, taxContext.isZeroTva]
  );

  const handleCreateInvoiceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || !canAccessInvoices) return;
    const client = freelanceClients.find((c) => c.id === targetClientId);
    if (!client) return;
    const formattedItems = items.map((item, idx) => ({
      id: `item_${Date.now()}_${idx}`,
      description: item.description,
      quantity: Number(item.quantity),
      unitRate: Number(item.unitRate),
      total: Number(item.quantity) * Number(item.unitRate),
    }));
    const effectiveTaxPct = taxContext.isZeroTva ? 0 : Number(taxPercent || 0);
    const subtotal = formattedItems.reduce((acc, it) => acc + it.total, 0);
    const taxAmt = (subtotal * effectiveTaxPct) / 100;
    const totalAmt = subtotal + taxAmt;
    const issueDate = new Date().toISOString().split('T')[0];
    const resolvedFx = resolveFreelanceFxRate(currency, fxRateToDzd, currentBusinessConfig.categorySettings);
    const invoiceNumber = allocateDocumentNumber('free_fee_note', issueDate, 'NH').formattedNumber;
    const created = createFreelanceInvoice({
      clientId: client.id,
      clientName: client.name,
      clientCompany: client.company,
      clientEmail: client.email,
      invoiceNumber,
      issueDate,
      dueDate,
      status: initialStatus,
      currency,
      fxRateToDzd: resolvedFx,
      isRecurring,
      recurrenceInterval: isRecurring ? recurrenceInterval : undefined,
      nextRecurrenceDate: isRecurring
        ? computeNextRecurrenceDate(issueDate, recurrenceInterval)
        : undefined,
      taxPercent: effectiveTaxPct,
      taxAmount: taxAmt,
      subtotal,
      totalAmount: totalAmt,
      notes,
      items: formattedItems,
      paymentDetails: {
        bankName:
          currentBusinessConfig?.fiscalProfile?.ccp ||
          currentBusinessConfig?.fiscalProfile?.rib ||
          currentBusinessConfig?.fiscalProfile?.ribCcp
            ? currency === 'DZD'
              ? 'CCP / RIB'
              : 'Bank Wire / IBAN'
            : '',
        accountHolder:
          currentBusinessConfig?.fiscalProfile?.companyLegalName ||
          currentUser?.fullName ||
          account?.fullName ||
          currentBusiness?.name ||
          '',
        ribOrIban:
          currency === 'DZD'
            ? currentBusinessConfig?.fiscalProfile?.ccp ||
              currentBusinessConfig?.fiscalProfile?.ribCcp ||
              currentBusinessConfig?.fiscalProfile?.rib ||
              ''
            : currentBusinessConfig?.fiscalProfile?.rib ||
              currentBusinessConfig?.fiscalProfile?.ribCcp ||
              '',
        swift: '',
      },
    });
    setIsCreateModalOpen(false);
    setPreviewInvoice(created);
  };

  const handleBillAllUnbilled = useCallback(() => {
    const clientsWithUnbilled = freelanceClients.filter((c) =>
      timeLogs.some((tl) => tl.clientId === c.id && tl.isBillable && !tl.isInvoiced)
    );
    if (clientsWithUnbilled.length > 0) {
      runUndoBatch(
        {
          vertical: 'freelance_solo',
          operationType: 'bulk',
          affectedCount: clientsWithUnbilled.length,
          summary: isAr
            ? `فوترة ساعات (${clientsWithUnbilled.length})`
            : isFr
            ? `Facturation heures (${clientsWithUnbilled.length})`
            : `Bill unbilled hours (${clientsWithUnbilled.length})`,
        },
        () => {
          clientsWithUnbilled.forEach((c) => {
            try {
              billUnbilledHours(c.id);
            } catch (err) {
              console.error(err);
            }
          });
        }
      );
    } else {
      showToast({
        type: 'info',
        title: isAr ? 'لا توجد ساعات' : 'No Unbilled Hours',
        message: isAr
          ? 'لا توجد ساعات غير مفوترة حالياً'
          : 'All billable hours are already invoiced',
        category: 'freelance_solo',
      });
    }
  }, [freelanceClients, timeLogs, billUnbilledHours, isAr]);

  const getInvoiceRowMeta = useCallback(
    (inv: FreelanceInvoice): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(inv, branchesById, currentBranch, language);
      return {
        avatarText: inv.clientName.slice(0, 2).toUpperCase(),
        subline: `${inv.clientName}${inv.clientCompany ? ` · ${inv.clientCompany}` : ''}`,
        categoryLabel: inv.currency,
        statusVariant:
          inv.status === 'Paid'
            ? 'active'
            : inv.status === 'Overdue'
            ? 'blocked'
            : inv.status === 'Sent'
            ? 'info'
            : 'warning',
        statusLabel:
          inv.status === 'Paid'
            ? t('free_invoice_status_paid', language)
            : inv.status === 'Overdue'
            ? t('free_invoice_status_overdue', language)
            : inv.status === 'Sent'
            ? t('free_invoice_status_sent', language)
            : t('free_invoice_status_draft', language),
        metricPrimary: formatCurrencyAmount(inv.totalAmount, inv.currency),
        metricSecondary: inv.dueDate,
        detailCol1: {
          heading: isAr ? 'العميل' : 'Client',
          primaryText: inv.clientName,
          secondaryText: inv.clientCompany || inv.clientEmail || '—',
        },
        detailCol2: {
          heading: isAr ? 'القيمة والبنود' : isFr ? 'Montant & Lignes' : 'Amount & Items',
          primaryText: formatCurrencyAmount(inv.totalAmount, inv.currency),
          secondaryText: `${inv.items.length} ${isAr ? 'بنود' : isFr ? 'lignes' : 'items'}`,
        },
        detailCol3: {
          heading: isAr ? 'التواريخ والفرع' : isFr ? 'Dates & Branche' : 'Dates & Branch',
          primaryText: `${inv.issueDate} → ${inv.dueDate}`,
          secondaryText: branchInfo.name,
        },
      };
    },
    [branchesById, currentBranch, language, t, isAr, isFr]
  );

  const getInvoiceFanActions = useCallback(
    (inv: FreelanceInvoice): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل' : isFr ? 'Détails' : 'Details',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedInvoice(inv);
          setInspectorTab('summary');
        },
      },
      {
        id: 'print',
        label: t('free_inv_doc_print', language),
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setPreviewInvoice(inv),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              isDanger: true,
              onClick: () => setInvoiceToDelete(inv),
            },
          ]
        : []),
    ],
    [isAr, isFr, language, t, isReadOnlyAuditor]
  );

  const getInvoiceDetailActions = useCallback(
    (inv: FreelanceInvoice): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'فتح' : isFr ? 'Ouvrir' : 'Open',
        icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedInvoice(inv);
          setInspectorTab('summary');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'edit',
              label: t('free_depth_inv_edit_btn', language),
              icon: <Edit2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openEditModal(inv),
            },
          ]
        : []),
      {
        id: 'print',
        label: t('free_inv_doc_print', language),
        icon: <Printer size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setPreviewInvoice(inv),
      },
      ...(!isReadOnlyAuditor && inv.status !== 'Paid'
        ? [
            {
              id: 'record_payment',
              label: t('free_depth_inv_record_payment', language),
              icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => openPaymentModal(inv),
            },
            {
              id: 'mark_paid',
              label: t('free_inv_doc_mark_paid_btn', language),
              icon: <CheckCircle size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />,
              onClick: () => updateInvoiceStatus(inv.id, 'Paid'),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && inv.isRecurring
        ? [
            {
              id: 'gen_recurring',
              label: t('free_depth_inv_gen_recurring', language),
              icon: <RefreshCw size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => generateRecurringFreelanceInvoice(inv.id),
            },
          ]
        : []),
      ...(!isReadOnlyAuditor && (inv.status === 'Overdue' || inv.status === 'Sent')
        ? [
            {
              id: 'remind',
              label: t('free_depth_inv_send_reminder', language),
              icon: <BellRing size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => sendFreelanceInvoiceReminder(inv.id),
            },
          ]
        : []),
      {
        id: 'share',
        label: t('free_depth_inv_share_btn', language),
        icon: <Share2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setInvoiceToShare(inv),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'del',
              label: isAr ? 'حذف' : isFr ? 'Supprimer' : 'Delete',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => setInvoiceToDelete(inv),
            },
          ]
        : []),
    ],
    [
      isAr,
      isFr,
      language,
      t,
      isReadOnlyAuditor,
      updateInvoiceStatus,
      openEditModal,
      openPaymentModal,
      generateRecurringFreelanceInvoice,
      sendFreelanceInvoiceReminder,
    ]
  );

  const invoiceColumns: ColumnDefinition<FreelanceInvoice>[] = useMemo(
    () => [
      {
        key: 'invoiceNumber',
        header: t('free_inv_table_num', language) || 'Invoice #',
        width: '2.3*',
        minWidth: '200px',
        sortable: true,
        renderCell: (inv) => (
          <div className="flex items-center gap-3">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 bg-[var(--chip)] text-[var(--ink)] flex items-center justify-center font-semibold t-small shrink-0"
            >
              <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--ink)] tabular-nums hover:text-[var(--brand-text)] transition-colors flex items-center gap-1.5">
                <span>{inv.invoiceNumber}</span>
                {inv.isRecurring && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                    title={inv.recurrenceInterval}
                  >
                    <Repeat size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span>{inv.recurrenceInterval}</span>
                  </span>
                )}
                {inv.unifiedDocumentId && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                    title="SCF 6.1"
                  >
                    <Link2 size={20} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                )}
              </div>
              <div className="t-cap text-[var(--muted)] truncate flex items-center gap-2">
                <span>{inv.clientName}</span>
                {inv.clientCompany && (
                  <>
                    <span>·</span>
                    <span className="text-[var(--brand-text)] font-medium">{inv.clientCompany}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
        width: '1.3*',
        minWidth: '120px',
        sortable: true,
        renderCell: (inv) => {
          const bInfo = resolveRecordBranch(inv, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full t-small font-medium bg-[var(--chip)] text-[var(--ink)] truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--pri)] shrink-0" />
              {bInfo.name}
            </span>
          );
        },
      },
      {
        key: 'date',
        header: `${t('free_inv_table_date', language)} / ${t('free_inv_table_due', language)}`,
        width: '1.8*',
        minWidth: '150px',
        sortable: true,
        renderCell: (inv) => (
          <div className="t-cap text-[var(--atr-ink-2)] space-y-0.5">
            <div className="flex items-center gap-1">
              <span className="text-[var(--muted)]">
                {t('free_inv_table_date', language)}:
              </span>
              <span>{inv.issueDate}</span>
            </div>
            <div className="flex items-center gap-1 font-semibold text-[var(--ink)]">
              <span className="text-[var(--muted)]">
                {t('free_inv_table_due', language)}:
              </span>
              <span>{inv.dueDate}</span>
            </div>
          </div>
        ),
      },
      {
        key: 'amount',
        header: t('free_inv_table_amount', language),
        width: '1.6*',
        minWidth: '130px',
        sortable: true,
        renderCell: (inv) => (
          <div className="tabular-nums">
            <span className="font-semibold t-label text-[var(--brand-text)] block">
              {formatCurrencyAmount(inv.totalAmount, inv.currency)}
            </span>
            {inv.currency !== 'DZD' && (
              <span className="t-small text-[var(--muted)]">
                ≈ {computeInvoiceDzdEquivalent(inv.totalAmount, inv.currency, inv.fxRateToDzd).toLocaleString()} DZD
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'status',
        header: t('free_inv_table_status', language),
        width: '1.4*',
        minWidth: '120px',
        sortable: true,
        renderCell: (inv) => (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full t-small font-semibold ${
              inv.status === 'Paid'
                ? 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400'
                : inv.status === 'Overdue'
                ? 'text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400'
                : inv.status === 'Sent'
                ? 'text-blue-700 bg-blue-50 dark:bg-blue-950/60 dark:text-blue-400'
                : 'text-black/70 bg-[var(--chip)] dark:text-white/75'
            }`}
          >
            {inv.status === 'Paid'
              ? t('free_invoice_status_paid', language)
              : inv.status === 'Overdue'
              ? t('free_invoice_status_overdue', language)
              : inv.status === 'Sent'
              ? t('free_invoice_status_sent', language)
              : t('free_invoice_status_draft', language)}
          </span>
        ),
      },
    ],
    [language, t, branchesById, currentBranch, isAr, isFr]
  );

  const handleExportCSV = useCallback(() => {
    if (sortedInvoices.length === 0) return;
    const headers = [
      isAr ? 'رقم الفاتورة' : 'Invoice Number',
      isAr ? 'العميل' : 'Client',
      isAr ? 'الشركة' : 'Company',
      isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch',
      isAr ? 'تاريخ الإصدار' : 'Issue Date',
      isAr ? 'تاريخ الاستحقاق' : 'Due Date',
      isAr ? 'المجموع الفرعي' : 'Subtotal',
      isAr ? 'نسبة الضريبة' : 'Tax Percent',
      isAr ? 'المجموع الكلي' : 'Total Amount',
      isAr ? 'العملة' : 'Currency',
      isAr ? 'الحالة' : 'Status',
    ];
    const rows = sortedInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.clientName,
      inv.clientCompany || '',
      resolveRecordBranch(inv, branchesById, currentBranch, language).name,
      inv.issueDate,
      inv.dueDate,
      inv.subtotal,
      inv.taxPercent,
      inv.totalAmount,
      inv.currency,
      inv.status,
    ]);
    downloadCsvSafe(
      `atrium_freelance_invoices_${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  }, [sortedInvoices, branchesById, currentBranch, language, isAr, isFr]);

  const handleBatchMarkPaid = () => {
    if (selectedInvoiceIds.size === 0) return;
    const count = selectedInvoiceIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `تسوية فواتير (${count})`
          : isFr
          ? `Règlement factures (${count})`
          : `Mark invoices Paid (${count})`,
      },
      () => {
        selectedInvoiceIds.forEach((id) => {
          updateInvoiceStatus(id, 'Paid');
        });
      }
    );
    setSelectedInvoiceIds(new Set());
  };

  const handleBatchMarkSent = () => {
    if (selectedInvoiceIds.size === 0) return;
    const count = selectedInvoiceIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `إرسال فواتير (${count})`
          : isFr
          ? `Envoi factures (${count})`
          : `Mark invoices Sent (${count})`,
      },
      () => {
        selectedInvoiceIds.forEach((id) => {
          updateInvoiceStatus(id, 'Sent');
        });
      }
    );
    setSelectedInvoiceIds(new Set());
  };

  const handleBatchDelete = () => {
    if (selectedInvoiceIds.size === 0) return;
    const count = selectedInvoiceIds.size;
    runUndoBatch(
      {
        vertical: 'freelance_solo',
        operationType: 'bulk',
        affectedCount: count,
        summary: isAr
          ? `حذف فواتير (${count})`
          : isFr
          ? `Suppression factures (${count})`
          : `Delete invoices (${count})`,
      },
      () => {
        selectedInvoiceIds.forEach((id) => {
          deleteFreelanceInvoice(id);
          if (selectedInvoice?.id === id) setSelectedInvoice(null);
        });
      }
    );
    setSelectedInvoiceIds(new Set());
  };

  const paidCount = freelanceInvoices.filter((i) => i.status === 'Paid').length;
  const paidTotal = freelanceInvoices
    .filter((i) => i.status === 'Paid')
    .reduce(
      (acc, i) =>
        acc +
        convertFreelanceAmountToTarget(
          i.totalAmount || 0,
          i.currency,
          businessCurrency,
          tenantFxRates,
          i.fxRateToDzd
        ),
      0
    );
  const pendingCount = freelanceInvoices.filter(
    (i) => i.status === 'Sent' || i.status === 'Draft'
  ).length;
  const pendingTotal = freelanceInvoices
    .filter((i) => i.status === 'Sent' || i.status === 'Draft')
    .reduce(
      (acc, i) =>
        acc +
        convertFreelanceAmountToTarget(
          i.totalAmount || 0,
          i.currency,
          businessCurrency,
          tenantFxRates,
          i.fxRateToDzd
        ),
      0
    );
  const overdueCount = freelanceInvoices.filter((i) => i.status === 'Overdue').length;
  const overdueTotal = freelanceInvoices
    .filter((i) => i.status === 'Overdue')
    .reduce(
      (acc, i) =>
        acc +
        convertFreelanceAmountToTarget(
          i.totalAmount || 0,
          i.currency,
          businessCurrency,
          tenantFxRates,
          i.fxRateToDzd
        ),
      0
    );

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: t('free_inv_filter_all', language) },
      { value: 'sent', label: t('free_inv_filter_sent', language) },
      { value: 'paid', label: t('free_inv_filter_paid', language) },
      { value: 'overdue', label: t('free_inv_filter_overdue', language) },
      { value: 'draft', label: t('free_inv_filter_draft', language) },
    ],
    [t, language]
  );

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const branchOpts = [
      {
        value: 'All',
        label: isAr ? 'كل الفروع' : isFr ? 'Toutes les branches' : 'All Branches',
        count: freelanceInvoices.length,
      },
      ...Array.from(branchCounts.entries()).map(([name, count]) => ({
        value: name,
        label: name,
        count,
      })),
    ];

    return [
      {
        id: 'branch',
        label: isAr ? 'الفرع / الموقع' : isFr ? 'Branche' : 'Branch',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOpts,
      },
      {
        id: 'currency',
        label: t('free_clients_currency', language),
        value: currencyFilter,
        onChange: setCurrencyFilter,
        resetValue: 'All',
        kind: 'segmented',
        options: [
          { value: 'All', label: t('common_all', language) },
          { value: 'DZD', label: 'DZD' },
          { value: 'EUR', label: 'EUR' },
          { value: 'USD', label: 'USD' },
        ],
      },
      {
        id: 'status',
        label: t('free_inv_table_status', language),
        value: selectedStatus,
        onChange: setSelectedStatus,
        resetValue: 'all',
        kind: 'segmented',
        options: statusOptions.map((o) => ({ value: o.value, label: String(o.label) })),
      },
    ];
  }, [
    isAr,
    isFr,
    freelanceInvoices.length,
    branchCounts,
    branchFilter,
    currencyFilter,
    selectedStatus,
    statusOptions,
    t,
    language,
  ]);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (branchFilter !== 'All') {
      chips.push({
        key: 'branch',
        label: `${isAr ? 'الفرع' : isFr ? 'Branche' : 'Branch'}: ${branchFilter}`,
        onRemove: () => setBranchFilter('All'),
      });
    }
    if (currencyFilter !== 'All') {
      chips.push({
        key: 'currency',
        label: currencyFilter,
        onRemove: () => setCurrencyFilter('All'),
      });
    }
    if (selectedStatus !== 'all') {
      const m = statusOptions.find((o) => o.value === selectedStatus);
      chips.push({
        key: 'status',
        label: String(m?.label || selectedStatus),
        onRemove: () => setSelectedStatus('all'),
      });
    }
    return chips;
  }, [branchFilter, currencyFilter, selectedStatus, statusOptions, isAr, isFr]);

  const activeFiltersCount =
    (branchFilter !== 'All' ? 1 : 0) +
    (currencyFilter !== 'All' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0);

  const { showSkeleton, isTimedOut, isOffline } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: (freelanceInvoices || []).length > 0,
  });

  const retainedInvoiceToDelete = useRetainedModalValue(invoiceToDelete);

  if (activeMainTab === 'invoices' && showSkeleton && ((freelanceInvoices || []).length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '220px' },
          { width: '1.5*', minWidth: '130px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '1.4*', minWidth: '120px' },
          { width: '1.4*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={130}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<FileText size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الفوترة' : isFr ? 'Facturation' : 'Billing'}
        secondaryActions={
          !isReadOnlyAuditor && canAccessInvoices && activeMainTab === 'invoices' ? (
            <AtriumButton
              type="button"
              variant="secondary"
              size="md"
              icon={<Clock size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={handleBillAllUnbilled}
            >
              {isAr ? 'فوترة الساعات المتبقية' : isFr ? 'Facturer Heures' : 'Bill Unbilled Hours'}
            </AtriumButton>
          ) : undefined
        }
        primaryAction={
          !isReadOnlyAuditor && canAccessInvoices && activeMainTab === 'invoices'
            ? {
                label: t('free_inv_btn_new', language),
                onClick: () => setIsCreateModalOpen(true),
                icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                dataAction: 'add-freelance-invoice',
              }
            : undefined
        }
      />

      <BeadTabs
        value={activeMainTab}
        onValueChange={(v) => setActiveMainTab(v as 'invoices' | 'proposals' | 'taxes')}
        onTransitionSettle={mainTabTransition.notifySettled}
        aria-label={isAr ? 'التجارة والفوترة' : isFr ? 'Commercial & Facturation' : 'Commercial & Billing'}
        options={[
          ...(canAccessInvoices
            ? [{ value: 'invoices' as const, label: t('free_inv_title', language), count: freelanceInvoices.length }]
            : []),
          { value: 'proposals', label: t('free_prop_title', language) },
          ...(canAccessFinance
            ? [{ value: 'taxes' as const, label: isAr ? 'الضرائب و CASNOS' : isFr ? 'Impôts, CASNOS & SCF' : 'Taxes, CASNOS & SCF' }]
            : []),
        ]}
      />

      <TabTransitionPanel
        isSwitching={mainTabTransition.isSwitching}
        revealKey={mainTabTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset={activeMainTab === 'taxes' ? 'finance_ledger' : 'collection_table'} />}
      >
      {displayMainTab === 'proposals' || !canAccessInvoices ? (
        <FreelanceProposalsView embedded />
      ) : canAccessFinance && displayMainTab === 'taxes' ? (
        <FreelanceFinanceView embedded />
      ) : (
        <div className="space-y-6">
      <ScreenKpiBanner
        heading={
          isAr
            ? 'مؤشرات الفوترة والمستحقات المالية'
            : isFr
            ? 'Indicateurs de Facturation & Recouvrement'
            : 'Billing & Cash Flow Indicators'
        }
        language={language}
        primaryCard={{
          label: t('free_inv_filter_paid', language),
          badgeText: `${paidCount} ${isAr ? 'مدفوعة' : isFr ? 'payées' : 'paid'}`,
          count: Math.round(paidTotal),
          formatValue: (n) => formatCurrencyAmount(n, businessCurrency),
          tone: 'emerald',
          isActive: selectedStatus === 'paid',
          onToggle: () => setSelectedStatus((prev) => (prev === 'paid' ? 'all' : 'paid')),
        }}
        secondaryCard={{
          label: isAr
            ? 'فواتير مرسلة وبانتظار الدفع'
            : isFr
            ? 'Factures Envoyées'
            : 'Sent & In Progress',
          badgeText: `${pendingCount} ${isAr ? 'معلقة' : isFr ? 'en attente' : 'pending'}`,
          count: Math.round(pendingTotal),
          formatValue: (n) => formatCurrencyAmount(n, businessCurrency),
          tone: 'terracotta',
          isActive: selectedStatus === 'sent',
          onToggle: () => setSelectedStatus((prev) => (prev === 'sent' ? 'all' : 'sent')),
        }}
        darkCard={{
          label: t('free_inv_filter_overdue', language),
          badgeCount: overdueCount,
          badgePrefix: '',
          badgeSuffix: isAr ? 'متأخرة' : isFr ? 'en retard' : 'overdue',
          valueCount: Math.round(overdueTotal),
          formatValue: (n) => formatCurrencyAmount(n, businessCurrency),
          caption:
            overdueCount > 0
              ? isAr
                ? `${overdueCount} فواتير تجاوزت الاستحقاق`
                : isFr
                ? `${overdueCount} créance(s) échue(s)`
                : `${overdueCount} overdue receivable(s)`
              : isAr
              ? 'جميع فواتير العملاء مسددة'
              : isFr
              ? 'Toutes les échéances sont respectées'
              : 'All invoices within due dates',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={t('free_inv_title', language)}
          liveRegionText={`${sortedInvoices.length} ${t('free_inv_title', language).toLowerCase()}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t('free_search_clients_ph', language)}
          statusOptions={statusOptions}
          statusValue={selectedStatus}
          onStatusChange={setSelectedStatus}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((v) => !v)}
          viewMode={viewMode}
          onViewModeChange={(m) => setViewMode(m === 'grid' ? 'grid' : 'list')}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCSV}
          activeChips={activeChips}
          onResetAllFilters={() => {
            setBranchFilter('All');
            setCurrencyFilter('All');
            setSelectedStatus('all');
            setSearchQuery('');
          }}
        />

        {!isReadOnlyAuditor && selectedInvoiceIds.size > 0 && (
          <div
            data-sq="card"
            data-sq-border="none"
            className="flex items-center justify-between p-3 px-4 bg-[var(--atr-hl)] animate-in fade-in slide-in-from-top-2"
          >
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--pri)] animate-pulse" />
              <span className="t-small font-semibold text-[var(--ink)]">
                {selectedInvoiceIds.size}{' '}
                {isAr
                  ? 'فواتير محددة'
                  : isFr
                  ? 'factures sélectionnées'
                  : 'invoices selected'}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedInvoiceIds(new Set())}
                className="px-3 py-2 t-small text-[var(--atr-ink-2)] hover:text-[var(--ink)] font-medium cursor-pointer"
              >
                {isAr ? 'إلغاء التحديد' : isFr ? 'Désélectionner' : 'Deselect'}
              </button>
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={handleBatchMarkPaid}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />
                <span>
                  {isAr ? 'تعليم كمدفوعة' : isFr ? 'Marquer Payé' : 'Mark Paid'}
                </span>
              </button>
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={handleBatchMarkSent}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Send size={16} strokeWidth={2} aria-hidden="true" />
                <span>
                  {isAr ? 'تعليم كمرسلة' : isFr ? 'Marquer Envoyé' : 'Mark Sent'}
                </span>
              </button>
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={handleBatchDelete}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white t-small font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                <span>{isAr ? 'حذف المحدد' : isFr ? 'Supprimer' : 'Delete'}</span>
              </button>
            </div>
          </div>
        )}

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewTransition.activeTab === 'grid'
                  ? 'collection_grid'
                  : 'collection_table'
              }
            />
          }
        >
        <UniversalDataCollection<FreelanceInvoice>
          hideToolbar
          items={sortedInvoices}
          keyExtractor={(inv) => inv.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          columns={invoiceColumns}
          isLoading={isSyncing || networkMode === 'force_skeleton'}
          isOffline={networkMode === 'offline'}
          isTimedOut={isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetrySync={retryCloudSync}
          sortBy={invoiceSortBy}
          sortDirection={invoiceSortDir}
          onSortChange={(key, dir) => {
            setInvoiceSortBy(key);
            setInvoiceSortDir(dir);
          }}
          openItemId={activeInspectorInvoice?.id ?? null}
          onItemClick={(inv, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedInvoice(inv);
            setInspectorTab('summary');
          }}
          onViewDetails={(inv, el) => {
            setDrawerOpenerEl(el || null);
            setSelectedInvoice(inv);
            setInspectorTab('summary');
          }}
          getRowMeta={getInvoiceRowMeta}
          getFanActions={getInvoiceFanActions}
          getDetailActions={getInvoiceDetailActions}
          onPinToggle={(idOrItem) => {
            const id = typeof idOrItem === 'string' ? idOrItem : idOrItem.id;
            const target = freelanceInvoices.find((i) => i.id === id);
            setPinnedInvoiceIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) {
                next.delete(id);
                if (target) {
                  showToast({
                    type: 'info',
                    title: 'Unpinned',
                    message: `${target.invoiceNumber} unpinned`,
                  });
                }
              } else {
                next.add(id);
                if (target) {
                  showToast({
                    type: 'info',
                    title: 'Pinned',
                    message: `${target.invoiceNumber} pinned to top`,
                  });
                }
              }
              return next;
            });
          }}
          onDelete={isReadOnlyAuditor ? undefined : (inv) => setInvoiceToDelete(inv)}
          customActions={(inv) => [
            {
              id: 'print',
              tooltip: t('free_inv_doc_print', language),
              icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
              iconColor: 'var(--pri)',
              onClick: () => setPreviewInvoice(inv),
            },
          ]}
          pinnedIds={pinnedInvoiceIds}
          selectedIds={isReadOnlyAuditor ? undefined : selectedInvoiceIds}
          onSelectionChange={isReadOnlyAuditor ? undefined : setSelectedInvoiceIds}
          emptyTitle={t('free_inv_empty_title', language)}
          emptyDescription={t('free_inv_empty_desc', language)}
          primaryActionLabel={isReadOnlyAuditor ? undefined : t('free_inv_btn_new', language)}
          onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsCreateModalOpen(true)}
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
        displayCount={sortedInvoices.length}
        entityPluralLabel={t('free_inv_title', language).toLowerCase()}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setBranchFilter('All');
          setCurrencyFilter('All');
          setSelectedStatus('all');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector<FreelanceInvoice>
        isOpen={Boolean(activeInspectorInvoice)}
        item={activeInspectorInvoice}
        allItems={sortedInvoices}
        keyExtractor={(inv) => inv.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeInspectorInvoice?.invoiceNumber || ''}
        subtitle={
          activeInspectorInvoice
            ? `${activeInspectorInvoice.clientName}${
                activeInspectorInvoice.clientCompany
                  ? ` · ${activeInspectorInvoice.clientCompany}`
                  : ''
              }`
            : ''
        }
        categoryLabel={activeInspectorInvoice?.currency || businessCurrency || 'DZD'}
        avatarText={
          activeInspectorInvoice
            ? activeInspectorInvoice.clientName.slice(0, 2).toUpperCase()
            : 'IN'
        }
        avatarColor="var(--pri)"
        branchName={
          activeInspectorInvoice
            ? resolveRecordBranch(activeInspectorInvoice, branchesById, currentBranch, language).name
            : undefined
        }
        statusLabel={
          activeInspectorInvoice
            ? activeInspectorInvoice.status === 'Paid'
              ? t('free_invoice_status_paid', language)
              : activeInspectorInvoice.status === 'Overdue'
              ? t('free_invoice_status_overdue', language)
              : activeInspectorInvoice.status === 'Sent'
              ? t('free_invoice_status_sent', language)
              : t('free_invoice_status_draft', language)
            : undefined
        }
        statusClassName={
          activeInspectorInvoice?.status === 'Paid'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeInspectorInvoice?.status === 'Overdue'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : activeInspectorInvoice?.status === 'Sent'
            ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
        }
        tabs={[
          { id: 'summary', label: isAr ? 'الملخص' : isFr ? 'Synthèse' : 'Summary' },
          { id: 'items', label: isAr ? 'البنود' : isFr ? 'Lignes' : 'Line Items' },
          { id: 'payment', label: isAr ? 'الدفع' : isFr ? 'Paiement' : 'Settlement' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(inv) => {
          setSelectedInvoice(inv);
          setInspectorTab('summary');
        }}
        onClose={() => setSelectedInvoice(null)}
        onDelete={isReadOnlyAuditor ? undefined : (inv) => setInvoiceToDelete(inv)}
        holdToDelete={false}
        renderBody={(inv, tab) => {
          if (tab === 'items') {
            return (
              <>
                <InspectorSection index={0}>
                  <InspectorBigStat
                    value={formatCurrencyAmount(inv.totalAmount, inv.currency)}
                    tone="accent"
                    caption={`${inv.items.length} ${t('free_deliv_title', language)} · ${t('free_inv_table_due', language)} ${inv.dueDate}`}
                  />
                </InspectorSection>
                <InspectorSection
                  index={1}
                  title={`${t('free_deliv_title', language)} (${inv.items.length})`}
                >
                  <InspectorCard>
                    {inv.items.map((item, idx) => (
                      <InspectorListItem
                        key={item.id}
                        title={item.description}
                        subtitle={`${item.quantity} × ${formatCurrencyAmount(item.unitRate, inv.currency)}`}
                        metaRight={formatCurrencyAmount(item.total, inv.currency)}
                        isLast={idx === inv.items.length - 1}
                      />
                    ))}
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }
          if (tab === 'payment') {
            return (
              <>
                <InspectorSection
                  index={0}
                  title={isAr ? 'بيانات التحويل البنكي' : isFr ? 'Coordonnées Bancaires' : 'Bank & Settlement Details'}
                >
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'البنك' : isFr ? 'Banque' : 'Bank'}
                      value={inv.paymentDetails?.bankName || '—'}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'صاحب الحساب' : isFr ? 'Titulaire' : 'Account Holder'}
                      value={inv.paymentDetails?.accountHolder || inv.clientName}
                    />
                    <InspectorKeyValue
                      label="RIB / IBAN"
                      value={inv.paymentDetails?.ribOrIban || '—'}
                      mono
                      copyText={inv.paymentDetails?.ribOrIban}
                    />
                    <InspectorKeyValue
                      label="SWIFT / BIC"
                      value={inv.paymentDetails?.swift || '—'}
                      mono
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
                {!isReadOnlyAuditor && inv.status !== 'Paid' && (
                  <InspectorSection index={1}>
                    <div className="space-y-2">
                      <InspectorWideButton
                        label={t('free_depth_inv_record_payment', language)}
                        icon={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                        tone="accent"
                        onClick={() => openPaymentModal(inv)}
                      />
                      <InspectorWideButton
                        label={t('free_inv_doc_mark_paid_btn', language)}
                        icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />}
                        tone="neutral"
                        onClick={() => updateInvoiceStatus(inv.id, 'Paid')}
                      />
                    </div>
                  </InspectorSection>
                )}
              </>
            );
          }
          return (
            <>
              <InspectorSection index={0} title={isAr ? 'إجراءات سريعة' : isFr ? 'Actions Rapides' : 'Quick Actions'}>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'print',
                      label: t('free_inv_doc_print', language),
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => setPreviewInvoice(inv),
                    },
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'edit',
                            label: t('free_depth_inv_edit_btn', language),
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditModal(inv),
                          },
                        ]
                      : []),
                    {
                      id: 'share',
                      label: t('free_depth_inv_share_btn', language),
                      icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setInvoiceToShare(inv),
                    },
                    ...(!isReadOnlyAuditor && inv.status !== 'Paid'
                      ? [
                          {
                            id: 'record_pay',
                            label: t('free_depth_inv_record_payment', language),
                            icon: <CreditCard size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openPaymentModal(inv),
                          },
                          {
                            id: 'paid',
                            label: t('free_inv_doc_mark_paid_btn', language),
                            icon: <CheckCircle size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => updateInvoiceStatus(inv.id, 'Paid'),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && inv.status === 'Draft'
                      ? [
                          {
                            id: 'sent',
                            label: t('free_invoice_status_sent', language),
                            icon: <Send size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => updateInvoiceStatus(inv.id, 'Sent'),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && inv.isRecurring
                      ? [
                          {
                            id: 'gen_rec',
                            label: t('free_depth_inv_gen_recurring', language),
                            icon: <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => generateRecurringFreelanceInvoice(inv.id),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && (inv.status === 'Overdue' || inv.status === 'Sent')
                      ? [
                          {
                            id: 'remind',
                            label: t('free_depth_inv_send_reminder', language),
                            icon: <BellRing size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => sendFreelanceInvoiceReminder(inv.id),
                          },
                        ]
                      : []),
                    ...(!isReadOnlyAuditor && !inv.unifiedDocumentId
                      ? [
                          {
                            id: 'sync_61',
                            label: t('free_depth_inv_sync_unified', language),
                            icon: <Link2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => createFreelanceUnifiedInvoice(inv.id),
                          },
                        ]
                      : []),
                  ]}
                />
              </InspectorSection>
              <InspectorSection index={1}>
                <InspectorBigStat
                  value={formatCurrencyAmount(inv.totalAmount, inv.currency)}
                  tone={inv.status === 'Paid' ? 'ok' : inv.status === 'Overdue' ? 'danger' : 'accent'}
                  caption={
                    inv.currency !== 'DZD'
                      ? `≈ ${computeInvoiceDzdEquivalent(inv.totalAmount, inv.currency, inv.fxRateToDzd).toLocaleString()} DZD · ${t('free_inv_table_due', language)}: ${inv.dueDate}`
                      : `${t('free_inv_table_due', language)}: ${inv.dueDate}`
                  }
                />
              </InspectorSection>
              <InspectorSection
                index={2}
                title={isAr ? 'ملخص الفاتورة' : isFr ? 'Détails Facture' : 'Invoice Breakdown'}
              >
                <InspectorCard>
                  <InspectorKeyValue
                    label={t('free_invoice_client', language)}
                    value={inv.clientName}
                  />
                  <InspectorKeyValue
                    label={t('free_inv_table_date', language)}
                    value={inv.issueDate}
                    mono
                  />
                  <InspectorKeyValue
                    label={t('free_inv_table_due', language)}
                    value={inv.dueDate}
                    mono
                  />
                  {inv.currency !== 'DZD' && (
                    <InspectorKeyValue
                      label={t('free_depth_inv_fx_rate', language)}
                      value={`1 ${inv.currency} = ${resolveFreelanceFxRate(inv.currency, inv.fxRateToDzd)} DZD`}
                      mono
                    />
                  )}
                  {inv.isRecurring && (
                    <InspectorKeyValue
                      label={t('free_depth_inv_recurring', language)}
                      value={`${inv.recurrenceInterval || 'monthly'}${inv.nextRecurrenceDate ? ` (${inv.nextRecurrenceDate})` : ''}`}
                      mono
                    />
                  )}
                  {inv.lastRemindedAt && (
                    <InspectorKeyValue
                      label={t('free_depth_inv_last_reminded', language)}
                      value={inv.lastRemindedAt.slice(0, 10)}
                      mono
                    />
                  )}
                  <InspectorKeyValue
                    label={isAr ? 'الضريبة' : isFr ? 'TVA' : 'Tax'}
                    value={`${inv.taxPercent}% (${formatCurrencyAmount(inv.taxAmount, inv.currency)})`}
                    mono
                    isLast={!inv.notes}
                  />
                  {inv.notes && (
                    <InspectorKeyValue
                      label={t('free_inv_notes_terms', language)}
                      value={inv.notes}
                      isLast
                    />
                  )}
                </InspectorCard>
              </InspectorSection>
              <InspectorSection index={3} title={isAr ? 'المرفقات' : isFr ? 'Pièces jointes & Contrats' : 'Attachments'}>
                <EntityAttachmentsPod
                  entityType="freelance_invoice"
                  entityId={inv.id}
                  entityLabel={inv.invoiceNumber}
                  compact
                />
              </InspectorSection>
            </>
          );
        }}
      />

      {/* Create Invoice Modal */}
      <KineticModalShell
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        maxWidthClass="max-w-xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_inv_modal_new_title', language)}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {t('free_inv_modal_new_title', language)}
            </h3>
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
              aria-label={t('free_clients_cancel', language)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <form id="free-create-invoice-form" onSubmit={handleCreateInvoiceSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
            <FiscalDateWarningBanner dateIso={new Date().toISOString().split('T')[0]} compact />
            <div className="flex items-center justify-between text-xs text-[var(--muted)] bg-[var(--panel)] px-3 py-1.5 rounded-lg">
              <span>{isFr ? 'Prochain N° :' : isAr ? 'الرقم التالي:' : 'Next Ref:'} <strong className="font-mono">{previewFor('free_fee_note') || `NH-${new Date().getFullYear()}-...`}</strong></span>
              {taxContext.isZeroTva && (
                <span className="text-amber-700 dark:text-amber-300 font-medium">{taxContext.shortBadge}</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <LabelSelect
                  field="TargetClient"
                  label={`${t('free_invoice_client', language)} *`}
                  placeholder={t('free_inv_ph_select_client', language)}
                  value={targetClientId}
                  onChange={(clientId) => {
                    setTargetClientId(clientId);
                    const cl = freelanceClients.find((c) => c.id === clientId);
                    if (cl) {
                      setCurrency(cl.currency);
                      setFxRateToDzd(tenantFxRates[cl.currency]);
                    }
                  }}
                  options={freelanceClients.map((c) => ({
                    value: c.id,
                    label: c.name,
                    sublabel: `${c.company || t('free_clients_private_badge', language)} · ${
                      c.currency
                    }`,
                  }))}
                  searchable
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <div>
                <LabelSelect
                  field="InvoiceCurrency"
                  label={t('free_clients_currency', language)}
                  value={currency}
                  onChange={(val) => {
                    const nextCur = val as CurrencyCode;
                    setCurrency(nextCur);
                    setFxRateToDzd(tenantFxRates[nextCur]);
                  }}
                  options={[
                    { value: 'DZD', label: 'DZD' },
                    { value: 'EUR', label: 'EUR' },
                    { value: 'USD', label: 'USD' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <LabelSelect
                field="InitialStatus"
                label={t('free_depth_inv_status_initial', language)}
                value={initialStatus}
                onChange={(val) => setInitialStatus(val as 'Draft' | 'Sent')}
                options={[
                  { value: 'Draft', label: t('free_invoice_status_draft', language) },
                  { value: 'Sent', label: t('free_invoice_status_sent', language) },
                ]}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="DueDate"
                label={`${t('free_invoice_due', language)} *`}
                type="date"
                required
                value={dueDate}
                onChange={setDueDate}
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="TaxPercent"
                label={t('free_inv_doc_tax', language)}
                type="number"
                min={0}
                max={100}
                disabled={taxContext.isZeroTva}
                value={String(taxContext.isZeroTva ? 0 : taxPercent)}
                onChange={(val) => setTaxPercent(taxContext.isZeroTva ? 0 : Number(val) || 0)}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            {currency !== 'DZD' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--panel)]">
                <LabelInput
                  field="FxRateToDzd"
                  label={`${t('free_depth_inv_fx_rate', language)} (1 ${currency})`}
                  type="number"
                  min={1}
                  value={String(fxRateToDzd)}
                  onChange={(val) => setFxRateToDzd(Number(val) || 1)}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <div className="flex flex-col justify-center">
                  <span className="t-small text-[var(--muted)]">
                    {t('free_depth_inv_dzd_equiv', language)}
                  </span>
                  <span className="t-card font-semibold tabular-nums text-[var(--ink)]">
                    {computeInvoiceDzdEquivalent(createTotalPreview, currency, fxRateToDzd).toLocaleString()} DZD
                  </span>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--panel)]">
              <div className="flex items-center gap-3">
                <LiveSwitch
                  checked={isRecurring}
                  onCheckedChange={setIsRecurring}
                  aria-label={t('free_depth_inv_recurring', language)}
                />
                <span className="font-medium text-[var(--ink)]">
                  {t('free_depth_inv_recurring', language)}
                </span>
              </div>
              {isRecurring && (
                <div className="w-44">
                  <LabelSelect
                    field="RecurrenceInterval"
                    label={t('free_depth_inv_recurrence_interval', language)}
                    value={recurrenceInterval}
                    onChange={(val) => setRecurrenceInterval(val as FreelanceRecurrenceInterval)}
                    options={[
                      { value: 'weekly', label: t('free_depth_inv_int_weekly', language) },
                      { value: 'monthly', label: t('free_depth_inv_int_monthly', language) },
                      { value: 'quarterly', label: t('free_depth_inv_int_quarterly', language) },
                      { value: 'yearly', label: t('free_depth_inv_int_annual', language) },
                    ]}
                    width="100%"
                    height={36}
                    corner={10}
                  />
                </div>
              )}
            </div>
            <div className="space-y-2 pt-3 border-t border-[var(--atr-divider)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--ink)]">
                  {t('free_deliv_title', language)}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {activeFreelanceFormules.length > 0 && (
                    <div className="min-w-[200px]">
                      <LabelSelect
                        field="FreelanceFormulePicker"
                        label={isAr ? 'إدراج باقة' : isFr ? 'Insérer Forfait' : 'Insert Package'}
                        value={selectedFormuleId}
                        onChange={(fid) => {
                          const frm = activeFreelanceFormules.find((f) => f.id === fid);
                          if (!frm) return;
                          const label = frm.code ? `[${frm.code}] ${frm.name}` : frm.name;
                          const rate = Math.max(0, Number(frm.priceAmount) || 0);
                          setItems((prev) => {
                            const nextRow = { description: label, quantity: 1, unitRate: rate };
                            const isDefaultPlaceholder =
                              prev.length === 1 &&
                              prev[0].unitRate === 1500 &&
                              prev[0].description === t('free_inv_default_item_desc', language);
                            return isDefaultPlaceholder ? [nextRow] : [...prev, nextRow];
                          });
                          setSelectedFormuleId('');
                        }}
                        options={[
                          {
                            value: '',
                            label: isAr ? '— اختر باقة —' : isFr ? '— Choisir forfait —' : '— Pick package —',
                          },
                          ...activeFreelanceFormules.map((f) => ({
                            value: f.id,
                            label: `${f.code ? `[${f.code}] ` : ''}${f.name} (${formatCurrencyAmount(f.priceAmount, f.currency || currency)})`,
                          })),
                        ]}
                        width="100%"
                        height={34}
                        corner={10}
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleAddItemRow}
                    className="text-[var(--brand-text)] hover:underline font-semibold cursor-pointer"
                  >
                    + {t('free_inv_btn_add_line', language)}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-6">
                      <LabelInput
                        field={`InvItemDesc-${idx}`}
                        label={t('free_inv_item_desc', language)}
                        required
                        value={item.description}
                        onChange={(v) => handleItemChange(idx, 'description', v)}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <LabelInput
                        field={`InvItemQty-${idx}`}
                        label={t('free_inv_ph_qty', language)}
                        type="number"
                        min={1}
                        value={String(item.quantity)}
                        onChange={(v) => handleItemChange(idx, 'quantity', Number(v) || 1)}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    <div className={items.length > 1 ? 'sm:col-span-3' : 'sm:col-span-4'}>
                      <LabelInput
                        field={`InvItemRate-${idx}`}
                        label={t('free_inv_ph_rate', language)}
                        type="number"
                        min={0}
                        value={String(item.unitRate)}
                        onChange={(v) => handleItemChange(idx, 'unitRate', Number(v) || 0)}
                        width="100%"
                        height={40}
                        corner={12}
                      />
                    </div>
                    {items.length > 1 && (
                      <div className="sm:col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(idx)}
                          className="p-2 text-[var(--muted)] hover:text-rose-500 cursor-pointer"
                          aria-label="Remove line"
                        >
                          <X size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="pt-3 border-t border-[var(--atr-divider)]">
              <LabelTextarea
                field="InvoiceNotes"
                label={t('free_inv_notes_terms', language)}
                rows={2}
                value={notes}
                onChange={setNotes}
                placeholder={t('free_inv_notes_ph', language)}
                width="100%"
                corner={12}
              />
            </div>
          </form>
          <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
            <Button type="button" tone="soft" size={40} onClick={() => setIsCreateModalOpen(false)}>
              {t('free_clients_cancel', language)}
            </Button>
            <Button type="submit" form="free-create-invoice-form" tone="accent" size={40}>
              {t('free_inv_btn_new', language)}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      {/* Delete Invoice Modal */}
      <KineticModalShell
        isOpen={Boolean(invoiceToDelete)}
        onClose={() => setInvoiceToDelete(null)}
        role="alertdialog"
        maxWidthClass="max-w-md"
        zIndexClass="z-[70]"
        scrimClassName="bg-black/60"
        ariaLabel={t('common_delete', language)}
      >
        {retainedInvoiceToDelete && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center gap-3 text-rose-600 dark:text-rose-400 shrink-0">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-10 h-10 bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center shrink-0"
              >
                <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {t('common_delete', language)}
              </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <p className="t-cap text-[var(--atr-ink-2)] leading-relaxed">
                {t('free_clients_delete_confirm', language)}{' '}
                <strong className="text-[var(--ink)] font-semibold">
                  #{retainedInvoiceToDelete.invoiceNumber}
                </strong>{' '}
                ({retainedInvoiceToDelete.clientName})?
              </p>
            </div>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setInvoiceToDelete(null)}>
                {t('free_clients_cancel', language)}
              </Button>
              <AtriumButton
                type="button"
                variant="danger"
                size="md"
                onClick={() => {
                  if (!invoiceToDelete) return;
                  deleteFreelanceInvoice(invoiceToDelete.id);
                  if (selectedInvoice?.id === invoiceToDelete.id) setSelectedInvoice(null);
                  setInvoiceToDelete(null);
                }}
              >
                {t('common_delete', language)}
              </AtriumButton>
            </div>
          </div>
        )}
      </KineticModalShell>

      <InvoicePreviewModal
        isOpen={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
        invoice={previewInvoice}
        onMarkPaid={
          isReadOnlyAuditor
            ? undefined
            : (id) => {
                updateInvoiceStatus(id, 'Paid');
                if (previewInvoice) {
                  setPreviewInvoice({ ...previewInvoice, status: 'Paid' });
                }
              }
        }
      />

      {/* Edit Invoice Modal (Currency/FX locked once non-Draft) */}
      <KineticModalShell
        isOpen={Boolean(invoiceToEdit)}
        onClose={() => setInvoiceToEdit(null)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-[60]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_depth_inv_edit_btn', language)}
      >
        {invoiceToEdit && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {t('free_depth_inv_edit_btn', language)} · {invoiceToEdit.invoiceNumber}
              </h3>
              <button
                type="button"
                onClick={() => setInvoiceToEdit(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
                aria-label={t('free_clients_cancel', language)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <form id="free-edit-invoice-form" onSubmit={handleEditInvoiceSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
              {invoiceToEdit.status !== 'Draft' && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 t-small">
                  <Lock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                  <span>{t('free_depth_inv_fx_locked_msg', language)}</span>
                </div>
              )}

              {editError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 t-small font-medium">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelSelect
                  field="EditInvoiceCurrency"
                  label={t('free_clients_currency', language)}
                  value={editCurrency}
                  disabled={invoiceToEdit.status !== 'Draft'}
                  onChange={(val) => {
                    const c = val as CurrencyCode;
                    setEditCurrency(c);
                    setEditFxRateToDzd(tenantFxRates[c]);
                  }}
                  options={[
                    { value: 'DZD', label: 'DZD' },
                    { value: 'EUR', label: 'EUR' },
                    { value: 'USD', label: 'USD' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="EditFxRate"
                  label={t('free_depth_inv_fx_rate', language)}
                  type="number"
                  min={1}
                  disabled={invoiceToEdit.status !== 'Draft' || editCurrency === 'DZD'}
                  value={String(editCurrency === 'DZD' ? 1 : editFxRateToDzd)}
                  onChange={(v) => setEditFxRateToDzd(Number(v) || 1)}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <LabelSelect
                  field="EditStatus"
                  label={t('free_inv_table_status', language)}
                  value={editStatus}
                  onChange={(v) => setEditStatus(v as InvoiceStatus)}
                  options={[
                    { value: 'Draft', label: t('free_invoice_status_draft', language) },
                    { value: 'Sent', label: t('free_invoice_status_sent', language) },
                    { value: 'Overdue', label: t('free_invoice_status_overdue', language) },
                    { value: 'Paid', label: t('free_invoice_status_paid', language) },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="EditDueDate"
                  label={t('free_invoice_due', language)}
                  type="date"
                  value={editDueDate}
                  onChange={setEditDueDate}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="EditTaxPercent"
                  label={t('free_inv_doc_tax', language)}
                  type="number"
                  min={0}
                  max={100}
                  disabled={taxContext.isZeroTva}
                  value={String(taxContext.isZeroTva ? 0 : editTaxPercent)}
                  onChange={(v) => setEditTaxPercent(taxContext.isZeroTva ? 0 : Number(v) || 0)}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--panel)]">
                <div className="flex items-center gap-3">
                  <LiveSwitch
                    checked={editIsRecurring}
                    onCheckedChange={setEditIsRecurring}
                    aria-label={t('free_depth_inv_recurring', language)}
                  />
                  <span className="font-medium text-[var(--ink)]">
                    {t('free_depth_inv_recurring', language)}
                  </span>
                </div>
                {editIsRecurring && (
                  <div className="w-44">
                    <LabelSelect
                      field="EditRecurrenceInterval"
                      label={t('free_depth_inv_recurrence_interval', language)}
                      value={editRecurrenceInterval}
                      onChange={(val) => setEditRecurrenceInterval(val as FreelanceRecurrenceInterval)}
                      options={[
                        { value: 'weekly', label: t('free_depth_inv_int_weekly', language) },
                        { value: 'monthly', label: t('free_depth_inv_int_monthly', language) },
                        { value: 'quarterly', label: t('free_depth_inv_int_quarterly', language) },
                        { value: 'yearly', label: t('free_depth_inv_int_annual', language) },
                      ]}
                      width="100%"
                      height={36}
                      corner={10}
                    />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--atr-divider)]">
                <LabelTextarea
                  field="EditNotes"
                  label={t('free_inv_notes_terms', language)}
                  rows={2}
                  value={editNotes}
                  onChange={setEditNotes}
                  width="100%"
                  corner={12}
                />
              </div>
            </form>

            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button type="button" tone="soft" size={40} onClick={() => setInvoiceToEdit(null)}>
                {t('free_clients_cancel', language)}
              </Button>
              <Button type="submit" form="free-edit-invoice-form" tone="accent" size={40}>
                {t('common_save', language)}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      {/* Record Payment Modal (Unified 6.2) */}
      <KineticModalShell
        isOpen={Boolean(invoiceForPayment)}
        onClose={() => setInvoiceForPayment(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[65]"
        scrimClassName="bg-black/60"
        ariaLabel={t('free_depth_inv_record_payment', language)}
      >
        {invoiceForPayment && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            data-sq="panel"
            data-sq-border="solid"
            className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--atr-divider)] flex items-center justify-between gap-3 shrink-0">
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {t('free_depth_inv_record_payment', language)} · {invoiceForPayment.invoiceNumber}
              </h3>
              <button
                type="button"
                onClick={() => setInvoiceForPayment(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer shrink-0"
                aria-label={t('free_clients_cancel', language)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form id="free-record-payment-form" onSubmit={handleRecordPaymentSubmit} className="min-h-0 flex-1 overflow-y-auto p-6 space-y-4 t-cap">
              <LabelInput
                field="PayAmount"
                label={`${t('free_depth_inv_payment_amount', language)} (${invoiceForPayment.currency})`}
                type="number"
                min={1}
                required
                value={String(payAmount)}
                onChange={(v) => setPayAmount(Number(v) || 0)}
                width="100%"
                height={40}
                corner={12}
              />
              {invoiceForPayment.currency !== 'DZD' && (
                <div className="p-2.5 rounded-xl bg-[var(--panel)] t-small text-[var(--atr-ink-2)] tabular-nums">
                  {t('free_depth_inv_dzd_equiv', language)}:{' '}
                  <strong>
                    {computeInvoiceDzdEquivalent(
                      payAmount,
                      invoiceForPayment.currency,
                      invoiceForPayment.fxRateToDzd
                    ).toLocaleString()}{' '}
                    DZD
                  </strong>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelSelect
                  field="PayMethod"
                  label={t('free_depth_inv_payment_method', language)}
                  value={payMethod}
                  onChange={(v) =>
                    setPayMethod(v as 'bank_transfer' | 'ccp' | 'cash' | 'baridimob')
                  }
                  options={[
                    { value: 'bank_transfer', label: 'Wire / Bank Transfer' },
                    { value: 'ccp', label: 'CCP' },
                    { value: 'baridimob', label: 'BaridiMob' },
                    { value: 'cash', label: 'Cash' },
                  ]}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  field="PayDate"
                  label={t('free_depth_inv_payment_date', language)}
                  type="date"
                  required
                  value={payDate}
                  onChange={setPayDate}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>
              <LabelInput
                field="PayNotes"
                label={t('free_inv_notes_terms', language)}
                value={payNotes}
                onChange={setPayNotes}
                width="100%"
                height={40}
                corner={12}
              />
            </form>
            <div className="px-6 py-3.5 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-3 shrink-0">
              <Button
                type="button"
                tone="soft"
                size={40}
                onClick={() => setInvoiceForPayment(null)}
              >
                {t('free_clients_cancel', language)}
              </Button>
              <Button type="submit" form="free-record-payment-form" tone="accent" size={40}>
                {t('free_depth_inv_record_payment', language)}
              </Button>
            </div>
          </div>
        )}
      </KineticModalShell>

      <ShareArtifactModal
        isOpen={Boolean(invoiceToShare)}
        onClose={() => setInvoiceToShare(null)}
        language={language}
        title={invoiceToShare ? `${invoiceToShare.invoiceNumber} — ${invoiceToShare.clientName}` : ''}
        subtitle={invoiceToShare?.clientCompany || invoiceToShare?.dueDate}
        shareText={
          invoiceToShare
            ? [
                `Invoice: ${invoiceToShare.invoiceNumber}`,
                `Client: ${invoiceToShare.clientName}${invoiceToShare.clientCompany ? ` (${invoiceToShare.clientCompany})` : ''}`,
                `Amount: ${formatCurrencyAmount(invoiceToShare.totalAmount, invoiceToShare.currency)}${
                  invoiceToShare.currency !== 'DZD'
                    ? ` (≈ ${computeInvoiceDzdEquivalent(
                        invoiceToShare.totalAmount,
                        invoiceToShare.currency,
                        invoiceToShare.fxRateToDzd
                      ).toLocaleString()} DZD)`
                    : ''
                }`,
                `Due Date: ${invoiceToShare.dueDate}`,
                `Status: ${invoiceToShare.status}`,
                invoiceToShare.shareToken ? `Ref: ${invoiceToShare.shareToken}` : '',
              ]
                .filter(Boolean)
                .join('\n')
            : ''
        }
        onOpenPrintPdf={
          invoiceToShare
            ? () => {
                setPreviewInvoice(invoiceToShare);
              }
            : undefined
        }
      />
    </div>
  );
};
