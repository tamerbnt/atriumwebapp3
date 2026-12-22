import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  FileSpreadsheet,
  GitBranch,
  Globe,
  Megaphone,
  Package,
  Plus,
  Printer,
  Send,
  ShieldCheck,
  Sliders,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AtriumTask,
  BiKpiDefinition,
  BiKpiEvaluation,
  BiReportSnapshot,
  BiSavedReport,
  Branch,
  Business,
  BusinessCategory,
  PlatformApprovalRequest,
  RegionalBranchAssignment,
  RegistrationLead,
  StaffMember,
  SupportedLanguage,
  TenantLifecycleModalState,
  WmsStockTransfer,
  WorkspaceAlert,
  WorkspaceBranchVisit,
  WorkspaceGoal,
} from '../../../types/index';
import type {
  WorkspaceBranchMetricsRow,
  WorkspaceBusinessScorecardRow,
  WorkspaceCustomerRollupRow,
} from '../../../utils/workspaceEngine';
import {
  getCategoryCapacityMeta,
  resolveWorkspaceDrilldownScreen,
} from '../../../utils/workspaceEngine';
import { centimesToDzd } from '../../../utils/money';
import { tasksService } from '../../../lib/supabase/services/tasksService';
import {
  computeInitialsColor,
  extractInitials,
  InspectorBigStat,
  InspectorCard,
  InspectorKeyValue,
  InspectorListItem,
  InspectorProgressBar,
  InspectorQuickActions,
  InspectorSection,
  InspectorWideButton,
  KineticSlideOverInspector,
  type InspectorQuickActionItem,
} from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';

export interface WorkspaceSaleSummary {
  id: string;
  date: string;
  number: string;
  businessId: string;
  businessName: string;
  category: BusinessCategory;
  branchId: string;
  branchName: string;
  partyName: string;
  status: string;
  normalizedCentimes: number;
}

export interface WorkspaceCashflowSummary {
  id: string;
  name: string;
  category: BusinessCategory;
  branchCount: number;
  inboundCentimes: number;
  receivableCentimes: number;
  defaultBranchId?: string;
}

export interface WorkspaceMarketingSummary {
  business: Business;
  branch?: Branch;
  total: number;
  pendingCount: number;
  declinedCount: number;
  wonCount: number;
}

export interface WorkspaceLiveAnomalySummary {
  key: string;
  businessId: string;
  branchId: string;
  ruleCode: string;
  severity: WorkspaceAlert['severity'];
  title: string;
  metricValue: string;
}

export type WorkspaceInspectorItem =
  | { kind: 'scorecard'; id: string; scorecard: WorkspaceBusinessScorecardRow }
  | { kind: 'branch'; id: string; branchRow: WorkspaceBranchMetricsRow }
  | {
      kind: 'alert';
      id: string;
      alert: WorkspaceAlert;
      businessName: string;
      branchName: string;
      category?: BusinessCategory;
    }
  | {
      kind: 'live_anomaly';
      id: string;
      anomaly: WorkspaceLiveAnomalySummary;
      businessName: string;
      branchName: string;
      category?: BusinessCategory;
    }
  | {
      kind: 'task';
      id: string;
      task: AtriumTask;
      businessName: string;
      branchName: string;
      category?: BusinessCategory;
    }
  | { kind: 'customer'; id: string; customer: WorkspaceCustomerRollupRow; currency: string }
  | {
      kind: 'lead';
      id: string;
      lead: RegistrationLead;
      businessId: string;
      businessName: string;
      branchName: string;
      category?: BusinessCategory;
    }
  | { kind: 'sale'; id: string; sale: WorkspaceSaleSummary }
  | { kind: 'cashflow'; id: string; cashflow: WorkspaceCashflowSummary }
  | {
      kind: 'transfer';
      id: string;
      transfer: WmsStockTransfer;
      businessName?: string;
      category?: BusinessCategory;
    }
  | {
      kind: 'staff';
      id: string;
      member: StaffMember;
      businessId?: string;
      businessName: string;
      branchId: string;
      branchName: string;
      category?: BusinessCategory;
    }
  | { kind: 'marketing'; id: string; marketing: WorkspaceMarketingSummary }
  | {
      kind: 'goal';
      id: string;
      goal: WorkspaceGoal;
      businessName: string;
      branchName?: string;
      category?: BusinessCategory;
    }
  | { kind: 'report'; id: string; report: BiSavedReport }
  | { kind: 'snapshot'; id: string; snapshot: BiReportSnapshot }
  | { kind: 'kpi'; id: string; definition: BiKpiDefinition; evaluation?: BiKpiEvaluation }
  | {
      kind: 'regional_assignment';
      id: string;
      assignment: RegionalBranchAssignment;
      staffName: string;
      staffRole: string;
      businessName: string;
      branchName: string;
    }
  | { kind: 'approval'; id: string; approval: PlatformApprovalRequest }
  | {
      kind: 'branch_visit';
      id: string;
      visit: WorkspaceBranchVisit;
      businessName: string;
      branchName: string;
      category?: BusinessCategory;
    };

export interface WorkspaceInspectRequest {
  items: WorkspaceInspectorItem[];
  activeId: string;
  opener?: HTMLElement | null;
}

export interface WorkspaceSlideOverInspectorProps {
  isOpen: boolean;
  item: WorkspaceInspectorItem | null;
  allItems: readonly WorkspaceInspectorItem[];
  openerElement?: HTMLElement | null;
  language: SupportedLanguage;
  displayCurrency: string;
  isOwnerOrExecutive: boolean;
  onClose: () => void;
  onSelectItem: (item: WorkspaceInspectorItem) => void;
  onRequestSwitch: (
    businessId: string,
    branchId: string | undefined,
    screen: string,
    contextTitle?: string
  ) => void;
  onOpenLifecycleModal: (opts: Partial<TenantLifecycleModalState> & { isOpen?: boolean }) => void;
  onLogVisitTab: () => void;
  onTransitionTransfer: (transferId: string, action: 'dispatch' | 'receive') => void;
  onUpsertAlert: (input: {
    businessId: string;
    branchId: string;
    ruleCode: string;
    severity: WorkspaceAlert['severity'];
    title: string;
    metricValue?: string;
  }) => void;
  onUpdateAlertStatus: (
    alertId: string,
    status: WorkspaceAlert['status'],
    resolutionNote?: string
  ) => void;
  onUpsertGoal: (input: {
    id?: string;
    businessId?: string;
    branchId?: string;
    title: string;
    kpiCode?: string;
    targetValue: number;
    currentValue: number;
    unitType?: WorkspaceGoal['unitType'];
    periodLabel: string;
    status?: WorkspaceGoal['status'];
    lastCheckinNote?: string;
  }) => void;
  onDeleteGoal: (goalId: string) => void;
  onGenerateSnapshotAndA4: (linkedReportId?: string, customTitle?: string) => void;
  onDownloadSnapshotHtml: (snapshot: BiReportSnapshot) => void;
  onDeleteScheduledReport: (reportId: string) => void;
  onUpsertKpiTarget: (kpiCode: string, targetValue: number | null) => void;
  onRemoveRegionalAssignment: (id: string) => void;
  onDecideApproval: (input: {
    requestId: string;
    decision: 'approved' | 'rejected' | 'cancelled';
    decisionNote?: string;
    allowSoleOwnerFallback?: boolean;
  }) => void;
}

function dtxt(lang: SupportedLanguage, en: string, fr: string, ar: string): string {
  return lang === 'ar' ? ar : lang === 'fr' ? fr : en;
}

function fmtDzd(centimes: number, currency: string): string {
  return `${centimesToDzd(centimes).toLocaleString(undefined, { maximumFractionDigits: 0 })} ${currency}`;
}

export const WorkspaceSlideOverInspector: React.FC<WorkspaceSlideOverInspectorProps> = React.memo(({
  isOpen,
  item,
  allItems,
  openerElement,
  language,
  displayCurrency,
  isOwnerOrExecutive,
  onClose,
  onSelectItem,
  onRequestSwitch,
  onOpenLifecycleModal,
  onLogVisitTab,
  onTransitionTransfer,
  onUpsertAlert,
  onUpdateAlertStatus,
  onUpsertGoal,
  onDeleteGoal,
  onGenerateSnapshotAndA4,
  onDownloadSnapshotHtml,
  onDeleteScheduledReport,
  onUpsertKpiTarget,
  onRemoveRegionalAssignment,
  onDecideApproval,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'details' | 'actions'>('overview');
  const [goalNoteDraft, setGoalNoteDraft] = useState('');
  const [goalCurrentDraft, setGoalCurrentDraft] = useState('');
  const [kpiTargetDraft, setKpiTargetDraft] = useState('');
  const [alertNoteDraft, setAlertNoteDraft] = useState('');

  useEffect(() => {
    if (!item) return;
    if (item.kind === 'goal') {
      setGoalNoteDraft(item.goal.lastCheckinNote || '');
      setGoalCurrentDraft(String(item.goal.currentValue ?? 0));
    } else if (item.kind === 'kpi') {
      setKpiTargetDraft(
        item.definition.targetValue != null ? String(item.definition.targetValue) : ''
      );
    } else if (item.kind === 'alert') {
      setAlertNoteDraft(item.alert.resolutionNote || '');
    }
  }, [item]);

  const headerMeta = useMemo(() => {
    if (!item) {
      return {
        title: '',
        subtitle: '',
        avatarText: 'WS',
        avatarColor: 'var(--pri)',
        branchName: undefined as string | undefined,
        categoryLabel: undefined as string | undefined,
        statusLabel: undefined as string | undefined,
        statusClassName: undefined as string | undefined,
      };
    }

    switch (item.kind) {
      case 'scorecard': {
        const sc = item.scorecard;
        return {
          title: sc.businessName,
          subtitle: `${sc.branchCount} ${dtxt(language, 'branches', 'succursales', 'فرع')} · ${sc.currency}`,
          avatarText: extractInitials(sc.businessName),
          avatarColor: computeInitialsColor(sc.businessName),
          branchName: sc.category.replace(/_/g, ' '),
          categoryLabel: dtxt(language, 'Business Scorecard', 'Tableau de bord', 'بطاقة أداء'),
          statusLabel:
            sc.openAlertsCount > 0
              ? `${sc.openAlertsCount} ${dtxt(language, 'Alerts', 'Alertes', 'تنبيهات')}`
              : dtxt(language, 'Healthy', 'Sain', 'مستقر'),
          statusClassName:
            sc.openAlertsCount > 0
              ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
              : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
        };
      }
      case 'branch': {
        const br = item.branchRow;
        return {
          title: br.branchName,
          subtitle: `${br.businessName} · ${br.branchCode || 'BR'}`,
          avatarText: extractInitials(br.branchName),
          avatarColor: computeInitialsColor(br.branchName),
          branchName: br.businessName,
          categoryLabel: getCategoryCapacityMeta(br.category, language).label,
          statusLabel:
            br.operationalStatus === 'paused'
              ? dtxt(language, 'Paused', 'En pause', 'متوقف')
              : br.operationalStatus === 'ramping'
              ? dtxt(language, 'Ramping', 'Montée', 'افتتاح')
              : dtxt(language, 'Active', 'Actif', 'نشط'),
          statusClassName:
            br.operationalStatus === 'paused'
              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
              : br.operationalStatus === 'ramping'
              ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
              : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
        };
      }
      case 'alert': {
        const al = item.alert;
        return {
          title: al.title,
          subtitle: `${item.businessName} · ${al.ruleCode}`,
          avatarText: 'AL',
          avatarColor: al.severity === 'critical' ? 'var(--danger-solid)' : 'var(--pri)',
          branchName: item.branchName,
          categoryLabel: al.severity.toUpperCase(),
          statusLabel: al.status,
          statusClassName:
            al.status === 'resolved'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : al.status === 'snoozed'
              ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
              : 'bg-[var(--danger-bg)] text-[var(--danger-fg)]',
        };
      }
      case 'live_anomaly': {
        const an = item.anomaly;
        return {
          title: an.title,
          subtitle: `${item.businessName} · ${an.ruleCode}`,
          avatarText: 'SG',
          avatarColor: an.severity === 'critical' ? 'var(--danger-solid)' : 'var(--pri)',
          branchName: item.branchName,
          categoryLabel: dtxt(language, 'Live Signal', 'Signal en direct', 'إشارة فورية'),
          statusLabel: an.severity.toUpperCase(),
          statusClassName:
            an.severity === 'critical'
              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
        };
      }
      case 'task': {
        const tk = item.task;
        return {
          title: tk.title,
          subtitle: `${item.businessName} · ${tk.dueAt ? tk.dueAt.slice(0, 10) : dtxt(language, 'No due date', 'Sans échéance', 'بدون موعد')}`,
          avatarText: extractInitials(tk.title),
          avatarColor: computeInitialsColor(tk.title),
          branchName: item.branchName,
          categoryLabel: tk.priority.toUpperCase(),
          statusLabel: tk.status,
          statusClassName:
            tk.status === 'done'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : tk.status === 'blocked'
              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
        };
      }
      case 'customer': {
        const c = item.customer;
        return {
          title: c.fullName,
          subtitle: c.strictPrivacySealed
            ? dtxt(language, 'Strict secrecy contact masked', 'Contact protégé', 'بيانات محمية')
            : c.phone || '—',
          avatarText: extractInitials(c.fullName),
          avatarColor: computeInitialsColor(c.fullName),
          branchName: c.homeBranchName,
          categoryLabel: c.segment,
          statusLabel:
            c.balanceCentimes > 0
              ? fmtDzd(c.balanceCentimes, item.currency)
              : dtxt(language, 'Settled', 'À jour', 'مسدد'),
          statusClassName:
            c.balanceCentimes > 0
              ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
              : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
        };
      }
      case 'lead': {
        const ld = item.lead;
        return {
          title: ld.fullName,
          subtitle: `${item.businessName} · ${ld.phoneNumber || '—'}`,
          avatarText: extractInitials(ld.fullName),
          avatarColor: computeInitialsColor(ld.fullName),
          branchName: item.branchName,
          categoryLabel: ld.source || 'Direct',
          statusLabel: ld.status,
          statusClassName:
            ld.status === 'Approved'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : ld.status === 'Declined'
              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
        };
      }
      case 'sale': {
        const s = item.sale;
        return {
          title: s.partyName,
          subtitle: `${s.number} · ${s.date}`,
          avatarText: extractInitials(s.partyName),
          avatarColor: computeInitialsColor(s.partyName),
          branchName: s.branchName,
          categoryLabel: s.businessName,
          statusLabel: s.status,
          statusClassName: /paid|completed|settled|payé|encais|مكتمل|مدفوع/i.test(s.status)
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
        };
      }
      case 'cashflow': {
        const cf = item.cashflow;
        return {
          title: cf.name,
          subtitle: `${cf.branchCount} ${dtxt(language, 'branches', 'sites', 'فرع')}`,
          avatarText: extractInitials(cf.name),
          avatarColor: computeInitialsColor(cf.name),
          branchName: cf.category.replace(/_/g, ' '),
          categoryLabel: dtxt(language, 'Treasury', 'Trésorerie', 'الخزينة'),
          statusLabel:
            cf.receivableCentimes > 0
              ? dtxt(language, 'Open AR', 'Créances ouvertes', 'ذمم مفتوحة')
              : dtxt(language, 'Balanced', 'Équilibré', 'متوازن'),
          statusClassName:
            cf.receivableCentimes > 0
              ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
              : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
        };
      }
      case 'transfer': {
        const t = item.transfer;
        return {
          title: t.transferNumber,
          subtitle: `${t.fromWarehouseName || t.branchId} → ${t.toWarehouseName || t.toBranchId}`,
          avatarText: 'TR',
          avatarColor: computeInitialsColor(t.transferNumber),
          branchName: t.toWarehouseName || t.toBranchId,
          categoryLabel: `${t.items.length} SKU`,
          statusLabel: t.status,
          statusClassName:
            t.status === 'received'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
        };
      }
      case 'staff': {
        const m = item.member;
        return {
          title: m.fullName,
          subtitle: `${item.businessName} · ${m.phoneNumber || m.email || '—'}`,
          avatarText: extractInitials(m.fullName),
          avatarColor: computeInitialsColor(m.fullName),
          branchName: item.branchName,
          categoryLabel: m.role,
          statusLabel: m.status || 'active',
          statusClassName:
            m.status === 'active'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : 'bg-[var(--chip)] text-[var(--ink)]',
        };
      }
      case 'marketing': {
        const mk = item.marketing;
        const bName = mk.business.displayName || mk.business.name;
        return {
          title: bName,
          subtitle: `${mk.total} ${dtxt(language, 'leads', 'prospects', 'عملاء محتملون')}`,
          avatarText: extractInitials(bName),
          avatarColor: computeInitialsColor(bName),
          branchName: mk.branch?.name || '—',
          categoryLabel: dtxt(language, 'Storefront + CRM', 'Vitrine + CRM', 'الموقع والعملاء'),
          statusLabel:
            mk.wonCount > 0
              ? `${mk.wonCount} ${dtxt(language, 'Approved', 'Approuvés', 'مقبول')}`
              : dtxt(language, 'Pipeline', 'Pipeline', 'قيد المتابعة'),
          statusClassName:
            mk.wonCount > 0
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : 'bg-[var(--info-bg)] text-[var(--info-fg)]',
        };
      }
      case 'goal': {
        const g = item.goal;
        const pct = g.targetValue > 0 ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) : 0;
        return {
          title: g.title,
          subtitle: `${item.businessName}${item.branchName ? ` · ${item.branchName}` : ''} · ${g.periodLabel}`,
          avatarText: `${pct}%`,
          avatarColor: pct >= 60 ? 'var(--pri)' : 'var(--av-r1)',
          branchName: item.branchName || dtxt(language, 'Group', 'Groupe', 'المجموعة'),
          categoryLabel: g.periodLabel,
          statusLabel: pct >= 60 ? dtxt(language, 'On Track', 'En voie', 'على المسار') : dtxt(language, 'Needs Boost', 'À relancer', 'يحتاج متابعة'),
          statusClassName:
            pct >= 60 ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]' : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
        };
      }
      case 'report': {
        const rep = item.report;
        return {
          title: rep.title,
          subtitle: `${rep.reportType} · ${rep.dateRangePreset}`,
          avatarText: 'RP',
          avatarColor: computeInitialsColor(rep.title),
          branchName: rep.scheduleCron || 'Manual',
          categoryLabel: dtxt(language, 'Scheduled Report', 'Rapport planifié', 'تقرير مجدول'),
          statusLabel: dtxt(language, 'Ready', 'Prêt', 'جاهز'),
          statusClassName: 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
        };
      }
      case 'snapshot': {
        const snap = item.snapshot;
        return {
          title: snap.title,
          subtitle: `${snap.periodStart} → ${snap.periodEnd}`,
          avatarText: 'A4',
          avatarColor: computeInitialsColor(snap.title),
          branchName: snap.periodEnd,
          categoryLabel: dtxt(language, 'A4 Snapshot', 'Capture A4', 'لقطة A4'),
          statusLabel: dtxt(language, 'Archived', 'Archivé', 'محفوظ'),
          statusClassName: 'bg-[var(--info-bg)] text-[var(--info-fg)]',
        };
      }
      case 'kpi': {
        const def = item.definition;
        const lbl = language === 'ar' ? def.labelAr : language === 'fr' ? def.labelFr : def.labelEn;
        return {
          title: lbl,
          subtitle: def.kpiCode,
          avatarText: 'KPI',
          avatarColor: computeInitialsColor(def.kpiCode),
          branchName: def.unitType || 'count',
          categoryLabel: dtxt(language, 'BI Metric', 'Indicateur BI', 'مؤشر أداء'),
          statusLabel:
            def.targetValue != null
              ? `${dtxt(language, 'Target', 'Cible', 'الهدف')}: ${def.targetValue}`
              : dtxt(language, 'No target', 'Sans cible', 'بلا هدف'),
          statusClassName: 'bg-[var(--atr-hl)] text-[var(--brand-text)]',
        };
      }
      case 'regional_assignment': {
        const ra = item.assignment;
        return {
          title: item.staffName,
          subtitle: `${item.businessName} · ${ra.scopeLabel || item.staffRole}`,
          avatarText: extractInitials(item.staffName),
          avatarColor: computeInitialsColor(item.staffName),
          branchName: item.branchName,
          categoryLabel: item.staffRole,
          statusLabel: dtxt(language, 'Scoped', 'Autorisé', 'مفعل'),
          statusClassName: 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
        };
      }
      case 'approval': {
        const ap = item.approval;
        return {
          title: ap.entityLabel || ap.actionScope,
          subtitle: ap.reason,
          avatarText: 'AP',
          avatarColor: 'var(--pri)',
          branchName: ap.actionScope,
          categoryLabel: dtxt(language, 'Approval', 'Approbation', 'موافقة'),
          statusLabel: ap.status,
          statusClassName:
            ap.status === 'approved'
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : ap.status === 'rejected'
              ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
        };
      }
      case 'branch_visit': {
        const v = item.visit;
        return {
          title: `${item.branchName} · ${v.visitDate}`,
          subtitle: item.businessName,
          avatarText: v.auditScore != null ? String(v.auditScore) : 'VS',
          avatarColor: computeInitialsColor(item.branchName),
          branchName: item.branchName,
          categoryLabel: dtxt(language, 'Branch Audit', 'Audit terrain', 'زيارة تفتيش'),
          statusLabel: v.auditScore != null ? `${v.auditScore}/100` : dtxt(language, 'Logged', 'Enregistré', 'مسجل'),
          statusClassName:
            (v.auditScore ?? 100) >= 75
              ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
              : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]',
        };
      }
    }
  }, [item, language]);

  const tabs = useMemo(
    () => [
      { id: 'overview', label: dtxt(language, 'Overview', 'Aperçu', 'نظرة عامة') },
      { id: 'details', label: dtxt(language, 'Details', 'Détails', 'التفاصيل') },
      { id: 'actions', label: dtxt(language, 'Actions', 'Actions', 'الإجراءات') },
    ],
    [language]
  );

  const handleDeleteCurrent = useMemo(() => {
    if (!item) return undefined;
    if (item.kind === 'goal') {
      return () => onDeleteGoal(item.goal.id);
    }
    if (item.kind === 'report') {
      return () => onDeleteScheduledReport(item.report.id);
    }
    if (item.kind === 'regional_assignment') {
      return () => onRemoveRegionalAssignment(item.assignment.id);
    }
    return undefined;
  }, [item, onDeleteGoal, onDeleteScheduledReport, onRemoveRegionalAssignment]);

  const renderBody = useCallback(
    (activeItem: WorkspaceInspectorItem, tabId: string, entranceEpoch: number) => {
      if (tabId === 'overview') {
        switch (activeItem.kind) {
          case 'scorecard': {
            const sc = activeItem.scorecard;
            const quickActions: InspectorQuickActionItem[] = [
              {
                id: 'switch_open',
                label: dtxt(language, 'Open Business', 'Ouvrir activité', 'فتح المنشأة'),
                icon: <ArrowUpRight size={20} strokeWidth={1.8} aria-hidden="true" />,
                primary: true,
                onClick: () => onRequestSwitch(sc.businessId, undefined, 'home', sc.businessName),
              },
              {
                id: 'finance',
                label: dtxt(language, 'Open Finance', 'Finances', 'المالية'),
                icon: <Sliders size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () =>
                  onRequestSwitch(
                    sc.businessId,
                    undefined,
                    resolveWorkspaceDrilldownScreen(sc.category, 'sale'),
                    sc.businessName
                  ),
              },
            ];
            if (isOwnerOrExecutive) {
              quickActions.push({
                id: 'add_branch',
                label: dtxt(language, 'Add Branch', 'Nouvelle agence', 'إضافة فرع'),
                icon: <Plus size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () =>
                  onOpenLifecycleModal({ isOpen: true, mode: 'create_branch', businessId: sc.businessId }),
              });
            }
            return (
              <>
                <InspectorQuickActions actions={quickActions} />
                <InspectorBigStat
                  value={fmtDzd(sc.revenueNormalizedCentimes, displayCurrency)}
                  tone="accent"
                  caption={`${dtxt(language, 'Operating margin', 'Marge opérationnelle', 'هامش التشغيل')}: ${sc.marginPct.toFixed(1)}% · ${dtxt(
                    language,
                    'Collections',
                    'Recouvrement',
                    'التحصيل'
                  )}: ${sc.collectionEfficiencyPct.toFixed(0)}%`}
                  action={{
                    label: dtxt(language, 'Switch & Open Business', 'Basculer vers cette activité', 'الانتقال إلى المنشأة'),
                    onClick: () => onRequestSwitch(sc.businessId, undefined, 'home', sc.businessName),
                  }}
                />
                <InspectorSection index={1} title={dtxt(language, 'Goal Attainment', 'Progression des objectifs', 'تحقيق الأهداف')}>
                  <InspectorCard>
                    <div className="py-2 space-y-2">
                      <div className="flex justify-between t-label">
                        <span className="text-[var(--text-2)]">{dtxt(language, 'On-track rate', 'Taux en bonne voie', 'نسبة الإنجاز')}</span>
                        <span className="tabular-nums font-semibold text-[var(--ink)]">{sc.goalsOnTrackPct}%</span>
                      </div>
                      <InspectorProgressBar percent={sc.goalsOnTrackPct} tone="ok" animateKey={entranceEpoch} />
                    </div>
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          case 'branch': {
            const br = activeItem.branchRow;
            const quickActions: InspectorQuickActionItem[] = [
              {
                id: 'open_branch',
                label: dtxt(language, 'Open Branch', 'Ouvrir site', 'فتح الفرع'),
                icon: <ArrowUpRight size={20} strokeWidth={1.8} aria-hidden="true" />,
                primary: true,
                onClick: () =>
                  onRequestSwitch(br.businessId, br.branchId, 'home', `${br.businessName} · ${br.branchName}`),
              },
              {
                id: 'log_visit',
                label: dtxt(language, 'Log Visit', 'Visite audit', 'تسجيل زيارة'),
                icon: <ClipboardCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => {
                  onClose();
                  onLogVisitTab();
                },
              },
            ];
            if (isOwnerOrExecutive) {
              quickActions.push({
                id: 'edit_branch',
                label: dtxt(language, 'Edit Branch', 'Modifier', 'تعديل'),
                icon: <Edit3 size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () =>
                  onOpenLifecycleModal({
                    isOpen: true,
                    mode: 'edit_branch',
                    branchId: br.branchId,
                    businessId: br.businessId,
                  }),
              });
            }
            return (
              <>
                <InspectorQuickActions actions={quickActions} />
                <InspectorBigStat
                  value={fmtDzd(br.revenueCentimes, br.currency)}
                  tone="accent"
                  caption={`${dtxt(language, 'Operating Margin', 'Marge', 'الهامش')}: ${br.marginPct.toFixed(1)}% · ${
                    br.auditScore != null
                      ? `${dtxt(language, 'Audit', 'Audit', 'التدقيق')}: ${br.auditScore}/100`
                      : dtxt(language, 'No audit logged', 'Aucun audit', 'بلا تدقيق')
                  }`}
                  action={{
                    label: dtxt(language, 'Switch & Open Branch', 'Basculer vers cette succursale', 'الانتقال لهذا الفرع'),
                    onClick: () =>
                      onRequestSwitch(br.businessId, br.branchId, 'home', `${br.businessName} · ${br.branchName}`),
                  }}
                />
                <InspectorSection index={1} title={dtxt(language, 'Branch Snapshot', 'Résumé succursale', 'ملخص الفرع')}>
                  <InspectorCard>
                    <InspectorKeyValue label={dtxt(language, 'Business', 'Établissement', 'المنشأة')} value={br.businessName} mono={false} />
                    <InspectorKeyValue label={dtxt(language, 'Active Customers', 'Clients actifs', 'العملاء النشطون')} value={br.activeCustomersCount} />
                    <InspectorKeyValue label={dtxt(language, 'Open Tasks', 'Tâches ouvertes', 'المهام المفتوحة')} value={br.openTasksCount} isLast />
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          case 'alert': {
            const al = activeItem.alert;
            const quickActions: InspectorQuickActionItem[] = [
              {
                id: 'open_branch',
                label: dtxt(language, 'Inspect Branch', 'Ouvrir site', 'معاينة الفرع'),
                icon: <ArrowUpRight size={20} strokeWidth={1.8} aria-hidden="true" />,
                primary: true,
                onClick: () => onRequestSwitch(al.businessId, al.branchId, 'home', al.title),
              },
            ];
            if (al.status === 'open') {
              quickActions.push({
                id: 'snooze',
                label: dtxt(language, 'Snooze', 'Reporter', 'تأجيل'),
                icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () => onUpdateAlertStatus(al.id, 'snoozed'),
              });
            }
            if (al.status !== 'resolved') {
              quickActions.push({
                id: 'resolve',
                label: dtxt(language, 'Resolve', 'Résoudre', 'حل'),
                icon: <CheckCircle2 size={16} strokeWidth={2.2} data-icon-role="status-check" aria-hidden="true" />,
                onClick: () => onUpdateAlertStatus(al.id, 'resolved', alertNoteDraft || 'Resolved in Workspace'),
              });
            }
            return (
              <>
                <InspectorQuickActions actions={quickActions} />
                <InspectorBigStat
                  value={al.metricValue || al.severity.toUpperCase()}
                  tone={al.severity === 'critical' ? 'danger' : 'default'}
                  caption={`${activeItem.businessName} · ${activeItem.branchName}`}
                  action={{
                    label: dtxt(language, 'Open Facility Context', 'Ouvrir le site concerné', 'فتح الفرع المعني'),
                    onClick: () => onRequestSwitch(al.businessId, al.branchId, 'home', al.title),
                  }}
                />
              </>
            );
          }

          case 'live_anomaly': {
            const an = activeItem.anomaly;
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'track',
                      label: dtxt(language, 'Log & Track', 'Suivre l’alerte', 'تتبع التنبيه'),
                      icon: <BellRing size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () =>
                        onUpsertAlert({
                          businessId: an.businessId,
                          branchId: an.branchId,
                          ruleCode: an.ruleCode,
                          severity: an.severity,
                          title: an.title,
                          metricValue: an.metricValue,
                        }),
                    },
                    {
                      id: 'open_site',
                      label: dtxt(language, 'Open Branch', 'Ouvrir site', 'فتح الفرع'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => onRequestSwitch(an.businessId, an.branchId, 'home', an.title),
                    },
                  ]}
                />
                <InspectorBigStat
                  value={an.metricValue}
                  tone={an.severity === 'critical' ? 'danger' : 'default'}
                  caption={`${activeItem.businessName} · ${activeItem.branchName}`}
                />
              </>
            );
          }

          case 'task': {
            const tk = activeItem.task;
            const targetScreen = resolveWorkspaceDrilldownScreen(activeItem.category || 'membership_session', 'task');
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'toggle_done',
                      label:
                        tk.status === 'done'
                          ? dtxt(language, 'Reopen Task', 'Rouvrir', 'إعادة فتح')
                          : dtxt(language, 'Mark Done', 'Terminer', 'إنجاز'),
                      icon: <Check size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => {
                        tasksService.updateTaskStatus({
                          taskId: tk.id,
                          status: tk.status === 'done' ? 'todo' : 'done',
                          resolutionSource: 'workspace_inspector_drawer',
                        });
                        if (typeof window !== 'undefined') {
                          window.dispatchEvent(new CustomEvent('atrium:tasks-updated'));
                        }
                      },
                    },
                    {
                      id: 'open_screen',
                      label: dtxt(language, 'Open Tasks', 'Ouvrir écran', 'فتح الشاشة'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () =>
                        onRequestSwitch(tk.businessId, tk.branchId || undefined, targetScreen, tk.title),
                    },
                  ]}
                />
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Priority', 'Priorité', 'الأولوية')} value={tk.priority.toUpperCase()} />
                  <InspectorKeyValue label={dtxt(language, 'Status', 'Statut', 'الحالة')} value={tk.status} />
                  <InspectorKeyValue
                    label={dtxt(language, 'Due Date', 'Échéance', 'الاستحقاق')}
                    value={tk.dueAt ? tk.dueAt.slice(0, 10) : '—'}
                    isLast
                  />
                </InspectorCard>
              </>
            );
          }

          case 'customer': {
            const c = activeItem.customer;
            const screen = resolveWorkspaceDrilldownScreen(c.category, 'customer');
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'open_customer',
                      label: dtxt(language, 'Open Directory', 'Ouvrir fiche', 'فتح الملف'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => onRequestSwitch(c.businessId, c.homeBranchId, screen, c.fullName),
                    },
                  ]}
                />
                <InspectorBigStat
                  value={fmtDzd(c.lifetimeValueCentimes, activeItem.currency)}
                  tone="accent"
                  caption={`${dtxt(language, 'Open balance', 'Solde dû', 'الرصيد المفتوح')}: ${fmtDzd(
                    c.balanceCentimes,
                    activeItem.currency
                  )} · ${c.branchIds.length} ${dtxt(language, 'site(s)', 'site(s)', 'فروع')}`}
                  action={{
                    label: dtxt(language, 'Switch & Open Customer', 'Ouvrir dans l’établissement', 'الفتح في المنشأة'),
                    onClick: () => onRequestSwitch(c.businessId, c.homeBranchId, screen, c.fullName),
                  }}
                />
              </>
            );
          }

          case 'lead': {
            const ld = activeItem.lead;
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'follow_up',
                      label: dtxt(language, 'Open Registrations', 'Suivre prospect', 'متابعة التسجيل'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () =>
                        onRequestSwitch(activeItem.businessId, ld.facilityId, 'registrations', ld.fullName),
                    },
                  ]}
                />
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Phone', 'Téléphone', 'الهاتف')} value={ld.phoneNumber || '—'} copyText={ld.phoneNumber} />
                  <InspectorKeyValue label={dtxt(language, 'Source', 'Source', 'المصدر')} value={ld.source || 'Direct'} />
                  <InspectorKeyValue label={dtxt(language, 'Status', 'Statut', 'الحالة')} value={ld.status} isLast />
                </InspectorCard>
              </>
            );
          }

          case 'sale': {
            const s = activeItem.sale;
            const screen = resolveWorkspaceDrilldownScreen(s.category, 'sale');
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'open_sale',
                      label: dtxt(language, 'Open Sales Screen', 'Ouvrir ventes', 'فتح المبيعات'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => onRequestSwitch(s.businessId, s.branchId, screen, `${s.number} · ${s.partyName}`),
                    },
                  ]}
                />
                <InspectorBigStat
                  value={fmtDzd(s.normalizedCentimes, displayCurrency)}
                  tone="ok"
                  caption={`${s.number} · ${s.date} · ${s.businessName}`}
                  action={{
                    label: dtxt(language, 'Switch & View Document', 'Ouvrir dans la succursale', 'فتح الفاتورة في الفرع'),
                    onClick: () => onRequestSwitch(s.businessId, s.branchId, screen, `${s.number} · ${s.partyName}`),
                  }}
                />
              </>
            );
          }

          case 'cashflow': {
            const cf = activeItem.cashflow;
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'open_finance',
                      label: dtxt(language, 'Open Finance', 'Ouvrir finances', 'فتح المالية'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () =>
                        onRequestSwitch(
                          cf.id,
                          cf.defaultBranchId,
                          resolveWorkspaceDrilldownScreen(cf.category, 'finance'),
                          cf.name
                        ),
                    },
                  ]}
                />
                <InspectorBigStat
                  value={fmtDzd(cf.inboundCentimes, displayCurrency)}
                  tone="ok"
                  caption={`${dtxt(language, 'Open receivables', 'Créances ouvertes', 'الذمم المفتوحة')}: ${fmtDzd(
                    cf.receivableCentimes,
                    displayCurrency
                  )}`}
                  action={{
                    label: dtxt(language, 'Switch to Business Finance', 'Ouvrir trésorerie', 'الانتقال إلى مالية المنشأة'),
                    onClick: () =>
                      onRequestSwitch(
                        cf.id,
                        cf.defaultBranchId,
                        resolveWorkspaceDrilldownScreen(cf.category, 'finance'),
                        cf.name
                      ),
                  }}
                />
              </>
            );
          }

          case 'transfer': {
            const t = activeItem.transfer;
            const actions: InspectorQuickActionItem[] = [];
            if (t.status === 'draft') {
              actions.push({
                id: 'dispatch',
                label: dtxt(language, 'Dispatch Transfer', 'Expédier', 'إرسال التحويل'),
                icon: <Send size={20} strokeWidth={1.8} aria-hidden="true" />,
                primary: true,
                onClick: () => onTransitionTransfer(t.id, 'dispatch'),
              });
            }
            if (t.status === 'in_transit' || t.status === 'partial') {
              actions.push({
                id: 'receive',
                label: dtxt(language, 'Mark Received', 'Réceptionner', 'تأكيد الاستلام'),
                icon: <Package size={20} strokeWidth={1.8} aria-hidden="true" />,
                primary: true,
                onClick: () => onTransitionTransfer(t.id, 'receive'),
              });
            }
            if (t.businessId) {
              actions.push({
                id: 'open_stock',
                label: dtxt(language, 'Open Warehouse', 'Ouvrir stock', 'فتح المخزون'),
                icon: <ArrowUpRight size={20} strokeWidth={1.8} aria-hidden="true" />,
                onClick: () =>
                  onRequestSwitch(
                    t.businessId,
                    t.toBranchId || t.branchId,
                    resolveWorkspaceDrilldownScreen(activeItem.category || 'pos_inventory', 'stock'),
                    t.transferNumber
                  ),
              });
            }
            return (
              <>
                <InspectorQuickActions actions={actions} />
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'From', 'Origine', 'من')} value={t.fromWarehouseName || t.branchId} mono={false} />
                  <InspectorKeyValue label={dtxt(language, 'To', 'Destination', 'إلى')} value={t.toWarehouseName || t.toBranchId} mono={false} />
                  <InspectorKeyValue label={dtxt(language, 'SKU Count', 'Articles', 'الأصناف')} value={t.items.length} isLast />
                </InspectorCard>
              </>
            );
          }

          case 'staff': {
            const m = activeItem.member;
            const screen = resolveWorkspaceDrilldownScreen(activeItem.category || 'membership_session', 'staff');
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'open_staff',
                      label: dtxt(language, 'Open Team Screen', 'Ouvrir équipe', 'فتح الفريق'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () =>
                        onRequestSwitch(activeItem.businessId || '', activeItem.branchId, screen, m.fullName),
                    },
                  ]}
                />
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Role', 'Rôle', 'الدور')} value={m.role} mono={false} />
                  <InspectorKeyValue label={dtxt(language, 'Phone', 'Téléphone', 'الهاتف')} value={m.phoneNumber || '—'} copyText={m.phoneNumber} />
                  <InspectorKeyValue label={dtxt(language, 'Email', 'Email', 'البريد')} value={m.email || '—'} copyText={m.email} isLast />
                </InspectorCard>
              </>
            );
          }

          case 'marketing': {
            const mk = activeItem.marketing;
            const crmScreen = resolveWorkspaceDrilldownScreen(mk.business.category, 'customer');
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'website',
                      label: dtxt(language, 'Open Website', 'Site web', 'الموقع'),
                      icon: <Globe size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () =>
                        onRequestSwitch(
                          mk.business.id,
                          mk.branch?.id,
                          'website',
                          mk.business.displayName || mk.business.name
                        ),
                    },
                    {
                      id: 'crm',
                      label: 'CRM',
                      icon: <Megaphone size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () =>
                        onRequestSwitch(
                          mk.business.id,
                          mk.branch?.id,
                          crmScreen,
                          mk.business.displayName || mk.business.name
                        ),
                    },
                  ]}
                />
                <InspectorBigStat
                  value={`${mk.total > 0 ? Math.round((mk.wonCount / mk.total) * 100) : 0}%`}
                  tone="accent"
                  caption={`${mk.wonCount} ${dtxt(language, 'converted', 'convertis', 'محول')} / ${mk.total} ${dtxt(
                    language,
                    'leads',
                    'prospects',
                    'عملاء محتملون'
                  )}`}
                />
              </>
            );
          }

          case 'goal': {
            const g = activeItem.goal;
            const pct = g.targetValue > 0 ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) : 0;
            return (
              <>
                <InspectorBigStat
                  value={`${pct}%`}
                  tone={pct >= 60 ? 'ok' : 'accent'}
                  caption={`${g.currentValue.toLocaleString()} / ${g.targetValue.toLocaleString()} (${g.unitType || 'count'})`}
                />
                <InspectorSection index={1} title={dtxt(language, 'Progress & Weekly Check-in', 'Progression & Suivi', 'التقدم والمتابعة')}>
                  <InspectorCard>
                    <div className="py-2 space-y-3">
                      <InspectorProgressBar percent={pct} tone={pct >= 60 ? 'ok' : 'warn'} animateKey={entranceEpoch} />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                        <LabelInput
                          label={dtxt(language, 'Current Value', 'Actuel', 'القيمة الحالية')}
                          type="number"
                          value={goalCurrentDraft}
                          onChange={setGoalCurrentDraft}
                        />
                        <LabelInput
                          label={dtxt(language, 'Weekly Note', 'Note de suivi', 'ملاحظة المتابعة')}
                          value={goalNoteDraft}
                          onChange={setGoalNoteDraft}
                        />
                      </div>
                      <AtriumButton
                        size="sm"
                        variant="primary"
                        onClick={() =>
                          onUpsertGoal({
                            ...g,
                            currentValue: Number(goalCurrentDraft) || g.currentValue,
                            lastCheckinNote: goalNoteDraft,
                          })
                        }
                      >
                        {dtxt(language, 'Save Check-in', 'Enregistrer suivi', 'حفظ التحديث')}
                      </AtriumButton>
                    </div>
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          case 'report': {
            const rep = activeItem.report;
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'run',
                      label: dtxt(language, 'Run & Print A4', 'Exécuter A4', 'تشغيل وطباعة A4'),
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => onGenerateSnapshotAndA4(rep.id, rep.title),
                    },
                  ]}
                />
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Type', 'Type', 'النوع')} value={rep.reportType} mono={false} />
                  <InspectorKeyValue label={dtxt(language, 'Preset', 'Période', 'الفترة')} value={rep.dateRangePreset} />
                  <InspectorKeyValue label={dtxt(language, 'Schedule', 'Planification', 'الجدولة')} value={rep.scheduleCron || 'Manual'} isLast />
                </InspectorCard>
              </>
            );
          }

          case 'snapshot': {
            const snap = activeItem.snapshot;
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'download_a4',
                      label: 'A4 HTML',
                      icon: <FileSpreadsheet size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => onDownloadSnapshotHtml(snap),
                    },
                  ]}
                />
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Period Start', 'Début', 'البداية')} value={snap.periodStart} />
                  <InspectorKeyValue label={dtxt(language, 'Period End', 'Fin', 'النهاية')} value={snap.periodEnd} />
                  <InspectorKeyValue
                    label={dtxt(language, 'Metrics Recorded', 'Indicateurs', 'المؤشرات المسجلة')}
                    value={Object.keys(snap.metricsJson || {}).length}
                    isLast
                  />
                </InspectorCard>
              </>
            );
          }

          case 'kpi': {
            const def = activeItem.definition;
            const ev = activeItem.evaluation;
            return (
              <>
                <InspectorBigStat
                  value={ev ? ev.currentValue.toLocaleString() : '—'}
                  tone="accent"
                  caption={`${def.kpiCode} · ${dtxt(language, 'Unit', 'Unité', 'الوحدة')}: ${def.unitType || 'count'}`}
                />
                <InspectorSection index={1} title={dtxt(language, 'Single-Definition Target', 'Cible du KPI', 'الهدف المحدد')}>
                  <InspectorCard>
                    <div className="py-2 flex items-end gap-2">
                      <div className="flex-1">
                        <LabelInput
                          label={dtxt(language, 'Target Value', 'Valeur cible', 'القيمة المستهدفة')}
                          type="number"
                          value={kpiTargetDraft}
                          onChange={setKpiTargetDraft}
                        />
                      </div>
                      <AtriumButton
                        size="md"
                        variant="primary"
                        onClick={() => {
                          const trimmed = kpiTargetDraft.trim();
                          const nextVal = trimmed === '' ? null : Number(trimmed);
                          if (nextVal !== null && !Number.isFinite(nextVal)) return;
                          onUpsertKpiTarget(def.kpiCode, nextVal);
                        }}
                      >
                        {dtxt(language, 'Update Target', 'Mettre à jour', 'تحديث الهدف')}
                      </AtriumButton>
                    </div>
                  </InspectorCard>
                </InspectorSection>
              </>
            );
          }

          case 'regional_assignment': {
            const ra = activeItem.assignment;
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'open_branch',
                      label: dtxt(language, 'Open Branch', 'Ouvrir site', 'فتح الفرع'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () =>
                        onRequestSwitch(
                          ra.businessId,
                          ra.branchId,
                          'home',
                          `${activeItem.staffName} → ${activeItem.branchName}`
                        ),
                    },
                    {
                      id: 'revoke',
                      label: dtxt(language, 'Revoke Scope', 'Révoquer', 'إلغاء الصلاحية'),
                      icon: <X size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        onRemoveRegionalAssignment(ra.id);
                        onClose();
                      },
                    },
                  ]}
                />
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Staff', 'Collaborateur', 'الموظف')} value={activeItem.staffName} mono={false} />
                  <InspectorKeyValue label={dtxt(language, 'Business', 'Établissement', 'المنشأة')} value={activeItem.businessName} mono={false} />
                  <InspectorKeyValue label={dtxt(language, 'Branch', 'Succursale', 'الفرع')} value={activeItem.branchName} mono={false} isLast />
                </InspectorCard>
              </>
            );
          }

          case 'approval': {
            const ap = activeItem.approval;
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'approve',
                      label: dtxt(language, 'Approve', 'Approuver', 'موافقة'),
                      icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => {
                        onDecideApproval({
                          requestId: ap.id,
                          decision: 'approved',
                          allowSoleOwnerFallback: true,
                        });
                        onClose();
                      },
                    },
                    {
                      id: 'reject',
                      label: dtxt(language, 'Reject', 'Refuser', 'رفض'),
                      icon: <X size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => {
                        onDecideApproval({
                          requestId: ap.id,
                          decision: 'rejected',
                          allowSoleOwnerFallback: true,
                        });
                        onClose();
                      },
                    },
                  ]}
                />
                <InspectorBigStat
                  value={`${centimesToDzd(ap.amountCentimes).toLocaleString()} DZD`}
                  tone="accent"
                  caption={ap.reason}
                />
              </>
            );
          }

          case 'branch_visit': {
            const v = activeItem.visit;
            return (
              <>
                <InspectorQuickActions
                  actions={[
                    {
                      id: 'open_branch',
                      label: dtxt(language, 'Open Branch', 'Ouvrir site', 'فتح الفرع'),
                      icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => onRequestSwitch(v.businessId, v.branchId, 'home', activeItem.branchName),
                    },
                  ]}
                />
                <InspectorBigStat
                  value={v.auditScore != null ? `${v.auditScore}/100` : '—'}
                  tone={(v.auditScore ?? 100) >= 75 ? 'ok' : 'default'}
                  caption={v.summary}
                />
              </>
            );
          }
        }
      }

      if (tabId === 'details') {
        switch (activeItem.kind) {
          case 'scorecard': {
            const sc = activeItem.scorecard;
            return (
              <InspectorSection index={0} title={dtxt(language, 'Financial Breakdown', 'Détail financier', 'التفاصيل المالية')}>
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Revenue', 'CA', 'الإيرادات')} value={fmtDzd(sc.revenueNormalizedCentimes, displayCurrency)} />
                  <InspectorKeyValue label={dtxt(language, 'Collections', 'Encaissements', 'التحصيلات')} value={fmtDzd(sc.collectionsNormalizedCentimes, displayCurrency)} tone="ok" />
                  <InspectorKeyValue label={dtxt(language, 'Receivables', 'Créances', 'الذمم')} value={fmtDzd(sc.receivablesNormalizedCentimes, displayCurrency)} tone={sc.receivablesNormalizedCentimes > 0 ? 'warn' : 'default'} />
                  <InspectorKeyValue label={dtxt(language, 'Expenses', 'Charges', 'المصاريف')} value={fmtDzd(sc.expensesNormalizedCentimes, displayCurrency)} />
                  <InspectorKeyValue label={dtxt(language, 'Open Alerts', 'Alertes ouvertes', 'التنبيهات')} value={sc.openAlertsCount} />
                  <InspectorKeyValue label={dtxt(language, 'Overdue Tasks', 'Tâches en retard', 'مهام متأخرة')} value={sc.overdueTasksCount} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }
          case 'branch': {
            const br = activeItem.branchRow;
            return (
              <InspectorSection index={0} title={dtxt(language, 'Branch Telemetry', 'Indicateurs site', 'مؤشرات الفرع')}>
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Code', 'Code', 'الرمز')} value={br.branchCode || '—'} />
                  <InspectorKeyValue label={dtxt(language, 'Workweek', 'Semaine', 'أيام العمل')} value={br.workweekMode} />
                  <InspectorKeyValue label={dtxt(language, 'Capacity', 'Capacité', 'السعة')} value={`${br.capacityCount} ${br.capacityUnit}`} />
                  <InspectorKeyValue label={dtxt(language, 'Rev / Capacity', 'CA / unité', 'الإيراد للوحدة')} value={fmtDzd(br.revenuePerCapacityCentimes, br.currency)} />
                  <InspectorKeyValue
                    label={dtxt(language, 'Target Gap', 'Écart cible', 'الفارق عن الهدف')}
                    value={br.gapToTargetPct != null ? `${br.gapToTargetPct >= 0 ? '+' : ''}${br.gapToTargetPct}%` : '—'}
                  />
                  <InspectorKeyValue label={dtxt(language, 'Data Source', 'Source', 'المصدر')} value={br.dataSource} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }
          case 'customer': {
            const c = activeItem.customer;
            return (
              <InspectorSection index={0} title={dtxt(language, 'Isolated Directory Profile', 'Profil client isolé', 'ملف العميل المعزول')}>
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Business', 'Établissement', 'المنشأة')} value={c.businessName} mono={false} />
                  <InspectorKeyValue label={dtxt(language, 'Branches Used', 'Sites utilisés', 'الفروع المستخدمة')} value={c.branchNames.join(', ') || c.homeBranchName} mono={false} />
                  <InspectorKeyValue label={dtxt(language, 'Last Visit', 'Dernière visite', 'آخر زيارة')} value={c.lastVisitAt ? c.lastVisitAt.slice(0, 10) : '—'} />
                  <InspectorKeyValue label="WhatsApp" value={c.consentWhatsapp && !c.optOutAll ? '✓' : '—'} />
                  <InspectorKeyValue label="Email" value={c.consentEmail && !c.optOutAll ? '✓' : '—'} isLast />
                </InspectorCard>
              </InspectorSection>
            );
          }
          case 'transfer': {
            const t = activeItem.transfer;
            return (
              <InspectorSection index={0} title={dtxt(language, 'Transfer Line Items', 'Articles transférés', 'أصناف التحويل')}>
                <InspectorCard>
                  {t.items.map((it, idx) => (
                    <InspectorListItem
                      key={`${it.productId}_${idx}`}
                      title={it.productName}
                      metaRight={`× ${it.quantity}`}
                      isLast={idx === t.items.length - 1}
                    />
                  ))}
                </InspectorCard>
              </InspectorSection>
            );
          }
          default:
            return (
              <InspectorSection index={0} title={dtxt(language, 'Record Context', 'Contexte', 'تفاصيل السجل')}>
                <InspectorCard>
                  <InspectorKeyValue label={dtxt(language, 'Title', 'Titre', 'العنوان')} value={headerMeta.title} mono={false} />
                  {headerMeta.subtitle && (
                    <InspectorKeyValue label={dtxt(language, 'Summary', 'Résumé', 'الملخص')} value={headerMeta.subtitle} mono={false} />
                  )}
                  {headerMeta.branchName && (
                    <InspectorKeyValue label={dtxt(language, 'Scope', 'Périmètre', 'النطاق')} value={headerMeta.branchName} mono={false} />
                  )}
                  {headerMeta.statusLabel && (
                    <InspectorKeyValue label={dtxt(language, 'Status', 'Statut', 'الحالة')} value={headerMeta.statusLabel} mono={false} isLast />
                  )}
                </InspectorCard>
              </InspectorSection>
            );
        }
      }

      // 'actions' tab
      switch (activeItem.kind) {
        case 'scorecard': {
          const sc = activeItem.scorecard;
          return (
            <InspectorSection index={0} title={dtxt(language, 'Workspace Switch & Management', 'Basculer & gérer', 'الانتقال والإدارة')}>
              <InspectorWideButton
                label={dtxt(language, 'Switch & Open Business', 'Basculer vers cette activité', 'الانتقال إلى المنشأة')}
                icon={<ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => onRequestSwitch(sc.businessId, undefined, 'home', sc.businessName)}
              />
              {isOwnerOrExecutive && (
                <InspectorWideButton
                  label={dtxt(language, 'Create New Branch', 'Ajouter une succursale', 'إضافة فرع جديد')}
                  icon={<GitBranch size={16} strokeWidth={2} aria-hidden="true" />}
                  tone="neutral"
                  onClick={() =>
                    onOpenLifecycleModal({ isOpen: true, mode: 'create_branch', businessId: sc.businessId })
                  }
                />
              )}
            </InspectorSection>
          );
        }
        case 'branch': {
          const br = activeItem.branchRow;
          return (
            <InspectorSection index={0} title={dtxt(language, 'Branch Operations', 'Actions succursale', 'عمليات الفرع')}>
              <InspectorWideButton
                label={dtxt(language, 'Switch & Open Branch', 'Basculer vers cette succursale', 'الانتقال لهذا الفرع')}
                icon={<ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() =>
                  onRequestSwitch(br.businessId, br.branchId, 'home', `${br.businessName} · ${br.branchName}`)
                }
              />
              {isOwnerOrExecutive && (
                <>
                  <InspectorWideButton
                    label={dtxt(language, 'Edit Branch Settings', 'Modifier la succursale', 'تعديل بيانات الفرع')}
                    icon={<Edit3 size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="neutral"
                    onClick={() =>
                      onOpenLifecycleModal({
                        isOpen: true,
                        mode: 'edit_branch',
                        branchId: br.branchId,
                        businessId: br.businessId,
                      })
                    }
                  />
                  <InspectorWideButton
                    label={dtxt(language, 'Archive or Delete Branch', 'Archiver / supprimer', 'أرشفة أو حذف الفرع')}
                    icon={<Archive size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="dark"
                    onClick={() =>
                      onOpenLifecycleModal({
                        isOpen: true,
                        mode: 'delete_or_archive',
                        entityType: 'branch',
                        branchId: br.branchId,
                        businessId: br.businessId,
                      })
                    }
                  />
                </>
              )}
            </InspectorSection>
          );
        }
        case 'alert': {
          const al = activeItem.alert;
          return (
            <InspectorSection index={0} title={dtxt(language, 'Alert Resolution', 'Traitement de l’alerte', 'معالجة التنبيه')}>
              <LabelInput
                label={dtxt(language, 'Resolution Note', 'Note de résolution', 'ملاحظة الحل')}
                value={alertNoteDraft}
                onChange={setAlertNoteDraft}
              />
              {al.status !== 'resolved' && (
                <InspectorWideButton
                  label={dtxt(language, 'Mark Resolved', 'Marquer résolue', 'تحديد كمحلول')}
                  icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() =>
                    onUpdateAlertStatus(al.id, 'resolved', alertNoteDraft || 'Resolved in Workspace')
                  }
                />
              )}
              <InspectorWideButton
                label={dtxt(language, 'Open Facility Context', 'Ouvrir la succursale', 'الانتقال إلى الفرع')}
                icon={<ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />}
                tone="neutral"
                onClick={() => onRequestSwitch(al.businessId, al.branchId, 'home', al.title)}
              />
            </InspectorSection>
          );
        }
        case 'goal': {
          return (
            <InspectorSection index={0} title={dtxt(language, 'Manage Objective', 'Gérer l’objectif', 'إدارة الهدف')}>
              <InspectorWideButton
                label={dtxt(language, 'Delete Objective', 'Supprimer l’objectif', 'حذف الهدف')}
                icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                tone="dark"
                onClick={() => {
                  onDeleteGoal(activeItem.goal.id);
                  onClose();
                }}
              />
            </InspectorSection>
          );
        }
        case 'report': {
          return (
            <InspectorSection index={0} title={dtxt(language, 'Report Actions', 'Actions rapport', 'إجراءات التقرير')}>
              <InspectorWideButton
                label={dtxt(language, 'Run & Print A4 Pack', 'Exécuter et imprimer A4', 'تشغيل وطباعة A4')}
                icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => onGenerateSnapshotAndA4(activeItem.report.id, activeItem.report.title)}
              />
              <InspectorWideButton
                label={dtxt(language, 'Delete Schedule', 'Supprimer planification', 'حذف الجدولة')}
                icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
                tone="dark"
                onClick={() => {
                  onDeleteScheduledReport(activeItem.report.id);
                  onClose();
                }}
              />
            </InspectorSection>
          );
        }
        default: {
          let switchTarget: { businessId: string; branchId?: string; screen: string } | null = null;
          switch (activeItem.kind) {
            case 'customer':
              switchTarget = {
                businessId: activeItem.customer.businessId,
                branchId: activeItem.customer.homeBranchId,
                screen: resolveWorkspaceDrilldownScreen(activeItem.customer.category, 'customer'),
              };
              break;
            case 'lead':
              switchTarget = {
                businessId: activeItem.businessId,
                branchId: activeItem.lead.facilityId,
                screen: resolveWorkspaceDrilldownScreen(activeItem.category || 'membership_session', 'sale'),
              };
              break;
            case 'sale':
              switchTarget = {
                businessId: activeItem.sale.businessId,
                branchId: activeItem.sale.branchId,
                screen: resolveWorkspaceDrilldownScreen(activeItem.sale.category, 'sale'),
              };
              break;
            case 'cashflow':
              switchTarget = {
                businessId: activeItem.cashflow.id,
                branchId: activeItem.cashflow.defaultBranchId,
                screen: resolveWorkspaceDrilldownScreen(activeItem.cashflow.category, 'finance'),
              };
              break;
            case 'transfer':
              if (activeItem.transfer.businessId) {
                switchTarget = {
                  businessId: activeItem.transfer.businessId,
                  branchId: activeItem.transfer.toBranchId || activeItem.transfer.branchId,
                  screen: resolveWorkspaceDrilldownScreen(activeItem.category || 'pos_inventory', 'stock'),
                };
              }
              break;
            case 'staff':
              if (activeItem.businessId) {
                switchTarget = {
                  businessId: activeItem.businessId,
                  branchId: activeItem.branchId,
                  screen: resolveWorkspaceDrilldownScreen(activeItem.category || 'membership_session', 'staff'),
                };
              }
              break;
            case 'task':
              switchTarget = {
                businessId: activeItem.task.businessId,
                branchId: activeItem.task.branchId || undefined,
                screen: resolveWorkspaceDrilldownScreen(activeItem.category || 'membership_session', 'task'),
              };
              break;
            case 'marketing':
              switchTarget = {
                businessId: activeItem.marketing.business.id,
                branchId: activeItem.marketing.branch?.id,
                screen: 'website',
              };
              break;
            case 'live_anomaly':
              switchTarget = {
                businessId: activeItem.anomaly.businessId,
                branchId: activeItem.anomaly.branchId,
                screen: 'home',
              };
              break;
            case 'regional_assignment':
              switchTarget = {
                businessId: activeItem.assignment.businessId,
                branchId: activeItem.assignment.branchId,
                screen: 'home',
              };
              break;
            case 'branch_visit':
              switchTarget = {
                businessId: activeItem.visit.businessId,
                branchId: activeItem.visit.branchId,
                screen: 'home',
              };
              break;
            default:
              switchTarget = null;
              break;
          }

          return (
            <InspectorSection index={0} title={dtxt(language, 'Quick Navigation', 'Navigation rapide', 'تنقل سريع')}>
              {switchTarget ? (
                <InspectorWideButton
                  label={dtxt(language, 'Switch & Open Facility', 'Basculer vers le site', 'الانتقال إلى الفرع')}
                  icon={<ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() =>
                    onRequestSwitch(
                      switchTarget!.businessId,
                      switchTarget!.branchId,
                      switchTarget!.screen,
                      headerMeta.title
                    )
                  }
                />
              ) : (
                <InspectorWideButton
                  label={dtxt(language, 'Close Inspector', 'Fermer la fiche', 'إغلاق اللوحة')}
                  icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
                  tone="neutral"
                  onClick={onClose}
                />
              )}
            </InspectorSection>
          );
        }
      }
    },
    [
      language,
      displayCurrency,
      isOwnerOrExecutive,
      onRequestSwitch,
      onOpenLifecycleModal,
      onClose,
      onLogVisitTab,
      onUpdateAlertStatus,
      alertNoteDraft,
      onUpsertAlert,
      onTransitionTransfer,
      goalCurrentDraft,
      goalNoteDraft,
      onUpsertGoal,
      onGenerateSnapshotAndA4,
      onDownloadSnapshotHtml,
      kpiTargetDraft,
      onUpsertKpiTarget,
      onRemoveRegionalAssignment,
      onDecideApproval,
      onDeleteGoal,
      onDeleteScheduledReport,
      headerMeta,
    ]
  );

  return (
    <KineticSlideOverInspector<WorkspaceInspectorItem>
      isOpen={isOpen}
      item={item}
      allItems={allItems}
      keyExtractor={(it) => it.id}
      openerElement={openerElement}
      language={language}
      title={headerMeta.title}
      subtitle={headerMeta.subtitle}
      avatarText={headerMeta.avatarText}
      avatarColor={headerMeta.avatarColor}
      branchName={headerMeta.branchName}
      categoryLabel={headerMeta.categoryLabel}
      statusLabel={headerMeta.statusLabel}
      statusClassName={headerMeta.statusClassName}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(tId) => setActiveTab(tId as 'overview' | 'details' | 'actions')}
      onClose={onClose}
      onSelectItem={onSelectItem}
      onDelete={handleDeleteCurrent}
      holdToDelete={true}
      renderBody={renderBody}
    />
  );
});

WorkspaceSlideOverInspector.displayName = 'WorkspaceSlideOverInspector';
