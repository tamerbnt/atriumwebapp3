import React, { useMemo } from 'react';
import {
  Users,
  Calendar,
  ShoppingBag,
  ClipboardList,
  CreditCard,
  History,
  UserPlus,
  Scissors,
  Clock,
  GraduationCap,
  Award,
  Boxes,
  Wallet,
  UserCheck,
  Receipt,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentMembersFromState,
  selectCurrentLeadsFromState,
  selectCurrentProductsFromState,
  selectCurrentStaffFromState,
  selectCurrentSalesFromState,
  selectCurrentScheduleFromState,
  selectCurrentAppointmentsFromState,
  selectCurrentServicesFromState,
  selectCurrentParkedOrdersFromState,
  selectCurrentMemberCheckInsFromState,
  selectCurrentEduStudentsFromState,
  selectCurrentEduCohortsFromState,
  selectCurrentEduSessionsFromState,
  selectCurrentEduAdmissionsFromState,
  selectCurrentEduEnrollmentsFromState,
  setScreenAction,
  openWebsiteInboxAction,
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
  HomeKioskCard,
  HomeAnchorCard,
  HomePreviewRow,
  HomeQuickAction,
  CATEGORY_HOME_RATIO,
  l3,
} from '../../common/home';
import {
  buildAppointmentHistorique,
  buildEducationHistorique,
  buildMembershipHistorique,
  buildPosHistorique,
} from './homeActivityAdapters';

export interface HomeViewProps {
  onAddMember?: () => void;
  onOpenVoucherModal?: () => void;
  onAddLead?: () => void;
}

const DAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const DAY_NAMES_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// ============================================================================
// 1. MEMBERSHIP & CLUBS (membership_session) — 4-Row Bento Home
// ============================================================================
export const MembershipHomeView: React.FC<HomeViewProps> = ({
  onAddMember,
  onAddLead,
}) => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessKiosk = useCanAccessScreen('kiosk');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessWebsite = useCanAccessScreen('website');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessHistory = useCanAccessScreen('history');
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const {
    role,
    currency,
    passExpiryWarningDays,
    branchName,
    members,
    leads,
    schedule,
    products,
    staff,
    checkIns,
    sales,
  } = useAtriumSelector(
    (s) => {
      const cfg = selectCurrentBusinessConfigFromState(s);
      return {
        role: s.activeMembershipRole || 'owner',
        currency: cfg.currency || 'DZD',
        passExpiryWarningDays: Math.max(1, cfg.categorySettings?.passExpiryWarningDays ?? 5),
        branchName: selectCurrentBranchFromState(s)?.name || 'Club',
        members: selectCurrentMembersFromState(s),
        leads: selectCurrentLeadsFromState(s),
        schedule: selectCurrentScheduleFromState(s),
        products: selectCurrentProductsFromState(s),
        staff: selectCurrentStaffFromState(s),
        checkIns: selectCurrentMemberCheckInsFromState(s),
        sales: selectCurrentSalesFromState(s),
      };
    },
    shallowEqualObjects
  );
  const canMutateClub = !isReadOnlyAuditor && role !== 'coach' && role !== 'hq_auditor';

  const isMemberExpiringSoon = (m: (typeof members)[number]) => {
    if (m.status !== 'Active' || !m.expirationDate) return false;
    const diffMs = new Date(m.expirationDate).getTime() - Date.now();
    return diffMs >= 0 && diffMs <= passExpiryWarningDays * 86400000;
  };

  const activeCount = useMemo(
    () => members.filter((m) => m.status === 'Active').length,
    [members]
  );
  const expiringCount = useMemo(
    () => members.filter((m) => isMemberExpiringSoon(m) || m.status === 'Expired').length,
    [members, passExpiryWarningDays]
  );
  const pendingLeadsCount = useMemo(
    () => leads.filter((l) => l.status === 'Pending').length,
    [leads]
  );

  const nextExpiringMember = useMemo(() => {
    const now = Date.now();
    const upcoming = members
      .filter((m) => m.status === 'Active' && m.expirationDate)
      .map((m) => ({
        name: m.fullName,
        daysLeft: Math.ceil((new Date(m.expirationDate!).getTime() - now) / 86400000),
      }))
      .filter((x) => Number.isFinite(x.daysLeft) && x.daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft);
    return upcoming[0] || null;
  }, [members]);

  const memberRows: HomePreviewRow[] = useMemo(() => {
    const getPriorityKey = (m: (typeof members)[number]) =>
      isMemberExpiringSoon(m) ? 0 : m.status === 'Active' ? 1 : m.status === 'Expired' ? 2 : 3;
    const prioritized = [...members].sort((a, b) => getPriorityKey(a) - getPriorityKey(b));
    return prioritized.slice(0, 4).map((m) => {
      const expiringSoon = isMemberExpiringSoon(m);
      return {
        id: m.id,
        primary: m.fullName,
        secondary: [m.membershipPlanName || l3(language, 'Abonnement', 'Plan', 'اشتراك'), m.expirationDate?.slice(0, 10)]
          .filter(Boolean)
          .join(' · '),
        trailing: expiringSoon
          ? l3(language, 'À renouveler', 'Expiring', 'قريب الانتهاء')
          : m.status === 'Active'
          ? l3(language, 'Actif', 'Active', 'نشط')
          : l3(language, 'Expiré', 'Expired', 'منتهي'),
        statusTone: expiringSoon ? 'warning' : m.status === 'Active' ? 'positive' : 'danger',
      };
    });
  }, [members, language, passExpiryWarningDays]);

  const leadRows: HomePreviewRow[] = useMemo(
    () =>
      leads.slice(0, 4).map((l) => ({
        id: l.id,
        primary: l.fullName,
        secondary: [l.preferredPlanName || l.source, l.phoneNumber].filter(Boolean).join(' · '),
        trailing:
          l.status === 'Pending'
            ? l3(language, 'En attente', 'Pending', 'قيد الانتظار')
            : l.status === 'Approved'
            ? l3(language, 'Approuvé', 'Approved', 'مقبول')
            : l3(language, 'Refusé', 'Declined', 'مرفوض'),
        statusTone: l.status === 'Pending' ? 'warning' : l.status === 'Approved' ? 'positive' : 'danger',
      })),
    [leads, language]
  );

  const dayNames = language === 'ar' ? DAY_NAMES_AR : language === 'fr' ? DAY_NAMES_FR : DAY_NAMES_EN;

  const scheduleRows: HomePreviewRow[] = useMemo(
    () =>
      schedule.slice(0, 3).map((ev) => ({
        id: ev.id,
        primary: ev.title,
        secondary: [ev.trainerOrStaff, dayNames[ev.dayOfWeek] || '', ev.roomOrArea]
          .filter(Boolean)
          .join(' · '),
        trailing: `${ev.startTime} (${ev.enrolledCount}/${ev.capacity})`,
        statusTone: ev.enrolledCount >= ev.capacity ? 'warning' : 'positive',
      })),
    [schedule, dayNames]
  );

  const shopRows: HomePreviewRow[] = useMemo(
    () =>
      products.slice(0, 3).map((p) => {
        const unitPrice = typeof p.price === 'number' ? p.price : p.price?.amount || 0;
        const unitCurrency = typeof p.price === 'number' ? currency : p.price?.currency || currency;
        return {
          id: p.id,
          primary: p.name,
          secondary: [p.category, `${p.stockQuantity} ${l3(language, 'en stock', 'in stock', 'في المخزن')}`]
            .filter(Boolean)
            .join(' · '),
          trailing: formatMoney(unitPrice, unitCurrency),
          statusTone: p.stockQuantity <= p.reorderLevel ? 'warning' : 'neutral',
        };
      }),
    [products, currency, language]
  );

  const staffRows: HomePreviewRow[] = useMemo(
    () =>
      staff.slice(0, 3).map((st) => ({
        id: st.id,
        primary: st.fullName,
        secondary: st.role,
        trailing: st.isClockedInToday
          ? l3(language, 'En poste', 'On shift', 'في الخدمة')
          : l3(language, 'Hors poste', 'Off shift', 'خارج الخدمة'),
        statusTone: st.isClockedInToday ? 'positive' : 'neutral',
      })),
    [staff, language]
  );

  const checkInRows: HomePreviewRow[] = useMemo(
    () =>
      checkIns.slice(0, 3).map((ci) => ({
        id: ci.id,
        primary: ci.memberName,
        secondary: [ci.planName, ci.timestamp?.slice(11, 16)].filter(Boolean).join(' · '),
        trailing:
          ci.accessStatus === 'Granted'
            ? l3(language, 'Autorisé', 'Granted', 'مسموح')
            : ci.accessStatus === 'Warning_Expiring'
            ? l3(language, 'Expire bientôt', 'Expiring', 'ينتهي قريباً')
            : l3(language, 'Alerte', 'Alert', 'تنبيه'),
        statusTone:
          ci.accessStatus === 'Granted'
            ? 'positive'
            : ci.accessStatus === 'Warning_Expiring'
            ? 'warning'
            : 'danger',
      })),
    [checkIns, language]
  );

  const historique = useMemo(
    () =>
      buildMembershipHistorique({
        language,
        currency,
        branchName,
        role,
        checkIns,
        leads,
        sales,
        schedule,
        members,
      }),
    [language, currency, branchName, role, checkIns, leads, sales, schedule, members]
  );

  const quickActions: HomeQuickAction[] = [
    ...(canMutateClub && canAccessMembers
      ? [
          {
            id: 'add-member',
            label: l3(language, 'Nouvel adhérent', 'New member', 'عضو جديد'),
            icon: <UserPlus size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => (onAddMember ? onAddMember() : setScreenAction('members')),
          },
        ]
      : []),
    ...(canMutateClub && canAccessWebsite
      ? [
          {
            id: 'add-lead',
            label: l3(language, "Demande d'inscription", 'New inquiry', 'طلب تسجيل'),
            icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'website' as const,
            onClick: () => (onAddLead ? onAddLead() : openWebsiteInboxAction('inquiries')),
          },
        ]
      : []),
    ...(canAccessScheduler
      ? [
          {
            id: 'open-scheduler',
            label: l3(language, 'Planning des séances', 'Class schedule', 'جدول الحصص'),
            icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
  ];

  // STAFF / FRONT DESK / COACH ROLE HOME
  if (role === 'staff' || role === 'front_desk' || role === 'coach') {
    const isCoachRole = role === 'coach';
    const staffPrimaryTarget = isCoachRole
      ? 'scheduler'
      : canAccessKiosk
      ? 'kiosk'
      : canAccessMembers
      ? 'members'
      : 'scheduler';
    return (
      <HomeShell
        roleKey={role}
        quickActions={isCoachRole ? quickActions.filter((q) => q.id === 'open-scheduler') : quickActions}
        dashboardTarget={staffPrimaryTarget}
        dashboardLabel={
          isCoachRole
            ? l3(language, 'Planning Séances', 'Class Schedule', 'جدول الحصص')
            : l3(language, 'Borne Accueil', 'Check-In Kiosk', 'كشك الدخول')
        }
        testId="home-membership-staff"
      >
        <HomeHeroRow
          ratio={CATEGORY_HOME_RATIO.membership_session}
          priorityTitle={
            isCoachRole
              ? l3(language, 'Séances du Jour', 'Today Class Roster', 'حصص اليوم')
              : l3(language, 'Inscriptions & Accueil', 'Today Desk Priorities', 'أولويات الاستقبال')
          }
          heroChildren={
            <HomeAnchorCard
              eyebrow={
                isCoachRole
                  ? l3(language, 'CLUB · COACHING', 'CLUB · COACHING', 'النادي · التدريب')
                  : l3(language, 'CLUB · ACCUEIL', 'CLUB · FRONT DESK', 'النادي · الاستقبال')
              }
              headline={
                isCoachRole
                  ? l3(
                      language,
                      `${schedule.length} SÉANCE${schedule.length > 1 ? 'S' : ''} PLANNING`,
                      `${schedule.length} SCHEDULED CLASS${schedule.length > 1 ? 'ES' : ''}`,
                      `${schedule.length} حصص مبرمجة`
                    )
                  : expiringCount > 0 || pendingLeadsCount > 0
                  ? l3(
                      language,
                      `${expiringCount + pendingLeadsCount} À SUIVRE`,
                      `${expiringCount + pendingLeadsCount} TO REVIEW`,
                      `${expiringCount + pendingLeadsCount} للمتابعة`
                    )
                  : checkIns.length > 0
                  ? l3(
                      language,
                      `${checkIns.length} PASSAGE${checkIns.length > 1 ? 'S' : ''} JOUR`,
                      `${checkIns.length} CHECK-IN${checkIns.length > 1 ? 'S' : ''}`,
                      `${checkIns.length} دخول اليوم`
                    )
                  : activeCount > 0
                  ? l3(
                      language,
                      `${activeCount} ADHÉRENT${activeCount > 1 ? 'S' : ''} ACTIF${activeCount > 1 ? 'S' : ''}`,
                      `${activeCount} ACTIVE MEMBER${activeCount > 1 ? 'S' : ''}`,
                      `${activeCount} عضو نشط`
                    )
                  : l3(language, 'ACCUEIL PRÊT', 'DESK READY', 'الاستقبال جاهز')
              }
              summary={
                isCoachRole
                  ? l3(
                      language,
                      `${schedule.length} séance(s) au planning et ${activeCount} adhérent(s) actif(s) en consultation seule.`,
                      `${schedule.length} scheduled class(es) and ${activeCount} active member(s) in read-only view.`,
                      `${schedule.length} حصة مبرمجة و${activeCount} عضو نشط للعرض فقط.`
                    )
                  : pendingLeadsCount > 0
                  ? l3(
                      language,
                      `${pendingLeadsCount} demande(s) en attente à l’accueil et ${checkIns.length} passage(s) enregistrés.`,
                      `${pendingLeadsCount} pending inquiry(s) at reception and ${checkIns.length} check-in(s) logged.`,
                      `${pendingLeadsCount} طلبات انتظار في الاستقبال و${checkIns.length} عمليات دخول مسجلة.`
                    )
                  : nextExpiringMember
                  ? l3(
                      language,
                      `Accueil à jour. ${activeCount} adhérent(s) actif(s) · prochaine échéance : ${nextExpiringMember.name} dans ${nextExpiringMember.daysLeft} j.`,
                      `Front desk is clear. ${activeCount} active member(s) · next renewal: ${nextExpiringMember.name} in ${nextExpiringMember.daysLeft}d.`,
                      `الاستقبال منتظم. ${activeCount} عضو نشط · أقرب تجديد: ${nextExpiringMember.name} خلال ${nextExpiringMember.daysLeft} يوم.`
                    )
                  : l3(
                      language,
                      `Accueil à jour. ${activeCount} adhérent(s) actif(s) et ${checkIns.length} passage(s) du jour.`,
                      `Front desk is clear. ${activeCount} active member(s) and ${checkIns.length} check-in(s) today.`,
                      `الاستقبال منتظم. ${activeCount} عضو نشط و${checkIns.length} عمليات دخول اليوم.`
                    )
              }
              stats={[
                { value: checkIns.length, label: l3(language, 'Passages', 'Check-ins', 'الدخول') },
                { value: isCoachRole ? schedule.length : pendingLeadsCount, label: isCoachRole ? l3(language, 'Séances', 'Classes', 'الحصص') : l3(language, 'Demandes', 'Inquiries', 'الطلبات') },
                { value: activeCount, label: l3(language, 'Actifs', 'Active', 'النشطون') },
              ]}
              targetScreen={staffPrimaryTarget}
            />
          }
          priorityChildren={
            isCoachRole || !canAccessWebsite ? (
              <HomePreviewCard
                config={{
                  id: 'gym-schedule-priority',
                  tone: 'brown',
                  title: l3(language, 'Planning & Séances', 'Classes & Schedule', 'جدول الحصص'),
                  icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
                  count: schedule.length,
                  countLabel: `${schedule.length} ${l3(language, 'créneaux', 'sessions', 'حصص')}`,
                  items: scheduleRows,
                  targetScreen: canAccessScheduler ? 'scheduler' : 'home',
                  emptyTitle: l3(language, 'Aucune séance planifiée.', 'No scheduled sessions.', 'لا توجد حصص مبرمجة.'),
                }}
              />
            ) : (
              <HomePreviewCard
                config={{
                  id: 'gym-leads',
                  tone: 'lavender',
                  title: l3(language, 'Inscriptions & Essais', 'Registrations & Trials', 'التسجيلات والتجارب'),
                  icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
                  count: leads.length,
                  countLabel: `${pendingLeadsCount} ${l3(language, 'en attente', 'pending', 'قيد الانتظار')}`,
                  items: leadRows,
                  targetScreen: 'website',
                  onNavigate: () => openWebsiteInboxAction('inquiries'),
                  emptyTitle: l3(language, "Aucune demande d'inscription.", 'No pending inquiries.', 'لا توجد طلبات تسجيل.'),
                  emptyCtaLabel: canMutateClub ? l3(language, 'Créer une demande', 'Add inquiry', 'إضافة طلب') : undefined,
                  onEmptyAction: canMutateClub ? onAddLead : undefined,
                }}
              />
            )
          }
        />

        <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

        <HomeOperationalRow title={l3(language, 'Espaces Autorisés', 'Staff Workspaces', 'المساحات المتاحة')}>
          {canAccessKiosk && (
            <HomeKioskCard
              config={{
                id: 'gym-front-desk',
                eyebrow: l3(language, 'Poste Actif', 'Live Gate', 'البوابة المباشرة'),
                title: l3(language, 'Contrôle Accès & Pointage', 'Check-in & Walk-ins', 'تسجيل الدخول والزوار'),
                ctaLabel: l3(language, 'Ouvrir la Borne', 'Open Kiosk', 'فتح الكشك'),
                icon: <UserCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
                metricValue: checkIns.length,
                metricLabel: l3(language, 'Passages', 'Check-ins', 'عمليات الدخول'),
                items: checkInRows,
                targetScreen: 'kiosk',
              }}
            />
          )}
          {canAccessMembers && (
            <HomePreviewCard
              config={{
                id: 'gym-members',
                tone: 'terracotta',
                title: l3(language, 'Adhérents', 'Members', 'الأعضاء'),
                icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: members.length,
                countLabel: `${activeCount} ${l3(language, 'actifs', 'active', 'نشط')}`,
                items: memberRows,
                targetScreen: 'members',
                emptyTitle: l3(language, 'Aucun adhérent enregistré.', 'No members registered yet.', 'لا يوجد أعضاء مسجلون بعد.'),
                emptyCtaLabel: canMutateClub ? l3(language, 'Ajouter un adhérent', 'Add member', 'إضافة عضو') : undefined,
                onEmptyAction: canMutateClub ? onAddMember : undefined,
              }}
            />
          )}
          {canAccessScheduler && (
            <HomePreviewCard
              config={{
                id: 'gym-schedule-staff',
                tone: 'brown',
                title: l3(language, 'Planning & Séances', 'Classes & Schedule', 'جدول الحصص'),
                icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: schedule.length,
                countLabel: `${schedule.length} ${l3(language, 'créneaux', 'sessions', 'حصص')}`,
                items: scheduleRows,
                targetScreen: 'scheduler',
                emptyTitle: l3(language, 'Aucune séance planifiée.', 'No scheduled sessions.', 'لا توجد حصص مبرمجة.'),
                emptyCtaLabel: canMutateClub ? l3(language, 'Planifier', 'Schedule', 'برمجة حصة') : undefined,
              }}
            />
          )}
        </HomeOperationalRow>
      </HomeShell>
    );
  }

  // OWNER / MANAGER / AUDITOR ROLE HOME
  const ownerPriorityCard = (
    <HomePreviewCard
      config={{
        id: 'gym-schedule',
        tone: 'brown',
        title: l3(language, 'Planning & Séances', 'Classes & Schedule', 'جدول الحصص'),
        icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: schedule.length,
        countLabel: `${schedule.length} ${l3(language, 'créneaux', 'sessions', 'حصص')}`,
        items: scheduleRows,
        targetScreen: canAccessScheduler ? 'scheduler' : 'home',
        emptyTitle: l3(language, 'Aucune séance planifiée.', 'No scheduled sessions.', 'لا توجد حصص مبرمجة.'),
        emptyCtaLabel: canMutateClub && canAccessScheduler ? l3(language, 'Planifier', 'Schedule', 'برمجة حصة') : undefined,
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget="dashboard"
      testId="home-membership-owner"
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.membership_session}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'CLUB & ADHÉRENTS', 'MEMBERSHIP CLUB', 'النادي والاشتراكات')}
            headline={
              expiringCount > 0 || pendingLeadsCount > 0
                ? l3(
                    language,
                    `${expiringCount + pendingLeadsCount} À SUIVRE`,
                    `${expiringCount + pendingLeadsCount} NEED ATTENTION`,
                    `${expiringCount + pendingLeadsCount} للمتابعة`
                  )
                : schedule.length > 0
                ? l3(
                    language,
                    `${schedule.length} SÉANCE${schedule.length > 1 ? 'S' : ''} CLUB`,
                    `${schedule.length} CLUB SESSION${schedule.length > 1 ? 'S' : ''}`,
                    `${schedule.length} حصص النادي`
                  )
                : activeCount > 0
                ? l3(
                    language,
                    `${activeCount} ADHÉRENT${activeCount > 1 ? 'S' : ''} ACTIF${activeCount > 1 ? 'S' : ''}`,
                    `${activeCount} ACTIVE MEMBER${activeCount > 1 ? 'S' : ''}`,
                    `${activeCount} عضو نشط`
                  )
                : l3(language, 'CLUB PRÊT', 'CLUB READY', 'النادي جاهز')
            }
            summary={
              expiringCount > 0 || pendingLeadsCount > 0
                ? l3(
                    language,
                    `${expiringCount} renouvellement(s) à surveiller, ${pendingLeadsCount} demande(s) en attente et ${activeCount} adhérent(s) actif(s).`,
                    `${expiringCount} renewal(s) to review, ${pendingLeadsCount} pending inquiry(s), and ${activeCount} active member(s).`,
                    `${expiringCount} تجديدات للمتابعة، ${pendingLeadsCount} طلبات منتظرة و${activeCount} عضو نشط.`
                  )
                : nextExpiringMember
                ? l3(
                    language,
                    `${activeCount} adhérent(s) actif(s) sur ${members.length}. Prochaine échéance : ${nextExpiringMember.name} dans ${nextExpiringMember.daysLeft} j.`,
                    `${activeCount} of ${members.length} members active. Next renewal: ${nextExpiringMember.name} in ${nextExpiringMember.daysLeft}d.`,
                    `${activeCount} من ${members.length} عضو نشط. أقرب تجديد: ${nextExpiringMember.name} خلال ${nextExpiringMember.daysLeft} يوم.`
                  )
                : members.length > 0
                ? l3(
                    language,
                    `${activeCount} adhérent(s) actif(s) sur ${members.length}, ${schedule.length} séance(s) planifiée(s) et ${products.length} produit(s) boutique.`,
                    `${activeCount} of ${members.length} members active, ${schedule.length} scheduled session(s), and ${products.length} shop item(s).`,
                    `${activeCount} من ${members.length} عضو نشط، ${schedule.length} حصص مبرمجة و${products.length} منتجات في المتجر.`
                  )
                : l3(
                    language,
                    `Club prêt pour les premières inscriptions. Ajoutez vos adhérents et séances pour suivre l'activité.`,
                    `Club ready for onboarding. Add members and sessions to track daily activity.`,
                    `النادي جاهز لاستقبال الأعضاء. أضف الأعضاء والحصص لبدء المتابعة.`
                  )
            }
            stats={[
              {
                value: `${activeCount}/${members.length}`,
                label: l3(language, 'Actifs', 'Active', 'النشطون'),
              },
              {
                value: expiringCount > 0 ? expiringCount : schedule.length,
                label:
                  expiringCount > 0
                    ? l3(language, 'Renouvellements', 'Renewals', 'التجديدات')
                    : l3(language, 'Séances', 'Sessions', 'الحصص'),
              },
              {
                value: pendingLeadsCount > 0 ? pendingLeadsCount : checkIns.length,
                label:
                  pendingLeadsCount > 0
                    ? l3(language, 'Demandes', 'Inquiries', 'الطلبات')
                    : l3(language, 'Passages', 'Check-ins', 'الدخول'),
              },
            ]}
            targetScreen="dashboard"
          />
        }
        priorityTitle={l3(language, 'Planning & Séances du Jour', 'Today Priority Schedule', 'أولويات الحصص اليوم')}
        priorityChildren={ownerPriorityCard}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces du Club', 'Club Workspaces', 'أقسام النادي')}
        displacedPriorityCard={ownerPriorityCard}
      >
        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'gym-members-main',
              tone: 'terracotta',
              title: l3(language, 'Adhérents & Abonnements', 'Members & Passes', 'الأعضاء والاشتراكات'),
              icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: members.length,
              countLabel: `${activeCount} ${l3(language, 'actifs', 'active', 'نشط')}`,
              items: memberRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun adhérent enregistré.', 'No members registered.', 'لا يوجد أعضاء بعد.'),
              emptyCtaLabel: canMutateClub ? l3(language, 'Ajouter un adhérent', 'Add member', 'إضافة عضو') : undefined,
              onEmptyAction: canMutateClub ? onAddMember : undefined,
            }}
          />
        )}

        {canAccessWebsite && (
          <HomePreviewCard
            config={{
              id: 'gym-leads-main',
              tone: 'lavender',
              title: l3(language, 'Inscriptions & Prospects', 'Registrations & Leads', 'طلبات التسجيل'),
              icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: leads.length,
              countLabel: `${pendingLeadsCount} ${l3(language, 'en attente', 'pending', 'منتظر')}`,
              items: leadRows,
              targetScreen: 'website',
              onNavigate: () => openWebsiteInboxAction('inquiries'),
              emptyTitle: l3(language, 'Aucune demande en attente.', 'No inquiries pending.', 'لا توجد طلبات حالية.'),
              emptyCtaLabel: canMutateClub ? l3(language, 'Nouvelle demande', 'Add inquiry', 'إضافة طلب') : undefined,
              onEmptyAction: canMutateClub ? onAddLead : undefined,
            }}
          />
        )}

        {canAccessShop && (
          <HomePreviewCard
            config={{
              id: 'gym-shop-main',
              tone: 'brown',
              title: l3(language, 'Boutique & Produits', 'Club Shop & Merch', 'المتجر والمكملات'),
              icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: products.length,
              countLabel: `${products.filter((p) => p.stockQuantity <= p.reorderLevel).length} ${l3(language, 'alerte stock', 'low stock', 'نقص مخزون')}`,
              items: shopRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Boutique vide.', 'No products listed.', 'المتجر فارغ.'),
              emptyCtaLabel: l3(language, 'Ouvrir boutique', 'Open shop', 'فتح المتجر'),
            }}
          />
        )}

        {canAccessHistory && (
          <HomePreviewCard
            config={{
              id: 'gym-history-main',
              tone: 'lavender',
              title: l3(language, 'Historique & Passages', 'Check-ins & History', 'سجل الحضور والدخول'),
              icon: <History size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: checkIns.length,
              countLabel: `${checkIns.length} ${l3(language, 'entrées', 'entries', 'عملية دخول')}`,
              items: checkInRows,
              targetScreen: 'history',
              emptyTitle: l3(language, 'Aucun passage récent.', 'No recent check-ins.', 'لا يوجد سجل دخول حديث.'),
              emptyCtaLabel: l3(language, 'Voir historique', 'View history', 'عرض السجل'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 2. APPOINTMENT & SALON (appointment_service)
// ============================================================================
export const AppointmentHomeView: React.FC<HomeViewProps> = ({ onAddMember }) => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessFinance = useCanAccessScreen('finance');
  const canAccessHistory = useCanAccessScreen('history');

  const { role, currency, branchName, appointments, members, services, staff, sales } = useAtriumSelector(
    (s) => ({
      role: s.activeAppointmentRole || 'owner',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Salon',
      appointments: selectCurrentAppointmentsFromState(s),
      members: selectCurrentMembersFromState(s),
      services: selectCurrentServicesFromState(s),
      staff: selectCurrentStaffFromState(s),
      sales: selectCurrentSalesFromState(s),
    }),
    shallowEqualObjects
  );

  const inChairCount = useMemo(
    () => appointments.filter((a) => a.status === 'InChair').length,
    [appointments]
  );

  const apptRows: HomePreviewRow[] = useMemo(
    () =>
      appointments.slice(0, 4).map((a) => ({
        id: a.id,
        primary: `${a.startTime} · ${a.clientName}`,
        secondary: [a.serviceName, a.staffName].filter(Boolean).join(' · '),
        trailing: formatMoney(a.price, currency),
        statusTone:
          a.status === 'InChair'
            ? 'positive'
            : a.status === 'Confirmed' || a.status === 'Booked'
            ? 'warning'
            : 'neutral',
      })),
    [appointments, currency]
  );

  const clientRows: HomePreviewRow[] = useMemo(
    () =>
      members.slice(0, 4).map((m) => ({
        id: m.id,
        primary: m.fullName,
        secondary: [m.phoneNumber, m.lastVisitDate?.slice(0, 10)].filter(Boolean).join(' · '),
        trailing: m.membershipPlanName || l3(language, 'Client', 'Client', 'عميل'),
        statusTone: m.status === 'Active' ? 'positive' : 'neutral',
      })),
    [members, language]
  );

  const serviceRows: HomePreviewRow[] = useMemo(
    () =>
      services.slice(0, 3).map((sv) => ({
        id: sv.id,
        primary: sv.name,
        secondary: [sv.category, `${sv.durationMinutes} min`].join(' · '),
        trailing: formatMoney(sv.price, currency),
        statusTone: 'neutral',
      })),
    [services, currency]
  );

  const staffRows: HomePreviewRow[] = useMemo(
    () =>
      staff.slice(0, 3).map((st) => ({
        id: st.id,
        primary: st.fullName,
        secondary: st.chairOrStudio || st.assignedChairOrStudio || st.role,
        trailing: st.isClockedInToday
          ? l3(language, 'Disponible', 'Active', 'متاح')
          : l3(language, 'Repos', 'Off', 'غائب'),
        statusTone: st.isClockedInToday ? 'positive' : 'neutral',
      })),
    [staff, language]
  );

  const historique = useMemo(
    () =>
      buildAppointmentHistorique({
        language,
        currency,
        branchName,
        role,
        appointments,
        sales,
        staff,
        members,
      }),
    [language, currency, branchName, role, appointments, sales, staff, members]
  );

  const quickActions: HomeQuickAction[] = [
    ...(canAccessScheduler && !isReadOnlyAuditor
      ? [
          {
            id: 'open-agenda',
            label: l3(language, 'Nouveau rendez-vous', 'Book appointment', 'موعد جديد'),
            icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
    ...(canAccessMembers && !isReadOnlyAuditor
      ? [
          {
            id: 'add-client',
            label: l3(language, 'Nouvelle fiche client', 'New client', 'عميل جديد'),
            icon: <UserPlus size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => (onAddMember ? onAddMember() : setScreenAction('members')),
          },
        ]
      : []),
    ...(canAccessShop
      ? [
          {
            id: 'open-services',
            label: l3(language, 'Carte des soins', 'Service menu', 'قائمة الخدمات'),
            icon: <Scissors size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'shop' as const,
            onClick: () => setScreenAction('shop'),
          },
        ]
      : []),
  ];

  if (role === 'staff' || role === 'stylist') {
    const stylistTarget = canAccessScheduler ? 'scheduler' : canAccessMembers ? 'members' : 'home';
    return (
      <HomeShell
        roleKey={role}
        quickActions={quickActions}
        dashboardTarget={stylistTarget}
        dashboardLabel={l3(language, 'Poste Fauteuils', 'Chair Station', 'محطة الفوتوي')}
        testId="home-appointment-staff"
      >
        <HomeHeroRow
          ratio={CATEGORY_HOME_RATIO.appointment_service}
          priorityTitle={l3(language, 'Prochains Rendez-vous', 'Next Booked Slots', 'المواعيد القادمة')}
          heroChildren={
            <HomeAnchorCard
              eyebrow={l3(language, 'SALON · POSTE PRATICIEN', 'SALON · CHAIR DESK', 'الصالون · محطة المختص')}
              headline={
                inChairCount > 0
                  ? l3(language, `${inChairCount} EN FAUTEUIL`, `${inChairCount} IN CHAIR`, `${inChairCount} قيد الخدمة`)
                  : appointments.length > 0
                  ? l3(language, `${appointments.length} RENDEZ-VOUS`, `${appointments.length} BOOKED`, `${appointments.length} مواعيد`)
                  : services.length > 0
                  ? l3(language, `AGENDA LIBRE · ${services.length} SOINS`, `OPEN · ${services.length} SERVICES`, `متاح · ${services.length} خدمات`)
                  : l3(language, 'FAUTEUIL PRÊT', 'CHAIR READY', 'المحطة جاهزة')
              }
              summary={
                appointments.length > 0
                  ? l3(
                      language,
                      `${inChairCount} prestation(s) active(s) au fauteuil sur ${appointments.length} créneau(x) du jour.`,
                      `${inChairCount} active chair session(s) across ${appointments.length} scheduled booking(s).`,
                      `${inChairCount} جلسة نشطة حالياً من أصل ${appointments.length} مواعيد مجدولة.`
                    )
                  : l3(
                      language,
                      `Agenda ouvert sans attente. ${services.length} soin(s) disponible(s) à la carte et ${members.length} fiche(s) client.`,
                      `Agenda open with no wait. ${services.length} service(s) on menu and ${members.length} client profile(s).`,
                      `الجدول متاح دون انتظار. ${services.length} خدمة متوفرة و${members.length} ملف زبون.`
                    )
              }
              stats={[
                { value: inChairCount, label: l3(language, 'En fauteuil', 'In chair', 'قيد الخدمة') },
                { value: appointments.length, label: l3(language, 'Rendez-vous', 'Bookings', 'المواعيد') },
                { value: services.length, label: l3(language, 'Prestations', 'Services', 'الخدمات') },
              ]}
              targetScreen={stylistTarget}
            />
          }
          priorityChildren={
            <HomePreviewCard
              config={{
                id: 'salon-agenda-staff',
                tone: 'terracotta',
                title: l3(language, 'Rendez-vous', 'Appointments', 'المواعيد'),
                icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: appointments.length,
                countLabel: `${inChairCount} ${l3(language, 'en cours', 'in chair', 'حالي')}`,
                items: apptRows,
                targetScreen: 'scheduler',
                emptyTitle: l3(language, 'Aucun rendez-vous prévu.', 'No appointments booked.', 'لا توجد مواعيد محجوزة.'),
                emptyCtaLabel: l3(language, 'Voir agenda', 'Open agenda', 'فتح المواعيد'),
              }}
            />
          }
        />

        <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

        <HomeOperationalRow title={l3(language, 'Agenda & Fichier Clients', 'Salon Spaces', 'أقسام الصالون')}>
          {canAccessScheduler && (
            <HomeKioskCard
              config={{
                id: 'salon-chair-kiosk',
                eyebrow: l3(language, 'Poste Praticien', 'Stylist Station', 'محطة المختص'),
                title: l3(language, 'Fauteuils & Encaissement Rapide', 'Quick Chair & Walk-ins', 'إدارة الكراسي والزبائن'),
                ctaLabel: l3(language, 'Ouvrir les Fauteuils', 'Open Chair Desk', 'فتح محطة الكراسي'),
                icon: <Scissors size={20} strokeWidth={1.8} aria-hidden="true" />,
                metricValue: inChairCount,
                metricLabel: l3(language, 'En fauteuil', 'In chair', 'قيد الخدمة'),
                items: apptRows.slice(0, 3),
                targetScreen: 'scheduler',
              }}
            />
          )}
          {canAccessMembers && (
            <HomePreviewCard
              config={{
                id: 'salon-clients-staff',
                tone: 'lavender',
                title: l3(language, 'Clientèle', 'Clients', 'الزبائن'),
                icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: members.length,
                countLabel: `${members.length} ${l3(language, 'fiches', 'profiles', 'ملف')}`,
                items: clientRows,
                targetScreen: 'members',
                emptyTitle: l3(language, 'Aucun client enregistré.', 'No clients registered.', 'لا يوجد زبائن بعد.'),
                emptyCtaLabel: l3(language, 'Ajouter client', 'Add client', 'إضافة زبون'),
                onEmptyAction: isReadOnlyAuditor ? undefined : onAddMember,
              }}
            />
          )}
          <HomePreviewCard
            config={{
              id: 'salon-services-staff',
              tone: 'brown',
              title: l3(language, 'Carte des Prestations', 'Service Menu', 'قائمة الخدمات'),
              icon: <Scissors size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: services.length,
              countLabel: `${services.length} ${l3(language, 'soins', 'services', 'خدمة')}`,
              items: serviceRows,
              targetScreen: canAccessShop ? 'shop' : stylistTarget,
              emptyTitle: l3(language, 'Aucune prestation configurée.', 'No services configured.', 'لا توجد خدمات مضافة.'),
              emptyCtaLabel: l3(language, 'Voir la carte', 'View menu', 'عرض القائمة'),
            }}
          />
        </HomeOperationalRow>
      </HomeShell>
    );
  }

  const ownerPriorityCard = canAccessShop ? (
    <HomePreviewCard
      config={{
        id: 'salon-services',
        tone: 'brown',
        title: l3(language, 'Carte des Prestations', 'Service Menu', 'قائمة الخدمات'),
        icon: <Scissors size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: services.length,
        countLabel: `${services.length} ${l3(language, 'soins', 'services', 'خدمة')}`,
        items: serviceRows,
        targetScreen: 'shop',
        emptyTitle: l3(language, 'Aucune prestation configurée.', 'No services configured.', 'لا توجد خدمات مضافة.'),
        emptyCtaLabel: l3(language, 'Configurer la carte', 'Manage menu', 'إدارة الخدمات'),
      }}
    />
  ) : null;

  const ownerDashboardTarget = canAccessDashboard
    ? 'dashboard'
    : canAccessScheduler
    ? 'scheduler'
    : canAccessShop
    ? 'shop'
    : 'home';

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={ownerDashboardTarget}
      testId="home-appointment-owner"
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.appointment_service}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'SALON & PRESTATIONS', 'SALON & BOOKINGS', 'الصالون والمواعيد')}
            headline={
              inChairCount > 0
                ? l3(language, `${inChairCount} EN FAUTEUIL`, `${inChairCount} IN CHAIR`, `${inChairCount} قيد الخدمة`)
                : appointments.length > 0
                ? l3(language, `${appointments.length} RENDEZ-VOUS`, `${appointments.length} BOOKED`, `${appointments.length} مواعيد`)
                : services.length > 0
                ? l3(language, `${services.length} SOINS À LA CARTE`, `${services.length} MENU SERVICES`, `${services.length} خدمات متاحة`)
                : l3(language, 'SALON PRÊT', 'SALON READY', 'الصالون جاهز')
            }
            summary={
              appointments.length > 0
                ? l3(
                    language,
                    `${inChairCount} cabine(s) en cours sur ${appointments.length} rendez-vous et ${staff.filter((s) => s.isClockedInToday).length} praticien(s) en poste.`,
                    `${inChairCount} active chair(s) across ${appointments.length} appointments with ${staff.filter((s) => s.isClockedInToday).length} staff on floor.`,
                    `${inChairCount} جلسة جارية من ${appointments.length} مواعيد و${staff.filter((s) => s.isClockedInToday).length} مختصين في الخدمة.`
                  )
                : l3(
                    language,
                    `Agenda fluide · ${members.length} client(s) enregistré(s), ${services.length} soin(s) à la carte et ${staff.length} praticien(s).`,
                    `Open schedule · ${members.length} registered client(s), ${services.length} menu service(s), and ${staff.length} team member(s).`,
                    `الجدول متاح · ${members.length} زبون مسجل، ${services.length} خدمة و${staff.length} مختصين.`
                  )
            }
            stats={[
              { value: appointments.length, label: l3(language, 'Rendez-vous', 'Bookings', 'المواعيد') },
              { value: members.length, label: l3(language, 'Clients', 'Clients', 'الزبائن') },
              { value: staff.length, label: l3(language, 'Équipe', 'Team', 'الفريق') },
            ]}
            targetScreen={ownerDashboardTarget}
          />
        }
        priorityTitle={l3(language, 'Carte & Prestations Phares', 'Featured Service Menu', 'الخدمات والأسعار')}
        priorityChildren={ownerPriorityCard}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces du Salon', 'Salon Workspaces', 'أقسام الصالون')}
        displacedPriorityCard={ownerPriorityCard}
      >
        {canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'salon-scheduler',
              tone: 'terracotta',
              title: l3(language, 'Agenda & Rendez-vous', 'Agenda & Schedule', 'جدول المواعيد'),
              icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: appointments.length,
              countLabel: `${appointments.length} ${l3(language, 'créneaux', 'slots', 'مواعيد')}`,
              items: apptRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucun rendez-vous.', 'No appointments yet.', 'لا توجد مواعيد.'),
              emptyCtaLabel: l3(language, 'Ouvrir agenda', 'Open agenda', 'فتح المواعيد'),
            }}
          />
        )}

        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'salon-clients',
              tone: 'lavender',
              title: l3(language, 'Fichier Clientèle', 'Client Directory', 'دليل الزبائن'),
              icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: members.length,
              countLabel: `${members.length} ${l3(language, 'clients', 'clients', 'زبون')}`,
              items: clientRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun client enregistré.', 'No clients yet.', 'لا يوجد زبائن بعد.'),
              emptyCtaLabel: l3(language, 'Nouveau client', 'Add client', 'إضافة زبون'),
              onEmptyAction: isReadOnlyAuditor ? undefined : onAddMember,
            }}
          />
        )}

        {canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'salon-finance',
              tone: 'brown',
              title: l3(language, 'Commissions & Trésorerie', 'Payouts & Finance', 'العمولات والمالية'),
              icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: appointments.filter((a) => a.isPaid).length,
              countLabel: l3(language, 'Encaissements', 'Settled slots', 'مدفوعة'),
              items: appointments
                .filter((a) => a.isPaid)
                .slice(0, 3)
                .map((a) => ({
                  id: `fin-${a.id}`,
                  primary: a.clientName,
                  secondary: `${a.staffName} · ${a.serviceName}`,
                  trailing: formatMoney((a.price || 0) + (a.retailProductsTotal || 0), currency),
                  statusTone: 'positive',
                })),
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucune transaction finalisée.', 'No settled tickets yet.', 'لا توجد معاملات مسددة.'),
              emptyCtaLabel: l3(language, 'Ouvrir finance', 'Open finance', 'فتح المالية'),
            }}
          />
        )}

        {canAccessHistory && (
          <HomePreviewCard
            config={{
              id: 'salon-history',
              tone: 'lavender',
              title: l3(language, 'Historique des Soins', 'Visit History', 'سجل الزيارات'),
              icon: <History size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: appointments.filter((a) => a.status === 'Completed').length,
              countLabel: l3(language, 'Terminées', 'Completed', 'مكتملة'),
              items: appointments
                .filter((a) => a.status === 'Completed')
                .slice(0, 3)
                .map((a) => ({
                  id: `hist-${a.id}`,
                  primary: a.serviceName,
                  secondary: `${a.clientName} · ${a.date}`,
                  trailing: a.staffName,
                  statusTone: 'neutral',
                })),
              targetScreen: 'history',
              emptyTitle: l3(language, 'Aucune visite clôturée.', 'No completed visits yet.', 'لا توجد زيارات منتهية.'),
              emptyCtaLabel: l3(language, 'Voir historique', 'View history', 'عرض السجل'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 3. POS & INVENTORY (pos_inventory)
// ============================================================================
export const PosHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessRegistrations = useCanAccessScreen('registrations');
  const canAccessFinance = useCanAccessScreen('finance');
  const canAccessHistory = useCanAccessScreen('history');
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const { role, currency, branchName, products, sales, parkedOrders, staff, members } = useAtriumSelector(
    (s) => ({
      role: s.activePosRole || 'owner',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Boutique',
      products: selectCurrentProductsFromState(s),
      sales: selectCurrentSalesFromState(s),
      parkedOrders: selectCurrentParkedOrdersFromState(s),
      staff: selectCurrentStaffFromState(s),
      members: selectCurrentMembersFromState(s),
    }),
    shallowEqualObjects
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stockQuantity <= p.reorderLevel),
    [products]
  );

  const totalSalesAmount = useMemo(
    () =>
      sales
        .filter((s) => s.status !== 'Voided' && s.status !== 'Refunded')
        .reduce((sum, s) => sum + (s.totalAmount || 0), 0),
    [sales]
  );

  const saleRows: HomePreviewRow[] = useMemo(
    () =>
      sales.slice(0, 4).map((s) => ({
        id: s.id,
        primary: s.memberName || l3(language, 'Client comptoir', 'Walk-in customer', 'زبون عابر'),
        secondary: [`${s.items?.length || 0} art.`, s.paymentMethod, s.createdAt?.slice(11, 16)]
          .filter(Boolean)
          .join(' · '),
        trailing: formatMoney(s.totalAmount, currency),
        statusTone: s.status === 'Refunded' ? 'danger' : 'positive',
      })),
    [sales, currency, language]
  );

  const stockRows: HomePreviewRow[] = useMemo(() => {
    const sorted = [...products].sort((a, b) => a.stockQuantity - b.stockQuantity);
    return sorted.slice(0, 4).map((p) => ({
      id: p.id,
      primary: p.name,
      secondary: [p.sku, p.category].filter(Boolean).join(' · '),
      trailing: `${p.stockQuantity} ${p.unit || 'u'}`,
      statusTone:
        p.stockQuantity <= 0
          ? 'danger'
          : p.stockQuantity <= p.reorderLevel
          ? 'warning'
          : 'positive',
    }));
  }, [products]);

  const parkedRows: HomePreviewRow[] = useMemo(
    () =>
      parkedOrders.slice(0, 3).map((po) => ({
        id: po.id,
        primary: po.referenceName || po.customerName || l3(language, 'Panier suspendu', 'Parked ticket', 'سلة معلقة'),
        secondary: `${po.items?.length || 0} ${l3(language, 'articles', 'items', 'عناصر')}`,
        trailing: formatMoney(po.totalAmount, currency),
        statusTone: 'warning',
      })),
    [parkedOrders, currency, language]
  );

  const historique = useMemo(
    () =>
      buildPosHistorique({
        language,
        currency,
        branchName,
        sales,
        parkedOrders,
        products,
        staff,
        members,
      }),
    [language, currency, branchName, sales, parkedOrders, products, staff, members]
  );

  const quickActions: HomeQuickAction[] = [
    {
      id: 'open-register',
      label: l3(language, 'Ouvrir la Caisse POS', 'Open POS Register', 'فتح صندوق البيع'),
      icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'shop',
      onClick: () => setScreenAction('shop'),
    },
    {
      id: 'open-inventory',
      label: l3(language, 'Contrôler le stock', 'Check inventory', 'مراقبة المخزون'),
      icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'scheduler',
      onClick: () => setScreenAction('scheduler'),
    },
    {
      id: 'open-orders',
      label: l3(language, 'Commandes & Tickets', 'Orders & Tickets', 'الطلبات والفواتير'),
      icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'registrations',
      onClick: () => setScreenAction('registrations'),
    },
  ];

  if (role === 'staff' || role === 'waiter' || role === 'kitchen' || role === 'cashier') {
    const isFloorOrKitchen = role === 'waiter' || role === 'kitchen';
    return (
      <HomeShell
        roleKey={role}
        quickActions={quickActions}
        dashboardTarget={role === 'kitchen' ? 'registrations' : 'shop'}
        dashboardLabel={
          role === 'kitchen'
            ? l3(language, 'Écran Cuisine', 'Kitchen Display', 'شاشة التحضير')
            : role === 'waiter'
            ? l3(language, 'Prise de Commande', 'Table Orders', 'طلبات الطاولة')
            : l3(language, 'Ouvrir la Caisse', 'Open Register', 'فتح الصندوق')
        }
        testId="home-pos-staff"
      >
        <HomeHeroRow
          ratio={CATEGORY_HOME_RATIO.pos_inventory}
          priorityTitle={l3(language, 'Tickets & Commandes', 'Recent Register Tickets', 'الطلبات الحديثة')}
          heroChildren={
            <HomeAnchorCard
              eyebrow={l3(language, 'BOUTIQUE · CAISSE', 'STORE · REGISTER', 'المتجر · الصندوق')}
              headline={
                parkedOrders.length > 0
                  ? l3(
                      language,
                      `${parkedOrders.length} PANIER${parkedOrders.length > 1 ? 'S' : ''} SUSPENDU${parkedOrders.length > 1 ? 'S' : ''}`,
                      `${parkedOrders.length} PARKED CART${parkedOrders.length > 1 ? 'S' : ''}`,
                      `${parkedOrders.length} سلال معلقة`
                    )
                  : lowStockProducts.length > 0
                  ? l3(
                      language,
                      `${lowStockProducts.length} RUPTURE${lowStockProducts.length > 1 ? 'S' : ''} STOCK`,
                      `${lowStockProducts.length} LOW STOCK`,
                      `${lowStockProducts.length} نقص مخزون`
                    )
                  : sales.length > 0
                  ? l3(
                      language,
                      `${sales.length} VENTE${sales.length > 1 ? 'S' : ''} DU JOUR`,
                      `${sales.length} TODAY SALE${sales.length > 1 ? 'S' : ''}`,
                      `${sales.length} مبيعات اليوم`
                    )
                  : l3(language, 'CAISSE OUVERTE', 'REGISTER READY', 'الصندوق جاهز')
              }
              summary={
                lowStockProducts.length > 0 || parkedOrders.length > 0
                  ? l3(
                      language,
                      `${parkedOrders.length} panier(s) suspendu(s) au comptoir et ${lowStockProducts.length} article(s) sous seuil d’alerte.`,
                      `${parkedOrders.length} parked order(s) at register and ${lowStockProducts.length} low-stock SKU(s).`,
                      `${parkedOrders.length} سلال معلقة في الصندوق و${lowStockProducts.length} أصناف منخفضة المخزون.`
                    )
                  : isFloorOrKitchen
                  ? l3(
                      language,
                      `${products.length} articles disponibles et ${sales.length} commande(s) traitée(s) ce jour.`,
                      `${products.length} menu SKUs active and ${sales.length} order(s) handled today.`,
                      `${products.length} أصناف متوفرة و${sales.length} طلبات معالجة اليوم.`
                    )
                  : l3(
                      language,
                      `Rayons approvisionnés (${products.length} articles) et ${formatMoney(totalSalesAmount, currency)} encaissés sur ${sales.length} ticket(s).`,
                      `Shelves stocked (${products.length} SKUs) and ${formatMoney(totalSalesAmount, currency)} collected across ${sales.length} ticket(s).`,
                      `المخزون متوفر (${products.length} صنف) و${formatMoney(totalSalesAmount, currency)} محصلة عبر ${sales.length} فواتير.`
                    )
              }
              stats={[
                { value: parkedOrders.length, label: l3(language, 'Suspendus', 'Parked', 'معلقة') },
                { value: sales.length, label: l3(language, 'Tickets', 'Tickets', 'الفواتير') },
                { value: lowStockProducts.length, label: l3(language, 'Stock bas', 'Low stock', 'نقص مخزون') },
              ]}
              targetScreen={role === 'kitchen' ? 'registrations' : 'shop'}
            />
          }
          priorityChildren={
            <HomePreviewCard
              config={{
                id: 'pos-orders-staff',
                tone: 'terracotta',
                title: l3(language, 'Tickets & Commandes', 'Recent Tickets', 'الطلبات الحديثة'),
                icon: <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: sales.length,
                countLabel: isFloorOrKitchen
                  ? `${sales.length} ${l3(language, 'tickets', 'tickets', 'فواتير')}`
                  : formatMoney(totalSalesAmount, currency),
                items: saleRows,
                targetScreen: 'registrations',
                emptyTitle: l3(language, 'Aucune vente enregistrée.', 'No sales recorded yet.', 'لا توجد مبيعات بعد.'),
                emptyCtaLabel: !isReadOnlyAuditor && canAccessShop ? l3(language, 'Nouvelle vente', 'New sale', 'بيع جديد') : undefined,
                onEmptyAction: !isReadOnlyAuditor && canAccessShop ? () => setScreenAction('shop') : undefined,
              }}
            />
          }
        />

        <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

        <HomeOperationalRow title={l3(language, 'Commandes & Rayon', 'Store Modules', 'المخزون والفريق')}>
          <HomeKioskCard
            config={{
              id: 'pos-register-kiosk',
              eyebrow: l3(language, 'Caisse Active', 'Active Terminal', 'الصندوق النشط'),
              title: l3(language, 'Terminal Point de Vente', 'Quick Checkout Register', 'محطة البيع السريع'),
              ctaLabel: l3(language, 'Ouvrir la Caisse', 'Launch Register', 'تشغيل الصندوق'),
              icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
              metricValue: parkedOrders.length,
              metricLabel: l3(language, 'En attente', 'Parked', 'معلقة'),
              items: parkedRows,
              targetScreen: 'shop',
            }}
          />
          {canAccessScheduler && (
            <HomePreviewCard
              config={{
                id: 'pos-stock-staff',
                tone: 'lavender',
                title: l3(language, 'État du Stock', 'Inventory Levels', 'حالة المخزون'),
                icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: products.length,
                countLabel: `${lowStockProducts.length} ${l3(language, 'critiques', 'low', 'منخفضة')}`,
                items: stockRows,
                targetScreen: 'scheduler',
                emptyTitle: l3(language, 'Catalogue vide.', 'No products in stock.', 'لا توجد منتجات.'),
                emptyCtaLabel: l3(language, 'Voir stock', 'View inventory', 'عرض المخزون'),
              }}
            />
          )}
          {canAccessShop && (
            <HomePreviewCard
              config={{
                id: 'pos-parked-staff',
                tone: 'brown',
                title: l3(language, 'Paniers Suspendus', 'Parked Orders', 'السلال المعلقة'),
                icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: parkedOrders.length,
                items: parkedRows,
                targetScreen: 'shop',
                emptyTitle: l3(language, 'Aucun panier suspendu.', 'No parked carts.', 'لا توجد سلال معلقة.'),
                emptyCtaLabel: l3(language, 'Ouvrir caisse', 'Open POS', 'فتح الصندوق'),
              }}
            />
          )}
        </HomeOperationalRow>
      </HomeShell>
    );
  }

  const ownerPriorityCard = canAccessShop ? (
    <HomePreviewCard
      config={{
        id: 'pos-parked',
        tone: 'brown',
        title: l3(language, 'Paniers Suspendus & Caisse', 'Live Register & Parked', 'الصندوق والطلبات المعلقة'),
        icon: <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: parkedOrders.length,
        countLabel: `${parkedOrders.length} ${l3(language, 'suspendus', 'parked', 'معلق')}`,
        items: parkedRows,
        targetScreen: 'shop',
        emptyTitle: l3(language, 'Aucun panier en attente.', 'No parked carts right now.', 'لا توجد سلال معلقة.'),
        emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Ouvrir la caisse', 'Open register', 'فتح الصندوق') : undefined,
      }}
    />
  ) : canAccessRegistrations ? (
    <HomePreviewCard
      config={{
        id: 'pos-orders-priority',
        tone: 'brown',
        title: l3(language, 'Commandes & Ventes', 'Orders & Receipts', 'الطلبات والمبيعات'),
        icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: sales.length,
        countLabel: `${sales.length} ${l3(language, 'ventes', 'sales', 'مبيعات')}`,
        items: saleRows,
        targetScreen: 'registrations',
        emptyTitle: l3(language, 'Aucune commande récente.', 'No recent orders.', 'لا توجد طلبات حديثة.'),
        emptyCtaLabel: l3(language, 'Voir commandes', 'View orders', 'عرض الطلبات'),
      }}
    />
  ) : null;

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget="dashboard"
      testId="home-pos-owner"
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.pos_inventory}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'BOUTIQUE & STOCKS', 'RETAIL & INVENTORY', 'المتجر والمخزون')}
            headline={
              lowStockProducts.length > 0
                ? l3(
                    language,
                    `${lowStockProducts.length} ALERTES STOCK`,
                    `${lowStockProducts.length} LOW STOCK`,
                    `${lowStockProducts.length} تنبيه مخزون`
                  )
                : sales.length > 0
                ? l3(
                    language,
                    `${sales.length} VENTES ENCAISSÉES`,
                    `${sales.length} TICKETS SOLD`,
                    `${sales.length} مبيعات محصلة`
                  )
                : products.length > 0
                ? l3(
                    language,
                    `${products.length} ARTICLES EN RAYON`,
                    `${products.length} ACTIVE SKUS`,
                    `${products.length} أصناف متوفرة`
                  )
                : l3(language, 'BOUTIQUE PRÊTE', 'STORE READY', 'المتجر جاهز')
            }
            summary={
              lowStockProducts.length > 0
                ? l3(
                    language,
                    `${lowStockProducts.length} référence(s) sous seuil d’alerte et ${formatMoney(totalSalesAmount, currency)} encaissés sur ${sales.length} ticket(s).`,
                    `${lowStockProducts.length} SKU(s) below reorder level and ${formatMoney(totalSalesAmount, currency)} collected across ${sales.length} ticket(s).`,
                    `${lowStockProducts.length} أصناف دون الحد الأدنى و${formatMoney(totalSalesAmount, currency)} محصلة عبر ${sales.length} فواتير.`
                  )
                : l3(
                    language,
                    `${products.length} référence(s) en stock sain · ${formatMoney(totalSalesAmount, currency)} encaissés sur ${sales.length} ticket(s).`,
                    `${products.length} healthy SKU(s) in stock · ${formatMoney(totalSalesAmount, currency)} collected across ${sales.length} ticket(s).`,
                    `${products.length} أصناف متوفرة في المخزون · ${formatMoney(totalSalesAmount, currency)} محصلة اليوم.`
                  )
            }
            stats={[
              { value: products.length, label: l3(language, 'Articles', 'SKUs', 'الأصناف') },
              { value: lowStockProducts.length, label: l3(language, 'Alertes stock', 'Low stock', 'نقص مخزون') },
              { value: sales.length, label: l3(language, 'Ventes jour', 'Sales', 'المبيعات') },
            ]}
            targetScreen={canAccessDashboard ? 'dashboard' : 'registrations'}
          />
        }
        priorityTitle={l3(language, 'Paniers Suspendus & Comptoir', 'Live Register & Parked', 'الصندوق والطلبات المعلقة')}
        priorityChildren={ownerPriorityCard}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Magasin', 'Store Workspaces', 'أقسام المتجر')}
        displacedPriorityCard={ownerPriorityCard}
      >
        {canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'pos-inventory',
              tone: 'terracotta',
              title: l3(language, 'Stocks & Réassort', 'Inventory & Alerts', 'المخزون والتنبيهات'),
              icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: products.length,
              countLabel: `${lowStockProducts.length} ${l3(language, 'à réapprovisionner', 'low stock', 'نقص مخزون')}`,
              items: stockRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucun article référencé.', 'No inventory items yet.', 'لا توجد أصناف.'),
              emptyCtaLabel: !isReadOnlyAuditor
                ? l3(language, 'Gérer stock', 'Manage stock', 'إدارة المخزون')
                : l3(language, 'Voir stock', 'View inventory', 'عرض المخزون'),
            }}
          />
        )}

        {canAccessRegistrations && (
          <HomePreviewCard
            config={{
              id: 'pos-orders',
              tone: 'lavender',
              title: l3(language, 'Commandes & Ventes', 'Orders & Receipts', 'الطلبات والمبيعات'),
              icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: sales.length,
              countLabel: `${sales.length} ${l3(language, 'ventes', 'sales', 'مبيعات')}`,
              items: saleRows,
              targetScreen: 'registrations',
              emptyTitle: l3(language, 'Aucune commande récente.', 'No recent orders.', 'لا توجد طلبات حديثة.'),
              emptyCtaLabel: l3(language, 'Voir commandes', 'View orders', 'عرض الطلبات'),
            }}
          />
        )}

        {canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'pos-finance',
              tone: 'brown',
              title: l3(language, 'Trésorerie & Clôture', 'Finance & Z-Close', 'المالية وإغلاق الصندوق'),
              icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: sales.length,
              countLabel: formatMoney(totalSalesAmount, currency),
              items: saleRows.slice(0, 3),
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucun encaissement à afficher.', 'No financial entries yet.', 'لا توجد قيود مالية.'),
              emptyCtaLabel: l3(language, 'Ouvrir finance', 'Open finance', 'فتح المالية'),
            }}
          />
        )}

        {canAccessHistory && (
          <HomePreviewCard
            config={{
              id: 'pos-ledger-staff',
              tone: 'lavender',
              title: l3(language, 'Journal & Équipe Caisse', 'Ledger & Store Team', 'السجل وفريق المتجر'),
              icon: <History size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: staff.length,
              countLabel: `${staff.filter((s) => s.isClockedInToday).length} ${l3(language, 'en caisse', 'on shift', 'في الخدمة')}`,
              items: staff.slice(0, 3).map((st) => ({
                id: st.id,
                primary: st.fullName,
                secondary: st.assignedRegisterId || st.role,
                trailing: st.isClockedInToday ? l3(language, 'En poste', 'Active', 'نشط') : l3(language, 'Fermé', 'Off', 'مغلق'),
                statusTone: st.isClockedInToday ? 'positive' : 'neutral',
              })),
              targetScreen: 'history',
              emptyTitle: l3(language, 'Aucun journal actif.', 'No ledger logs yet.', 'لا توجد سجلات.'),
              emptyCtaLabel: l3(language, 'Ouvrir journal', 'Open ledger', 'فتح السجل'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 4. EDUCATION & TRAINING (education_cohort) — 4-Row Bento Home
// ============================================================================
export const EducationHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessWebsite = useCanAccessScreen('website');
  const canAccessFinance = useCanAccessScreen('finance');
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const {
    role,
    currency,
    branchName,
    students,
    cohorts,
    sessions,
    admissions,
    enrollments,
  } = useAtriumSelector(
    (s) => ({
      role: s.activeEducationRole || 'owner',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Académie',
      students: selectCurrentEduStudentsFromState(s),
      cohorts: selectCurrentEduCohortsFromState(s),
      sessions: selectCurrentEduSessionsFromState(s),
      admissions: selectCurrentEduAdmissionsFromState(s),
      enrollments: selectCurrentEduEnrollmentsFromState(s),
    }),
    shallowEqualObjects
  );

  const outstandingTuition = useMemo(
    () => enrollments.reduce((sum, e) => sum + (e.balanceDue || 0), 0),
    [enrollments]
  );

  const sessionRows: HomePreviewRow[] = useMemo(
    () =>
      sessions.slice(0, 4).map((ses) => ({
        id: ses.id,
        primary: ses.cohortName,
        secondary: [ses.instructorName, ses.classroomName || 'Salle', ses.date].filter(Boolean).join(' · '),
        trailing: `${ses.startTime}–${ses.endTime}`,
        statusTone: ses.status === 'InProgress' ? 'positive' : ses.status === 'Cancelled' ? 'danger' : 'warning',
      })),
    [sessions]
  );

  const studentRows: HomePreviewRow[] = useMemo(
    () =>
      students.slice(0, 4).map((st) => ({
        id: st.id,
        primary: st.fullName,
        secondary: [st.schoolGrade || st.phone, st.attendanceRatePercent !== undefined ? `${st.attendanceRatePercent}%` : '']
          .filter(Boolean)
          .join(' · '),
        trailing: st.status,
        statusTone: st.status === 'Active' ? 'positive' : st.status === 'Suspended' ? 'danger' : 'neutral',
      })),
    [students]
  );

  const cohortRows: HomePreviewRow[] = useMemo(
    () =>
      cohorts.slice(0, 3).map((co) => ({
        id: co.id,
        primary: co.name,
        secondary: [co.courseTitle, co.scheduleSummary].filter(Boolean).join(' · '),
        trailing: `${co.enrolledCount}/${co.maxStudents}`,
        statusTone: co.status === 'InProgress' ? 'positive' : co.status === 'Enrolling' ? 'warning' : 'neutral',
      })),
    [cohorts]
  );

  const admissionRows: HomePreviewRow[] = useMemo(
    () =>
      admissions.slice(0, 3).map((ad) => ({
        id: ad.id,
        primary: ad.studentName,
        secondary: [ad.desiredCourseTitle, ad.phone].filter(Boolean).join(' · '),
        trailing: ad.stage,
        statusTone: ad.stage === 'Admitted' || ad.stage === 'Enrolled' ? 'positive' : ad.stage === 'Declined' ? 'danger' : 'warning',
      })),
    [admissions]
  );

  const historique = useMemo(
    () =>
      buildEducationHistorique({
        language,
        currency,
        branchName,
        role,
        sessions,
        admissions,
        enrollments,
        cohorts,
        students,
      }),
    [language, currency, branchName, role, sessions, admissions, enrollments, cohorts, students]
  );

  const quickActions: HomeQuickAction[] = [
    {
      id: 'edu-timetable',
      label: l3(language, 'Emploi du temps', 'Timetable', 'الجدول الزمني'),
      icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'scheduler',
      onClick: () => setScreenAction('scheduler'),
    },
    {
      id: 'edu-admissions',
      label: l3(language, 'Nouvelle admission', 'New admission', 'طلب قبول جديد'),
      icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'website',
      onClick: () => openWebsiteInboxAction('admissions'),
    },
    {
      id: 'edu-cohorts',
      label: l3(language, 'Cohortes & Groupes', 'Cohorts & Batches', 'الأفواج والدورات'),
      icon: <GraduationCap size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'shop',
      onClick: () => setScreenAction('shop'),
    },
  ];

  if (role === 'staff' || role === 'instructor') {
    return (
      <HomeShell
        roleKey={role}
        quickActions={quickActions}
        dashboardTarget="analytics"
        dashboardLabel={l3(language, 'Kiosque Appel', 'Roll Call Kiosk', 'نداء الحضور')}
        testId="home-education-staff"
      >
        <HomeHeroRow
          ratio={CATEGORY_HOME_RATIO.education_cohort}
          priorityTitle={l3(language, 'Emploi du Temps', 'Today Sessions', 'جدول الحصص')}
          heroChildren={
            <HomeAnchorCard
              eyebrow={l3(language, 'ACADÉMIE · ENSEIGNANT', 'ACADEMY · INSTRUCTOR', 'الأكاديمية · الأستاذ')}
              headline={
                sessions.length > 0
                  ? l3(language, `${sessions.length} SÉANCES`, `${sessions.length} SESSIONS`, `${sessions.length} حصص`)
                  : cohorts.length > 0
                  ? l3(language, `${cohorts.length} COHORTES`, `${cohorts.length} COHORTS`, `${cohorts.length} أفواج`)
                  : students.length > 0
                  ? l3(language, `${students.length} APPRENANTS`, `${students.length} STUDENTS`, `${students.length} طلبة`)
                  : l3(language, 'CLASSE PRÊTE', 'CLASS READY', 'القاعة جاهزة')
              }
              summary={
                sessions.length > 0
                  ? l3(
                      language,
                      `${sessions.length} séance(s) programmée(s) pour ${cohorts.length} cohorte(s) et ${students.length} apprenant(s).`,
                      `${sessions.length} scheduled session(s) across ${cohorts.length} cohort(s) and ${students.length} learner(s).`,
                      `${sessions.length} حصص مبرمجة عبر ${cohorts.length} أفواج و${students.length} طلبة.`
                    )
                  : l3(
                      language,
                      `Emploi du temps calme. ${students.filter((s) => s.status === 'Active').length} apprenant(s) actif(s) dans ${cohorts.length} cohorte(s).`,
                      `Timetable clear. ${students.filter((s) => s.status === 'Active').length} active student(s) in ${cohorts.length} cohort(s).`,
                      `الجدول هادئ. ${students.filter((s) => s.status === 'Active').length} طالب نشط في ${cohorts.length} أفواج.`
                    )
              }
              stats={[
                { value: sessions.length, label: l3(language, 'Séances', 'Sessions', 'الحصص') },
                { value: students.length, label: l3(language, 'Apprenants', 'Students', 'الطلبة') },
                { value: cohorts.length, label: l3(language, 'Cohortes', 'Cohorts', 'الأفواج') },
              ]}
              targetScreen="analytics"
            />
          }
          priorityChildren={
            <HomePreviewCard
              config={{
                id: 'edu-sessions-staff',
                tone: 'terracotta',
                title: l3(language, 'Emploi du Temps', 'Timetable', 'جدول الحصص'),
                icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: sessions.length,
                countLabel: `${sessions.length} ${l3(language, 'cours', 'classes', 'حصص')}`,
                items: sessionRows,
                targetScreen: 'scheduler',
                emptyTitle: l3(language, 'Aucune séance planifiée.', 'No sessions scheduled.', 'لا توجد حصص.'),
                emptyCtaLabel: l3(language, 'Voir planning', 'View schedule', 'عرض الجدول'),
              }}
            />
          }
        />

        <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

        <HomeOperationalRow title={l3(language, 'Classes & Apprenants', 'Classes & Learners', 'الأفواج والطلبة')}>
          <HomeKioskCard
            config={{
              id: 'edu-rollcall-kiosk',
              eyebrow: l3(language, 'Feuille de Présence', 'Roll Call Live', 'كشف الحضور'),
              title: l3(language, 'Appel & Pointage de Classe', 'Class Roll Call Kiosk', 'تسجيل حضور الطلبة'),
              ctaLabel: l3(language, 'Faire l’appel', 'Launch Roll Call', 'فتح نداء الحضور'),
              icon: <Award size={20} strokeWidth={1.8} aria-hidden="true" />,
              metricValue: sessions.length,
              metricLabel: l3(language, 'Séances', 'Sessions', 'حصص'),
              items: sessionRows.slice(0, 3),
              targetScreen: 'analytics',
            }}
          />
          <HomePreviewCard
            config={{
              id: 'edu-students-staff',
              tone: 'lavender',
              title: l3(language, 'Apprenants', 'Students', 'الطلبة'),
              icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: students.length,
              countLabel: `${students.filter((s) => s.status === 'Active').length} ${l3(language, 'actifs', 'active', 'نشط')}`,
              items: studentRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun étudiant inscrit.', 'No students enrolled.', 'لا يوجد طلبة.'),
              emptyCtaLabel: l3(language, 'Voir liste', 'View students', 'عرض الطلبة'),
            }}
          />
          <HomePreviewCard
            config={{
              id: 'edu-cohorts-staff',
              tone: 'brown',
              title: l3(language, 'Cohortes & Programmes', 'Cohorts & Batches', 'الأفواج والبرامج'),
              icon: <GraduationCap size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: cohorts.length,
              items: cohortRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Aucune cohorte active.', 'No cohorts created.', 'لا توجد أفواج بعد.'),
              emptyCtaLabel: l3(language, 'Voir cohortes', 'Open cohorts', 'عرض الأفواج'),
            }}
          />
        </HomeOperationalRow>
      </HomeShell>
    );
  }

  const ownerPriorityCard = canAccessScheduler ? (
    <HomePreviewCard
      config={{
        id: 'edu-sessions',
        tone: 'brown',
        title: l3(language, 'Emploi du Temps', 'Timetable & Rooms', 'جدول الحصص والقاعات'),
        icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: sessions.length,
        countLabel: `${sessions.length} ${l3(language, 'séances', 'sessions', 'حصص')}`,
        items: sessionRows,
        targetScreen: 'scheduler',
        emptyTitle: l3(language, 'Aucune séance planifiée.', 'No sessions yet.', 'لا توجد حصص بعد.'),
        emptyCtaLabel: !isReadOnlyAuditor
          ? l3(language, 'Planifier', 'Open timetable', 'فتح الجدول')
          : l3(language, 'Voir planning', 'Open timetable', 'عرض الجدول'),
      }}
    />
  ) : null;

  return (
    <HomeShell
      roleKey="owner"
      quickActions={isReadOnlyAuditor ? quickActions.filter((q) => q.id !== 'edu-admissions') : quickActions}
      dashboardTarget="dashboard"
      testId="home-education-owner"
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.education_cohort}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'ACADÉMIE & COHORTES', 'ACADEMY & COHORTS', 'الأكاديمية والأفواج')}
            headline={
              admissions.length > 0
                ? l3(
                    language,
                    `${admissions.length} ADMISSIONS`,
                    `${admissions.length} ADMISSIONS`,
                    `${admissions.length} طلبات قبول`
                  )
                : outstandingTuition > 0
                ? l3(
                    language,
                    `${enrollments.filter((e) => (e.balanceDue || 0) > 0).length} ÉCHÉANCES DUES`,
                    `${enrollments.filter((e) => (e.balanceDue || 0) > 0).length} TUITION DUE`,
                    `${enrollments.filter((e) => (e.balanceDue || 0) > 0).length} أقساط مستحقة`
                  )
                : cohorts.length > 0
                ? l3(
                    language,
                    `${cohorts.length} COHORTES ACTIVES`,
                    `${cohorts.length} ACTIVE COHORTS`,
                    `${cohorts.length} أفواج نشطة`
                  )
                : students.length > 0
                ? l3(
                    language,
                    `${students.length} APPRENANTS`,
                    `${students.length} STUDENTS`,
                    `${students.length} طلبة`
                  )
                : l3(language, 'ACADÉMIE PRÊTE', 'ACADEMY READY', 'الأكاديمية جاهزة')
            }
            summary={
              admissions.length > 0 || outstandingTuition > 0
                ? l3(
                    language,
                    `${admissions.length} dossier(s) d’admission et ${formatMoney(outstandingTuition, currency)} de frais de scolarité à recouvrer.`,
                    `${admissions.length} admission file(s) and ${formatMoney(outstandingTuition, currency)} in pending tuition balances.`,
                    `${admissions.length} ملفات قبول و${formatMoney(outstandingTuition, currency)} مستحقات دراسة قيد التحصيل.`
                  )
                : l3(
                    language,
                    `Scolarité à jour · ${students.length} apprenant(s) actif(s) répartis sur ${cohorts.length} cohorte(s) et ${sessions.length} séance(s).`,
                    `Tuition up to date · ${students.length} active student(s) across ${cohorts.length} cohort(s) and ${sessions.length} session(s).`,
                    `الأقساط منتظمة · ${students.length} طالب في ${cohorts.length} أفواج و${sessions.length} حصص.`
                  )
            }
            stats={[
              { value: students.length, label: l3(language, 'Apprenants', 'Students', 'الطلبة') },
              { value: cohorts.length, label: l3(language, 'Cohortes', 'Cohorts', 'الأفواج') },
              {
                value: admissions.length > 0 ? admissions.length : sessions.length,
                label:
                  admissions.length > 0
                    ? l3(language, 'Admissions', 'Admissions', 'القبول')
                    : l3(language, 'Séances', 'Sessions', 'الحصص'),
              },
            ]}
            targetScreen={canAccessDashboard ? 'dashboard' : 'scheduler'}
          />
        }
        priorityTitle={l3(language, 'Emploi du Temps & Salles', 'Today Class Schedule', 'جدول الحصص اليوم')}
        priorityChildren={ownerPriorityCard}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Académie', 'Academy Workspaces', 'أقسام الأكاديمية')}
        displacedPriorityCard={ownerPriorityCard}
      >
        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'edu-students',
              tone: 'terracotta',
              title: l3(language, 'Étudiants & Dossiers', 'Students Roster', 'سجل الطلبة'),
              icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: students.length,
              countLabel: `${students.filter((s) => s.status === 'Active').length} ${l3(language, 'actifs', 'active', 'نشط')}`,
              items: studentRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun apprenant enregistré.', 'No students yet.', 'لا يوجد طلبة مسجلون.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Inscrire un élève', 'Add student', 'إضافة طالب') : undefined,
            }}
          />
        )}

        {canAccessShop && (
          <HomePreviewCard
            config={{
              id: 'edu-cohorts',
              tone: 'lavender',
              title: l3(language, 'Cohortes & Programmes', 'Cohorts & Batches', 'الأفواج والبرامج'),
              icon: <GraduationCap size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: cohorts.length,
              countLabel: `${cohorts.filter((c) => c.status === 'InProgress').length} ${l3(language, 'en cours', 'live', 'جارية')}`,
              items: cohortRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Aucune cohorte active.', 'No cohorts created.', 'لا توجد أفواج بعد.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Créer cohorte', 'Create cohort', 'إنشاء فوج') : undefined,
            }}
          />
        )}

        {canAccessWebsite && (
          <HomePreviewCard
            config={{
              id: 'edu-admissions',
              tone: 'brown',
              title: l3(language, 'Admissions & Tests', 'Admissions Pipeline', 'طلبات التسجيل'),
              icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: admissions.length,
              countLabel: `${admissions.length} ${l3(language, 'candidats', 'applicants', 'مترشح')}`,
              items: admissionRows,
              targetScreen: 'website',
              onNavigate: () => openWebsiteInboxAction('admissions'),
              emptyTitle: l3(language, 'Aucune demande d’admission.', 'No admission leads.', 'لا توجد طلبات قبول.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouvelle candidature', 'Add applicant', 'إضافة مترشح') : undefined,
            }}
          />
        )}

        {canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'edu-finance',
              tone: 'lavender',
              title: l3(language, 'Scolarité & Échéances', 'Tuition & Finance', 'الرسوم والأقساط'),
              icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: formatMoney(outstandingTuition, currency),
              countLabel: l3(language, 'Reste dû', 'Balance due', 'المتبقي'),
              items: enrollments.slice(0, 3).map((en) => ({
                id: en.id,
                primary: en.studentName,
                secondary: en.cohortName,
                trailing: formatMoney(en.balanceDue, currency),
                statusTone: en.paymentStatus === 'Paid' ? 'positive' : en.paymentStatus === 'Overdue' ? 'danger' : 'warning',
              })),
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucune échéance scolaire.', 'No tuition records.', 'لا توجد سجلات رسوم.'),
              emptyCtaLabel: l3(language, 'Ouvrir finance', 'Open finance', 'فتح المالية'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};
