import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Calendar,
  Clock,
  Scale,
  Gavel,
  FileText,
  CheckCircle2,
  X,
  Check,
  ArrowRight,
  MapPin,
  Bell,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { pickLocalizedText, runUndoBatch } from '../../../services/undoEngine';
import { CrmParty, LegalHearing } from '../../../types';
import {
  filterMattersByRole,
  prepareHearingOrDeadlineReminder,
  validateOrShiftHearingDate,
  type LegalCabinetRoleKey,
} from '../../../utils/legalDepth';
import { useLegalData } from './legalData';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { AtriumButton } from '../../ui/AtriumButton';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonCollectionScreen } from '../../ui/skeleton/StructuralSkeletons';
import { useTabTransition, COLLECTION_MORPH_MODES } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import { CpcaDeadlineModal } from '../../modals/CpcaDeadlineModal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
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

export const LegalHearingsView: React.FC<any> = () => {
  const {
    account,
    language,
    activeLegalRole,
    currentBusiness,
    businessConfig,
    currentBranch,
    currentUser,
    branches,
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
      isSyncing: s.isSyncing,
      networkMode: s.networkMode,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canDeleteHearing =
    !isReadOnlyAuditor &&
    !['avocat_collaborateur', 'clerc_notaire', 'premier_clerc', 'secretaire_caisse'].includes(
      String(activeLegalRole || '')
    );
  const cpcaAlertDays = businessConfig?.categorySettings?.cpcaAlertDays ?? 10;
  const legalPracticeMode = businessConfig?.categorySettings?.legalPracticeMode || 'Avocat';

  const {
    entities,
    hearings: rawHearings,
    matters: rawMatters,
    deadlines: rawDeadlines,
    holidays,
    addHearing,
    updateHearing,
    deleteHearing,
    addCPCADeadline,
    recalculateDeadlinesByHolidays,
  } = useLegalData();

  const { matters, hearings, deadlines } = useMemo(() => {
    const visibleMatters = filterMattersByRole(
      rawMatters || [],
      activeLegalRole as LegalCabinetRoleKey
    );
    const allMatterIds = new Set((rawMatters || []).map((m) => m.id));
    const visibleMatterIds = new Set(visibleMatters.map((m) => m.id));
    const isLinkedMatterVisible = (matterId?: string) =>
      !matterId || !allMatterIds.has(matterId) || visibleMatterIds.has(matterId);
    return {
      matters: visibleMatters,
      hearings: (rawHearings || []).filter((h) => isLinkedMatterVisible(h.matterId)),
      deadlines: (rawDeadlines || []).filter((d) => isLinkedMatterVisible(d.matterId)),
    };
  }, [rawMatters, rawHearings, rawDeadlines, activeLegalRole]);

  const { showSkeleton, isTimedOut, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: hearings.length > 0,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [codeFilter, setCodeFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;
  const [hybridView, setHybridView] = useState<'docket' | 'register'>('docket');
  const hybridTransition = useTabTransition(hybridView, { kind: 'bead' });
  const displayHybridView = hybridTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>(['hear_01']));
  const [sortBy, setSortBy] = useState<string>('hearingDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [isCpcaModalOpen, setIsCpcaModalOpen] = useState(false);
  const [isNewHearingModalOpen, setIsNewHearingModalOpen] = useState(false);

  const [selectedHearing, setSelectedHearing] = useState<LegalHearing | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeInspectorTab, setActiveInspectorTab] = useState<string>('audience');

  const [formMatterId, setFormMatterId] = useState(matters[0]?.id || '');
  const [formHearingDate, setFormHearingDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [formHearingTime, setFormHearingTime] = useState('09:30');
  const [formCourtName, setFormCourtName] = useState("Tribunal de Sidi M'Hamed");
  const [formCourtRoom, setFormCourtRoom] = useState('Salle 04');
  const [formChamber, setFormChamber] = useState('Chambre Commerciale');
  const [formBenchJudge, setFormBenchJudge] = useState('Président Benalia');
  const [formPurpose, setFormPurpose] = useState('Plaidoirie sur le fond & communication de pièces');
  const [formPostponementCode, setFormPostponementCode] = useState('RPP');

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const activeHearing = useMemo(() => {
    if (!selectedHearing) return null;
    return hearings.find((h) => h.id === selectedHearing.id) || selectedHearing;
  }, [selectedHearing, hearings]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    hearings.forEach((h) => {
      const b = resolveRecordBranch(h, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [hearings, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: hearings.length },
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
        count: branchCounts.get(currentBranch.id) || hearings.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, hearings.length, isAr, isEn]);

  const filteredHearings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = hearings.filter((h) => {
      if (filterCategory === 'Scheduled' && h.isCompleted) return false;
      if (filterCategory === 'Completed' && !h.isCompleted) return false;
      if (filterCategory === 'Postponed' && h.status !== 'Postponed') return false;
      if (codeFilter !== 'All' && (h.postponementCode || '') !== codeFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(h, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (q) {
        const match =
          (h.matterNumber || '').toLowerCase().includes(q) ||
          (h.matterTitle || '').toLowerCase().includes(q) ||
          (h.courtName || '').toLowerCase().includes(q) ||
          (h.benchJudge || '').toLowerCase().includes(q) ||
          (h.purpose || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      } else if (sortBy === 'courtName') {
        cmp = (a.courtName || '').localeCompare(b.courtName || '');
      } else {
        cmp = (a.hearingDate || '').localeCompare(b.hearingDate || '');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    hearings,
    filterCategory,
    codeFilter,
    branchFilter,
    searchQuery,
    sortBy,
    sortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const totalScheduled = useMemo(() => hearings.filter((h) => !h.isCompleted).length, [hearings]);
  const totalPostponed = useMemo(
    () => hearings.filter((h) => h.status === 'Postponed').length,
    [hearings]
  );
  const totalCriticalDeadlines = useMemo(() => {
    const todayMs = Date.now();
    return deadlines.filter((d) => {
      if (d.status === 'approaching' || d.status === 'critical') return true;
      if (d.status === 'forfeited' || d.status === 'filed') return false;
      if (!d.terminalExpiryDate) return false;
      const daysLeft = Math.ceil((new Date(d.terminalExpiryDate).getTime() - todayMs) / 86400000);
      return Number.isFinite(daysLeft) && daysLeft >= 0 && daysLeft <= cpcaAlertDays;
    }).length;
  }, [deadlines, cpcaAlertDays]);
  const totalCompleted = useMemo(() => hearings.filter((h) => h.isCompleted).length, [hearings]);

  const hearingDateCheck = useMemo(
    () => validateOrShiftHearingDate(formHearingDate, holidays),
    [formHearingDate, holidays]
  );

  const handleCreateHearing = (e: React.FormEvent) => {
    e.preventDefault();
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
    if (!formHearingDate || !formCourtName.trim()) {
      showToast(
        isAr ? 'يرجى تحديد تاريخ الجلسة والمحكمة' : "Veuillez renseigner la date d'audience et la juridiction",
        'error'
      );
      return;
    }
    const matter = matters.find((m) => m.id === formMatterId);
    const check = validateOrShiftHearingDate(formHearingDate, holidays);
    const newH: LegalHearing = {
      id: `hear_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      matterId: formMatterId,
      matterNumber: matter?.matterNumber || 'DOS-2026-AUTO',
      matterTitle: matter?.title || 'Dossier Contentieux',
      matterTitleAr: matter?.titleAr,
      hearingDate: check.adjustedDate,
      originalRequestedDate: check.wasShifted ? check.requestedDate : undefined,
      autoShiftedReason: check.reason,
      hearingTime: formHearingTime.trim(),
      courtName: formCourtName.trim(),
      courtRoom: formCourtRoom.trim(),
      chamber: formChamber.trim(),
      benchJudge: formBenchJudge.trim(),
      purpose: formPurpose.trim(),
      purposeAr: isAr ? 'مرافعة وتبادل المذكرات' : undefined,
      resultSummary: "En cours d'instruction",
      postponementCode: formPostponementCode,
      isCompleted: false,
      status: 'Scheduled',
    };
    addHearing(newH);
    if (check.wasShifted) {
      showToast(
        `${isAr ? 'تم ترحيل تاريخ الجلسة تلقائياً إلى' : 'Audience reportée automatiquement au'} ${check.adjustedDate} (${check.reason || ''})`,
        'info'
      );
    }
    setIsNewHearingModalOpen(false);
  };

  const togglePin = useCallback((h: LegalHearing) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(h.id)) next.delete(h.id);
      else next.add(h.id);
      return next;
    });
  }, []);

  const handleExportCsv = useCallback(() => {
    downloadCsvSafe(
      'atrium-legal-hearings.csv',
      ['Date', 'Heure', 'N° Dossier', 'Intitulé', 'Juridiction', 'Chambre', 'Salle', 'Code', 'Statut', 'Branche'],
      filteredHearings.map((h) => [
        h.hearingDate,
        h.hearingTime || '',
        h.matterNumber || '',
        h.matterTitle || '',
        h.courtName || '',
        h.chamber || '',
        h.courtRoom || '',
        h.postponementCode || '',
        h.isCompleted ? 'Plaidée' : 'Fixée',
        resolveRecordBranch(h, branchesById, currentBranch, language).name,
      ])
    );
    showToast(isAr ? 'تم تصدير سجل الجلسات' : 'Export des audiences généré', 'success');
  }, [filteredHearings, branchesById, currentBranch, language, isAr]);

  const hearingColumns: ColumnDefinition<LegalHearing>[] = useMemo(
    () => [
      {
        key: 'hearingDate',
        header: isAr ? 'تاريخ وساعة الجلسة' : 'Date, Heure & Salle',
        width: '2.3*',
        sortable: true,
        renderCell: (h) => (
          <div className="flex items-center gap-3 min-w-0 pr-2">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0"
            >
              <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="t-small font-semibold text-[var(--ink)] truncate">
                  {h.hearingDate} {h.hearingTime ? `à ${h.hearingTime}` : ''}
                </span>
                {pinnedIds.has(h.id) && (
                  <span className="t-small text-amber-500 font-semibold shrink-0">★ VIP</span>
                )}
              </div>
              <div className="t-cap text-[var(--muted)] tabular-nums mt-0.5 truncate">
                {h.courtRoom || "Salle d'Audience"} · {h.chamber || 'Chambre'}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'courtName',
        header: isAr ? 'المحكمة وهيئة الحكم' : 'Juridiction & Siège',
        width: '2.4*',
        sortable: true,
        renderCell: (h) => (
          <div className="t-cap min-w-0">
            <div className="font-semibold text-[var(--ink)] truncate">{h.courtName}</div>
            <div className="t-cap text-[var(--muted)] tabular-nums mt-0.5 truncate">
              {h.benchJudge || 'Président de Chambre'}
            </div>
          </div>
        ),
      },
      {
        key: 'matter',
        header: isAr ? 'رقم القضية والموضوع' : 'Dossier & Objet Litige',
        width: '2.4*',
        renderCell: (h) => (
          <div className="t-cap min-w-0">
            <div className="font-semibold tabular-nums text-[var(--brand-text)] truncate">{h.matterNumber}</div>
            <div className="text-[var(--atr-ink-2)] truncate t-cap mt-0.5">
              {isAr && h.matterTitleAr ? h.matterTitleAr : h.matterTitle}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع / المكتب' : isEn ? 'Branch' : 'Branche',
        width: '1.6*',
        sortable: true,
        renderCell: (h) => {
          const br = resolveRecordBranch(h, branchesById, currentBranch, language);
          return (
            <span className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{br.name}</span>
            </span>
          );
        },
      },
      {
        key: 'status',
        header: isAr ? 'الوضعية والكود' : 'Statut & Renvoi',
        width: '1.6*',
        renderCell: (h) => {
          const isDone = Boolean(h.isCompleted);
          return (
            <div className="flex flex-col gap-0.5">
              <span
                className={`t-small font-semibold px-2 py-1 rounded-full inline-block text-center ${
                  isDone
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                }`}
              >
                {isDone ? (isAr ? 'تمت' : 'Plaidée') : isAr ? 'مبرمجة' : 'Fixée'}
              </span>
              {h.postponementCode && (
                <span className="t-small tabular-nums font-semibold text-[var(--muted)] text-center">
                  Code: {h.postponementCode}
                </span>
              )}
            </div>
          );
        },
      },
    ],
    [isAr, isEn, pinnedIds, branchesById, currentBranch, language]
  );

  const getRowMeta = useCallback(
    (h: LegalHearing): KineticRowMeta => {
      const isDone = Boolean(h.isCompleted);
      const isPostponed = h.status === 'Postponed';
      const branchInfo = resolveRecordBranch(h, branchesById, currentBranch, language);
      return {
        avatarText: (h.postponementCode || 'AU').slice(0, 2).toUpperCase(),
        subline: `${h.matterNumber} · ${h.courtName}`,
        categoryLabel: h.postponementCode || h.chamber || 'Rôle',
        statusVariant: isDone ? 'active' : isPostponed ? 'warning' : 'info',
        statusLabel: isDone
          ? isAr ? 'تمت' : isEn ? 'Heard' : 'Plaidée'
          : isPostponed
          ? isAr ? 'مؤجلة' : isEn ? 'Adjourned' : 'Renvoi'
          : isAr ? 'مبرمجة' : isEn ? 'Scheduled' : 'Fixée',
        metricPrimary: `${h.hearingDate}${h.hearingTime ? ` · ${h.hearingTime}` : ''}`,
        metricSecondary: h.courtRoom || undefined,
        detailCol1: {
          heading: isAr ? 'المحكمة والقاعة' : isEn ? 'Court & Room' : 'Juridiction & Salle',
          primaryText: h.courtName,
          secondaryText: `${h.courtRoom || '—'} · ${h.chamber || '—'}`,
        },
        detailCol2: {
          heading: isAr ? 'التاريخ والقاضي' : isEn ? 'Date & Judge' : 'Date & Siège',
          primaryText: `${h.hearingDate}${h.hearingTime ? ` · ${h.hearingTime}` : ''}`,
          secondaryText: h.benchJudge || '—',
        },
        detailCol3: {
          heading: isAr ? 'القضية والفرع' : isEn ? 'Matter & Branch' : 'Dossier & Branche',
          primaryText: h.matterNumber,
          secondaryText: branchInfo.name,
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn]
  );

  const getFanActions = useCallback(
    (h: LegalHearing): KineticRowFanAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل الجلسة' : 'Fiche Audience',
        icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: (e) => {
          setDrawerOpenerEl(e.currentTarget);
          setSelectedHearing(h);
          setActiveInspectorTab('audience');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'plead',
              label: isAr ? 'تمت المرافعة' : 'Plaidée',
              icon: <Gavel size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                updateHearing({
                  ...h,
                  isCompleted: true,
                  status: 'Attended',
                  resultSummary: 'Plaidée sur le fond. En attente de délibéré.',
                });
              },
            },
            {
              id: 'renvoi',
              label: isAr ? 'تأجيل RPP' : 'Renvoi RPP',
              icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                updateHearing({
                  ...h,
                  postponementCode: 'RPP',
                  status: 'Postponed',
                  resultSummary: 'Renvoi accordé pour production de pièces adverses',
                });
              },
            },
          ]
        : []),
    ],
    [isAr, isReadOnlyAuditor, updateHearing]
  );

  const getDetailActions = useCallback(
    (h: LegalHearing): KineticDetailAction[] => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل الجلسة' : 'Fiche Audience',
        icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => {
          setSelectedHearing(h);
          setActiveInspectorTab('audience');
        },
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'plead',
              label: isAr ? 'تمت المرافعة' : 'Déclarer Plaidée',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Gavel size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => {
                updateHearing({
                  ...h,
                  isCompleted: true,
                  status: 'Attended',
                  resultSummary: 'Plaidée sur le fond. En attente de délibéré.',
                });
              },
            },
            {
              id: 'renvoi',
              label: isAr ? 'تأجيل (RPP)' : 'Reporter (RPP)',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
              onClick: () => {
                updateHearing({
                  ...h,
                  postponementCode: 'RPP',
                  status: 'Postponed',
                  resultSummary: 'Renvoi accordé pour production de pièces adverses',
                });
              },
            },
            {
              id: 'delibere',
              label: isAr ? 'حجز للمداولة' : 'Mise en Délibéré',
              icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                updateHearing({
                  ...h,
                  postponementCode: 'DELIB',
                  resultSummary: 'Affaire mise en délibéré pour prononcé de jugement',
                });
              },
            },
          ]
        : []),
    ],
    [isAr, isReadOnlyAuditor, updateHearing]
  );

  const getCustomActions = useCallback(
    (h: LegalHearing) => [
      {
        id: 'inspect',
        label: isAr ? 'تفاصيل الجلسة' : 'Fiche Audience',
        icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
        onClick: () => setSelectedHearing(h),
      },
      ...(!isReadOnlyAuditor
        ? [
            {
              id: 'renvoi',
              label: isAr ? 'تأجيل الجلسة (RPP)' : 'Reporter (Renvoi)',
              icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                updateHearing({
                  ...h,
                  postponementCode: 'RPP',
                  status: 'Postponed',
                  resultSummary: 'Renvoi accordé pour production de pièces adverses',
                });
              },
            },
            {
              id: 'plead',
              label: isAr ? 'تمت المرافعة' : 'Déclarer Plaidée',
              icon: <Gavel size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                updateHearing({
                  ...h,
                  isCompleted: true,
                  status: 'Attended',
                  resultSummary: 'Plaidée sur le fond. En attente de délibéré.',
                });
              },
            },
            {
              id: 'delibere',
              label: isAr ? 'حجز للمداولة' : 'Mise en Délibéré',
              icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              onClick: () => {
                updateHearing({
                  ...h,
                  postponementCode: 'DELIB',
                  resultSummary: 'Affaire mise en délibéré pour prononcé de jugement',
                });
              },
            },
          ]
        : []),
    ],
    [isAr, isReadOnlyAuditor, updateHearing]
  );

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'status',
        label: isAr ? 'وضعية الجلسة' : "Statut de l'Audience",
        value: filterCategory,
        onChange: setFilterCategory,
        resetValue: 'All',
        kind: 'segmented',
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous' },
          { value: 'Scheduled', label: isAr ? 'مبرمجة' : 'Fixées' },
          { value: 'Postponed', label: isAr ? 'مؤجلة' : 'Renvois' },
          { value: 'Completed', label: isAr ? 'منتهية' : 'Plaidées' },
        ],
      },
      {
        id: 'code',
        label: isAr ? 'رمز التأجيل' : 'Code Renvoi',
        value: codeFilter,
        onChange: setCodeFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Tous', count: hearings.length },
          {
            value: 'RPP',
            label: 'RPP (Pièces)',
            count: hearings.filter((h) => h.postponementCode === 'RPP').length,
          },
          {
            value: 'RPO',
            label: 'RPO (Observations)',
            count: hearings.filter((h) => h.postponementCode === 'RPO').length,
          },
          {
            value: 'DELIB',
            label: 'DELIB (Délibéré)',
            count: hearings.filter((h) => h.postponementCode === 'DELIB').length,
          },
        ],
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / المكتب' : isEn ? 'Branch' : 'Branche / Cabinet',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ],
    [isAr, isEn, filterCategory, codeFilter, branchFilter, hearings, branchOptions]
  );

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (filterCategory !== 'All') {
      chips.push({
        key: 'status',
        label: filterCategory,
        onRemove: () => setFilterCategory('All'),
      });
    }
    if (codeFilter !== 'All') {
      chips.push({
        key: 'code',
        label: codeFilter,
        onRemove: () => setCodeFilter('All'),
      });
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
  }, [filterCategory, codeFilter, branchFilter, branchOptions]);

  const activeAdvancedCount =
    (filterCategory !== 'All' ? 1 : 0) +
    (codeFilter !== 'All' ? 1 : 0) +
    (branchFilter !== 'All' ? 1 : 0);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterCategory('All');
    setCodeFilter('All');
    setBranchFilter('All');
  }, []);

  const hasAnyFilters = Boolean(searchQuery.trim()) || activeChips.length > 0;

  if (showSkeleton && (hearings.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync}
      />
    );
  }

  const hearingsByDate = filteredHearings.reduce<Record<string, LegalHearing[]>>((acc, h) => {
    const key = h.hearingDate || 'Non datée';
    if (!acc[key]) acc[key] = [];
    acc[key].push(h);
    return acc;
  }, {});

  const isNotaryRole =
    activeLegalRole === 'notaire_titulaire' ||
    (activeLegalRole === 'avocat_associe' && legalPracticeMode === 'Notaire');
  const isAccountantRole =
    activeLegalRole === 'expert_comptable' ||
    (activeLegalRole === 'avocat_associe' && legalPracticeMode === 'Comptable');

  const screenTitle = isNotaryRole
    ? isAr
      ? 'الشهر العقاري'
      : isEn
      ? 'Registry'
      : 'Foncier'
    : isAccountantRole
    ? isAr
      ? 'المواعيد'
      : isEn
      ? 'Deadlines'
      : 'Échéances'
    : isAr
    ? 'الجلسات'
    : isEn
    ? 'Hearings'
    : 'Audiences';

  const handleBulkRecalcCpca = () => {
    const updatedCount = recalculateDeadlinesByHolidays();
    showToast(
      `${updatedCount} ${isAr ? 'ميعاد CPCA تم تحديثه وفق العطل' : 'délai(s) CPCA recalculé(s) selon jours fériés'}`,
      'success'
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<Scale size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={screenTitle}
        secondaryActions={
          <div className="flex items-center gap-2 flex-wrap">
            {!isReadOnlyAuditor && (
              <AtriumButton
                variant="ghost"
                size="sm"
                onClick={handleBulkRecalcCpca}
                className="whitespace-nowrap shrink-0"
                icon={<RefreshCw size={16} strokeWidth={2} aria-hidden="true" />}
              >
                <span>{isAr ? 'تحديث الآجال' : 'Recalculer CPCA'}</span>
              </AtriumButton>
            )}
            <AtriumButton
              variant="outline"
              onClick={() => setIsCpcaModalOpen(true)}
              className="whitespace-nowrap shrink-0 t-cap"
              icon={<Clock size={16} strokeWidth={2} aria-hidden="true" />}
            >
              <span>{isAr ? 'حساب ميعاد CPCA' : 'Calculer Délai CPCA'}</span>
            </AtriumButton>
          </div>
        }
        primaryAction={
          isReadOnlyAuditor
            ? undefined
            : {
                label: isAr ? 'برمجة جلسة جديدة' : 'Nouvelle Audience',
                onClick: () => setIsNewHearingModalOpen(true),
                dataAction: 'legal-hearing',
              }
        }
      />

      <BeadTabs
        value={hybridView}
        onValueChange={(val) => setHybridView(val as 'docket' | 'register')}
        onTransitionSettle={hybridTransition.notifySettled}
        aria-label={isAr ? 'عرض الجلسات' : isEn ? 'Hearings Layout' : 'Mode d’affichage des audiences'}
        options={[
          {
            id: 'docket',
            label: isAr ? 'الجلسات' : isEn ? 'Docket' : 'Rôle',
            tooltip: isAr ? 'رول الجلسات اليومي' : "Rôle d'Audience",
          },
          {
            id: 'register',
            label: isAr ? 'السجل' : isEn ? 'Registry' : 'Registre',
            tooltip: isAr ? 'الجدول الشامل للجلسات' : 'Registre UDC complet',
          },
        ]}
      />

      <TabTransitionPanel
        isSwitching={hybridTransition.isSwitching}
        revealKey={hybridTransition.revealKey}
        skeleton={
          <VerticalTabSkeleton
            preset={
              hybridView === 'docket'
                ? 'timeline'
                : viewMode === 'grid'
                ? 'collection_grid'
                : 'collection_table'
            }
          />
        }
      >
      <div className="space-y-6">
      <ScreenKpiBanner
        heading={isAr ? 'مؤشرات الرول والآجال القانونية' : "Indicateurs d'Audiencier & Délais CPCA"}
        language={language}
        primaryCard={{
          label: isAr ? 'الجلسات المبرمجة' : 'Audiences Fixées',
          badgeText: isAr ? 'مدرجة بالرول' : 'Fixées',
          count: totalScheduled,
          isActive: filterCategory === 'Scheduled',
          onToggle: () =>
            setFilterCategory((prev) => (prev === 'Scheduled' ? 'All' : 'Scheduled')),
          tone: 'emerald',
        }}
        secondaryCard={{
          label: isAr ? 'جلسات مؤجلة (Renvois)' : 'Audiences Renvoyées',
          badgeText: isAr ? 'تأجيل' : 'renvois',
          count: totalPostponed,
          isActive: filterCategory === 'Postponed',
          onToggle: () =>
            setFilterCategory((prev) => (prev === 'Postponed' ? 'All' : 'Postponed')),
          tone: 'terracotta',
        }}
        darkCard={{
          label: isAr ? 'قضايا نوقشت / قيد المداولة' : 'Affaires Plaidées & Délibérés',
          badgeCount: totalCriticalDeadlines,
          badgePrefix: '',
          badgeSuffix: isAr ? `مواعيد CPCA (≤${cpcaAlertDays}ي)` : `délais CPCA (≤${cpcaAlertDays}j)`,
          valueCount: totalCompleted,
          valuePrefix: '',
          caption: isAr
            ? `في انتظار النطق بالحكم · تنبيه CPCA قبل ${cpcaAlertDays} أيام`
            : `En délibéré · Alerte CPCA à J-${cpcaAlertDays}`,
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            displayHybridView === 'docket'
              ? isAr
                ? 'رول الجلسات اليومي'
                : "Rôle d'Audience par Date"
              : isAr
              ? 'السجل الشامل للجلسات'
              : 'Registre Complet des Audiences'
          }
          liveRegionText={`${filteredHearings.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث برقم القضية، المحكمة، القاضي...'
              : 'Rechercher par dossier, juridiction, juge...'
          }
          statusOptions={[
            { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Tous' },
            { value: 'Scheduled', label: isAr ? 'مبرمجة' : isEn ? 'Scheduled' : 'Fixées' },
            { value: 'Postponed', label: isAr ? 'مؤجلة' : isEn ? 'Postponed' : 'Renvois' },
            { value: 'Completed', label: isAr ? 'منتهية' : isEn ? 'Completed' : 'Plaidées' },
          ]}
          statusValue={filterCategory}
          onStatusChange={setFilterCategory}
          hasActiveAdvancedFilters={activeAdvancedCount > 0}
          activeFiltersCount={activeAdvancedCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          showViewToggle={displayHybridView === 'register'}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        {displayHybridView === 'docket' ? (
          <div className="space-y-5">
            {Object.keys(hearingsByDate).length === 0 ? (
              <KineticEmptyStateMotion motionKey="legal-docket-empty">
                <EmptyState
                  variant="island"
                  icon={<Gavel size={20} strokeWidth={1.8} aria-hidden="true" />}
                  title={
                    isAr
                      ? 'لا توجد جلسات قضائية مطابقة لمعايير البحث'
                      : "Aucune audience inscrite à l'audiencier"
                  }
                  description={
                    isAr
                      ? 'قم ببرمجة جلسة جديدة أو تعديل معايير التصفية'
                      : 'Cliquez sur « Nouvelle Audience » pour inscrire une date.'
                  }
                  primaryAction={{
                    label: isAr ? 'إعادة ضبط' : 'Réinitialiser',
                    onClick: resetAllFilters,
                  }}
                />
              </KineticEmptyStateMotion>
            ) : (
              Object.entries(hearingsByDate).map(([date, dateHearings]) => (
                <div
                  key={date}
                  data-sq="card"
                  data-sq-border="none"
                  className="bg-[var(--pod)] p-3 space-y-3"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--atr-divider)] flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Calendar size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                      <h3 className="t-label font-semibold text-[var(--ink)]">
                        {isAr ? `جلسة يوم ${date}` : `Audience du ${date}`}
                      </h3>
                      <span className="t-small bg-[var(--pri)]/15 text-[var(--brand-text)] font-semibold px-2 py-1 rounded-full">
                        {dateHearings.length} {isAr ? 'قضايا' : 'dossiers'}
                      </span>
                    </div>
                    <span className="t-cap text-[var(--muted)] tabular-nums">
                      {dateHearings[0]?.courtName}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {dateHearings.map((h) => (
                      <div key={h.id} className="sq-elev-card sq-elev-card-hover">
                        <button
                          type="button"
                          data-no-liquid="true"
                          data-sq="card"
                          data-sq-border="none"
                          onClick={(e) => {
                            setSelectedHearing(h);
                            setDrawerOpenerEl(e.currentTarget);
                          }}
                          className={`w-full text-left rtl:text-right p-4 transition-colors cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                            activeHearing?.id === h.id
                              ? 'bg-[var(--atr-hl)] ring-2 ring-[var(--pri)]/60'
                              : 'bg-[var(--card)] hover:bg-[var(--hover)]'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              data-sq="tile"
                              data-sq-border="none"
                              className="w-10 h-10 bg-[var(--atr-hl)] text-[var(--brand-text)] font-semibold flex items-center justify-center shrink-0"
                            >
                            <span className="t-small tabular-nums font-semibold">
                              {h.hearingTime || '09:00'}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold t-small text-[var(--brand-text)] tabular-nums shrink-0">
                                {h.matterNumber}
                              </span>
                              <span className="text-[var(--muted)]">·</span>
                              <span className="t-small font-semibold text-[var(--ink)] truncate">
                                {isAr && h.matterTitleAr ? h.matterTitleAr : h.matterTitle}
                              </span>
                            </div>
                            <div className="t-cap text-[var(--muted)] mt-0.5 flex items-center gap-2 flex-wrap">
                              <span>{h.courtRoom}</span>
                              <span>·</span>
                              <span>{h.chamber}</span>
                              <span>·</span>
                              <span className="font-medium text-[var(--atr-ink-2)]">
                                {h.benchJudge}
                              </span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={16} strokeWidth={2} aria-hidden="true" /></span>
                                {resolveRecordBranch(h, branchesById, currentBranch, language).name}
                              </span>
                            </div>
                            <div className="t-small text-[var(--atr-ink-2)] mt-1 font-medium">
                              {isAr ? 'الهدف: ' : 'Démarche : '}
                              {h.purpose}
                            </div>
                          </div>
                        </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {h.postponementCode && (
                              <span className="t-small tabular-nums font-semibold px-2 py-1 rounded-full bg-[var(--chip)] text-[var(--atr-ink-2)]">
                                {h.postponementCode}
                              </span>
                            )}
                            <span
                              className={`t-small font-semibold px-2 py-1 rounded-full ${
                                h.isCompleted
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {h.isCompleted ? (isAr ? 'تمت' : 'Plaidée') : isAr ? 'مبرمجة' : 'Fixée'}
                            </span>
                            <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)] dark:text-[var(--muted)]"><ArrowRight size={16} strokeWidth={2} aria-hidden="true" /></span>
                          </div>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <TabTransitionPanel
            isSwitching={viewTransition.isSwitching}
            revealKey={viewTransition.revealKey}
            skeleton={
              <VerticalTabSkeleton
                preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'}
              />
            }
          >
          <UniversalDataCollection<LegalHearing>
            hideToolbar
            items={filteredHearings}
            keyExtractor={(h) => h.id}
            columns={hearingColumns}
            viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            onBulkDelete={
              !canDeleteHearing
                ? undefined
                : (ids) => {
                    const count = ids.size;
                    runUndoBatch(
                      {
                        operationType: 'bulk',
                        vertical: 'legal_accounting',
                        affectedCount: count,
                        summary: pickLocalizedText(language, {
                          fr: `${count} audiences retirées du rôle`,
                          en: `${count} hearings deleted`,
                          ar: `تم حذف ${count} جلسات`,
                        }),
                        toastTitle: pickLocalizedText(language, {
                          fr: 'Rôle des Audiences',
                          en: 'Hearings Docket',
                          ar: 'جدول الجلسات',
                        }),
                      },
                      () => {
                        ids.forEach((id) => deleteHearing(id));
                      }
                    );
                    setSelectedIds(new Set());
                  }
            }
            isPinned={(h) => pinnedIds.has(h.id)}
            onTogglePin={togglePin}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortBy(key);
              setSortDir(dir);
            }}
            openItemId={activeHearing?.id ?? null}
            onItemClick={(h, el) => {
              setSelectedHearing(h);
              setDrawerOpenerEl(el || null);
            }}
            onViewDetails={(h, el) => {
              setSelectedHearing(h);
              setDrawerOpenerEl(el || null);
            }}
            getRowMeta={getRowMeta}
            getFanActions={getFanActions}
            getDetailActions={getDetailActions}
            onDelete={
              !canDeleteHearing
                ? undefined
                : (h) => {
                    deleteHearing(h.id);
                    if (activeHearing?.id === h.id) setSelectedHearing(null);
                  }
            }
            customActions={getCustomActions}
            emptyTitle={isAr ? 'لا توجد جلسات' : 'Aucune audience enregistrée'}
            emptyDescription={
              isAr
                ? 'قم ببرمجة جلسة جديدة أو تعديل البحث.'
                : 'Inscrivez une audience ou réinitialisez les filtres.'
            }
            primaryActionLabel={isReadOnlyAuditor ? undefined : isAr ? 'برمجة جلسة جديدة' : 'Nouvelle Audience'}
            onAddFirstItem={isReadOnlyAuditor ? undefined : () => setIsNewHearingModalOpen(true)}
            hasActiveFilters={hasAnyFilters}
            onResetFilters={resetAllFilters}
          />
          </TabTransitionPanel>
        )}
      </ScreenPod>
      </div>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={filteredHearings.length}
        entityPluralLabel={isAr ? 'جلسة' : 'audiences'}
        hasActiveFilters={hasAnyFilters}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<LegalHearing>
        isOpen={Boolean(activeHearing)}
        item={activeHearing}
        allItems={filteredHearings}
        keyExtractor={(h) => h.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={
          activeHearing
            ? isAr && activeHearing.matterTitleAr
              ? activeHearing.matterTitleAr
              : activeHearing.matterTitle || activeHearing.matterNumber || 'Audience'
            : ''
        }
        subtitle={`${activeHearing?.matterNumber || ''} · ${activeHearing?.hearingDate || ''} ${
          activeHearing?.hearingTime ? `à ${activeHearing.hearingTime}` : ''
        }`}
        categoryLabel={activeHearing?.courtName || 'Juridiction'}
        avatarText={(activeHearing?.postponementCode || 'AU').slice(0, 2).toUpperCase()}
        branchName={
          activeHearing
            ? resolveRecordBranch(activeHearing, branchesById, currentBranch, language).name
            : ''
        }
        statusLabel={
          activeHearing?.isCompleted
            ? isAr
              ? 'تمت المرافعة'
              : 'Plaidée'
            : activeHearing?.status === 'Postponed'
            ? isAr
              ? 'مؤجلة'
              : 'Renvoi'
            : isAr
            ? 'مبرمجة'
            : 'Fixée'
        }
        statusClassName={
          activeHearing?.isCompleted
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : activeHearing?.status === 'Postponed'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--info-bg)] text-[var(--info-fg)]'
        }
        tabs={[
          { id: 'audience', label: isAr ? 'الجلسة' : 'Audience' },
          { id: 'procedure', label: isAr ? 'الدعوى والقرار' : 'Dossier & Renvoi' },
          { id: 'delais', label: isAr ? 'المواعيد CPCA' : 'Délais CPCA' },
        ]}
        activeTab={activeInspectorTab}
        onTabChange={setActiveInspectorTab}
        onSelectItem={(h) => setSelectedHearing(h)}
        onClose={() => setSelectedHearing(null)}
        onDelete={
          !canDeleteHearing
            ? undefined
            : (h) => {
                deleteHearing(h.id);
              }
        }
        holdToDelete={canDeleteHearing}
        renderBody={(h, tab) => {
          const renvoiLabel =
            h.postponementCode === 'RPP'
              ? isAr
                ? 'تأجيل لتبادل الوثائق'
                : 'Renvoi pour pièces'
              : h.postponementCode === 'RPO'
              ? isAr
                ? 'تأجيل للإدلاء بالملاحظات'
                : 'Renvoi pour observations'
              : isAr
              ? 'مداولة'
              : 'En délibéré';

          if (tab === 'procedure') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'الدعوى والموضوع' : 'Dossier & Démarche'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'رقم القضية' : 'N° Dossier'}
                      value={h.matterNumber}
                      tone="accent"
                      copyText={h.matterNumber}
                      onCopied={() => showToast(isAr ? 'تم النسخ' : 'Référence copiée', 'info')}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الموضوع' : 'Intitulé'}
                      value={isAr && h.matterTitleAr ? h.matterTitleAr : h.matterTitle}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الهدف الإجرائي' : 'Démarche'}
                      value={h.purpose || 'Plaidoirie sur le fond'}
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={1} title={isAr ? 'قرار المحكمة والتأجيل' : 'Décision & Renvoi'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'رمز التأجيل' : 'Code Renvoi'}
                      value={`${h.postponementCode || 'RPP'} · ${renvoiLabel}`}
                      tone="warn"
                    />
                    <InspectorKeyValue
                      label={isAr ? 'ملخص الجلسة' : 'Compte-rendu'}
                      value={h.resultSummary || "En attente d'audience."}
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          if (tab === 'delais') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'الآجال الإجرائية CPCA' : 'Régime Péremptoire CPCA'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'المرجع القانوني' : 'Base Légale'}
                      value="CPCA Art. 336 & Art. 405"
                      tone="warn"
                    />
                    <InspectorKeyValue
                      label={isAr ? 'المهلة القانونية' : "Délai d'Appel"}
                      value={isAr ? '30 يوماً (مع تمديد العطل)' : '30 jours + prorogation'}
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={isAr ? 'فتح حاسبة الآجال CPCA' : "Calculer Délai d'Appel CPCA"}
                    icon={<Scale size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setIsCpcaModalOpen(true)}
                  />
                </InspectorSection>
              </>
            );
          }

          return (
            <>
              <InspectorSection index={0}>
                <InspectorQuickActions
                  actions={[
                    ...(!isReadOnlyAuditor
                      ? [
                          {
                            id: 'plead',
                            label: isAr ? 'تمت المرافعة' : 'Plaidée',
                            icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: () => {
                              updateHearing({
                                ...h,
                                isCompleted: true,
                                status: 'Attended',
                                resultSummary: 'Audience plaidée. Cause entendue.',
                              });
                            },
                          },
                          {
                            id: 'rpp',
                            label: isAr ? 'تأجيل RPP' : 'Renvoi RPP',
                            icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              updateHearing({
                                ...h,
                                postponementCode: 'RPP',
                                status: 'Postponed',
                                resultSummary: 'Renvoi sollicité pour communication de nouvelles pièces',
                              });
                            },
                          },
                          {
                            id: 'delib',
                            label: isAr ? 'مداولة' : 'Délibéré',
                            icon: <Gavel size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              updateHearing({
                                ...h,
                                postponementCode: 'DELIB',
                                resultSummary: 'Affaire mise en délibéré pour prononcé de jugement',
                              });
                            },
                          },
                        ]
                      : []),
                    {
                      id: 'cpca',
                      label: isAr ? 'حاسبة CPCA' : 'Délai CPCA',
                      icon: <Scale size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setIsCpcaModalOpen(true),
                    },
                  ]}
                />
              </InspectorSection>

                <InspectorSection index={1} title={isAr ? 'المحكمة والهيئة القضائية' : 'Juridiction & Siège'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'المحكمة' : 'Juridiction'}
                      value={h.courtName}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الغرفة والقاعة' : 'Chambre & Salle'}
                      value={`${h.chamber || 'Chambre'} · ${h.courtRoom || 'Salle'}`}
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'تاريخ وساعة النداء' : "Date & Heure d'Appel"}
                      value={`${h.hearingDate} · ${h.hearingTime || '09:30'}`}
                      tone="accent"
                    />
                    {h.autoShiftedReason && (
                      <InspectorKeyValue
                        label={isAr ? 'ترحيل تلقائي' : 'Report Jours Fériés / Week-end'}
                        value={`${h.originalRequestedDate || ''} ➔ ${h.hearingDate} (${h.autoShiftedReason})`}
                        tone="warn"
                        mono={false}
                      />
                    )}
                    <InspectorKeyValue
                      label={isAr ? 'القاضي رئيس الجلسة' : 'Magistrat du Siège'}
                      value={h.benchJudge || 'Président de Chambre'}
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={2}>
                  <InspectorWideButton
                    label={isAr ? 'تجهيز تذكير الموكل (حماية الساعات الهادئة)' : 'Préparer Rappel Client (Heures Calmes)'}
                    icon={<Bell size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      const linkedMatter = matters.find((m) => m.id === h.matterId);
                      const clientEntity = entities.find(
                        (ent) => ent.nameFr.toLowerCase() === (linkedMatter?.clientName || '').toLowerCase()
                      );
                      const phoneRaw = linkedMatter?.clientPhone || clientEntity?.phone || '';
                      const digits = phoneRaw.replace(/\D+/g, '');
                      const partyObj: CrmParty = {
                        id: clientEntity?.id || `party_${h.id}`,
                        accountId: h.accountId,
                        businessId: h.businessId,
                        displayName: linkedMatter?.clientName || clientEntity?.nameFr || h.matterNumber || 'Client',
                        partyKind: clientEntity?.clientType === 'personne_morale' ? 'company' : 'person',
                        phoneRaw,
                        phoneE164: digits
                          ? digits.startsWith('213')
                            ? `+${digits}`
                            : `+213${digits.replace(/^0/, '')}`
                          : '',
                        phoneValid: digits.length >= 9,
                        email: clientEntity?.email,
                        consentWhatsapp: true,
                        consentEmail: Boolean(clientEntity?.email),
                        optOutAll: false,
                        preferredLanguage: language,
                        tags: ['legal'],
                        createdAt: clientEntity?.createdAt || new Date().toISOString(),
                        updatedAt: clientEntity?.createdAt || new Date().toISOString(),
                      };
                      const rem = prepareHearingOrDeadlineReminder({
                        party: partyObj,
                        channel: 'whatsapp',
                        subjectLabel: h.purpose || (isAr ? 'جلسة قضائية' : 'Audience'),
                        targetDate: h.hearingDate,
                        courtOrRef: `${h.courtName || 'Juridiction'} (${h.hearingTime || '09:30'})`,
                        nowIso: new Date().toISOString(),
                        quietHours: {
                          enabled: true,
                          startTime: '21:00',
                          endTime: '08:00',
                          timezone: 'Africa/Algiers',
                        },
                      });
                      if (!rem.allowed) {
                        showToast(
                          rem.dispatchEvaluation.errorMessage ||
                            rem.dispatchEvaluation.errorCode ||
                            'Envoi bloqué par préférence client',
                          'error'
                        );
                        return;
                      }
                      showToast(
                        rem.queuedForAfterQuietHours
                          ? `${isAr ? 'مجدول بعد الساعات الهادئة:' : 'Différé (heures calmes):'} ${rem.scheduledSendIso}`
                          : `${isAr ? 'رسالة التذكير جاهزة:' : 'Rappel prêt :'} ${rem.renderedMessage}`,
                        'info'
                      );
                    }}
                  />
                </InspectorSection>
              </>
            );
          }}
        />

      <CpcaDeadlineModal
        isOpen={isCpcaModalOpen}
        onClose={() => setIsCpcaModalOpen(false)}
        matters={matters}
        holidays={holidays}
        onSaveDeadline={(dl) => {
          addCPCADeadline(dl);
        }}
      />

      <KineticModalShell
        isOpen={isNewHearingModalOpen}
        onClose={() => setIsNewHearingModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
        ariaLabel={isAr ? 'برمجة جلسة جديدة برول المحكمة' : 'Inscrire une Audience Judiciaire'}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col [--sq-stroke:var(--sq-stroke-pop)]"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Gavel size={20} strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="t-card font-semibold text-[var(--ink)] truncate">
                {isAr
                  ? 'برمجة جلسة جديدة برول المحكمة'
                  : 'Inscrire une Audience Judiciaire'}
              </h3>
            </div>
            <button
              type="button"
              data-no-liquid="true"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsNewHearingModalOpen(false)}
              className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form
            id="legal-hearing-form"
            onSubmit={handleCreateHearing}
            className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4"
          >
            <LabelSelect
              label={isAr ? 'ملف القضية المعنية' : 'Dossier Contentieux Associé'}
              value={formMatterId}
              onChange={(val) => setFormMatterId(extractStr(val))}
              options={matters.map((m) => ({
                value: m.id,
                label: `${m.matterNumber} - ${m.title}`,
              }))}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                label={isAr ? 'تاريخ الجلسة *' : "Date d'Audience *"}
                type="date"
                value={formHearingDate}
                onChange={setFormHearingDate}
                required
              />
              <LabelInput
                label={isAr ? 'ساعة النداء' : "Heure d'Appel"}
                type="time"
                value={formHearingTime}
                onChange={setFormHearingTime}
              />
            </div>
            {hearingDateCheck.wasShifted && (
              <div
                data-sq="card"
                className="p-2.5 bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2"
              >
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                <span>
                  {isAr
                    ? `تاريخ عطلة (${hearingDateCheck.reason}) — سيتم ترحيل الجلسة تلقائياً إلى ${hearingDateCheck.adjustedDate}`
                    : `Jour non ouvrable (${hearingDateCheck.reason}) — report automatique au ${hearingDateCheck.adjustedDate}`}
                </span>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  label={isAr ? 'المحكمة / المجلس *' : 'Juridiction / Tribunal *'}
                  value={formCourtName}
                  onChange={setFormCourtName}
                  required
                />
                <LabelInput
                  label={isAr ? 'قاعة الجلسة' : "Salle d'Audience"}
                  value={formCourtRoom}
                  onChange={setFormCourtRoom}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabelInput
                  label={isAr ? 'الغرفة المختصة' : 'Chambre / Section'}
                  value={formChamber}
                  onChange={setFormChamber}
                />
                <LabelInput
                  label={isAr ? 'القاضي رئيس الجلسة' : 'Président du Siège'}
                  value={formBenchJudge}
                  onChange={setFormBenchJudge}
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-3">
              <LabelInput
                label={isAr ? 'الهدف الإجرائي من الجلسة' : 'Démarche & Objet (Plaidoirie, RPP, etc.)'}
                value={formPurpose}
                onChange={setFormPurpose}
              />

              <LabelSelect
                label={isAr ? 'رمز التأجيل الافتراضي' : 'Code de Renvoi Initiale'}
                value={formPostponementCode}
                onChange={(val) => setFormPostponementCode(extractStr(val))}
                options={[
                  { value: 'RPP', label: 'RPP - Renvoi Pour Pièces' },
                  { value: 'RPO', label: 'RPO - Renvoi Pour Observations' },
                  { value: 'DELIB', label: 'DELIB - Mise en Délibéré' },
                  { value: 'JUG', label: 'JUG - Rendu de Jugement' },
                ]}
              />
            </div>
          </form>

          <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2">
            <AtriumButton
              variant="secondary"
              type="button"
              onClick={() => setIsNewHearingModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </AtriumButton>
            <AtriumButton variant="primary" type="submit" form="legal-hearing-form">
              {isAr ? 'تسجيل وحفظ برول المحكمة' : 'Inscrire au Rôle'}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>
    </div>
  );
};
