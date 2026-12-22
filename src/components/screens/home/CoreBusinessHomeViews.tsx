import React, { useMemo } from 'react';
import {
  Kanban,
  Layers,
  Radio,
  Users,
  Wallet,
  FileText,
  ShoppingBag,
  Sparkles,
  Clock,
  ShieldCheck,
  Calendar,
  DoorOpen,
  Briefcase,
  Timer,
  Boxes,
  Truck,
  Building2,
  ClipboardList,
  Receipt,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentPmProjectsFromState,
  selectCurrentPmPrintOrdersFromState,
  selectCurrentPmBatDeliverablesFromState,
  selectCurrentPmTalentsFromState,
  selectCurrentPmMissionsFromState,
  selectCurrentPmAttendancesFromState,
  selectCurrentPmExpensesFromState,
  selectCurrentPmPayrollBatchesFromState,
  selectCurrentPmCcpSlipsFromState,
  selectCurrentPmEquipmentStockFromState,
  selectCurrentRentableUnitsFromState,
  selectCurrentRentalBookingsFromState,
  selectCurrentRentalRentersFromState,
  selectCurrentSecurityDepositsFromState,
  selectCurrentFreelanceClientsFromState,
  selectCurrentFreelanceProjectsFromState,
  selectCurrentTimeLogsFromState,
  selectCurrentFreelanceInvoicesFromState,
  selectCurrentFreelanceProposalsFromState,
  selectCurrentB2bClientsFromState,
  selectCurrentWarehousesFromState,
  selectCurrentCommercialDocsFromState,
  selectCurrentPurchaseDocsFromState,
  selectCurrentProductsFromState,
  setScreenAction,
  setActivePmSubScreenAction,
  openWebsiteInboxAction,
  useTimerSelector,
  type ActiveScreen,
} from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { formatMoney } from '../../../utils/rules';
import { useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import {
  HomeShell,
  HomeHeroRow,
  HomeOperationalRow,
  HomeLiveHistoryPod,
  HomePreviewCard,
  HomeAnchorCard,
  HomePreviewRow,
  HomeQuickAction,
  type HomeAnchorStat,
  type HomePreviewCardConfig,
  CATEGORY_HOME_RATIO,
  l3,
} from '../../common/home';
import {
  buildFreelanceHistorique,
  buildProjectMilestoneHistorique,
  buildTradingHistorique,
  buildVenueHistorique,
} from './homeActivityAdapters';
import type { HomeViewProps } from './CoreServiceHomeViews';

// ============================================================================
// 5. PROJECT & MILESTONE / AGENCY (project_milestone) — 6 Roles — 4-Row Home
// ============================================================================
export const ProjectHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('pm_dir_dashboard');
  const canAccessNewProject = useCanAccessScreen('pm_dir_new_project');
  const canAccessStaff = useCanAccessScreen('staff');
  const {
    role,
    currency,
    branchName,
    projects,
    printOrders,
    bats,
    talents,
    missions,
    attendances,
    expenses,
    payrollBatches,
    ccpSlips,
    equipment,
  } = useAtriumSelector(
    (s) => ({
      role: s.activePmRole || 'direction',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Agence',
      projects: selectCurrentPmProjectsFromState(s),
      printOrders: selectCurrentPmPrintOrdersFromState(s),
      bats: selectCurrentPmBatDeliverablesFromState(s),
      talents: selectCurrentPmTalentsFromState(s),
      missions: selectCurrentPmMissionsFromState(s),
      attendances: selectCurrentPmAttendancesFromState(s),
      expenses: selectCurrentPmExpensesFromState(s),
      payrollBatches: selectCurrentPmPayrollBatchesFromState(s),
      ccpSlips: selectCurrentPmCcpSlipsFromState(s),
      equipment: selectCurrentPmEquipmentStockFromState(s),
    }),
    shallowEqualObjects
  );

  const pendingApprovals = useMemo(
    () =>
      expenses.filter((e) => e.status === 'pending_direction_approval').length +
      payrollBatches.filter((b) => b.status === 'pending_direction_approval').length,
    [expenses, payrollBatches]
  );

  const projectRows: HomePreviewRow[] = useMemo(
    () =>
      projects.slice(0, 4).map((p) => ({
        id: p.id,
        primary: p.title,
        secondary: [p.clientName, p.projectManagerName].filter(Boolean).join(' · '),
        trailing: formatMoney(p.budgetCapDzd, currency),
        statusTone: p.status === 'closed' || p.status === 'completed' ? 'neutral' : 'positive',
      })),
    [projects, currency]
  );

  const batRows: HomePreviewRow[] = useMemo(
    () =>
      bats.slice(0, 4).map((b) => ({
        id: b.id,
        primary: b.title,
        secondary: [b.projectTitle, b.versionCode, `${b.resolutionDpi} DPI`].filter(Boolean).join(' · '),
        trailing:
          b.approvalStatus === 'approved'
            ? l3(language, 'Validé', 'Approved', 'معتمد')
            : b.approvalStatus === 'revision_requested'
            ? l3(language, 'Révision', 'Revision', 'مراجعة')
            : l3(language, 'En revue', 'Pending', 'قيد المراجعة'),
        statusTone:
          b.approvalStatus === 'approved'
            ? 'positive'
            : b.approvalStatus === 'revision_requested'
            ? 'danger'
            : 'warning',
      })),
    [bats, language]
  );

  const printRows: HomePreviewRow[] = useMemo(
    () =>
      printOrders.slice(0, 3).map((po) => ({
        id: po.id,
        primary: `${po.orderNumber} · ${po.projectTitle}`,
        secondary: `${po.items?.length || 0} ${l3(language, 'supports', 'items', 'عناصر')}`,
        trailing: formatMoney(po.totalCostDzd, currency),
        statusTone: po.status === 'delivered' ? 'positive' : 'warning',
      })),
    [printOrders, currency, language]
  );

  const missionRows: HomePreviewRow[] = useMemo(
    () =>
      missions.slice(0, 4).map((m) => ({
        id: m.id,
        primary: `${m.code} · ${m.title}`,
        secondary: [m.wilayaName, m.venueName, `${m.requiredStaffCount} pers.`].filter(Boolean).join(' · '),
        trailing: m.dailyStartHour,
        statusTone: m.status === 'live_today' ? 'positive' : m.status === 'cancelled' ? 'danger' : 'warning',
      })),
    [missions]
  );

  const talentRows: HomePreviewRow[] = useMemo(
    () =>
      talents.slice(0, 4).map((t) => ({
        id: t.id,
        primary: t.fullName,
        secondary: [t.wilayaName, t.desiredRoles?.slice(0, 2).join(', ')].filter(Boolean).join(' · '),
        trailing: `${t.consolidatedScore?.toFixed(1) || '4.5'}/5`,
        statusTone: t.isHrVerified ? 'positive' : 'warning',
      })),
    [talents]
  );

  const payrollRows: HomePreviewRow[] = useMemo(
    () =>
      payrollBatches.slice(0, 4).map((b) => ({
        id: b.id,
        primary: b.batchNumber,
        secondary: [b.projectTitle, `${b.totalBeneficiaries} ${l3(language, 'bénéf.', 'payees', 'مستفيد')}`].join(' · '),
        trailing: formatMoney(b.totalAmountDzd, currency),
        statusTone: b.status === 'disbursed' ? 'positive' : 'warning',
      })),
    [payrollBatches, currency, language]
  );

  const expenseRows: HomePreviewRow[] = useMemo(
    () =>
      expenses.slice(0, 4).map((e) => ({
        id: e.id,
        primary: e.title,
        secondary: [e.projectTitle, e.declaredByUserName].filter(Boolean).join(' · '),
        trailing: formatMoney(e.amountDzd, currency),
        statusTone:
          e.status === 'approved_by_direction' || e.status === 'audited_and_paid'
            ? 'positive'
            : e.status === 'rejected'
            ? 'danger'
            : 'warning',
      })),
    [expenses, currency]
  );

  const roleConfig = useMemo<{
    dashboardTarget: 'pm_dir_dashboard' | null;
    anchor: {
      eyebrow?: string;
      headline: string;
      summary: string;
      stats: HomeAnchorStat[];
      targetScreen: ActiveScreen;
      targetPmSubScreen: string;
    };
    priorityCard: HomePreviewCardConfig;
    primaryCards: HomePreviewCardConfig[];
    quickActions: HomeQuickAction[];
  }>(() => {
    const goPm = (screen: Parameters<typeof setScreenAction>[0], sub: string) => {
      setScreenAction(screen);
      setActivePmSubScreenAction(sub);
    };

    if (role === 'chef_projet') {
      return {
        dashboardTarget: null,
        anchor: {
          eyebrow: l3(language, 'AGENCE · CHEF DE PROJET', 'AGENCY · PROJECT LEAD', 'الوكالة · رئيس المشروع'),
          headline:
            bats.filter((b) => b.approvalStatus === 'pending_review').length > 0
              ? l3(
                  language,
                  `${bats.filter((b) => b.approvalStatus === 'pending_review').length} BAT EN REVUE`,
                  `${bats.filter((b) => b.approvalStatus === 'pending_review').length} BAT PENDING`,
                  `${bats.filter((b) => b.approvalStatus === 'pending_review').length} ملفات قيد المراجعة`
                )
              : projects.length > 0
              ? l3(
                  language,
                  `${projects.length} PROJET${projects.length > 1 ? 'S' : ''} ACTIF${projects.length > 1 ? 'S' : ''}`,
                  `${projects.length} ACTIVE PROJECT${projects.length > 1 ? 'S' : ''}`,
                  `${projects.length} مشاريع نشطة`
                )
              : l3(language, 'PORTEFEUILLE PRÊT', 'PORTFOLIO READY', 'المشاريع جاهزة'),
          summary: l3(
            language,
            `${projects.length} projet(s) actif(s), ${printOrders.length} commande(s) impression et ${bats.length} livrable(s) BAT suivis.`,
            `${projects.length} active project(s), ${printOrders.length} print order(s), and ${bats.length} BAT proof(s) tracked.`,
            `${projects.length} مشاريع نشطة، ${printOrders.length} طلبات طباعة و${bats.length} ملفات متابعة.`
          ),
          stats: [
            { value: projects.length, label: l3(language, 'Projets', 'Projects', 'المشاريع') },
            { value: printOrders.length, label: l3(language, 'Impressions', 'Print orders', 'الطباعة') },
            { value: bats.length, label: l3(language, 'BAT', 'BAT proofs', 'التصاميم') },
          ],
          targetScreen: 'pm_cp_projects',
          targetPmSubScreen: 'portfolio',
        },
        priorityCard: {
          id: 'pm-cp-catalog',
          title: l3(language, 'Catalogue PLV & Stands', 'Collateral Catalog', 'كتالوج الدعامات'),
          icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: printOrders.length,
          items: printRows,
          targetScreen: 'pm_cp_catalog',
          targetPmSubScreen: 'catalog',
          emptyTitle: l3(language, 'Aucune commande catalogue.', 'No collateral orders.', 'لا توجد طلبات طباعة.'),
          emptyCtaLabel: l3(language, 'Ouvrir catalogue', 'Open catalog', 'فتح الكتالوج'),
        },
        primaryCards: [
          {
            id: 'pm-cp-projects',
            title: l3(language, 'Mes Projets & Jalons', 'Project Portfolio', 'المشاريع والمراحل'),
            icon: <Kanban size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: projects.length,
            items: projectRows,
            targetScreen: 'pm_cp_projects',
            targetPmSubScreen: 'portfolio',
            emptyTitle: l3(language, 'Aucun projet actif.', 'No active projects.', 'لا توجد مشاريع نشطة.'),
            emptyCtaLabel: l3(language, 'Voir projets', 'View projects', 'عرض المشاريع'),
          },
          {
            id: 'pm-cp-orders',
            title: l3(language, 'Commandes Impression', 'Print Orders', 'طلبات الطباعة'),
            icon: <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: printOrders.length,
            items: printRows,
            targetScreen: 'pm_cp_orders',
            targetPmSubScreen: 'orders',
            emptyTitle: l3(language, 'Aucune commande en cours.', 'No print orders yet.', 'لا توجد طلبات طباعة.'),
            emptyCtaLabel: l3(language, 'Nouvelle commande', 'Create order', 'إنشاء طلب'),
          },
          {
            id: 'pm-cp-bat',
            title: l3(language, 'Livrables & BAT', 'BAT Deliverables', 'الملفات والموافقات'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: bats.length,
            items: batRows,
            targetScreen: 'pm_cp_files',
            targetPmSubScreen: 'bat',
            emptyTitle: l3(language, 'Aucun BAT soumis.', 'No BAT proofs yet.', 'لا توجد ملفات مرسلة.'),
            emptyCtaLabel: l3(language, 'Ouvrir BAT', 'Review BAT', 'مراجعة الملفات'),
          },
          {
            id: 'pm-cp-expenses',
            title: l3(language, 'Notes de Frais Projet', 'Project Expenses', 'مصاريف المشاريع'),
            icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: expenses.length,
            items: expenseRows,
            targetScreen: 'pm_cp_expenses',
            targetPmSubScreen: 'expenses',
            emptyTitle: l3(language, 'Aucune note de frais.', 'No project expenses.', 'لا توجد مصاريف.'),
            emptyCtaLabel: l3(language, 'Saisir dépense', 'Log expense', 'إضافة مصروف'),
          },
        ],
        quickActions: [
          {
            id: 'cp-projects',
            label: l3(language, 'Portefeuille Projets', 'Open portfolio', 'فتح المشاريع'),
            icon: <Kanban size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_cp_projects',
            onClick: () => goPm('pm_cp_projects', 'portfolio'),
          },
          {
            id: 'cp-orders',
            label: l3(language, 'Commander PLV', 'New print order', 'طلب طباعة'),
            icon: <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_cp_orders',
            onClick: () => goPm('pm_cp_orders', 'orders'),
          },
        ],
      };
    }

    if (role === 'crea') {
      return {
        dashboardTarget: null,
        anchor: {
          eyebrow: l3(language, 'AGENCE · STUDIO CRÉA', 'AGENCY · CREATIVE STUDIO', 'الوكالة · استوديو التصميم'),
          headline:
            bats.filter((b) => b.approvalStatus === 'revision_requested').length > 0
              ? l3(
                  language,
                  `${bats.filter((b) => b.approvalStatus === 'revision_requested').length} RÉVISIONS`,
                  `${bats.filter((b) => b.approvalStatus === 'revision_requested').length} REVISIONS`,
                  `${bats.filter((b) => b.approvalStatus === 'revision_requested').length} تعديلات`
                )
              : bats.filter((b) => b.approvalStatus === 'pending_review').length > 0
              ? l3(
                  language,
                  `${bats.filter((b) => b.approvalStatus === 'pending_review').length} BAT EN ATTENTE`,
                  `${bats.filter((b) => b.approvalStatus === 'pending_review').length} PROOFS IN REVIEW`,
                  `${bats.filter((b) => b.approvalStatus === 'pending_review').length} تصاميم للمراجعة`
                )
              : bats.length > 0
              ? l3(
                  language,
                  `${bats.length} LIVRABLES BAT`,
                  `${bats.length} BAT PROOFS`,
                  `${bats.length} ملفات تصميم`
                )
              : l3(language, 'STUDIO CRÉA PRÊT', 'STUDIO READY', 'الاستوديو جاهز'),
          summary: l3(
            language,
            `${bats.filter((b) => b.approvalStatus === 'pending_review').length} maquette(s) en attente et ${projects.length} brief(s) client(s) actifs.`,
            `${bats.filter((b) => b.approvalStatus === 'pending_review').length} proof(s) awaiting review and ${projects.length} active client brief(s).`,
            `${bats.filter((b) => b.approvalStatus === 'pending_review').length} تصاميم للمراجعة و${projects.length} موجزات عملاء.`
          ),
          stats: [
            { value: bats.filter((b) => b.approvalStatus === 'revision_requested').length, label: l3(language, 'Révisions', 'Revisions', 'التعديلات') },
            { value: bats.length, label: l3(language, 'BAT Studio', 'BAT Proofs', 'الملفات') },
            { value: projects.length, label: l3(language, 'Briefs', 'Briefs', 'الموجزات') },
          ],
          targetScreen: 'pm_crea_kanban',
          targetPmSubScreen: 'demandes',
        },
        priorityCard: {
          id: 'pm-crea-briefs',
          title: l3(language, 'Briefs Créatifs', 'Client Briefs', 'موجزات العملاء'),
          icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: projects.length,
          items: projectRows.slice(0, 3),
          targetScreen: 'pm_crea_briefs',
          targetPmSubScreen: 'briefs',
          emptyTitle: l3(language, 'Aucun brief actif.', 'No active briefs.', 'لا توجد موجزات.'),
          emptyCtaLabel: l3(language, 'Lire briefs', 'Open briefs', 'عرض الموجزات'),
        },
        primaryCards: [
          {
            id: 'pm-crea-kanban',
            title: l3(language, 'File des Demandes', 'Studio Kanban', 'طابور الطلبات'),
            icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: printOrders.length,
            items: printRows,
            targetScreen: 'pm_crea_kanban',
            targetPmSubScreen: 'demandes',
            emptyTitle: l3(language, 'Aucune demande créa.', 'No incoming requests.', 'لا توجد طلبات حالية.'),
            emptyCtaLabel: l3(language, 'Voir demandes', 'Open queue', 'فتح الطابور'),
          },
          {
            id: 'pm-crea-production',
            title: l3(language, 'Production en Cours', 'In Production', 'قيد الإنتاج'),
            icon: <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: bats.length,
            items: batRows,
            targetScreen: 'pm_crea_production',
            targetPmSubScreen: 'production',
            emptyTitle: l3(language, 'Aucun rendu en cours.', 'No artworks in progress.', 'لا توجد تصاميم قيد العمل.'),
            emptyCtaLabel: l3(language, 'Voir production', 'Open studio', 'فتح الاستوديو'),
          },
          {
            id: 'pm-crea-upload',
            title: l3(language, 'Dépôt Livrables BAT', 'Upload Final Proofs', 'رفع الملفات النهائية'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: bats.filter((b) => b.approvalStatus === 'pending_review').length,
            items: batRows,
            targetScreen: 'pm_crea_upload',
            targetPmSubScreen: 'upload',
            emptyTitle: l3(language, 'Aucun fichier déposé.', 'No files uploaded yet.', 'لم يتم رفع ملفات.'),
            emptyCtaLabel: l3(language, 'Déposer un BAT', 'Upload proof', 'رفع ملف'),
          },
        ],
        quickActions: [
          {
            id: 'crea-kanban',
            label: l3(language, 'Ouvrir Kanban Créa', 'Open Studio Kanban', 'فتح لوحة التصميم'),
            icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_crea_kanban',
            onClick: () => goPm('pm_crea_kanban', 'demandes'),
          },
          {
            id: 'crea-upload',
            label: l3(language, 'Déposer un BAT', 'Upload BAT proof', 'رفع نسخة نهائية'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_crea_upload',
            onClick: () => goPm('pm_crea_upload', 'upload'),
          },
        ],
      };
    }

    if (role === 'superviseur') {
      return {
        dashboardTarget: null,
        anchor: {
          eyebrow: l3(language, 'AGENCE · TERRAIN & MISSIONS', 'AGENCY · FIELD OPS', 'الوكالة · الميدان'),
          headline:
            missions.filter((m) => m.status === 'live_today').length > 0
              ? l3(
                  language,
                  `${missions.filter((m) => m.status === 'live_today').length} EN DIRECT`,
                  `${missions.filter((m) => m.status === 'live_today').length} LIVE NOW`,
                  `${missions.filter((m) => m.status === 'live_today').length} مباشرة الآن`
                )
              : missions.length > 0
              ? l3(
                  language,
                  `${missions.length} MISSION${missions.length > 1 ? 'S' : ''} TERRAIN`,
                  `${missions.length} FIELD MISSION${missions.length > 1 ? 'S' : ''}`,
                  `${missions.length} مهمات ميدانية`
                )
              : l3(language, 'TERRAIN DISPONIBLE', 'FIELD OPS READY', 'الميدان جاهز'),
          summary: l3(
            language,
            `${missions.length} mission(s) terrain planifiée(s), ${attendances.length} pointage(s) et ${expenses.length} justificatif(s) de frais.`,
            `${missions.length} field activation(s), ${attendances.length} roll call log(s), and ${expenses.length} field expense(s).`,
            `${missions.length} مهمات ميدانية، ${attendances.length} سجلات حضور و${expenses.length} مصاريف.`
          ),
          stats: [
            { value: missions.length, label: l3(language, 'Missions', 'Missions', 'المهمات') },
            { value: attendances.length, label: l3(language, 'Pointages', 'Check-ins', 'الحضور') },
            { value: expenses.length, label: l3(language, 'Frais', 'Expenses', 'المصاريف') },
          ],
          targetScreen: 'pm_sup_missions',
          targetPmSubScreen: 'missions',
        },
        priorityCard: {
          id: 'pm-sup-expenses',
          title: l3(language, 'Frais Terrain', 'Field Expenses', 'مصاريف الميدان'),
          icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: expenses.length,
          items: expenseRows.slice(0, 3),
          targetScreen: 'pm_sup_expenses',
          targetPmSubScreen: 'expense',
          emptyTitle: l3(language, 'Aucun frais déclaré.', 'No expenses logged.', 'لا توجد مصاريف.'),
          emptyCtaLabel: l3(language, 'Déclarer frais', 'Log expense', 'تسجيل مصروف'),
        },
        primaryCards: [
          {
            id: 'pm-sup-missions',
            title: l3(language, 'Opérations & Sites', 'Field Missions', 'العمليات والمواقع'),
            icon: <Radio size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: missions.length,
            items: missionRows,
            targetScreen: 'pm_sup_missions',
            targetPmSubScreen: 'missions',
            emptyTitle: l3(language, 'Aucune mission planifiée.', 'No field missions yet.', 'لا توجد مهمات ميدانية.'),
            emptyCtaLabel: l3(language, 'Voir missions', 'Open missions', 'عرض المهمات'),
          },
          {
            id: 'pm-sup-attendance',
            title: l3(language, 'Pointage Équipes', 'Roll Call Logs', 'سجل الحضور الميداني'),
            icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: attendances.length,
            items: attendances.slice(0, 4).map((a) => ({
              id: a.id,
              primary: a.talentName,
              secondary: [a.date, a.checkInTime].filter(Boolean).join(' · '),
              trailing: formatMoney(a.grossPayableDzd, currency),
              statusTone: a.status === 'present' ? 'positive' : a.status === 'late' ? 'warning' : 'danger',
            })),
            targetScreen: 'pm_sup_attendance',
            targetPmSubScreen: 'attendance',
            emptyTitle: l3(language, 'Aucun pointage saisi.', 'No attendance logs yet.', 'لا توجد سجلات حضور.'),
            emptyCtaLabel: l3(language, 'Faire le pointage', 'Open roll call', 'فتح كشف الحضور'),
          },
          {
            id: 'pm-sup-staffing',
            title: l3(language, 'Affectation Staff', 'Team Staffing', 'تعيين الطواقم'),
            icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: talents.length,
            items: talentRows.slice(0, 3),
            targetScreen: 'pm_sup_staffing',
            targetPmSubScreen: 'staffing',
            emptyTitle: l3(language, 'Aucune équipe affectée.', 'No crew assigned yet.', 'لا توجد تعيينات.'),
            emptyCtaLabel: l3(language, 'Gérer équipes', 'Assign crew', 'إدارة الطواقم'),
          },
        ],
        quickActions: [
          {
            id: 'sup-missions',
            label: l3(language, 'Missions du jour', 'Today missions', 'مهمات اليوم'),
            icon: <Radio size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_sup_missions',
            onClick: () => goPm('pm_sup_missions', 'missions'),
          },
          {
            id: 'sup-attendance',
            label: l3(language, 'Pointage terrain', 'Field roll call', 'تسجيل الحضور'),
            icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_sup_attendance',
            onClick: () => goPm('pm_sup_attendance', 'attendance'),
          },
        ],
      };
    }

    if (role === 'rh') {
      return {
        dashboardTarget: null,
        anchor: {
          eyebrow: l3(language, 'AGENCE · VIVIER TALENTS', 'AGENCY · TALENT POOL', 'الوكالة · بنك المواهب'),
          headline:
            talents.filter((t) => t.status === 'in_review').length > 0
              ? l3(
                  language,
                  `${talents.filter((t) => t.status === 'in_review').length} À ÉVALUER`,
                  `${talents.filter((t) => t.status === 'in_review').length} IN REVIEW`,
                  `${talents.filter((t) => t.status === 'in_review').length} للتقييم`
                )
              : talents.length > 0
              ? l3(
                  language,
                  `${talents.length} PROFILS VIVIER`,
                  `${talents.length} TALENT PROFILES`,
                  `${talents.length} ملفات مواهب`
                )
              : l3(language, 'VIVIER PRÊT', 'TALENT POOL READY', 'بنك المواهب جاهز'),
          summary: l3(
            language,
            `${talents.filter((t) => t.isHrVerified).length} profil(s) vérifié(s) sur ${talents.length} animateur(s) et hôtesse(s) enregistrés.`,
            `${talents.filter((t) => t.isHrVerified).length} verified profile(s) out of ${talents.length} registered field talents.`,
            `${talents.filter((t) => t.isHrVerified).length} ملف موثق من أصل ${talents.length} منشط مسجل.`
          ),
          stats: [
            { value: talents.filter((t) => t.status === 'in_review').length, label: l3(language, 'Entretiens', 'Interviews', 'المقابلات') },
            { value: talents.filter((t) => t.isHrVerified).length, label: l3(language, 'Vérifiés', 'Verified', 'موثقون') },
            { value: talents.length, label: l3(language, 'Total vivier', 'Total pool', 'الإجمالي') },
          ],
          targetScreen: 'pm_rh_talents',
          targetPmSubScreen: 'talents',
        },
        priorityCard: {
          id: 'pm-rh-walkin',
          title: l3(language, 'Entretiens & Accueil RH', 'Walk-in Candidates', 'مقابلات التوظيف'),
          icon: <DoorOpen size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: talents.filter((t) => t.status === 'in_review').length,
          items: talentRows.filter((r) => r.statusTone === 'warning').slice(0, 3),
          targetScreen: 'pm_rh_walkin',
          targetPmSubScreen: 'walkin',
          emptyTitle: l3(language, 'Aucun candidat en attente.', 'No pending interviews.', 'لا توجد مقابلات منتظرة.'),
          emptyCtaLabel: l3(language, 'Ouvrir accueil RH', 'Open intake', 'فتح الاستقبال'),
        },
        primaryCards: [
          {
            id: 'pm-rh-talents',
            title: l3(language, 'Base Animateurs & Hôtesses', 'Talent Directory', 'دليل المنشطين'),
            icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: talents.length,
            items: talentRows,
            targetScreen: 'pm_rh_talents',
            targetPmSubScreen: 'talents',
            emptyTitle: l3(language, 'Vivier vide.', 'No talents registered.', 'قاعدة المواهب فارغة.'),
            emptyCtaLabel: l3(language, 'Ajouter un profil', 'Add talent', 'إضافة منشط'),
          },
          {
            id: 'pm-rh-dossier',
            title: l3(language, 'Dossiers & CNI / CCP', 'Dossiers & Compliance', 'الملفات الإدارية'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: talents.length,
            items: talentRows.slice(0, 3),
            targetScreen: 'pm_rh_dossier',
            targetPmSubScreen: 'dossier',
            emptyTitle: l3(language, 'Aucun dossier.', 'No dossiers yet.', 'لا توجد ملفات.'),
            emptyCtaLabel: l3(language, 'Voir dossiers', 'Open dossiers', 'فتح الملفات'),
          },
          {
            id: 'pm-rh-portal',
            title: l3(language, 'Inscriptions & Portail Candidats', 'Online Candidate Signups', 'بوابة تسجيل المواهب'),
            icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: talents.length,
            items: talentRows.slice(0, 3),
            targetScreen: 'website',
            onNavigate: () => openWebsiteInboxAction('talents'),
            emptyTitle: l3(language, 'Aucune candidature en ligne.', 'No online applications.', 'لا توجد ترشحات.'),
            emptyCtaLabel: l3(language, 'Ouvrir Site Web', 'Open Website Inbox', 'فتح الموقع'),
          },
        ],
        quickActions: [
          {
            id: 'rh-talents',
            label: l3(language, 'Annuaire des talents', 'Talent roster', 'قائمة المواهب'),
            icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_rh_talents',
            onClick: () => goPm('pm_rh_talents', 'talents'),
          },
          {
            id: 'rh-walkin',
            label: l3(language, 'Nouvel entretien', 'Walk-in screening', 'تسجيل مرشح'),
            icon: <DoorOpen size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_rh_walkin',
            onClick: () => goPm('pm_rh_walkin', 'walkin'),
          },
        ],
      };
    }

    if (role === 'compta') {
      return {
        dashboardTarget: null,
        anchor: {
          eyebrow: l3(language, 'AGENCE · PAIE & CCP', 'AGENCY · PAYROLL & CCP', 'الوكالة · الأجور والبريد'),
          headline:
            payrollBatches.filter((b) => b.status === 'pending_direction_approval').length > 0
              ? l3(
                  language,
                  `${payrollBatches.filter((b) => b.status === 'pending_direction_approval').length} LOTS EN ATTENTE`,
                  `${payrollBatches.filter((b) => b.status === 'pending_direction_approval').length} PENDING BATCHES`,
                  `${payrollBatches.filter((b) => b.status === 'pending_direction_approval').length} دفعات معلقة`
                )
              : payrollBatches.length > 0
              ? l3(
                  language,
                  `${payrollBatches.length} LOTS TRAITÉS`,
                  `${payrollBatches.length} PAYROLL BATCHES`,
                  `${payrollBatches.length} حزم أجور`
                )
              : l3(language, 'PAIE À JOUR', 'PAYROLL CLEAR', 'الأجور منتظمة'),
          summary: l3(
            language,
            `${payrollBatches.length} lot(s) de paie, ${ccpSlips.length} bordereau(x) CCP et ${equipment.length} équipement(s) inventoriés.`,
            `${payrollBatches.length} payroll batch(es), ${ccpSlips.length} CCP postal slip(s), and ${equipment.length} kit item(s).`,
            `${payrollBatches.length} حزم أجور، ${ccpSlips.length} حوالات CCP و${equipment.length} معدات مسجلة.`
          ),
          stats: [
            { value: payrollBatches.length, label: l3(language, 'Lots paie', 'Batches', 'الحزم') },
            { value: ccpSlips.length, label: l3(language, 'Fiches CCP', 'CCP slips', 'حوالات CCP') },
            { value: equipment.length, label: l3(language, 'Matériel', 'Equipment', 'العتاد') },
          ],
          targetScreen: 'pm_compta_payroll',
          targetPmSubScreen: 'payroll',
        },
        priorityCard: {
          id: 'pm-compta-stock',
          title: l3(language, 'Stock Matériel', 'Equipment Inventory', 'مخزون العتاد'),
          icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: equipment.length,
          items: equipment.slice(0, 3).map((eq) => ({
            id: eq.id,
            primary: eq.title,
            secondary: [eq.assetCode, eq.category].filter(Boolean).join(' · '),
            trailing:
              eq.currentStatus === 'in_stock'
                ? l3(language, 'En stock', 'In stock', 'متوفر')
                : eq.currentStatus === 'deployed_on_mission'
                ? l3(language, 'En mission', 'Deployed', 'في مهمة')
                : l3(language, 'Maintenance', 'Maintenance', 'صيانة'),
            statusTone: eq.currentStatus === 'in_stock' ? 'positive' : 'warning',
          })),
          targetScreen: 'pm_compta_stock',
          targetPmSubScreen: 'stock',
          emptyTitle: l3(language, 'Aucun équipement suivi.', 'No equipment tracked.', 'لا يوجد عتاد مسجل.'),
          emptyCtaLabel: l3(language, 'Voir stock', 'View equipment', 'عرض المخزون'),
        },
        primaryCards: [
          {
            id: 'pm-compta-payroll',
            title: l3(language, 'Paie Missions', 'Mission Payroll', 'رواتب المهمات'),
            icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: payrollBatches.length,
            items: payrollRows,
            targetScreen: 'pm_compta_payroll',
            targetPmSubScreen: 'payroll',
            emptyTitle: l3(language, 'Aucun lot de paie.', 'No payroll batches.', 'لا توجد حزم أجور.'),
            emptyCtaLabel: l3(language, 'Ouvrir paie', 'Open payroll', 'فتح الأجور'),
          },
          {
            id: 'pm-compta-ccp',
            title: l3(language, 'Bordereaux CCP / Algérie Poste', 'CCP Postal Slips', 'حوالات البريد CCP'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: ccpSlips.length,
            items: ccpSlips.slice(0, 4).map((c) => ({
              id: c.id,
              primary: c.beneficiaryName,
              secondary: `CCP ${c.ccpNumber}-${c.ccpKey}`,
              trailing: formatMoney(c.amountDzd, currency),
              statusTone: 'positive',
            })),
            targetScreen: 'pm_compta_ccp',
            targetPmSubScreen: 'ccp',
            emptyTitle: l3(language, 'Aucun bordereau CCP.', 'No CCP slips generated.', 'لا توجد حوالات.'),
            emptyCtaLabel: l3(language, 'Générer CCP', 'Open CCP', 'فتح الحوالات'),
          },
          {
            id: 'pm-compta-expenses',
            title: l3(language, 'Audit Notes de Frais', 'Audited Expenses', 'تدقيق المصاريف'),
            icon: <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: expenses.length,
            items: expenseRows,
            targetScreen: 'pm_compta_expenses',
            targetPmSubScreen: 'expenses',
            emptyTitle: l3(language, 'Aucune dépense.', 'No expenses.', 'لا توجد مصاريف.'),
            emptyCtaLabel: l3(language, 'Auditer frais', 'Audit expenses', 'تدقيق المصاريف'),
          },
        ],
        quickActions: [
          {
            id: 'compta-payroll',
            label: l3(language, 'Traiter la paie', 'Run payroll', 'معالجة الرواتب'),
            icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_compta_payroll',
            onClick: () => goPm('pm_compta_payroll', 'payroll'),
          },
          {
            id: 'compta-ccp',
            label: l3(language, 'Bordereaux CCP', 'Generate CCP', 'إعداد الحوالات'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_compta_ccp',
            onClick: () => goPm('pm_compta_ccp', 'ccp'),
          },
        ],
      };
    }

    if (role === 'account_director') {
      return {
        dashboardTarget: 'pm_dir_dashboard',
        anchor: {
          eyebrow: l3(language, 'AGENCE · DIRECTEUR DE CLIENTÈLE', 'AGENCY · ACCOUNT DIRECTOR', 'الوكالة · مدير العملاء'),
          headline:
            projects.length > 0
              ? l3(
                  language,
                  `${projects.length} PROJET${projects.length > 1 ? 'S' : ''} ACTIF${projects.length > 1 ? 'S' : ''}`,
                  `${projects.length} ACTIVE PROJECT${projects.length > 1 ? 'S' : ''}`,
                  `${projects.length} مشاريع نشطة`
                )
              : l3(language, 'PORTEFEUILLE PRÊT', 'PORTFOLIO READY', 'المشاريع جاهزة'),
          summary: l3(
            language,
            `${projects.length} projet(s) suivi(s) en portefeuille et rentabilité client consolidée.`,
            `${projects.length} tracked project(s) across client portfolio and consolidated margin reports.`,
            `${projects.length} مشاريع متابعة في المحفظة وتقارير الهوامش.`
          ),
          stats: [
            { value: projects.length, label: l3(language, 'Projets', 'Projects', 'المشاريع') },
            { value: bats.length, label: l3(language, 'Livrables', 'Deliverables', 'المخرجات') },
            { value: missions.length, label: l3(language, 'Missions', 'Missions', 'المهمات') },
          ],
          targetScreen: 'pm_dir_dashboard',
          targetPmSubScreen: 'dashboard',
        },
        priorityCard: {
          id: 'pm-ad-projects',
          title: l3(language, 'Portefeuille Grands Comptes', 'Account Portfolio', 'محفظة العملاء'),
          icon: <Kanban size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: projects.length,
          items: projectRows,
          targetScreen: 'pm_dir_projects',
          targetPmSubScreen: 'projects',
          emptyTitle: l3(language, 'Aucun projet créé.', 'No projects created.', 'لا توجد مشاريع بعد.'),
          ...(!isReadOnlyAuditor && canAccessNewProject
            ? {
                emptyCtaLabel: l3(language, 'Nouveau projet', 'New project', 'مشروع جديد'),
                onEmptyAction: () => goPm('pm_dir_new_project', 'new_project'),
              }
            : {}),
        },
        primaryCards: [
          {
            id: 'pm-ad-reports',
            title: l3(language, 'Rapports & Marges Clients', 'Reports & Client Margins', 'التقارير والهوامش'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: projects.length,
            items: projectRows.slice(0, 3),
            targetScreen: 'pm_dir_projects',
            targetPmSubScreen: 'reports',
            emptyTitle: l3(language, 'Aucun rapport disponible.', 'No reports available.', 'لا توجد تقارير.'),
            emptyCtaLabel: l3(language, 'Ouvrir rapports', 'Open reports', 'فتح التقارير'),
          },
          {
            id: 'pm-ad-clients',
            title: l3(language, 'Comptes Clients', 'Client Accounts', 'حسابات العملاء'),
            icon: <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: projects.length,
            items: projectRows.slice(0, 3),
            targetScreen: 'clients',
            targetPmSubScreen: 'projects',
            emptyTitle: l3(language, 'Aucun client enregistré.', 'No clients yet.', 'لا يوجد عملاء.'),
            emptyCtaLabel: l3(language, 'Voir clients', 'Open clients', 'عرض العملاء'),
          },
          ...(!isReadOnlyAuditor && canAccessNewProject
            ? [
                {
                  id: 'pm-ad-new',
                  title: l3(language, 'Nouveau Brief Client', 'New Client Brief', 'مشروع جديد'),
                  icon: <Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />,
                  count: bats.length,
                  items: batRows.slice(0, 3),
                  targetScreen: 'pm_dir_new_project' as const,
                  targetPmSubScreen: 'new_project',
                  emptyTitle: l3(language, 'Prêt pour un nouveau brief.', 'Ready for a new brief.', 'جاهز لمشروع جديد.'),
                  emptyCtaLabel: l3(language, 'Lancer projet', 'Launch project', 'إطلاق مشروع'),
                },
              ]
            : []),
        ],
        quickActions: [
          ...(!isReadOnlyAuditor && canAccessNewProject
            ? [
                {
                  id: 'ad-new-project',
                  label: l3(language, 'Nouveau projet', 'New project', 'مشروع جديد'),
                  icon: <Kanban size={20} strokeWidth={1.8} aria-hidden="true" />,
                  targetScreen: 'pm_dir_new_project' as const,
                  onClick: () => goPm('pm_dir_new_project', 'new_project'),
                },
              ]
            : []),
          {
            id: 'ad-reports',
            label: l3(language, 'Rapports & Marges', 'Reports & Margins', 'التقارير والهوامش'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_dir_projects',
            onClick: () => goPm('pm_dir_projects', 'reports'),
          },
        ],
      };
    }

    if (role === 'cfo_auditor') {
      return {
        dashboardTarget: 'pm_dir_dashboard',
        anchor: {
          eyebrow: l3(language, 'AGENCE · DAF & AUDITEUR', 'AGENCY · CFO & AUDITOR', 'الوكالة · المدير المالي'),
          headline:
            pendingApprovals > 0
              ? l3(
                  language,
                  `${pendingApprovals} À CONTRÔLER`,
                  `${pendingApprovals} TO AUDIT`,
                  `${pendingApprovals} للمراجعة`
                )
              : l3(language, 'AUDIT À JOUR', 'AUDIT CLEAR', 'التدقيق منتظم'),
          summary: l3(
            language,
            `${pendingApprovals} dossier(s) en attente d’arbitrage, ${payrollBatches.length} lot(s) de paie et ${expenses.length} justificatif(s) de frais.`,
            `${pendingApprovals} item(s) awaiting audit, ${payrollBatches.length} payroll batch(es), and ${expenses.length} expense claim(s).`,
            `${pendingApprovals} ملفات للمراجعة، ${payrollBatches.length} حزم أجور و${expenses.length} مصاريف.`
          ),
          stats: [
            { value: pendingApprovals, label: l3(language, 'Arbitrages', 'Pending', 'معلقات') },
            { value: payrollBatches.length, label: l3(language, 'Paies', 'Payroll', 'الأجور') },
            { value: expenses.length, label: l3(language, 'Frais', 'Expenses', 'المصاريف') },
          ],
          targetScreen: 'pm_dir_dashboard',
          targetPmSubScreen: 'dashboard',
        },
        priorityCard: {
          id: 'pm-cfo-approvals',
          title: l3(language, 'Contrôle & Approbations', 'Audit Approvals', 'اعتمادات التدقيق'),
          icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: pendingApprovals,
          items: expenseRows.slice(0, 3),
          targetScreen: 'pm_dir_approvals',
          targetPmSubScreen: 'approvals',
          emptyTitle: l3(language, 'Tout est contrôlé.', 'No pending items.', 'لا توجد معلقات.'),
          emptyCtaLabel: l3(language, 'Voir arbitrages', 'View approvals', 'عرض المعلقات'),
        },
        primaryCards: [
          {
            id: 'pm-cfo-reports',
            title: l3(language, 'Rapports P&L & Marges', 'Executive P&L Reports', 'التقارير المالية'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: projects.length,
            items: projectRows.slice(0, 3),
            targetScreen: 'pm_dir_reports',
            targetPmSubScreen: 'reports',
            emptyTitle: l3(language, 'Aucun rapport disponible.', 'No reports available.', 'لا توجد تقارير.'),
            emptyCtaLabel: l3(language, 'Ouvrir rapports', 'Open reports', 'فتح التقارير'),
          },
          {
            id: 'pm-cfo-expenses',
            title: l3(language, 'Audit Notes de Frais', 'Audited Expenses', 'تدقيق المصاريف'),
            icon: <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: expenses.length,
            items: expenseRows,
            targetScreen: 'pm_compta_expenses',
            targetPmSubScreen: 'expenses',
            emptyTitle: l3(language, 'Aucune dépense.', 'No expenses.', 'لا توجد مصاريف.'),
            emptyCtaLabel: l3(language, 'Voir frais', 'Inspect expenses', 'عرض المصاريف'),
          },
          {
            id: 'pm-cfo-receivables',
            title: l3(language, 'Créances & Encaissements', 'Receivables & Cash', 'المستحقات والتحصيل'),
            icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
            count: payrollBatches.length,
            items: payrollRows,
            targetScreen: 'pm_compta_receivables',
            targetPmSubScreen: 'receivables',
            emptyTitle: l3(language, 'Aucun encaissement suivi.', 'No receivables.', 'لا توجد مستحقات.'),
            emptyCtaLabel: l3(language, 'Voir créances', 'View receivables', 'عرض المستحقات'),
          },
        ],
        quickActions: [
          {
            id: 'cfo-approvals',
            label: l3(language, 'File des validations', 'Approvals queue', 'قائمة الموافقات'),
            icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_dir_approvals',
            onClick: () => goPm('pm_dir_approvals', 'approvals'),
          },
          {
            id: 'cfo-reports',
            label: l3(language, 'Rapports P&L', 'P&L reports', 'التقارير المالية'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'pm_dir_reports',
            onClick: () => goPm('pm_dir_reports', 'reports'),
          },
        ],
      };
    }

    // Default: direction (strictly scoped to Direction routes: home, pm_dir_dashboard, pm_dir_projects [projects/approvals/reports], pm_dir_new_project, clients, history)
    return {
      dashboardTarget: 'pm_dir_dashboard',
      anchor: {
        eyebrow: l3(language, 'AGENCE · DIRECTION', 'AGENCY · EXECUTIVE', 'الوكالة · الإدارة'),
        headline:
          pendingApprovals > 0
            ? l3(
                language,
                `${pendingApprovals} À VALIDER`,
                `${pendingApprovals} TO APPROVE`,
                `${pendingApprovals} للاعتماد`
              )
            : projects.length > 0
            ? l3(
                language,
                `${projects.length} PROJET${projects.length > 1 ? 'S' : ''} ACTIF${projects.length > 1 ? 'S' : ''}`,
                `${projects.length} ACTIVE PROJECT${projects.length > 1 ? 'S' : ''}`,
                `${projects.length} مشاريع نشطة`
              )
            : l3(language, 'AGENCE PRÊTE', 'AGENCY READY', 'الوكالة جاهزة'),
        summary:
          pendingApprovals > 0
            ? l3(
                language,
                `${pendingApprovals} validation(s) financière(s) en attente sur ${projects.length} projet(s) et ${missions.length} mission(s).`,
                `${pendingApprovals} pending financial sign-off(s) across ${projects.length} project(s) and ${missions.length} mission(s).`,
                `${pendingApprovals} موافقات مالية منتظرة عبر ${projects.length} مشاريع و${missions.length} مهمات.`
              )
            : l3(
                language,
                `Toutes les notes de frais et paies sont validées. ${projects.length} projet(s) et ${missions.length} mission(s) en cours.`,
                `All expenses and payroll batches are approved. ${projects.length} project(s) and ${missions.length} mission(s) active.`,
                `جميع المصاريف والأجور معتمدة. ${projects.length} مشاريع و${missions.length} مهمات نشطة.`
              ),
        stats: [
          { value: pendingApprovals, label: l3(language, 'Validations', 'Approvals', 'الموافقات') },
          { value: projects.length, label: l3(language, 'Projets', 'Projects', 'المشاريع') },
          { value: missions.length, label: l3(language, 'Missions', 'Missions', 'المهمات') },
        ],
        targetScreen: 'pm_dir_dashboard',
        targetPmSubScreen: 'dashboard',
      },
      priorityCard: {
        id: 'pm-dir-approvals',
        title: l3(language, 'Circuit Approbations', 'Direction Approvals', 'اعتماد المدفوعات'),
        icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: pendingApprovals,
        items: expenseRows.slice(0, 3),
        targetScreen: 'pm_dir_projects',
        targetPmSubScreen: 'approvals',
        emptyTitle: l3(language, 'Tout est validé.', 'No pending approvals.', 'لا توجد موافقات معلقة.'),
        emptyCtaLabel: l3(language, 'Voir validations', 'View approvals', 'عرض الموافقات'),
      },
      primaryCards: [
        {
          id: 'pm-dir-projects',
          title: l3(language, 'Portefeuille Projets', 'Projects Portfolio', 'محفظة المشاريع'),
          icon: <Kanban size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: projects.length,
          items: projectRows,
          targetScreen: 'pm_dir_projects',
          targetPmSubScreen: 'projects',
          emptyTitle: l3(language, 'Aucun projet créé.', 'No projects created.', 'لا توجد مشاريع بعد.'),
          ...(!isReadOnlyAuditor && canAccessNewProject
            ? {
                emptyCtaLabel: l3(language, 'Nouveau projet', 'New project', 'مشروع جديد'),
                onEmptyAction: () => goPm('pm_dir_new_project', 'new_project'),
              }
            : {}),
        },
        {
          id: 'pm-dir-reports',
          title: l3(language, 'Rapports P&L & Marges', 'Executive P&L Reports', 'التقارير المالية'),
          icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: payrollBatches.length,
          items: payrollRows,
          targetScreen: 'pm_dir_projects',
          targetPmSubScreen: 'reports',
          emptyTitle: l3(language, 'Aucun rapport disponible.', 'No reports available.', 'لا توجد تقارير.'),
          emptyCtaLabel: l3(language, 'Ouvrir rapports', 'Open reports', 'فتح التقارير'),
        },
        {
          id: 'pm-dir-clients',
          title: l3(language, 'Comptes Clients', 'Client Accounts', 'حسابات العملاء'),
          icon: <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          count: projects.length,
          items: projectRows.slice(0, 3),
          targetScreen: 'clients',
          targetPmSubScreen: 'projects',
          emptyTitle: l3(language, 'Aucun compte client.', 'No client accounts.', 'لا يوجد عملاء.'),
          emptyCtaLabel: l3(language, 'Voir clients', 'Open clients', 'عرض العملاء'),
        },
      ],
      quickActions: [
        ...(!isReadOnlyAuditor && canAccessNewProject
          ? [
              {
                id: 'dir-new-project',
                label: l3(language, 'Nouveau projet', 'New project', 'مشروع جديد'),
                icon: <Kanban size={20} strokeWidth={1.8} aria-hidden="true" />,
                targetScreen: 'pm_dir_new_project' as const,
                onClick: () => goPm('pm_dir_new_project', 'new_project'),
              },
            ]
          : []),
        {
          id: 'dir-approvals',
          label: l3(language, 'File des validations', 'Approvals queue', 'قائمة الموافقات'),
          icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
          targetScreen: 'pm_dir_projects',
          onClick: () => goPm('pm_dir_projects', 'approvals'),
        },
        ...(canAccessStaff
          ? [
              {
                id: 'dir-agency-team',
                label: l3(language, 'Équipe Agence', 'Agency Team', 'فريق الوكالة'),
                icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
                targetScreen: 'staff' as const,
                onClick: () => setScreenAction('staff'),
              },
            ]
          : []),
      ],
    };
  }, [
    role,
    isReadOnlyAuditor,
    canAccessNewProject,
    canAccessStaff,
    language,
    currency,
    projects,
    printOrders,
    bats,
    talents,
    missions,
    attendances,
    expenses,
    payrollBatches,
    ccpSlips,
    equipment,
    pendingApprovals,
    projectRows,
    batRows,
    printRows,
    missionRows,
    talentRows,
    payrollRows,
    expenseRows,
  ]);

  const historique = useMemo(
    () =>
      buildProjectMilestoneHistorique({
        language,
        currency,
        branchName,
        role,
        projects,
        printOrders,
        bats,
        missions,
        attendances,
        expenses,
        payrollBatches,
        ccpSlips,
        equipment,
        talents,
      }),
    [language, currency, branchName, role, projects, printOrders, bats, missions, attendances, expenses, payrollBatches, ccpSlips, equipment, talents]
  );

  const priorityCardNode = (
    <HomePreviewCard config={{ ...roleConfig.priorityCard, tone: 'brown' }} />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={roleConfig.quickActions}
      dashboardTarget={canAccessDashboard ? roleConfig.dashboardTarget : null}
      onNavigateDashboard={
        canAccessDashboard && roleConfig.dashboardTarget
          ? () => {
              setScreenAction('pm_dir_dashboard');
              setActivePmSubScreenAction('dashboard');
            }
          : undefined
      }
      testId={`home-project-${role}`}
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.project_milestone}
        heroChildren={
          <HomeAnchorCard
            eyebrow={roleConfig.anchor.eyebrow}
            headline={roleConfig.anchor.headline}
            summary={roleConfig.anchor.summary}
            stats={roleConfig.anchor.stats}
            targetScreen={roleConfig.anchor.targetScreen}
            targetPmSubScreen={roleConfig.anchor.targetPmSubScreen}
          />
        }
        priorityTitle={l3(language, 'Priorités Immédiates', 'Role Priority Queue', 'الأولويات العاجلة')}
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Opérationnels', 'Agency Spaces', 'أقسام الوكالة')}
        displacedPriorityCard={priorityCardNode}
      >
        {roleConfig.primaryCards.map((card, idx) => (
          <HomePreviewCard
            key={card.id}
            config={{
              ...card,
              tone: card.tone || (idx === 0 ? 'terracotta' : idx % 2 === 1 ? 'lavender' : 'brown'),
            }}
          />
        ))}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 6. VENUE & RENTALS (rental_booking) — 4-Row Bento Home
// ============================================================================
export const VenueHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const canAccessRegistrations = useCanAccessScreen('registrations');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName, units, bookings, renters, deposits } = useAtriumSelector(
    (s) => ({
      role: s.activeRentalRole || 'owner',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Espaces',
      units: selectCurrentRentableUnitsFromState(s),
      bookings: selectCurrentRentalBookingsFromState(s),
      renters: selectCurrentRentalRentersFromState(s),
      deposits: selectCurrentSecurityDepositsFromState(s),
    }),
    shallowEqualObjects
  );

  const heldDepositsTotal = useMemo(
    () => deposits.filter((d) => d.status === 'Held').reduce((sum, d) => sum + d.amount, 0),
    [deposits]
  );

  const bookingRows: HomePreviewRow[] = useMemo(
    () =>
      bookings.slice(0, 4).map((b) => ({
        id: b.id,
        primary: `${b.unitName} · ${b.renterName}`,
        secondary: [b.purpose, b.startDateTime?.slice(0, 10)].filter(Boolean).join(' · '),
        trailing: formatMoney(b.totalAmount, currency),
        statusTone: b.status === 'CheckedIn' || b.status === 'Confirmed' ? 'positive' : b.status === 'Cancelled' ? 'danger' : 'warning',
      })),
    [bookings, currency]
  );

  const unitRows: HomePreviewRow[] = useMemo(
    () =>
      units.slice(0, 4).map((u) => ({
        id: u.id,
        primary: `${u.code} · ${u.name}`,
        secondary: `${u.type} · ${u.capacity} pers.`,
        trailing: `${formatMoney(u.hourlyRate, currency)}/h`,
        statusTone: u.status === 'Available' ? 'positive' : u.status === 'Maintenance' ? 'danger' : 'warning',
      })),
    [units, currency]
  );

  const renterRows: HomePreviewRow[] = useMemo(
    () =>
      renters.slice(0, 3).map((r) => ({
        id: r.id,
        primary: r.fullName,
        secondary: [r.companyName, r.phone].filter(Boolean).join(' · '),
        trailing: `${r.totalBookings} rés.`,
        statusTone: 'neutral',
      })),
    [renters]
  );

  const depositRows: HomePreviewRow[] = useMemo(
    () =>
      deposits.slice(0, 3).map((d) => ({
        id: d.id,
        primary: d.renterName,
        secondary: [d.unitName, d.paymentMethod].join(' · '),
        trailing: formatMoney(d.amount, currency),
        statusTone: d.status === 'Held' ? 'warning' : d.status === 'Released' ? 'positive' : 'danger',
      })),
    [deposits, currency]
  );

  const historique = useMemo(
    () =>
      buildVenueHistorique({
        language,
        currency,
        branchName,
        bookings,
        deposits,
        units,
        renters,
      }),
    [language, currency, branchName, bookings, deposits, units, renters]
  );

  const quickActions: HomeQuickAction[] = [
    ...(!isReadOnlyAuditor && canAccessRegistrations
      ? [
          {
            id: 'venue-booking',
            label: l3(language, 'Nouvelle réservation', 'New booking', 'حجز جديد'),
            icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'registrations' as const,
            onClick: () => setScreenAction('registrations'),
          },
        ]
      : []),
    ...(canAccessScheduler
      ? [
          {
            id: 'venue-timeline',
            label: l3(language, 'Planning des salles', 'Venue timeline', 'مخطط القاعات'),
            icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
  ];

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'venue-timeline',
        tone: 'brown',
        title: l3(language, 'Planning Chronologique', 'Booking Timeline', 'الجدول الزمني'),
        icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: bookings.length,
        countLabel: `${bookings.filter((b) => b.status === 'Confirmed' || b.status === 'CheckedIn').length} ${l3(language, 'confirmées', 'confirmed', 'مؤكدة')}`,
        items: bookingRows.slice(0, 3),
        targetScreen: 'scheduler',
        emptyTitle: l3(language, 'Aucune occupation prévue.', 'No scheduled slots.', 'لا توجد حجوزات مبرمجة.'),
        emptyCtaLabel: l3(language, 'Voir planning', 'Open timeline', 'عرض الجدول'),
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={canAccessDashboard ? 'dashboard' : 'scheduler'}
      testId="home-venue"
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.rental_booking}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'ESPACES & LOCATIONS', 'SPACES & RENTALS', 'القاعات والتأجير')}
            headline={(() => {
              const tentativeCount = bookings.filter((b) => b.status === 'Tentative').length;
              const availableUnits = units.filter((u) => u.status === 'Available').length;
              if (tentativeCount > 0) {
                return l3(
                  language,
                  `${tentativeCount} À CONFIRMER`,
                  `${tentativeCount} TENTATIVE`,
                  `${tentativeCount} قيد التأكيد`
                );
              }
              if (bookings.length > 0) {
                return l3(
                  language,
                  `${bookings.length} RÉSERVATIONS`,
                  `${bookings.length} BOOKINGS`,
                  `${bookings.length} حجوزات`
                );
              }
              if (units.length > 0) {
                return l3(
                  language,
                  `${availableUnits}/${units.length} ESPACES LIBRES`,
                  `${availableUnits}/${units.length} SPACES FREE`,
                  `${availableUnits}/${units.length} قاعات متاحة`
                );
              }
              return l3(language, 'ESPACES PRÊTS', 'SPACES READY', 'القاعات جاهزة');
            })()}
            summary={
              ['owner', 'branch_manager', 'caisse_compta', 'booking_manager', 'fleet_auditor'].includes(role)
                ? l3(
                    language,
                    `${units.filter((u) => u.status === 'Available').length}/${units.length} espace(s) libre(s), ${bookings.length} réservation(s) · ${formatMoney(heldDepositsTotal, currency)} de cautions.`,
                    `${units.filter((u) => u.status === 'Available').length}/${units.length} free space(s), ${bookings.length} booking(s) · ${formatMoney(heldDepositsTotal, currency)} in deposits.`,
                    `${units.filter((u) => u.status === 'Available').length}/${units.length} قاعات متاحة، ${bookings.length} حجوزات · ${formatMoney(heldDepositsTotal, currency)} ضمانات.`
                  )
                : l3(
                    language,
                    `${units.filter((u) => u.status === 'Available').length}/${units.length} espace(s) libre(s) et ${bookings.length} réservation(s) au planning.`,
                    `${units.filter((u) => u.status === 'Available').length}/${units.length} free space(s) and ${bookings.length} scheduled booking(s).`,
                    `${units.filter((u) => u.status === 'Available').length}/${units.length} قاعات متاحة و${bookings.length} حجوزات مبرمجة.`
                  )
            }
            stats={[
              { value: bookings.length, label: l3(language, 'Réservations', 'Bookings', 'الحجوزات') },
              { value: units.filter((u) => u.status === 'Available').length, label: l3(language, 'Libres', 'Available', 'المتاحة') },
              { value: deposits.filter((d) => d.status === 'Held').length, label: l3(language, 'Cautions', 'Deposits', 'الضمانات') },
            ]}
            targetScreen={canAccessDashboard ? 'dashboard' : 'scheduler'}
          />
        }
        priorityTitle={l3(language, 'Planning Chronologique', 'Booking Timeline', 'الجدول الزمني')}
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces & Locations', 'Venue Spaces', 'مساحات التأجير')}
        displacedPriorityCard={priorityCardNode}
      >
        {canAccessRegistrations && (
          <HomePreviewCard
            config={{
              id: 'venue-bookings',
              tone: 'terracotta',
              title: l3(language, 'Réservations', 'Bookings', 'الحجوزات'),
              icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: bookings.length,
              countLabel: `${bookings.length} ${l3(language, 'dossiers', 'bookings', 'حجز')}`,
              items: bookingRows,
              targetScreen: 'registrations',
              emptyTitle: l3(language, 'Aucune réservation.', 'No bookings yet.', 'لا توجد حجوزات بعد.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Créer réservation', 'New booking', 'إنشاء حجز') : undefined,
            }}
          />
        )}

        {canAccessShop && (
          <HomePreviewCard
            config={{
              id: 'venue-units',
              tone: 'lavender',
              title: l3(language, 'Salles & Équipements', 'Rentable Units', 'القاعات والوحدات'),
              icon: <DoorOpen size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: units.length,
              countLabel: `${units.filter((u) => u.status === 'Available').length} ${l3(language, 'disponibles', 'available', 'متاحة')}`,
              items: unitRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Aucun espace configuré.', 'No rentable units yet.', 'لا توجد قاعات مضافة.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Ajouter espace', 'Add unit', 'إضافة وحدة') : undefined,
            }}
          />
        )}

        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'venue-renters',
              tone: 'brown',
              title: l3(language, 'Locataires & Organisateurs', 'Renters Directory', 'دليل المستأجرين'),
              icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: renters.length,
              countLabel: `${renters.length} ${l3(language, 'comptes', 'renters', 'مستأجر')}`,
              items: renterRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun locataire.', 'No renters listed.', 'لا يوجد مستأجرون.'),
              emptyCtaLabel: l3(language, 'Voir répertoire', 'Open directory', 'فتح الدليل'),
            }}
          />
        )}

        {canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'venue-finance',
              tone: 'lavender',
              title: l3(language, 'Cautions & Finance', 'Deposits & Cash', 'الضمانات والمالية'),
              icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: deposits.length,
              countLabel: formatMoney(heldDepositsTotal, currency),
              items: depositRows,
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucune caution active.', 'No deposits recorded.', 'لا توجد ضمانات.'),
              emptyCtaLabel: l3(language, 'Gérer cautions', 'Open finance', 'فتح المالية'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 7. FREELANCE & SOLO STUDIO (freelance_solo) — 4-Row Bento Home
// ============================================================================
export const FreelanceHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const canAccessAnalytics = useCanAccessScreen('analytics');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessRegistrations = useCanAccessScreen('registrations');
  const canAccessMembers = useCanAccessScreen('members');
  const {
    role,
    currency,
    branchName,
    clients,
    projects,
    timeLogs,
    invoices,
    proposals,
  } = useAtriumSelector(
    (s) => ({
      role: s.activeFreelanceRole || 'owner',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'EUR',
      branchName: selectCurrentBranchFromState(s)?.name || 'Studio Solo',
      clients: selectCurrentFreelanceClientsFromState(s),
      projects: selectCurrentFreelanceProjectsFromState(s),
      timeLogs: selectCurrentTimeLogsFromState(s),
      invoices: selectCurrentFreelanceInvoicesFromState(s),
      proposals: selectCurrentFreelanceProposalsFromState(s),
    }),
    shallowEqualObjects
  );
  const timerPreview = useTimerSelector(
    (timer) => ({
      isRunning: Boolean(timer?.isRunning),
      projectTitle: timer?.projectTitle || '',
      elapsedMinutes: Math.floor((timer?.elapsedSeconds || 0) / 60),
    }),
    shallowEqualObjects
  );

  const unpaidTotal = useMemo(
    () =>
      invoices
        .filter((i) => i.status === 'Sent' || i.status === 'Overdue')
        .reduce((sum, i) => sum + i.totalAmount, 0),
    [invoices]
  );

  const projectRows: HomePreviewRow[] = useMemo(
    () =>
      projects.slice(0, 4).map((p) => ({
        id: p.id,
        primary: p.title,
        secondary: [p.clientName, p.deadline].filter(Boolean).join(' · '),
        trailing: formatMoney(p.budget, p.currency || currency),
        statusTone: p.stage === 'Approved' || p.stage === 'Billed' ? 'positive' : 'warning',
      })),
    [projects, currency]
  );

  const invoiceRows: HomePreviewRow[] = useMemo(
    () =>
      invoices.slice(0, 4).map((inv) => ({
        id: inv.id,
        primary: `${inv.invoiceNumber} · ${inv.clientName}`,
        secondary: inv.dueDate,
        trailing: formatMoney(inv.totalAmount, inv.currency || currency),
        statusTone: inv.status === 'Paid' ? 'positive' : inv.status === 'Overdue' ? 'danger' : 'warning',
      })),
    [invoices, currency]
  );

  const clientRows: HomePreviewRow[] = useMemo(
    () =>
      clients.slice(0, 3).map((c) => ({
        id: c.id,
        primary: c.name,
        secondary: [c.company, c.status].filter(Boolean).join(' · '),
        trailing: formatMoney(c.lifetimeBilled, c.currency || currency),
        statusTone: c.status === 'ActiveRetainer' ? 'positive' : 'neutral',
      })),
    [clients, currency]
  );

  const proposalRows: HomePreviewRow[] = useMemo(
    () =>
      proposals.slice(0, 3).map((pr) => ({
        id: pr.id,
        primary: pr.title,
        secondary: [pr.clientName, pr.validUntil].filter(Boolean).join(' · '),
        trailing: formatMoney(pr.proposedBudget, pr.currency || currency),
        statusTone: pr.status === 'Accepted' ? 'positive' : pr.status === 'Declined' ? 'danger' : 'warning',
      })),
    [proposals, currency]
  );

  const historique = useMemo(
    () =>
      buildFreelanceHistorique({
        language,
        currency,
        branchName,
        timeLogs,
        invoices,
        proposals,
        projects,
        clients,
        activeTimer: timerPreview,
      }),
    [language, currency, branchName, timeLogs, invoices, proposals, projects, clients, timerPreview]
  );

  const quickActions: HomeQuickAction[] = [
    ...(canAccessAnalytics
      ? [
          {
            id: 'solo-timer',
            label: l3(language, 'Chronomètre & Temps', 'Time Tracker', 'مؤقت العمل'),
            icon: <Timer size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'analytics' as const,
            onClick: () => setScreenAction('analytics'),
          },
        ]
      : []),
    ...(canAccessShop
      ? [
          {
            id: 'solo-invoice',
            label: l3(language, 'Factures clients', 'Invoices', 'الفواتير'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'shop' as const,
            onClick: () => setScreenAction('shop'),
          },
        ]
      : []),
    ...(canAccessRegistrations
      ? [
          {
            id: 'solo-proposal',
            label: l3(language, 'Devis & Propositions', 'Proposals', 'عروض الأسعار'),
            icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'registrations' as const,
            onClick: () => setScreenAction('registrations'),
          },
        ]
      : []),
  ];

  const elapsedMinutes = timerPreview.elapsedMinutes;

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'solo-timelogs',
        tone: 'brown',
        title: l3(language, 'Chronomètre & Feuilles', 'Time Logs', 'سجل الساعات'),
        icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: timeLogs.length,
        countLabel: `${timeLogs.filter((t) => !t.isInvoiced).length} ${l3(language, 'à facturer', 'unbilled', 'غير مفوترة')}`,
        items: timeLogs.slice(0, 3).map((tl) => ({
          id: tl.id,
          primary: tl.taskDescription,
          secondary: `${tl.projectTitle} · ${tl.date}`,
          trailing: `${(tl.durationSeconds / 3600).toFixed(1)}h`,
          statusTone: tl.isInvoiced ? 'positive' : 'warning',
        })),
        targetScreen: canAccessAnalytics ? 'analytics' : 'scheduler',
        emptyTitle: l3(language, 'Aucune session chronométrée.', 'No time logs yet.', 'لا توجد ساعات مسجلة.'),
        emptyCtaLabel: !isReadOnlyAuditor && canAccessAnalytics ? l3(language, 'Lancer chrono', 'Start timer', 'بدء المؤقت') : undefined,
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={canAccessDashboard ? 'dashboard' : 'shop'}
      testId="home-freelance"
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.freelance_solo}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'STUDIO FREELANCE', 'FREELANCE STUDIO', 'العمل الحر')}
            headline={(() => {
              const overdueCount = invoices.filter((i) => i.status === 'Overdue').length;
              const unpaidCount = invoices.filter((i) => i.status !== 'Paid').length;
              if (timerPreview.isRunning) {
                return l3(
                  language,
                  `${elapsedMinutes} MIN EN COURS`,
                  `${elapsedMinutes} MIN LIVE`,
                  `${elapsedMinutes} دقيقة الآن`
                );
              }
              if (overdueCount > 0) {
                return l3(
                  language,
                  `${overdueCount} FACTURE${overdueCount > 1 ? 'S' : ''} EN RETARD`,
                  `${overdueCount} OVERDUE INVOICE${overdueCount > 1 ? 'S' : ''}`,
                  `${overdueCount} فواتير متأخرة`
                );
              }
              if (unpaidCount > 0) {
                return l3(
                  language,
                  `${unpaidCount} FACTURE${unpaidCount > 1 ? 'S' : ''} OUVERTE${unpaidCount > 1 ? 'S' : ''}`,
                  `${unpaidCount} OPEN INVOICE${unpaidCount > 1 ? 'S' : ''}`,
                  `${unpaidCount} فواتير مفتوحة`
                );
              }
              if (projects.length > 0) {
                return l3(
                  language,
                  `${projects.length} PROJET${projects.length > 1 ? 'S' : ''} ACTIF${projects.length > 1 ? 'S' : ''}`,
                  `${projects.length} ACTIVE PROJECT${projects.length > 1 ? 'S' : ''}`,
                  `${projects.length} مشاريع نشطة`
                );
              }
              return l3(language, 'STUDIO DISPONIBLE', 'STUDIO READY', 'المكتب جاهز');
            })()}
            summary={(() => {
              const canSeeFinance = role === 'owner' || role === 'external_accountant';
              const unbilledCount = timeLogs.filter((t) => !t.isInvoiced).length;
              if (timerPreview.isRunning) {
                return canSeeFinance
                  ? l3(
                      language,
                      `Chronomètre actif sur « ${timerPreview.projectTitle} ». ${formatMoney(unpaidTotal, currency)} à encaisser.`,
                      `Active timer running on "${timerPreview.projectTitle}". ${formatMoney(unpaidTotal, currency)} awaiting settlement.`,
                      `المؤقت يعمل على "${timerPreview.projectTitle}". ${formatMoney(unpaidTotal, currency)} قيد التحصيل.`
                    )
                  : l3(
                      language,
                      `Chronomètre actif sur « ${timerPreview.projectTitle} » · ${projects.length} projet(s) et ${unbilledCount} session(s) enregistrée(s).`,
                      `Active timer running on "${timerPreview.projectTitle}" · ${projects.length} project(s) and ${unbilledCount} logged session(s).`,
                      `المؤقت يعمل على "${timerPreview.projectTitle}" · ${projects.length} مشاريع و${unbilledCount} ساعات مسجلة.`
                    );
              }
              return canSeeFinance
                ? l3(
                    language,
                    `${formatMoney(unpaidTotal, currency)} à encaisser · ${projects.length} projet(s) et ${unbilledCount} session(s) non facturée(s).`,
                    `${formatMoney(unpaidTotal, currency)} awaiting settlement · ${projects.length} project(s) and ${unbilledCount} unbilled log(s).`,
                    `${formatMoney(unpaidTotal, currency)} قيد التحصيل · ${projects.length} مشاريع و${unbilledCount} ساعات غير مفوترة.`
                  )
                : l3(
                    language,
                    `${projects.length} projet(s) actif(s) et ${unbilledCount} session(s) de suivi de temps enregistrée(s).`,
                    `${projects.length} active project(s) and ${unbilledCount} logged time session(s).`,
                    `${projects.length} مشاريع نشطة و${unbilledCount} ساعات عمل مسجلة.`
                  );
            })()}
            stats={[
              ...(role === 'owner' || role === 'external_accountant'
                ? [{ value: invoices.filter((i) => i.status !== 'Paid').length, label: l3(language, 'À encaisser', 'Unpaid', 'غير محصلة') }]
                : [{ value: proposals.filter((p) => p.status === 'Pending').length, label: l3(language, 'Devis', 'Quotes', 'العروض') }]),
              { value: projects.length, label: l3(language, 'Projets', 'Projects', 'المشاريع') },
              { value: timeLogs.filter((t) => !t.isInvoiced).length, label: l3(language, 'Non facturées', 'Unbilled', 'غير مفوترة') },
            ]}
            targetScreen={timerPreview.isRunning && canAccessAnalytics ? 'analytics' : canAccessDashboard ? 'dashboard' : 'shop'}
          />
        }
        priorityTitle={l3(language, 'Chronomètre & Feuilles de Temps', 'Recent Billable Hours', 'سجل الساعات')}
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Studio Solo', 'Studio Spaces', 'أقسام المكتب')}
        displacedPriorityCard={priorityCardNode}
      >
        {canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'solo-projects',
              tone: 'terracotta',
              title: l3(language, 'Projets & Livrables', 'Projects & Deliverables', 'المشاريع والتسليمات'),
              icon: <Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: projects.length,
              countLabel: `${projects.length} ${l3(language, 'projets', 'projects', 'مشروع')}`,
              items: projectRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucun projet actif.', 'No active projects.', 'لا توجد مشاريع.'),
              emptyCtaLabel: l3(language, 'Voir livrables', 'Open projects', 'فتح المشاريع'),
            }}
          />
        )}

        {canAccessShop && (
          <HomePreviewCard
            config={{
              id: 'solo-invoices',
              tone: 'lavender',
              title: l3(language, 'Factures Clients', 'Invoices & Payments', 'فواتير العملاء'),
              icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: invoices.length,
              countLabel: formatMoney(unpaidTotal, currency),
              items: invoiceRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Aucune facture émise.', 'No invoices issued.', 'لا توجد فواتير.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Créer facture', 'Open invoices', 'فتح الفواتير') : undefined,
            }}
          />
        )}

        {canAccessRegistrations && (
          <HomePreviewCard
            config={{
              id: 'solo-proposals',
              tone: 'brown',
              title: l3(language, 'Devis & Propositions', 'Proposals & Quotes', 'عروض الأسعار'),
              icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: proposals.length,
              countLabel: `${proposals.filter((p) => p.status === 'Pending').length} ${l3(language, 'en attente', 'pending', 'قيد الانتظار')}`,
              items: proposalRows,
              targetScreen: 'registrations',
              emptyTitle: l3(language, 'Aucun devis actif.', 'No proposals yet.', 'لا توجد عروض.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouveau devis', 'Create proposal', 'إنشاء عرض') : undefined,
            }}
          />
        )}

        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'solo-clients-fin',
              tone: 'lavender',
              title: l3(language, 'Clients & Dépenses', 'Clients & Finance', 'العملاء والمالية'),
              icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: clients.length,
              countLabel: `${clients.length} ${l3(language, 'clients', 'clients', 'عملاء')}`,
              items: clientRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun client enregistré.', 'No clients added.', 'لا يوجد عملاء.'),
              emptyCtaLabel: l3(language, 'Voir clients', 'Open clients', 'عرض العملاء'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 8. B2B TRADING & WHOLESALE (trading_commercial) — 4-Row Bento Home
// ============================================================================
export const TradingHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('trading_dashboard');
  const canAccessSales = useCanAccessScreen('trading_sales');
  const canAccessPurchases = useCanAccessScreen('trading_purchases');
  const canAccessInventory = useCanAccessScreen('trading_inventory');
  const canAccessDirectory = useCanAccessScreen('trading_directory');
  const canAccessFinance = useCanAccessScreen('trading_finance');
  const {
    role,
    currency,
    branchName,
    salesDocs,
    purchaseDocs,
    warehouses,
    clients,
    products,
  } = useAtriumSelector(
    (s) => ({
      role: s.activeTradingRole || 'gerant',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Négoce',
      salesDocs: selectCurrentCommercialDocsFromState(s),
      purchaseDocs: selectCurrentPurchaseDocsFromState(s),
      warehouses: selectCurrentWarehousesFromState(s),
      clients: selectCurrentB2bClientsFromState(s),
      products: selectCurrentProductsFromState(s),
    }),
    shallowEqualObjects
  );

  const receivablesTotal = useMemo(
    () => clients.reduce((sum, c) => sum + (c.outstandingBalance || 0), 0),
    [clients]
  );

  const salesRows: HomePreviewRow[] = useMemo(
    () =>
      salesDocs.slice(0, 4).map((d) => ({
        id: d.id,
        primary: `${d.docNumber} · ${d.clientName}`,
        secondary: [d.type.toUpperCase(), d.date].join(' · '),
        trailing: formatMoney(d.netToPay, d.currency || currency),
        statusTone: d.status === 'Paid' ? 'positive' : d.status === 'Canceled' ? 'danger' : 'warning',
      })),
    [salesDocs, currency]
  );

  const purchaseRows: HomePreviewRow[] = useMemo(
    () =>
      purchaseDocs.slice(0, 4).map((p) => ({
        id: p.id,
        primary: `${p.docNumber} · ${p.supplierName}`,
        secondary: [p.type.toUpperCase(), p.orderDate].join(' · '),
        trailing: formatMoney(p.totalTtc, p.currency || currency),
        statusTone: p.status === 'Paid' || p.status === 'Received' ? 'positive' : 'warning',
      })),
    [purchaseDocs, currency]
  );

  const warehouseRows: HomePreviewRow[] = useMemo(
    () =>
      warehouses.slice(0, 3).map((w) => ({
        id: w.id,
        primary: `${w.code} · ${w.name}`,
        secondary: [w.city, `${w.totalSkusCount} SKUs`].join(' · '),
        trailing: formatMoney(w.totalValuationDzd, currency),
        statusTone: 'positive',
      })),
    [warehouses, currency]
  );

  const partnerRows: HomePreviewRow[] = useMemo(
    () =>
      clients.slice(0, 3).map((c) => ({
        id: c.id,
        primary: c.companyName,
        secondary: [c.city, c.nif ? `NIF ${c.nif}` : ''].filter(Boolean).join(' · '),
        trailing: formatMoney(c.outstandingBalance, currency),
        statusTone: c.outstandingBalance > c.creditLimit ? 'danger' : 'neutral',
      })),
    [clients, currency]
  );

  const historique = useMemo(
    () =>
      buildTradingHistorique({
        language,
        currency,
        branchName,
        salesDocs,
        purchaseDocs,
        warehouses,
        clients,
        products,
      }),
    [language, currency, branchName, salesDocs, purchaseDocs, warehouses, clients, products]
  );

  const quickActions: HomeQuickAction[] = [
    ...(canAccessSales
      ? [
          {
            id: 'trd-sales',
            label: l3(language, 'Facturation & Devis B2B', 'Sales & Invoices', 'المبيعات والفواتير'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'trading_sales' as const,
            onClick: () => setScreenAction('trading_sales'),
          },
        ]
      : []),
    ...(canAccessPurchases
      ? [
          {
            id: 'trd-purchases',
            label: l3(language, 'Achats & Réceptions', 'Purchases & PO', 'المشتريات والاستلام'),
            icon: <Truck size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'trading_purchases' as const,
            onClick: () => setScreenAction('trading_purchases'),
          },
        ]
      : []),
    ...(canAccessInventory
      ? [
          {
            id: 'trd-inventory',
            label: l3(language, 'Dépôts & Bons de Stock', 'Warehouse Stock', 'المخازن والسندات'),
            icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'trading_inventory' as const,
            onClick: () => setScreenAction('trading_inventory'),
          },
        ]
      : []),
  ];

  const tradingPriorityTarget = canAccessInventory
    ? ('trading_inventory' as const)
    : canAccessSales
    ? ('trading_sales' as const)
    : ('trading_finance' as const);

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'trd-warehouses',
        tone: 'brown',
        title: l3(language, 'Dépôts & Stocks', 'Warehouses & Stock', 'المخازن والسلع'),
        icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: warehouses.length,
        countLabel: `${products.length} ${l3(language, 'articles', 'SKUs', 'صنف')}`,
        items: warehouseRows,
        targetScreen: tradingPriorityTarget,
        emptyTitle: l3(language, 'Aucun dépôt configuré.', 'No warehouses configured.', 'لا توجد مخازن.'),
        emptyCtaLabel: l3(language, 'Gérer dépôts', 'Open stock', 'فتح المخزون'),
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={canAccessDashboard ? 'trading_dashboard' : tradingPriorityTarget}
      onSetupStepAction={(stepId) => {
        if (stepId === 'trd_depots' && canAccessInventory) {
          setScreenAction('trading_inventory');
          return true;
        }
        return false;
      }}
      testId="home-trading"
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.trading_commercial}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'NÉGOCE & GROS B2B', 'B2B WHOLESALE', 'التجارة والجملة')}
            headline={(() => {
              const overLimitCount = clients.filter((c) => c.outstandingBalance > c.creditLimit).length;
              if (overLimitCount > 0) {
                return l3(
                  language,
                  `${overLimitCount} PLAFOND${overLimitCount > 1 ? 'S' : ''} DÉPASSÉ${overLimitCount > 1 ? 'S' : ''}`,
                  `${overLimitCount} OVER LIMIT`,
                  `${overLimitCount} تجاوز سقف`
                );
              }
              if (salesDocs.length > 0) {
                return l3(
                  language,
                  `${salesDocs.length} VENTES B2B`,
                  `${salesDocs.length} SALES DOCS`,
                  `${salesDocs.length} وثائق بيع`
                );
              }
              if (warehouses.length > 0) {
                return l3(
                  language,
                  `${warehouses.length} DÉPÔTS ACTIFS`,
                  `${warehouses.length} ACTIVE DEPOTS`,
                  `${warehouses.length} مستودعات نشطة`
                );
              }
              return l3(language, 'NÉGOCE PRÊT', 'TRADING READY', 'التجارة جاهزة');
            })()}
            summary={
              ['gerant', 'directeur_commercial', 'branch_manager', 'comptable', 'credit_controller'].includes(role)
                ? l3(
                    language,
                    `${formatMoney(receivablesTotal, currency)} d’encours clients B2B sur ${salesDocs.length} pièce(s) de vente et ${warehouses.length} dépôt(x).`,
                    `${formatMoney(receivablesTotal, currency)} in open B2B receivables across ${salesDocs.length} sales document(s) and ${warehouses.length} depot(s).`,
                    `${formatMoney(receivablesTotal, currency)} مستحقات عملاء عبر ${salesDocs.length} وثائق بيع و${warehouses.length} مستودعات.`
                  )
                : l3(
                    language,
                    `${salesDocs.length} pièce(s) de vente B2B, ${purchaseDocs.length} achat(s) et ${warehouses.length} dépôt(x) actif(s).`,
                    `${salesDocs.length} B2B sales document(s), ${purchaseDocs.length} purchase order(s), and ${warehouses.length} active depot(s).`,
                    `${salesDocs.length} وثائق بيع، ${purchaseDocs.length} مشتريات و${warehouses.length} مستودعات نشطة.`
                  )
            }
            stats={[
              { value: salesDocs.length, label: l3(language, 'Ventes B2B', 'Sales docs', 'المبيعات') },
              { value: purchaseDocs.length, label: l3(language, 'Achats', 'Purchases', 'المشتريات') },
              { value: warehouses.length, label: l3(language, 'Dépôts', 'Depots', 'المخازن') },
            ]}
            targetScreen={canAccessDashboard ? 'trading_dashboard' : tradingPriorityTarget}
          />
        }
        priorityTitle={l3(language, 'Dépôts & Valorisation Stock', 'Warehouses & Stock', 'المخازن والسلع')}
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Cycle Commercial B2B', 'Commercial Modules', 'أقسام التجارة والجملة')}
        displacedPriorityCard={priorityCardNode}
      >
        {canAccessSales && (
          <HomePreviewCard
            config={{
              id: 'trd-sales',
              tone: 'terracotta',
              title: l3(language, 'Ventes · Devis / BL / Factures', 'Commercial Sales Docs', 'المبيعات والفواتير'),
              icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: salesDocs.length,
              countLabel: `${salesDocs.length} ${l3(language, 'documents', 'docs', 'وثيقة')}`,
              items: salesRows,
              targetScreen: 'trading_sales',
              emptyTitle: l3(language, 'Aucune pièce de vente.', 'No sales documents.', 'لا توجد فواتير بيع.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Créer facture', 'New document', 'وثيقة جديدة') : undefined,
            }}
          />
        )}

        {canAccessPurchases && (
          <HomePreviewCard
            config={{
              id: 'trd-purchases',
              tone: 'lavender',
              title: l3(language, 'Achats & Fournisseurs', 'Purchases & Receiving', 'المشتريات والموردون'),
              icon: <Truck size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: purchaseDocs.length,
              countLabel: `${purchaseDocs.length} ${l3(language, 'commandes', 'POs', 'طلب شراء')}`,
              items: purchaseRows,
              targetScreen: 'trading_purchases',
              emptyTitle: l3(language, 'Aucun bon d’achat.', 'No purchase orders yet.', 'لا توجد مشتريات.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouvel achat', 'New PO', 'طلب شراء') : undefined,
            }}
          />
        )}

        {canAccessDirectory && (
          <HomePreviewCard
            config={{
              id: 'trd-directory',
              tone: 'brown',
              title: l3(language, 'Répertoire Clients & NIF', 'B2B Partners Directory', 'دليل الشركاء'),
              icon: <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: clients.length,
              countLabel: `${clients.length} ${l3(language, 'comptes', 'partners', 'شريك')}`,
              items: partnerRows,
              targetScreen: 'trading_directory',
              emptyTitle: l3(language, 'Aucun partenaire B2B.', 'No B2B partners yet.', 'لا يوجد شركاء.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Ajouter partenaire', 'Open directory', 'فتح الدليل') : undefined,
            }}
          />
        )}

        {canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'trd-finance',
              tone: 'lavender',
              title: l3(language, 'Trésorerie & Échéances', 'Treasury & Catalog', 'الخزينة والكتالوج'),
              icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: formatMoney(receivablesTotal, currency),
              countLabel: l3(language, 'À recouvrer', 'Outstanding', 'مستحق التحصيل'),
              items: salesRows.slice(0, 3),
              targetScreen: 'trading_finance',
              emptyTitle: l3(language, 'Aucune écriture active.', 'No treasury entries.', 'لا توجد قيود.'),
              emptyCtaLabel: l3(language, 'Ouvrir trésorerie', 'Open finance', 'فتح الخزينة'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};
