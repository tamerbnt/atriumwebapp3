import React, { useMemo } from 'react';
import {
  Briefcase,
  Calendar,
  FileText,
  Scale,
  BookOpen,
  Landmark,
  Lock,
  Package,
  Truck,
  Boxes,
  CreditCard,
  HardHat,
  ClipboardList,
  Clock,
  Sprout,
  Layers,
  Wallet,
  CheckCircle2,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  setScreenAction,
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
  HomePreviewCardConfig,
  CATEGORY_HOME_RATIO,
  l3,
} from '../../common/home';
import { useLegalData } from '../legal/legalData';
import { useLogisticsData } from '../logistics/logisticsData';
import { useContractorData } from '../contractor/contractorData';
import { useAgricultureData } from '../agriculture/agricultureData';
import type { HomeViewProps } from './CoreServiceHomeViews';
import {
  buildAgricultureHistorique,
  buildContractorHistorique,
  buildLegalHistorique,
  buildLogisticsHistorique,
} from './homeActivityAdapters';

// ============================================================================
// 13. LEGAL & ACCOUNTING CABINETS (legal_accounting) — 4-Row Bento Home (42 / 58)
// ============================================================================
export const LegalHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessRegistrations = useCanAccessScreen('registrations');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName } = useAtriumSelector(
    (s) => ({
      role: s.activeLegalRole || 'avocat_associe',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Cabinet',
    }),
    shallowEqualObjects
  );

  const {
    matters,
    hearings,
    deadlines,
    notaryDeeds,
    escrowAccounts,
    scfEntries,
    cashReceipts,
  } = useLegalData();

  const urgentDeadlines = useMemo(
    () =>
      deadlines.filter((d) => d.status === 'critical' || d.status === 'approaching').length,
    [deadlines]
  );

  const matterRows: HomePreviewRow[] = useMemo(
    () =>
      matters.slice(0, 4).map((m) => ({
        id: m.id,
        primary: `${m.matterNumber} · ${language === 'ar' && m.titleAr ? m.titleAr : m.title}`,
        secondary: [
          language === 'ar' && m.clientNameAr ? m.clientNameAr : m.clientName,
          m.courtJurisdiction,
        ]
          .filter(Boolean)
          .join(' · '),
        trailing: formatMoney(m.retainerAmountDzd, currency),
        statusTone:
          m.status === 'Closed'
            ? 'neutral'
            : m.status === 'PendingHearing'
            ? 'warning'
            : 'positive',
      })),
    [matters, currency, language]
  );

  const hearingRows: HomePreviewRow[] = useMemo(
    () =>
      hearings.slice(0, 4).map((h) => ({
        id: h.id,
        primary:
          (language === 'ar' && h.matterTitleAr ? h.matterTitleAr : h.matterTitle) ||
          h.matterNumber ||
          'Audience',
        secondary: [h.courtName, h.hearingDate, h.hearingTime].filter(Boolean).join(' · '),
        trailing: h.chamber || h.status || '',
        statusTone:
          h.status === 'Postponed' ? 'warning' : h.status === 'Ruled' ? 'positive' : 'neutral',
      })),
    [hearings, language]
  );

  const deedRows: HomePreviewRow[] = useMemo(
    () =>
      notaryDeeds.slice(0, 4).map((d) => ({
        id: d.id,
        primary: `${d.repertoireNumber} · ${language === 'ar' && d.titleAr ? d.titleAr : d.title}`,
        secondary: [d.parties?.vendorName, d.parties?.purchaserName].filter(Boolean).join(' → '),
        trailing: formatMoney(d.transactionValueDzd, currency),
        statusTone: d.status === 'publie_conservation' ? 'positive' : 'warning',
      })),
    [notaryDeeds, currency, language]
  );

  const escrowRows: HomePreviewRow[] = useMemo(
    () =>
      escrowAccounts.slice(0, 4).map((e) => ({
        id: e.id,
        primary: `${e.matterReference} · ${e.clientName}`,
        secondary: e.beneficiaryName,
        trailing: formatMoney(e.currentBalanceDzd, currency),
        statusTone: e.isLocked ? 'warning' : 'positive',
      })),
    [escrowAccounts, currency]
  );

  const deadlineRows: HomePreviewRow[] = useMemo(
    () =>
      deadlines.slice(0, 4).map((dl) => ({
        id: dl.id,
        primary: `${dl.caseNumber} · ${dl.recourseType}`,
        secondary: [dl.courtJurisdiction, dl.terminalExpiryDate].filter(Boolean).join(' · '),
        trailing: dl.status,
        statusTone:
          dl.status === 'critical'
            ? 'danger'
            : dl.status === 'approaching'
            ? 'warning'
            : 'positive',
      })),
    [deadlines]
  );

  const scfRows: HomePreviewRow[] = useMemo(
    () =>
      scfEntries.slice(0, 4).map((s) => ({
        id: s.id,
        primary: `${s.entryNumber} · ${s.libelle}`,
        secondary: [s.journalCode, s.date].join(' · '),
        trailing: formatMoney(s.totalDebitDzd, currency),
        statusTone: s.status === 'validated' ? 'positive' : 'warning',
      })),
    [scfEntries, currency]
  );

  const receiptRows: HomePreviewRow[] = useMemo(
    () =>
      cashReceipts.slice(0, 4).map((r) => ({
        id: r.id,
        primary: `${r.receiptNumber} · ${r.clientName}`,
        secondary: [r.matterTitle, r.paymentMethod].filter(Boolean).join(' · '),
        trailing: formatMoney(r.netCollectedDzd, currency),
        statusTone: 'positive',
      })),
    [cashReceipts, currency]
  );

  const historique = useMemo(
    () =>
      buildLegalHistorique({
        language,
        currency,
        branchName,
        role,
        hearings,
        deadlines,
        matters,
        notaryDeeds,
        scfEntries,
        cashReceipts,
        escrowAccounts,
      }),
    [
      language,
      currency,
      branchName,
      role,
      hearings,
      deadlines,
      matters,
      notaryDeeds,
      scfEntries,
      cashReceipts,
      escrowAccounts,
    ]
  );

  const isNotary = role === 'notaire_titulaire';
  const isAccountant = role === 'expert_comptable';
  const isSecretary = role === 'secretaire_caisse';

  const quickActions: HomeQuickAction[] = [
    ...(canAccessMembers
      ? [
          {
            id: 'legal-matters',
            label: isNotary
              ? l3(language, 'Répertoire des Actes', 'Deeds Registry', 'سجل العقود')
              : l3(language, 'Dossiers & Affaires', 'Active Matters', 'الملفات والقضايا'),
            icon: <Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => setScreenAction('members'),
          },
        ]
      : []),
    ...(canAccessScheduler
      ? [
          {
            id: 'legal-hearings',
            label: isNotary
              ? l3(language, 'Conservation Foncière', 'Land Registry', 'المحافظة العقارية')
              : isAccountant
              ? l3(language, 'Échéances Fiscales G50', 'Tax Calendar', 'المواعيد الجبائية')
              : l3(language, 'Rôle des Audiences', 'Court Hearings', 'جدول الجلسات'),
            icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
    ...(canAccessFinance
      ? [
          {
            id: 'legal-trust',
            label: isNotary
              ? l3(language, 'Comptes Séquestre', 'Escrow Accounts', 'حسابات الودائع')
              : l3(language, 'Honoraires & Caisse', 'Trust & Cashier', 'الأتعاب والصندوق'),
            icon: <Scale size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'finance' as const,
            onClick: () => setScreenAction('finance'),
          },
        ]
      : []),
  ];

  const legalPriorityTarget = isNotary && canAccessFinance
    ? ('finance' as const)
    : canAccessScheduler
    ? ('scheduler' as const)
    : canAccessMembers
    ? ('members' as const)
    : ('dashboard' as const);

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'legal-deadlines',
        tone: 'brown',
        title: isNotary
          ? l3(language, 'Comptes Séquestre', 'Escrow Accounts', 'حسابات الضمان')
          : l3(language, 'Délais de Recours CPCA', 'Statutory Deadlines', 'آجال الطعن القانونية'),
        icon: isNotary ? <Lock size={20} strokeWidth={1.8} aria-hidden="true" /> : <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: isNotary ? escrowAccounts.length : deadlines.length,
        items: isNotary ? escrowRows : deadlineRows,
        targetScreen: legalPriorityTarget,
        emptyTitle: l3(language, 'Aucune échéance urgente.', 'No urgent deadlines.', 'لا توجد مواعيد طارئة.'),
        emptyCtaLabel: l3(language, 'Ouvrir suivi', 'Open schedule', 'فتح المتابعة'),
      }}
    />
  );

  const legalHomeTarget = isSecretary && canAccessFinance
    ? ('finance' as const)
    : canAccessDashboard
    ? ('dashboard' as const)
    : legalPriorityTarget;

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={legalHomeTarget}
      dashboardLabel={
        isSecretary
          ? l3(language, 'Caisse & Formalités', 'Cashier & Desk', 'الصندوق والاستقبال')
          : undefined
      }
      setupOverrides={{ legalMatters: matters }}
      testId={`home-legal-${role}`}
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.legal_accounting}
        heroChildren={
          <HomeAnchorCard
            eyebrow={
              isNotary
                ? l3(language, 'ÉTUDE NOTARIALE', 'NOTARY CHAMBERS', 'مكتب التوثيق')
                : isAccountant
                ? l3(language, 'CABINET COMPTABLE SCF', 'ACCOUNTING FIRM', 'مكتب المحاسبة')
                : l3(language, 'CABINET & CONTENTIEUX', 'LAW CHAMBERS', 'مكتب المحاماة')
            }
            headline={
              isNotary
                ? notaryDeeds.length > 0
                  ? l3(
                      language,
                      `${notaryDeeds.length} ACTES NOTARIÉS`,
                      `${notaryDeeds.length} NOTARY DEEDS`,
                      `${notaryDeeds.length} عقود موثقة`
                    )
                  : l3(language, 'RÉPERTOIRE PRÊT', 'DEEDS READY', 'السجل جاهز')
                : isAccountant
                ? scfEntries.length > 0
                  ? l3(
                      language,
                      `${scfEntries.length} ÉCRITURES SCF`,
                      `${scfEntries.length} SCF ENTRIES`,
                      `${scfEntries.length} قيود محاسبية`
                    )
                  : l3(language, 'COMPTABILITÉ À JOUR', 'LEDGER READY', 'المحاسبة منتظمة')
                : isSecretary
                ? cashReceipts.length > 0
                  ? l3(
                      language,
                      `${cashReceipts.length} REÇUS CAISSE`,
                      `${cashReceipts.length} RECEIPTS`,
                      `${cashReceipts.length} وصولات`
                    )
                  : l3(language, 'ACCUEIL & CAISSE PRÊTS', 'DESK READY', 'الاستقبال جاهز')
                : urgentDeadlines > 0
                ? l3(
                    language,
                    `${urgentDeadlines} DÉLAIS CPCA`,
                    `${urgentDeadlines} URGENT CPCA`,
                    `${urgentDeadlines} آجال حرجة`
                  )
                : matters.length > 0
                ? l3(
                    language,
                    `${matters.length} DOSSIERS ACTIFS`,
                    `${matters.length} ACTIVE MATTERS`,
                    `${matters.length} ملفات نشطة`
                  )
                : l3(language, 'CABINET PRÊT', 'CHAMBERS READY', 'المكتب جاهز')
            }
            summary={
              isNotary
                ? l3(
                    language,
                    `${notaryDeeds.length} acte(s) au répertoire, ${escrowAccounts.length} compte(s) séquestre et ${matters.length} dossier(s) actif(s).`,
                    `${notaryDeeds.length} registered deed(s), ${escrowAccounts.length} escrow account(s), and ${matters.length} active matter(s).`,
                    `${notaryDeeds.length} عقود مقيدة، ${escrowAccounts.length} حسابات ضمان و${matters.length} ملفات نشطة.`
                  )
                : isSecretary
                ? l3(
                    language,
                    `${cashReceipts.length} encaissement(s) enregistré(s), ${hearings.length} audience(s) et ${matters.length} dossier(s) en cours.`,
                    `${cashReceipts.length} cashier receipt(s), ${hearings.length} hearing(s), and ${matters.length} active matter(s).`,
                    `${cashReceipts.length} وصولات، ${hearings.length} جلسات و${matters.length} ملفات.`
                  )
                : l3(
                    language,
                    `${matters.length} dossier(s) actif(s), ${hearings.length} audience(s) au rôle et ${urgentDeadlines} délai(s) critique(s) CPCA.`,
                    `${matters.length} active matter(s), ${hearings.length} hearing(s), and ${urgentDeadlines} critical deadline(s).`,
                    `${matters.length} ملفات نشطة، ${hearings.length} جلسات و${urgentDeadlines} آجال حرجة.`
                  )
            }
            stats={
              isNotary
                ? [
                    { value: notaryDeeds.length, label: l3(language, 'Actes', 'Deeds', 'العقود') },
                    { value: escrowAccounts.length, label: l3(language, 'Séquestres', 'Escrow', 'الودائع') },
                    { value: matters.length, label: l3(language, 'Dossiers', 'Matters', 'الملفات') },
                  ]
                : [
                    { value: matters.length, label: l3(language, 'Dossiers', 'Matters', 'الملفات') },
                    { value: hearings.length, label: l3(language, 'Audiences', 'Hearings', 'الجلسات') },
                    {
                      value: isAccountant
                        ? scfEntries.length
                        : isSecretary
                        ? cashReceipts.length
                        : urgentDeadlines,
                      label: isAccountant
                        ? l3(language, 'Écritures SCF', 'SCF entries', 'القيود')
                        : isSecretary
                        ? l3(language, 'Reçus', 'Receipts', 'الوصولات')
                        : l3(language, 'CPCA urgents', 'Urgent CPCA', 'آجال حرجة'),
                    },
                  ]
            }
            targetScreen={legalHomeTarget}
          />
        }
        priorityTitle={
          isNotary
            ? l3(language, 'Comptes Séquestre Actifs', 'Active Escrow Accounts', 'حسابات الضمان النشطة')
            : l3(language, 'Délais de Recours CPCA', 'Statutory Deadlines CPCA', 'آجال الطعن القانونية')
        }
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces du Cabinet', 'Cabinet Spaces', 'أقسام المكتب')}
        displacedPriorityCard={priorityCardNode}
      >
        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'legal-matters',
              tone: 'terracotta',
              title: isNotary
                ? l3(language, 'Répertoire des Actes', 'Notary Deeds Registry', 'فهرس العقود')
                : isAccountant
                ? l3(language, 'Mandats & Sociétés', 'Client Mandates', 'الشركات الموكلة')
                : l3(language, 'Dossiers & Contentieux', 'Matters & Cases', 'القضايا والملفات'),
              icon: isNotary ? <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" /> : <Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: isNotary ? notaryDeeds.length : matters.length,
              items: isNotary ? deedRows : matterRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun dossier ouvert.', 'No active matters.', 'لا توجد ملفات.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouveau dossier', 'Open registry', 'فتح السجل') : undefined,
            }}
          />
        )}

        {canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'legal-hearings',
              tone: 'lavender',
              title: isNotary
                ? l3(language, 'Conservation & Cadastre', 'Land & Registry', 'الشهر العقاري')
                : isAccountant
                ? l3(language, 'Échéances G50 & Bilans', 'Tax & Audit Dates', 'مواعيد الجباية')
                : l3(language, 'Audiences & Rôles', 'Court Calendar', 'جدول الجلسات'),
              icon: isNotary ? <Landmark size={20} strokeWidth={1.8} aria-hidden="true" /> : <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: hearings.length,
              items: hearingRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucune audience planifiée.', 'No scheduled hearings.', 'لا توجد جلسات.'),
              emptyCtaLabel: l3(language, 'Voir calendrier', 'Open calendar', 'فتح التقويم'),
            }}
          />
        )}

        {canAccessRegistrations && (
          <HomePreviewCard
            config={{
              id: 'legal-vault',
              tone: 'brown',
              title: isSecretary
                ? l3(language, 'Accueil & Dépôts', 'Client Intake & Filing', 'الاستقبال والإيداع')
                : l3(language, 'Coffre & Pièces', 'Document Vault', 'أرشيف المستندات'),
              icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: isSecretary
                ? cashReceipts.length
                : isAccountant
                ? scfEntries.length
                : notaryDeeds.length + matters.length,
              items: isSecretary
                ? receiptRows
                : isAccountant
                ? scfRows
                : deedRows.slice(0, 3),
              targetScreen: 'registrations',
              emptyTitle: isSecretary
                ? l3(language, 'Aucun dépôt enregistré.', 'No filing deposits.', 'لا توجد إيداعات.')
                : l3(language, 'Aucun document archivé.', 'No archived files.', 'لا توجد وثائق.'),
              emptyCtaLabel: isSecretary
                ? l3(language, 'Ouvrir dépôts', 'Open filing', 'فتح الإيداع')
                : l3(language, 'Ouvrir coffre', 'Open vault', 'فتح الأرشيف'),
            }}
          />
        )}

        {canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'legal-finance',
              tone: 'sage',
              title: isAccountant
                ? l3(language, 'Grand Livre SCF', 'SCF General Ledger', 'اليومية العامة SCF')
                : l3(language, 'Honoraires, Séquestre & Caisse', 'Trust & Cashier', 'الأتعاب والصندوق'),
              icon: <Scale size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: isAccountant ? scfEntries.length : cashReceipts.length,
              items: isAccountant ? scfRows : receiptRows,
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucune écriture comptable.', 'No accounting entries.', 'لا توجد قيود مالية.'),
              emptyCtaLabel: l3(language, 'Ouvrir caisse', 'Open trust desk', 'فتح المالية'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 14. LOGISTICS & COURIER DISPATCH (logistics_delivery) — 4-Row Bento Home (44 / 56)
// ============================================================================
export const LogisticsHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const canAccessRegistrations = useCanAccessScreen('registrations');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName } = useAtriumSelector(
    (s) => ({
      role: s.activeLogisticsRole || 'gerant',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Hub',
    }),
    shallowEqualObjects
  );

  const { shipments, bags, manifests, discharges, remittances } = useLogisticsData();

  const totalPendingCod = useMemo(
    () =>
      shipments
        .filter((s) => s.status !== 'Returned' && s.status !== 'Cancelled')
        .reduce((sum, s) => sum + (s.codAmountDzd || 0), 0),
    [shipments]
  );

  const outForDeliveryCount = useMemo(
    () => shipments.filter((s) => s.status === 'OutForDelivery').length,
    [shipments]
  );

  const shipmentRows: HomePreviewRow[] = useMemo(
    () =>
      shipments.slice(0, 4).map((s) => ({
        id: s.id,
        primary: `${s.trackingCode} · ${s.recipientName}`,
        secondary: [s.destinationWilaya, s.merchantName, s.deliveryMode]
          .filter(Boolean)
          .join(' · '),
        trailing: formatMoney(s.codAmountDzd, currency),
        statusTone:
          s.status === 'Delivered'
            ? 'positive'
            : s.status === 'Returned' || s.status === 'Postponed'
            ? 'danger'
            : 'warning',
      })),
    [shipments, currency]
  );

  const manifestRows: HomePreviewRow[] = useMemo(
    () =>
      manifests.slice(0, 4).map((m) => ({
        id: m.id,
        primary: `${m.manifestNumber} · ${m.driverName}`,
        secondary: [m.zoneWilaya, m.vehiclePlate, `${m.totalShipmentsCount} colis`]
          .filter(Boolean)
          .join(' · '),
        trailing: formatMoney(m.totalCodExpectedDzd, currency),
        statusTone: m.status === 'Reconciled' ? 'positive' : 'warning',
      })),
    [manifests, currency]
  );

  const bagRows: HomePreviewRow[] = useMemo(
    () =>
      bags.slice(0, 4).map((b) => ({
        id: b.id,
        primary: `${b.bagCode} · #${b.securitySealNumber}`,
        secondary: `W${b.originHubWilaya} → W${b.destinationHubWilaya} · ${b.totalItemCount} colis`,
        trailing: `${b.totalWeightKg} kg`,
        statusTone:
          b.status === 'Discrepancy' ? 'danger' : b.status === 'Received' ? 'positive' : 'warning',
      })),
    [bags]
  );

  const remittanceRows: HomePreviewRow[] = useMemo(
    () =>
      remittances.slice(0, 4).map((r) => ({
        id: r.id,
        primary: `${r.batchNumber} · ${r.merchantName}`,
        secondary: r.paymentChannel,
        trailing: formatMoney(r.netPayoutDzd, currency),
        statusTone: r.status === 'Executed' ? 'positive' : 'warning',
      })),
    [remittances, currency]
  );

  const historique = useMemo(
    () =>
      buildLogisticsHistorique({
        language,
        currency,
        branchName,
        shipments,
        manifests,
        bags,
        remittances,
        discharges,
      }),
    [language, currency, branchName, shipments, manifests, bags, remittances, discharges]
  );

  const isFieldScanRole = role === 'hub_sorter' || role === 'stop_desk_agent';
  const canOpenCod = canAccessFinance && !['livreur', 'hub_sorter', 'fleet_manager'].includes(role);

  const quickActions: HomeQuickAction[] = [
    ...(canAccessRegistrations
      ? [
          {
            id: 'log-scanner',
            label: l3(language, 'Scanner Hub & Sacs', 'Hub Scanner', 'ماسح الفرز'),
            icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'registrations' as const,
            onClick: () => setScreenAction('registrations'),
          },
        ]
      : []),
    ...(canAccessScheduler
      ? [
          {
            id: 'log-manifests',
            label: l3(language, 'Tournées & Feuilles de Route', 'Driver Manifests', 'مسارات التوزيع'),
            icon: <Truck size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
    ...(canAccessMembers
      ? [
          {
            id: 'log-shipments',
            label: l3(language, 'Colis & Expéditions', 'All Parcels', 'الطرود والشحنات'),
            icon: <Package size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => setScreenAction('members'),
          },
        ]
      : []),
  ];

  const logPriorityTarget = canAccessRegistrations
    ? ('registrations' as const)
    : canAccessMembers
    ? ('members' as const)
    : ('dashboard' as const);

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'log-bags',
        tone: 'brown',
        title: l3(language, 'Sacs-Navette & Scanner', 'Shuttle Bags & Scanner', 'الأكياس والماسح'),
        icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: bags.length,
        items: bagRows,
        targetScreen: logPriorityTarget,
        emptyTitle: l3(language, 'Aucun sac en transit.', 'No shuttle bags open.', 'لا توجد أكياس فرز.'),
        emptyCtaLabel: l3(language, 'Ouvrir scanner', 'Open scanner', 'فتح الماسح'),
      }}
    />
  );

  const logHomeTarget = isFieldScanRole && canAccessRegistrations
    ? ('registrations' as const)
    : canAccessDashboard
    ? ('dashboard' as const)
    : logPriorityTarget;

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={logHomeTarget}
      dashboardLabel={
        isFieldScanRole
          ? l3(language, 'Poste Scanner', 'Scanner Desk', 'محطة المسح')
          : undefined
      }
      testId={`home-logistics-${role}`}
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.logistics_delivery}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'HUB & DISPATCH COLIS', 'LOGISTICS & HUB', 'اللوجستيك والتوصيل')}
            headline={
              role === 'dispatcher'
                ? manifests.length > 0
                  ? l3(
                      language,
                      `${manifests.length} TOURNÉES`,
                      `${manifests.length} MANIFESTS`,
                      `${manifests.length} مسارات`
                    )
                  : shipments.length > 0
                  ? l3(
                      language,
                      `${shipments.length} COLIS À DISPATCHER`,
                      `${shipments.length} PARCELS QUEUED`,
                      `${shipments.length} طرود للتوجيه`
                    )
                  : l3(language, 'DISPATCH PRÊT', 'DISPATCH READY', 'التوزيع جاهز')
                : role === 'hub_sorter'
                ? bags.length > 0
                  ? l3(
                      language,
                      `${bags.length} SACS HUB`,
                      `${bags.length} HUB BAGS`,
                      `${bags.length} أكياس فرز`
                    )
                  : shipments.length > 0
                  ? l3(
                      language,
                      `${shipments.length} COLIS EN TRI`,
                      `${shipments.length} PARCELS AT HUB`,
                      `${shipments.length} طرود بالفرز`
                    )
                  : l3(language, 'QUAI DE TRI LIBRE', 'SORTING BAY CLEAR', 'رصيف الفرز جاهز')
                : outForDeliveryCount > 0
                ? l3(
                    language,
                    `${outForDeliveryCount} EN TOURNÉE`,
                    `${outForDeliveryCount} IN TRANSIT`,
                    `${outForDeliveryCount} قيد التوصيل`
                  )
                : shipments.length > 0
                ? l3(
                    language,
                    `${shipments.length} COLIS AU HUB`,
                    `${shipments.length} HUB PARCELS`,
                    `${shipments.length} طرود بالمستودع`
                  )
                : l3(language, 'HUB DISPONIBLE', 'HUB READY', 'المركز جاهز')
            }
            summary={
              canOpenCod || role === 'hq_cod_treasurer'
                ? l3(
                    language,
                    `${formatMoney(totalPendingCod, currency)} de COD en transit sur ${shipments.length} colis, ${discharges.length} décharge(s) et ${remittances.length} lot(s) CCP.`,
                    `${formatMoney(totalPendingCod, currency)} COD in transit across ${shipments.length} parcel(s), ${discharges.length} discharge(s), and ${remittances.length} CCP batch(es).`,
                    `${formatMoney(totalPendingCod, currency)} قيد التحصيل عبر ${shipments.length} طرود، ${discharges.length} تسويات و${remittances.length} دفعات CCP.`
                  )
                : l3(
                    language,
                    `${shipments.length} colis au hub, ${manifests.length} tournée(s) et ${bags.length} sac(s) navette en suivi.`,
                    `${shipments.length} hub parcel(s), ${manifests.length} driver manifest(s), and ${bags.length} shuttle bag(s) tracked.`,
                    `${shipments.length} طرود بالمركز، ${manifests.length} مسارات و${bags.length} أكياس فرز.`
                  )
            }
            stats={[
              { value: shipments.length, label: l3(language, 'Colis', 'Parcels', 'الطرود') },
              { value: outForDeliveryCount, label: l3(language, 'En tournée', 'Out now', 'قيد التوصيل') },
              {
                value: role === 'hub_sorter' ? bags.length : manifests.length,
                label:
                  role === 'hub_sorter'
                    ? l3(language, 'Sacs hub', 'Hub bags', 'الأكياس')
                    : l3(language, 'Tournées', 'Manifests', 'المسارات'),
              },
            ]}
            targetScreen={logHomeTarget}
          />
        }
        priorityTitle={l3(language, 'Sacs-Navette & Scanner', 'Shuttle Bags Priority', 'أولويات الأكياس والفرز')}
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Dispatch & Guichet', 'Dispatch Spaces', 'أقسام التوزيع')}
        displacedPriorityCard={priorityCardNode}
      >
        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'log-shipments',
              tone: 'terracotta',
              title: l3(language, 'Colis & Stop-Desk', 'Parcels & Stop-Desk', 'الطرود ونقاط الاستلام'),
              icon: <Package size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: shipments.length,
              countLabel: `${outForDeliveryCount} ${l3(language, 'en tournée', 'out', 'قيد التوصيل')}`,
              items: shipmentRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun colis enregistré.', 'No parcels logged.', 'لا توجد طرود.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouvel envoi', 'View parcels', 'عرض الطرود') : undefined,
            }}
          />
        )}

        {canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'log-manifests',
              tone: 'lavender',
              title: l3(language, 'Feuilles de Route Chauffeurs', 'Driver Manifests', 'جداول السائقين'),
              icon: <Truck size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: manifests.length,
              items: manifestRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucune tournée émise.', 'No manifests created.', 'لا توجد جداول توصيل.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Créer tournée', 'Open manifests', 'فتح المسارات') : undefined,
            }}
          />
        )}

        {canOpenCod && (
          <HomePreviewCard
            config={{
              id: 'log-cod',
              tone: 'sage',
              title: l3(language, 'Décharges & Virements COD', 'COD Settlement & CCP', 'تحصيل وتسوية التجار'),
              icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: remittances.length,
              items: remittanceRows,
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucun règlement marchand.', 'No COD settlements yet.', 'لا توجد تسويات.'),
              emptyCtaLabel: l3(language, 'Ouvrir caisse COD', 'Open COD finance', 'فتح التحصيل'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 15. CONSTRUCTION & BTP (construction_contractor) — 4-Row Bento Home (44 / 56)
// ============================================================================
export const ContractorHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName } = useAtriumSelector(
    (s) => ({
      role: s.activeContractorRole || 'gerant',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'BTP',
    }),
    shallowEqualObjects
  );

  const { projects, boqItems, dailyLogs, dgps, serviceOrders, concretePours } =
    useContractorData();

  const totalContractValue = useMemo(
    () => projects.reduce((sum, p) => sum + (p.contractAmountDzd || 0), 0),
    [projects]
  );

  const projectRows: HomePreviewRow[] = useMemo(
    () =>
      projects.slice(0, 4).map((p) => ({
        id: p.id,
        primary: `${p.projectCode} · ${p.projectName}`,
        secondary: [p.clientName, p.siteLocation].filter(Boolean).join(' · '),
        trailing: `${p.progressPercent}%`,
        statusTone: p.status === 'InProgress' ? 'positive' : 'warning',
      })),
    [projects]
  );

  const boqRows: HomePreviewRow[] = useMemo(
    () =>
      boqItems.slice(0, 4).map((b) => ({
        id: b.id,
        primary: `${b.itemCode} · ${b.designation}`,
        secondary: `${b.executedQty}/${b.plannedQty} ${b.unit}`,
        trailing: formatMoney(b.totalExecutedDzd, currency),
        statusTone: b.executedQty >= b.plannedQty ? 'positive' : 'neutral',
      })),
    [boqItems, currency]
  );

  const logRows: HomePreviewRow[] = useMemo(
    () =>
      dailyLogs.slice(0, 4).map((dl) => ({
        id: dl.id,
        primary: `${dl.date} · ${dl.weather}`,
        secondary: dl.tasksAccomplished,
        trailing: `${dl.headcountWorkers} ouv.`,
        statusTone: dl.hasWorkStoppage ? 'danger' : 'positive',
      })),
    [dailyLogs]
  );

  const dgpRows: HomePreviewRow[] = useMemo(
    () =>
      dgps.slice(0, 4).map((d) => ({
        id: d.id,
        primary: `${d.dgpNumber} · ${d.periodLabel}`,
        secondary: d.issuedDate,
        trailing: formatMoney(d.netPayableDzd, currency),
        statusTone: d.status === 'Paid' ? 'positive' : 'warning',
      })),
    [dgps, currency]
  );

  const historique = useMemo(
    () =>
      buildContractorHistorique({
        language,
        currency,
        branchName,
        dailyLogs,
        dgps,
        serviceOrders,
        concretePours,
        projects,
        boqItems,
      }),
    [language, currency, branchName, dailyLogs, dgps, serviceOrders, concretePours, projects, boqItems]
  );

  const isForeman = role === 'chef_chantier';
  const contractorPriorityTarget = canAccessMembers
    ? ('members' as const)
    : canAccessScheduler
    ? ('scheduler' as const)
    : canAccessShop
    ? ('shop' as const)
    : ('dashboard' as const);

  const quickActions: HomeQuickAction[] = [
    ...(canAccessMembers
      ? [
          {
            id: 'btp-sites',
            label: l3(language, 'Marchés & Ordres de Service', 'Sites & Orders', 'المشاريع والأوامر'),
            icon: <HardHat size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => setScreenAction('members'),
          },
        ]
      : []),
    ...(canAccessShop
      ? [
          {
            id: 'btp-boq',
            label: l3(language, 'Métrés & DQE', 'BOQ & Quantities', 'جدول الكميات'),
            icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'shop' as const,
            onClick: () => setScreenAction('shop'),
          },
        ]
      : []),
    ...(canAccessScheduler
      ? [
          {
            id: 'btp-logs',
            label: l3(language, 'Journal de Chantier & Béton', 'Daily Site Logs', 'اليومية والخرسانة'),
            icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
  ];

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'btp-os-concrete',
        tone: 'brown',
        title: l3(language, 'Ordres de Service & Béton', 'Service Orders & Concrete', 'أوامر الخدمة والخرسانة'),
        icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: serviceOrders.length + concretePours.length,
        items: serviceOrders.slice(0, 4).map((os) => ({
          id: os.id,
          primary: `${os.osNumber} · ${os.osType}`,
          secondary: os.effectiveDate,
          trailing: os.status,
          statusTone: os.status === 'Executed' ? 'positive' : 'warning',
        })),
        targetScreen: contractorPriorityTarget,
        emptyTitle: l3(language, 'Aucun ordre de service.', 'No service orders logged.', 'لا توجد أوامر خدمة.'),
        emptyCtaLabel: l3(language, 'Voir chantiers', 'Open sites', 'فتح الورشات'),
      }}
    />
  );

  const contractorHomeTarget = isForeman && canAccessScheduler
    ? ('scheduler' as const)
    : canAccessDashboard
    ? ('dashboard' as const)
    : contractorPriorityTarget;

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={contractorHomeTarget}
      dashboardLabel={
        isForeman
          ? l3(language, 'Journal Chantier', 'Open Site Log', 'فتح اليومية')
          : undefined
      }
      setupOverrides={{ btpProjects: projects }}
      testId={`home-contractor-${role}`}
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.construction_contractor}
        heroChildren={(() => {
          const openDgpCount = dgps.filter((d) => d.status !== 'Paid').length;
          return (
            <HomeAnchorCard
              eyebrow={l3(language, 'CHANTIERS & MARCHÉS BTP', 'CONSTRUCTION & BTP', 'الورشات والأشغال')}
              headline={
                projects.length > 0
                  ? l3(
                      language,
                      `${projects.length} CHANTIERS ACTIFS`,
                      `${projects.length} ACTIVE SITES`,
                      `${projects.length} ورشات نشطة`
                    )
                  : dgps.length > 0
                  ? l3(
                      language,
                      `${dgps.length} SITUATIONS DGP`,
                      `${dgps.length} DGP BILLINGS`,
                      `${dgps.length} كشوف أشغال`
                    )
                  : l3(language, 'CHANTIERS PRÊTS', 'SITES READY', 'الورشات جاهزة')
              }
              summary={
                isForeman || role === 'hse_qualite' || role === 'magasinier_chantier'
                  ? l3(
                      language,
                      `${projects.length} chantier(s) actif(s), ${concretePours.length} coulage(s) béton et ${dailyLogs.length} rapport(s) journalier(s).`,
                      `${projects.length} active site(s), ${concretePours.length} concrete pour(s), and ${dailyLogs.length} daily site log(s).`,
                      `${projects.length} ورشات نشطة، ${concretePours.length} عمليات صب خرسانة و${dailyLogs.length} تقارير يومية.`
                    )
                  : l3(
                      language,
                      `${formatMoney(totalContractValue, currency)} de marchés actifs, ${boqItems.length} poste(s) DQE et ${openDgpCount} situation(s) DGP en suivi.`,
                      `${formatMoney(totalContractValue, currency)} in active contracts, ${boqItems.length} BOQ line(s), and ${openDgpCount} pending DGP billing(s).`,
                      `${formatMoney(totalContractValue, currency)} حجم الصفقات، ${boqItems.length} بنود DQE و${openDgpCount} كشوف قيد المتابعة.`
                    )
              }
              stats={[
                { value: projects.length, label: l3(language, 'Chantiers', 'Sites', 'الورشات') },
                { value: boqItems.length, label: l3(language, 'Postes DQE', 'BOQ lines', 'بنود DQE') },
                { value: openDgpCount, label: l3(language, 'DGP en cours', 'Open DGP', 'كشوف جارية') },
              ]}
              targetScreen={contractorHomeTarget}
            />
          );
        })()}
        priorityTitle={l3(language, 'Ordres de Service & Béton', 'Service Orders & Concrete', 'أوامر الخدمة والخرسانة')}
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Chantiers & Études', 'Site Workspaces', 'أقسام الأشغال')}
        displacedPriorityCard={priorityCardNode}
      >
        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'btp-projects',
              tone: 'terracotta',
              title: l3(language, 'Chantiers & Marchés', 'Active Sites', 'الورشات الجارية'),
              icon: <HardHat size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: projects.length,
              items: projectRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun chantier actif.', 'No active projects.', 'لا توجد ورشات.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouveau marché', 'Open sites', 'فتح المشاريع') : undefined,
            }}
          />
        )}

        {canAccessShop && (
          <HomePreviewCard
            config={{
              id: 'btp-boq',
              tone: 'lavender',
              title: l3(language, 'DQE & Attachements', 'BOQ & Quantities', 'جدول الكميات والأسعار'),
              icon: <ClipboardList size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: boqItems.length,
              items: boqRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Aucun poste DQE saisi.', 'No BOQ lines added.', 'لا توجد بنود كمية.'),
              emptyCtaLabel: l3(language, 'Ouvrir DQE', 'Open BOQ', 'فتح الكميات'),
            }}
          />
        )}

        {canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'btp-logs',
              tone: 'brown',
              title: l3(language, 'Journal de Chantier & Météo', 'Daily Logs & CACOBATPH', 'يومية الورشة والأحوال'),
              icon: <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: dailyLogs.length,
              items: logRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucun rapport journalier.', 'No daily site logs.', 'لا توجد تقارير يومية.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Saisir journal', 'Log daily report', 'إضافة يومية') : undefined,
            }}
          />
        )}

        {canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'btp-billing',
              tone: 'sage',
              title: l3(language, 'Situations Mensuelles (DGP)', 'Progress Billings (DGP)', 'كشوف الأشغال الشهرية'),
              icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: dgps.length,
              items: dgpRows,
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucune situation émise.', 'No DGP statements.', 'لا توجد كشوف شهرية.'),
              emptyCtaLabel: l3(language, 'Ouvrir décomptes', 'Open billing', 'فتح الكشوف'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 16. AGRICULTURE & LIVESTOCK (agriculture_farming) — Standardized 4-Row Bento Home (42 / 58)
// ============================================================================
export const AgricultureHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessRegistrations = useCanAccessScreen('registrations');
  const canAccessClients = useCanAccessScreen('clients');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName } = useAtriumSelector(
    (s) => ({
      role: s.activeAgriRole || 'gerant',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Exploitation',
    }),
    shallowEqualObjects
  );

  const {
    parcels,
    cropCycles,
    workers,
    pointages,
    dairyCows,
    milkingRecords,
    weighbridgeTickets,
  } = useAgricultureData();

  const totalHectares = useMemo(
    () => parcels.reduce((sum, p) => sum + (p.surfaceHectares || 0), 0),
    [parcels]
  );

  const darLockoutsCount = useMemo(
    () => cropCycles.filter((c) => c.currentPhase === 'treatment_locked').length,
    [cropCycles]
  );

  const parcelRows: HomePreviewRow[] = useMemo(
    () =>
      parcels.slice(0, 4).map((p) => ({
        id: p.id,
        primary: p.name,
        secondary: [p.currentCrop || p.soilType, p.irrigationType].filter(Boolean).join(' · '),
        trailing: `${p.surfaceHectares} ha`,
        statusTone:
          p.status === 'Harvesting' || p.status === 'Growing'
            ? 'positive'
            : p.status === 'Damaged'
            ? 'danger'
            : 'warning',
      })),
    [parcels]
  );

  const cycleRows: HomePreviewRow[] = useMemo(
    () =>
      cropCycles.slice(0, 4).map((c) => ({
        id: c.id,
        primary: `${c.cropName} · ${c.variety}`,
        secondary: [
          c.projectedHarvestDate,
          c.activeDarLockoutUntil ? `DAR ${c.activeDarLockoutUntil}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        trailing: `${c.projectedYieldQtx} Qx`,
        statusTone:
          c.currentPhase === 'treatment_locked'
            ? 'danger'
            : c.currentPhase === 'ready_harvest'
            ? 'positive'
            : 'warning',
      })),
    [cropCycles]
  );

  const cowRows: HomePreviewRow[] = useMemo(
    () =>
      dairyCows.slice(0, 4).map((cw) => ({
        id: cw.id,
        primary: `${cw.earTagNumber} · ${cw.nameOrNumber}`,
        secondary: [cw.breed, cw.reproStatus].filter(Boolean).join(' · '),
        trailing: `${cw.dailyAvgLiters} L/j`,
        statusTone: cw.isInWithholdingLockout ? 'danger' : 'positive',
      })),
    [dairyCows]
  );

  const weighRows: HomePreviewRow[] = useMemo(
    () =>
      weighbridgeTickets.slice(0, 4).map((w) => ({
        id: w.id,
        primary: `${w.ticketNumber} · ${w.cropDesignation}`,
        secondary: [w.buyerName, `${w.netWeightKg} kg`].filter(Boolean).join(' · '),
        trailing: formatMoney(w.totalAmountDzd, currency),
        statusTone: w.remainingDueDzd > 0 ? 'warning' : 'positive',
      })),
    [weighbridgeTickets, currency]
  );

  const pointageRows: HomePreviewRow[] = useMemo(
    () =>
      pointages.slice(0, 4).map((pt) => ({
        id: pt.id,
        primary: pt.workerName,
        secondary: [pt.parcelName, `${pt.cratesCollected} caisses`, pt.date]
          .filter(Boolean)
          .join(' · '),
        trailing: formatMoney(pt.netDueDzd, currency),
        statusTone: pt.isPaid ? 'positive' : 'warning',
      })),
    [pointages, currency]
  );

  const historique = useMemo(
    () =>
      buildAgricultureHistorique({
        language,
        currency,
        branchName,
        role,
        pointages,
        milkingRecords,
        weighbridgeTickets,
        cropCycles,
        parcels,
        dairyCows,
        workers,
      }),
    [language, currency, branchName, role, pointages, milkingRecords, weighbridgeTickets, cropCycles, parcels, dairyCows, workers]
  );

  const roleStr = String(role);
  const isGerant = roleStr === 'gerant' || roleStr === 'regisseur_domaine';
  const isChefExploitation = roleStr === 'chef_exploitation';
  const isChefCulture = roleStr === 'chef_culture';
  const isZootech = roleStr === 'zootechnicien';
  const isMagasinier = roleStr === 'magasinier';
  const isCommercialGros = roleStr === 'commercial_gros';
  const isComptableAgri = roleStr === 'comptable_agricole' || roleStr === 'comptable';
  const isHqAgroFinance = roleStr === 'hq_agro_finance';

  const quickActions: HomeQuickAction[] = [
    ...(canAccessMembers
      ? [
          {
            id: 'agri-parcels',
            label: l3(language, 'Parcelles & Forage', 'Parcels & Land', 'القطع والسقي'),
            icon: <Sprout size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => setScreenAction('members'),
          },
        ]
      : []),
    ...(canAccessScheduler
      ? [
          {
            id: 'agri-cycles',
            label: l3(language, 'Cultures & Phytosanitaire', 'Crop Cycles', 'المواسم والمعالجة'),
            icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
    ...(canAccessRegistrations
      ? [
          {
            id: 'agri-livestock',
            label: l3(language, 'Cheptel & Traite ONIL', 'Livestock & Dairy', 'القطيع والحلب'),
            icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'registrations' as const,
            onClick: () => setScreenAction('registrations'),
          },
        ]
      : []),
    ...(canAccessShop && !canAccessMembers
      ? [
          {
            id: 'agri-harvest-qa',
            label: l3(language, 'Récoltes & Chambres Froides', 'Harvest & Cold Store', 'المحاصيل والتبريد'),
            icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'shop' as const,
            onClick: () => setScreenAction('shop'),
          },
        ]
      : []),
    ...(canAccessClients && !canAccessFinance
      ? [
          {
            id: 'agri-clients-qa',
            label: l3(language, 'Clients & Mandataires', 'Wholesale & ONIL', 'العملاء والتسويق'),
            icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'clients' as const,
            onClick: () => setScreenAction('clients'),
          },
        ]
      : []),
    ...(canAccessFinance
      ? [
          {
            id: 'agri-weighbridge',
            label: l3(language, 'Pont-Bascule & Gros', 'Weighbridge & Sales', 'الميزان والتسويق'),
            icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'finance' as const,
            onClick: () => setScreenAction('finance'),
          },
        ]
      : []),
  ];

  const primaryCards: HomePreviewCardConfig[] = useMemo(() => {
    const cards: HomePreviewCardConfig[] = [];
    if (canAccessMembers) {
      cards.push({
        id: 'agri-parcels',
        tone: 'terracotta',
        title: l3(language, 'Parcelles & Eau ANRH', 'Parcels & Irrigation', 'القطع الفلاحية والسقي'),
        icon: <Sprout size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: parcels.length,
        countLabel: `${totalHectares.toFixed(1)} ha`,
        items: parcelRows,
        targetScreen: 'members',
        emptyTitle: l3(language, 'Aucune parcelle enregistrée.', 'No parcels added.', 'لا توجد قطع أرضية.'),
        emptyCtaLabel: l3(language, 'Voir parcelles', 'Open parcels', 'فتح القطع'),
      });
    }
    if (canAccessScheduler) {
      cards.push({
        id: 'agri-cycles',
        tone: 'lavender',
        title: l3(language, 'Cultures & Traitements DAR', 'Crops & Treatments', 'المواسم والمعالجة'),
        icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: cropCycles.length,
        items: cycleRows,
        targetScreen: 'scheduler',
        emptyTitle: l3(language, 'Aucun cycle cultural.', 'No crop cycles yet.', 'لا توجد مواسم مزروعة.'),
        emptyCtaLabel: l3(language, 'Voir cultures', 'Open cycles', 'فتح المحاصيل'),
      });
    }
    if (canAccessShop) {
      cards.push({
        id: 'agri-harvest',
        tone: 'brown',
        title: isMagasinier
          ? l3(language, 'Intrants, Stocks & Récoltes', 'Inputs, Storage & Harvest', 'المدخلات والتبريد')
          : l3(language, 'Récoltes & Pointage Saisonnier', 'Harvest & Piecework', 'الجني وعمال الموسم'),
        icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: pointages.length,
        items: pointageRows,
        targetScreen: 'shop',
        emptyTitle: l3(language, 'Aucun pointage de récolte.', 'No harvest logs yet.', 'لا توجد سجلات جني.'),
        emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Ouvrir pointage', 'Open harvest', 'فتح الجني') : undefined,
      });
    }
    if (canAccessRegistrations) {
      cards.push({
        id: 'agri-livestock',
        tone: 'sage',
        title: l3(language, 'Cheptel Bovin & Collecte Lait', 'Dairy Herd & ONIL', 'تربية الأبقار والحليب'),
        icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: dairyCows.length,
        items: cowRows,
        targetScreen: 'registrations',
        emptyTitle: l3(language, 'Aucune tête enregistrée.', 'No livestock records.', 'لا يوجد قطيع مسجل.'),
        emptyCtaLabel: l3(language, 'Voir cheptel', 'Open livestock', 'فتح القطيع'),
      });
    }
    if (canAccessClients && !isChefCulture) {
      cards.push({
        id: 'agri-clients',
        tone: 'terracotta',
        title: l3(language, 'Clients Gros & Mandataires', 'Wholesale & ONIL Clients', 'عملاء الجملة والتسويق'),
        icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: weighbridgeTickets.length,
        items: weighRows,
        targetScreen: 'clients',
        emptyTitle: l3(language, 'Aucune expédition enregistrée.', 'No wholesale dispatches.', 'لا توجد شحنات.'),
        emptyCtaLabel: l3(language, 'Voir clients', 'Open wholesale', 'فتح العملاء'),
      });
    }
    if (canAccessFinance) {
      cards.push({
        id: 'agri-weighbridge',
        tone: 'terracotta',
        title: l3(language, 'Pont-Bascule & Mandataires', 'Weighbridge & Market', 'جسر الوزن والأسواق'),
        icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: weighbridgeTickets.length,
        items: weighRows,
        targetScreen: 'finance',
        emptyTitle: l3(language, 'Aucun ticket de pesée.', 'No weighbridge tickets.', 'لا توجد تذاكر وزن.'),
        emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Ouvrir bascule', 'Open weighbridge', 'فتح الميزان') : undefined,
      });
    }
    return cards;
  }, [
    canAccessMembers,
    canAccessScheduler,
    canAccessShop,
    canAccessRegistrations,
    canAccessClients,
    canAccessFinance,
    isChefCulture,
    isMagasinier,
    isReadOnlyAuditor,
    language,
    parcels.length,
    totalHectares,
    parcelRows,
    cropCycles.length,
    cycleRows,
    pointages.length,
    pointageRows,
    dairyCows.length,
    cowRows,
    weighbridgeTickets.length,
    weighRows,
  ]);

  const roleTargetScreen = isZootech && canAccessRegistrations
    ? ('registrations' as const)
    : (isChefCulture || isChefExploitation) && canAccessMembers
    ? ('members' as const)
    : isCommercialGros && canAccessClients
    ? ('clients' as const)
    : isMagasinier && canAccessShop
    ? ('shop' as const)
    : canAccessDashboard
    ? ('dashboard' as const)
    : canAccessFinance
    ? ('finance' as const)
    : canAccessShop
    ? ('shop' as const)
    : ('clients' as const);

  const agriPriorityTarget = isZootech && canAccessRegistrations
    ? ('registrations' as const)
    : canAccessFinance
    ? ('finance' as const)
    : canAccessClients
    ? ('clients' as const)
    : canAccessShop
    ? ('shop' as const)
    : ('members' as const);

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'agri-side-highlight',
        tone: 'brown',
        title: isZootech
          ? l3(language, 'Collecte Lait ONIL', 'ONIL Milk Deliveries', 'تسليم الحليب')
          : l3(language, 'Expéditions Gros & Bascule', 'Wholesale Weighbridge', 'مبيعات الجملة والميزان'),
        icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: isZootech ? milkingRecords.length : weighbridgeTickets.length,
        items: isZootech
          ? milkingRecords.slice(0, 4).map((m) => ({
              id: m.id,
              primary: `${m.sessionDate} · ${m.destinationDairy}`,
              secondary: `${m.conformingLiters} L`,
              trailing: formatMoney(m.onilTotalSubsidyDzd, currency),
              statusTone: m.rejectedWithholdingLiters > 0 ? 'warning' : 'positive',
            }))
          : weighRows,
        targetScreen: agriPriorityTarget,
        emptyTitle: l3(language, 'Aucune opération récente.', 'No recent activity.', 'لا توجد عمليات حديثة.'),
        emptyCtaLabel: l3(language, 'Ouvrir module', 'Open workspace', 'فتح القسم'),
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={canAccessDashboard ? 'dashboard' : roleTargetScreen}
      dashboardLabel={
        !isGerant && !isHqAgroFinance && !isComptableAgri
          ? l3(language, 'Ouvrir Poste Métier', 'Open Role Space', 'فتح مساحة الدور')
          : undefined
      }
      setupOverrides={{ agriParcels: parcels }}
      onSetupStepAction={(stepId) => {
        if (stepId === 'agr_parcels' && canAccessMembers) {
          setScreenAction('members');
          return true;
        }
        return false;
      }}
      testId={`home-agriculture-${role}`}
    >
      {/* Standardized 42/58 Hero Left / Priority Right */}
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.agriculture_farming}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'DOMAINE AGRICOLE', 'FARM & LIVESTOCK', 'المزرعة والإنتاج')}
            headline={
              darLockoutsCount > 0 && !isZootech
                ? l3(
                    language,
                    `${darLockoutsCount} BLOCAGES DAR`,
                    `${darLockoutsCount} DAR LOCKS`,
                    `${darLockoutsCount} حظر DAR`
                  )
                : isZootech
                ? dairyCows.length > 0
                  ? l3(
                      language,
                      `${dairyCows.length} TÊTES CHEPTEL`,
                      `${dairyCows.length} DAIRY HERD`,
                      `${dairyCows.length} رؤوس ماشية`
                    )
                  : l3(language, 'ÉTABLE PRÊTE', 'HERD READY', 'الحظيرة جاهزة')
                : isMagasinier
                ? weighbridgeTickets.length > 0
                  ? l3(
                      language,
                      `${weighbridgeTickets.length} PESÉES BASCULE`,
                      `${weighbridgeTickets.length} TICKETS`,
                      `${weighbridgeTickets.length} تذاكر وزن`
                    )
                  : l3(language, 'PONT-BASCULE LIBRE', 'WEIGHBRIDGE READY', 'الميزان جاهز')
                : cropCycles.length > 0 || totalHectares > 0
                ? l3(
                    language,
                    `${totalHectares.toFixed(1)} HA EN CULTURE`,
                    `${totalHectares.toFixed(1)} HA MANAGED`,
                    `${totalHectares.toFixed(1)} هكتار مستغل`
                  )
                : l3(language, 'DOMAINE PRÊT', 'ESTATE READY', 'المزرعة جاهزة')
            }
            summary={
              isZootech
                ? l3(
                    language,
                    `${dairyCows.length} tête(s) au cheptel et ${milkingRecords.length} collecte(s) de lait ONIL enregistrée(s).`,
                    `${dairyCows.length} dairy head tracked and ${milkingRecords.length} ONIL milking log(s) recorded.`,
                    `${dairyCows.length} رؤوس ماشية و${milkingRecords.length} سجلات حلب ONIL.`
                  )
                : l3(
                    language,
                    `${parcels.length} parcelle(s), ${cropCycles.length} cycle(s) cultural(aux), ${workers.length} saisonnier(s) et ${darLockoutsCount} délai(s) DAR.`,
                    `${parcels.length} parcel(s), ${cropCycles.length} crop cycle(s), ${workers.length} seasonal worker(s), and ${darLockoutsCount} DAR lock(s).`,
                    `${parcels.length} قطع أرضية، ${cropCycles.length} مواسم، ${workers.length} عمال و${darLockoutsCount} فترات أمان.`
                  )
            }
            stats={
              isZootech
                ? [
                    { value: dairyCows.length, label: l3(language, 'Cheptel', 'Herd', 'القطيع') },
                    { value: milkingRecords.length, label: l3(language, 'Traites ONIL', 'Milkings', 'الحلبات') },
                    { value: darLockoutsCount, label: l3(language, 'DAR actifs', 'DAR locks', 'حظر DAR') },
                  ]
                : [
                    { value: `${totalHectares.toFixed(1)} ha`, label: l3(language, 'Surface', 'Acreage', 'المساحة') },
                    { value: cropCycles.length, label: l3(language, 'Cultures', 'Cycles', 'المواسم') },
                    { value: darLockoutsCount, label: l3(language, 'DAR actifs', 'DAR locks', 'حظر DAR') },
                  ]
            }
            targetScreen={roleTargetScreen}
          />
        }
        priorityTitle={
          isZootech
            ? l3(language, 'Collecte Lait ONIL', 'ONIL Milk Deliveries', 'تسليم الحليب')
            : l3(language, 'Expéditions Gros & Bascule', 'Wholesale Weighbridge', 'مبيعات الجملة والميزان')
        }
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces du Domaine', 'Estate Workspaces', 'أقسام المزرعة')}
        displacedPriorityCard={priorityCardNode}
      >
        {primaryCards.map((card) => (
          <HomePreviewCard key={card.id} config={card} />
        ))}
      </HomeOperationalRow>
    </HomeShell>
  );
};
