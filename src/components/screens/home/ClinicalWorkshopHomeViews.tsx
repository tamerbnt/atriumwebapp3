import React, { useMemo } from 'react';
import {
  Clock,
  Calendar,
  Users,
  Stethoscope,
  FileText,
  CreditCard,
  Wrench,
  Car,
  Boxes,
  Wallet,
  Building2,
  Key,
  FileCheck,
  Factory,
  Layers,
  ShieldCheck,
  AlertTriangle,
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
  HomeKioskCard,
  HomeAnchorCard,
  HomePreviewRow,
  HomeQuickAction,
  CATEGORY_HOME_RATIO,
  l3,
} from '../../common/home';
import { useMedicalData } from '../medical/medicalData';
import { useGarageData } from '../garage/garageData';
import { useRealEstateData } from '../realestate/realEstateData';
import { useManufacturingData } from '../manufacturing/manufacturingData';
import type { HomeViewProps } from './CoreServiceHomeViews';
import {
  buildGarageHistorique,
  buildManufacturingHistorique,
  buildMedicalHistorique,
  buildRealEstateHistorique,
} from './homeActivityAdapters';

// ============================================================================
// 9. MEDICAL & CLINIC (medical_clinic) — 4-Row Bento Home (38 / 62)
// ============================================================================
export const MedicalHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessDashboard = useCanAccessScreen('dashboard');
  const canAccessAgenda = useCanAccessScreen('agenda');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName } = useAtriumSelector(
    (s) => ({
      role: s.activeMedicalRole || 'medecin_chef',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Clinique',
    }),
    shallowEqualObjects
  );

  const {
    patients,
    consultations,
    appointments,
    prescriptions,
    chifaClaims,
    consumables,
    isEmergencyAlarmActive,
  } = useMedicalData();

  const waitingCount = useMemo(
    () =>
      consultations.filter(
        (c) =>
          c.status === 'InWaitingQueue' ||
          c.status === 'TriageNurse' ||
          c.status === 'InConsultation'
      ).length,
    [consultations]
  );

  const lowConsumablesCount = useMemo(
    () => consumables.filter((c) => c.currentStock <= c.minStockAlert).length,
    [consumables]
  );

  const queueRows: HomePreviewRow[] = useMemo(
    () =>
      consultations.slice(0, 4).map((c) => ({
        id: c.id,
        primary: `${c.ticketNumber || '#'} · ${c.patientName}`,
        secondary: [c.chiefComplaint, c.doctorName].filter(Boolean).join(' · '),
        trailing: c.ngapCode || formatMoney(c.consultationFeeDzd, currency),
        statusTone:
          c.urgencyLevel === 'Urgence'
            ? 'danger'
            : c.status === 'InConsultation'
            ? 'positive'
            : 'warning',
      })),
    [consultations, currency]
  );

  const agendaRows: HomePreviewRow[] = useMemo(
    () =>
      appointments.slice(0, 4).map((a) => ({
        id: a.id,
        primary: `${a.startTime} · ${a.patientName}`,
        secondary: [a.doctorName, a.reason].filter(Boolean).join(' · '),
        trailing: a.status,
        statusTone: a.status === 'InRoom' || a.status === 'Arrived' ? 'positive' : 'neutral',
      })),
    [appointments]
  );

  const patientRows: HomePreviewRow[] = useMemo(
    () =>
      patients.slice(0, 4).map((p) => ({
        id: p.id,
        primary: p.fullName,
        secondary: [p.phone, p.bloodGroup, p.chifaCardNumber ? 'Chifa' : '']
          .filter(Boolean)
          .join(' · '),
        trailing: p.hasChifa100PercentAld ? '100% ALD' : p.dateOfBirth?.slice(0, 4) || '',
        statusTone: p.hasChifa100PercentAld ? 'warning' : 'neutral',
      })),
    [patients]
  );

  const rxRows: HomePreviewRow[] = useMemo(
    () =>
      prescriptions.slice(0, 3).map((rx) => ({
        id: rx.id,
        primary: rx.patientName,
        secondary: [rx.doctorName || rx.prescribingDoctorName, rx.prescriptionDate]
          .filter(Boolean)
          .join(' · '),
        trailing: `${rx.items?.length || 0} méd.`,
        statusTone: rx.isSigned ? 'positive' : 'warning',
      })),
    [prescriptions]
  );

  const chifaRows: HomePreviewRow[] = useMemo(
    () =>
      chifaClaims.slice(0, 3).map((cl) => ({
        id: cl.id,
        primary: `${cl.patientName} · ${cl.ngapCode}`,
        secondary: cl.bordereauNumber || cl.chifaNumber,
        trailing: formatMoney(cl.totalAmountDzd, currency),
        statusTone:
          cl.status === 'Reimbursed'
            ? 'positive'
            : cl.status === 'Rejected'
            ? 'danger'
            : 'warning',
      })),
    [chifaClaims, currency]
  );

  const historique = useMemo(
    () =>
      buildMedicalHistorique({
        language,
        currency,
        branchName,
        consultations,
        appointments,
        prescriptions,
        chifaClaims,
        isEmergencyAlarmActive,
        consumables,
        patients,
      }),
    [language, currency, branchName, consultations, appointments, prescriptions, chifaClaims, isEmergencyAlarmActive, consumables, patients]
  );

  const quickActions: HomeQuickAction[] = [
    {
      id: 'med-queue',
      label: l3(language, 'Salle d’Attente & Triage', 'Waiting Queue', 'قاعة الانتظار'),
      icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'scheduler',
      onClick: () => setScreenAction('scheduler'),
    },
    {
      id: 'med-agenda',
      label: l3(language, 'Agenda Médecins', 'Clinic Agenda', 'مواعيد الأطباء'),
      icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'agenda',
      onClick: () => setScreenAction('agenda'),
    },
    {
      id: 'med-rx',
      label: l3(language, 'Ordonnance & Labo', 'Prescriptions & Lab', 'الوصفات والتحاليل'),
      icon: <Stethoscope size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'shop',
      onClick: () => setScreenAction('shop'),
    },
  ];

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'med-agenda',
        tone: 'brown',
        title: l3(language, 'Agenda & Rendez-vous', 'Doctor Agenda', 'مواعيد العيادة'),
        icon: <Calendar size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: appointments.length,
        items: agendaRows,
        targetScreen: 'agenda',
        emptyTitle: l3(language, 'Aucun rendez-vous prévu.', 'No appointments scheduled.', 'لا توجد مواعيد.'),
        emptyCtaLabel: l3(language, 'Ouvrir agenda', 'Open agenda', 'فتح المواعيد'),
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget="dashboard"
      setupOverrides={{ medicalConsultations: consultations }}
      testId="home-medical"
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.medical_clinic}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'CLINIQUE & TRIAGE', 'MEDICAL CLINIC', 'العيادة الطبية')}
            headline={
              isEmergencyAlarmActive
                ? l3(language, 'ALERTE URGENCE', 'EMERGENCY ALERT', 'طوارئ نشطة')
                : waitingCount > 0
                ? l3(language, `${waitingCount} EN ATTENTE`, `${waitingCount} IN QUEUE`, `${waitingCount} في الانتظار`)
                : appointments.length > 0
                ? l3(language, `${appointments.length} RENDEZ-VOUS`, `${appointments.length} BOOKINGS`, `${appointments.length} مواعيد`)
                : patients.length > 0
                ? l3(language, `${patients.length} DOSSIERS DMP`, `${patients.length} PATIENT FILES`, `${patients.length} ملفات مرضى`)
                : l3(language, 'CLINIQUE PRÊTE', 'CLINIC READY', 'العيادة جاهزة')
            }
            summary={
              isEmergencyAlarmActive
                ? l3(
                    language,
                    `Signal d'urgence actif. ${waitingCount} patient(s) en file et ${lowConsumablesCount} alerte(s) consommables.`,
                    `Emergency signal active. ${waitingCount} patient(s) waiting and ${lowConsumablesCount} supply alert(s).`,
                    `تنبيه طوارئ نشط. ${waitingCount} مرضى في الانتظار و${lowConsumablesCount} تنبيهات مستلزمات.`
                  )
                : l3(
                    language,
                    `${appointments.length} rendez-vous planifié(s), ${patients.length} dossier(s) DMP et ${lowConsumablesCount} alerte(s) consommables.`,
                    `${appointments.length} appointment(s) scheduled, ${patients.length} patient record(s), and ${lowConsumablesCount} low supply item(s).`,
                    `${appointments.length} مواعيد مبرمجة، ${patients.length} ملفات مرضى و${lowConsumablesCount} مستلزمات منخفضة.`
                  )
            }
            stats={[
              { value: waitingCount, label: l3(language, 'En attente', 'Waiting', 'في الانتظار') },
              { value: appointments.length, label: l3(language, 'Rendez-vous', 'Appointments', 'المواعيد') },
              { value: patients.length > 0 ? patients.length : chifaClaims.length, label: patients.length > 0 ? l3(language, 'Patients', 'Patients', 'المرضى') : l3(language, 'Chifa', 'Chifa claims', 'الشفاء') },
            ]}
            targetScreen={canAccessDashboard ? 'dashboard' : 'scheduler'}
          />
        }
        priorityTitle={l3(language, 'Agenda & Rendez-vous du Jour', 'Doctor Priority Agenda', 'أولويات مواعيد الأطباء')}
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Cliniques', 'Clinical Spaces', 'أقسام العيادة')}
        displacedPriorityCard={priorityCardNode}
      >
        {canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'med-queue',
              tone: 'terracotta',
              title: l3(language, 'Salle d’Attente & Consultations', 'Queue & Consultations', 'الانتظار والفحوصات'),
              icon: <Clock size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: consultations.length,
              countLabel: `${waitingCount} ${l3(language, 'en attente', 'waiting', 'في الانتظار')}`,
              items: queueRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'File d’attente vide.', 'Waiting room is empty.', 'قاعة الانتظار فارغة.'),
              emptyCtaLabel: l3(language, 'Ouvrir accueil', 'Open queue', 'فتح الانتظار'),
            }}
          />
        )}

        {canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'med-patients',
              tone: 'lavender',
              title: l3(language, 'Dossiers Patients (DMP)', 'Patient Records', 'ملفات المرضى'),
              icon: <Users size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: patients.length,
              items: patientRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun patient enregistré.', 'No patients registered.', 'لا يوجد مرضى.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Créer dossier', 'Add patient', 'إضافة مريض') : undefined,
            }}
          />
        )}

        {canAccessShop && (
          <HomePreviewCard
            config={{
              id: 'med-prescriptions',
              tone: 'brown',
              title: l3(language, 'Ordonnances & Labo', 'Prescriptions & Lab', 'الوصفات والتحاليل'),
              icon: <Stethoscope size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: prescriptions.length,
              items: rxRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Aucune ordonnance émise.', 'No prescriptions issued.', 'لا توجد وصفات.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouvelle ordonnance', 'Open prescriptions', 'فتح الوصفات') : undefined,
            }}
          />
        )}

        {canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'med-billing',
              tone: 'sage',
              title: l3(language, 'Caisse & Bordereaux Chifa', 'Chifa & Clinic Cashier', 'الصندوق وتعويضات الشفاء'),
              icon: <CreditCard size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: chifaClaims.length,
              items: chifaRows,
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucun bordereau Chifa.', 'No Chifa claims logged.', 'لا توجد فواتير شفاء.'),
              emptyCtaLabel: canAccessAgenda || !isReadOnlyAuditor ? l3(language, 'Ouvrir caisse', 'Open billing', 'فتح الفوترة') : undefined,
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 10. AUTO GARAGE & FLEET (auto_garage) — 4-Row Bento Home (40 / 60)
// ============================================================================
export const AutoGarageHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName } = useAtriumSelector(
    (s) => ({
      role: s.activeGarageRole || 'gerant',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Atelier',
    }),
    shallowEqualObjects
  );

  const { orders, vehicles, parts, bays, fleets, invoices } = useGarageData();

  const occupiedBays = useMemo(() => bays.filter((b) => b.isOccupied).length, [bays]);
  const lowPartsCount = useMemo(
    () => parts.filter((p) => p.stockQuantity <= p.minThreshold).length,
    [parts]
  );

  const orderRows: HomePreviewRow[] = useMemo(
    () =>
      orders.slice(0, 4).map((o) => ({
        id: o.id,
        primary: `${o.orderNumber} · ${o.vehiclePlate}`,
        secondary: [o.vehicleModel, o.clientName, o.technicianName].filter(Boolean).join(' · '),
        trailing: formatMoney(o.finalCostDzd || o.estimatedCostDzd, currency),
        statusTone:
          o.status === 'ReadyForPickup' || o.status === 'Delivered'
            ? 'positive'
            : o.status === 'WaitingParts'
            ? 'danger'
            : 'warning',
      })),
    [orders, currency]
  );

  const vehicleRows: HomePreviewRow[] = useMemo(
    () =>
      vehicles.slice(0, 4).map((v) => ({
        id: v.id,
        primary: `${v.plateNumber} · ${v.brand} ${v.model}`,
        secondary: [v.ownerName, `${v.mileageKm.toLocaleString()} km`].filter(Boolean).join(' · '),
        trailing: v.isFleet ? v.fleetName || 'Flotte' : `${v.year}`,
        statusTone: v.isFleet ? 'warning' : 'neutral',
      })),
    [vehicles]
  );

  const partRows: HomePreviewRow[] = useMemo(
    () =>
      parts.slice(0, 4).map((p) => ({
        id: p.id,
        primary: p.name,
        secondary: [p.sku, p.locationBin].filter(Boolean).join(' · '),
        trailing: `${p.stockQuantity} ${p.unit || 'u'}`,
        statusTone: p.stockQuantity <= p.minThreshold ? 'danger' : 'positive',
      })),
    [parts]
  );

  const invoiceRows: HomePreviewRow[] = useMemo(
    () =>
      invoices.slice(0, 4).map((inv) => ({
        id: inv.id,
        primary: `${inv.invoiceNumber} · ${inv.clientName}`,
        secondary: inv.vehiclePlate,
        trailing: formatMoney(inv.netToPayDzd || inv.totalTtc, currency),
        statusTone: inv.isPaid ? 'positive' : 'warning',
      })),
    [invoices, currency]
  );

  const historique = useMemo(
    () =>
      buildGarageHistorique({
        language,
        currency,
        branchName,
        role,
        orders,
        invoices,
        parts,
        bays,
        vehicles,
      }),
    [language, currency, branchName, role, orders, invoices, parts, bays, vehicles]
  );

  const isTech = role === 'mecanicien';
  const isParts = role === 'magasinier';
  const isCashier = role === 'caisse';
  const isReception = role === 'reception';

  const quickActions: HomeQuickAction[] = [
    {
      id: 'gar-orders',
      label: l3(language, 'Ordres de Réparation (OR)', 'Repair Orders', 'أوامر التصليح'),
      icon: <Wrench size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'scheduler',
      onClick: () => setScreenAction('scheduler'),
    },
    ...(!isParts
      ? [
          {
            id: 'gar-vehicles',
            label: l3(language, 'Parc Véhicules & Flottes', 'Vehicles & Fleets', 'المركبات والأساطيل'),
            icon: <Car size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => setScreenAction('members'),
          },
        ]
      : []),
    {
      id: 'gar-parts',
      label: l3(language, 'Magasin Pièces Détachées', 'Spare Parts Depot', 'مخزن قطع الغيار'),
      icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
      targetScreen: 'shop',
      onClick: () => setScreenAction('shop'),
    },
  ];

  const primaryScreen =
    isTech || isReception
      ? ('scheduler' as const)
      : isParts
      ? ('shop' as const)
      : isCashier
      ? ('finance' as const)
      : ('dashboard' as const);

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'gar-bays',
        tone: 'brown',
        title: l3(language, 'État des Ponts & Flottes', 'Workshop Bays Status', 'حالة الأرصفة والأساطيل'),
        icon: <Wrench size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: bays.length,
        items: bays.slice(0, 4).map((b) => ({
          id: b.id,
          primary: b.name,
          secondary: b.assignedTechnicianName || b.bayType,
          trailing: b.isOccupied
            ? l3(language, 'Occupé', 'Busy', 'مشغول')
            : l3(language, 'Libre', 'Free', 'متاح'),
          statusTone: b.isOccupied ? 'warning' : 'positive',
        })),
        targetScreen: 'scheduler',
        emptyTitle: l3(language, 'Aucun pont configuré.', 'No workshop bays listed.', 'لا توجد أرصفة.'),
        emptyCtaLabel: l3(language, 'Ouvrir ponts', 'Open bays', 'فتح الأرصفة'),
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget={role === 'gerant' || isReception || isCashier ? 'dashboard' : primaryScreen}
      dashboardLabel={
        isTech
          ? l3(language, 'Poste Ponts', 'Bay Kanban', 'أرصفة العمل')
          : isParts
          ? l3(language, 'Magasin Pièces', 'Parts Queue', 'قطع الغيار')
          : undefined
      }
      setupOverrides={{ garageOrders: orders }}
      testId={`home-garage-${role}`}
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.auto_garage}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'ATELIER AUTO & PONTS', 'AUTO GARAGE & BAYS', 'ورشة السيارات')}
            headline={(() => {
              const activeOrCount = orders.filter(
                (o) => o.status === 'InRepair' || o.status === 'Diagnostic'
              ).length;
              if (activeOrCount > 0) {
                return l3(
                  language,
                  `${activeOrCount} OR EN COURS`,
                  `${activeOrCount} ACTIVE JOBS`,
                  `${activeOrCount} قيد الإصلاح`
                );
              }
              if (lowPartsCount > 0) {
                return l3(
                  language,
                  `${lowPartsCount} RUPTURE${lowPartsCount > 1 ? 'S' : ''} PIÈCES`,
                  `${lowPartsCount} LOW PARTS`,
                  `${lowPartsCount} نقص قطع`
                );
              }
              if (orders.length > 0) {
                return l3(
                  language,
                  `${orders.length} ORDRES OUVERTS`,
                  `${orders.length} OPEN ORDERS`,
                  `${orders.length} أوامر تصليح`
                );
              }
              if (bays.length > 0) {
                return l3(
                  language,
                  `${bays.length} PONTS DISPONIBLES`,
                  `${bays.length} BAYS READY`,
                  `${bays.length} أرصفة جاهزة`
                );
              }
              return l3(language, 'ATELIER PRÊT', 'GARAGE READY', 'الورشة جاهزة');
            })()}
            summary={
              isTech || isParts
                ? l3(
                    language,
                    `${occupiedBays}/${bays.length} pont(s) occupé(s), ${fleets.length} flotte(s) B2B et ${lowPartsCount} alerte(s) pièces.`,
                    `${occupiedBays}/${bays.length} workshop bay(s) busy, ${fleets.length} fleet account(s), and ${lowPartsCount} low part(s).`,
                    `${occupiedBays}/${bays.length} أرصفة مشغولة، ${fleets.length} أساطيل و${lowPartsCount} تنبيهات قطع.`
                  )
                : l3(
                    language,
                    `${occupiedBays}/${bays.length} pont(s) occupé(s), ${orders.length} ordre(s) de réparation et ${lowPartsCount} alerte(s) pièces.`,
                    `${occupiedBays}/${bays.length} bay(s) occupied, ${orders.length} repair order(s), and ${lowPartsCount} low part(s).`,
                    `${occupiedBays}/${bays.length} أرصفة مشغولة، ${orders.length} أوامر تصليح و${lowPartsCount} تنبيهات قطع.`
                  )
            }
            stats={[
              {
                value: `${occupiedBays}/${bays.length}`,
                label: l3(language, 'Ponts occupés', 'Bays busy', 'الأرصفة'),
              },
              {
                value: orders.length,
                label: l3(language, 'Ordres OR', 'Repair orders', 'الأوامر'),
              },
              {
                value: lowPartsCount,
                label: l3(language, 'Ruptures', 'Low parts', 'نقص قطع'),
              },
            ]}
            targetScreen={primaryScreen}
          />
        }
        priorityTitle={l3(language, 'État des Ponts & Travaux', 'Priority Workshop Bays', 'أولويات أرصفة الورشة')}
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Atelier Auto', 'Garage Workspaces', 'أقسام الورشة')}
        displacedPriorityCard={priorityCardNode}
      >
        {canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'gar-orders',
              tone: 'terracotta',
              title: l3(language, 'Ordres de Réparation (OR)', 'Repair Orders', 'أوامر التصليح'),
              icon: <Wrench size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: orders.length,
              items: orderRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucun ordre de réparation.', 'No repair orders open.', 'لا توجد أوامر تصليح.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouvel OR', 'Open orders', 'فتح الأوامر') : l3(language, 'Voir OR', 'Open orders', 'عرض الأوامر'),
            }}
          />
        )}

        {!isParts && canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'gar-vehicles',
              tone: 'lavender',
              title: l3(language, 'Véhicules & Cartes Grises', 'Vehicle Registry', 'سجل المركبات'),
              icon: <Car size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: vehicles.length,
              items: vehicleRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun véhicule référencé.', 'No vehicles registered.', 'لا توجد مركبات.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Ajouter véhicule', 'Open vehicles', 'عرض المركبات') : undefined,
            }}
          />
        )}

        {canAccessShop && (
          <HomePreviewCard
            config={{
              id: 'gar-parts',
              tone: 'brown',
              title: l3(language, 'Magasin Pièces Détachées', 'Spare Parts Inventory', 'مخزن قطع الغيار'),
              icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: parts.length,
              countLabel: `${lowPartsCount} ${l3(language, 'critiques', 'low', 'منخفضة')}`,
              items: partRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Aucune pièce en stock.', 'No spare parts listed.', 'المخزن فارغ.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Gérer pièces', 'Open parts', 'فتح المخزن') : l3(language, 'Voir pièces', 'Open parts', 'عرض المخزن'),
            }}
          />
        )}

        {!isTech && !isParts && canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'gar-billing',
              tone: 'sage',
              title: l3(language, 'Facturation DGI & Caisse', 'Billing & Fleet Ledger', 'الفوترة والصندوق'),
              icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: invoices.length,
              items: invoiceRows,
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucune facture émise.', 'No invoices issued yet.', 'لا توجد فواتير.'),
              emptyCtaLabel: l3(language, 'Ouvrir caisse', 'Open billing', 'فتح الفوترة'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 11. REAL ESTATE AGENCY (real_estate) — 4-Row Bento Home (42 / 58)
// ============================================================================
export const RealEstateHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessMandates = useCanAccessScreen('realestate_mandates');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName } = useAtriumSelector(
    (s) => ({
      role: s.activeRealEstateRole || 'direction',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Agence',
    }),
    shallowEqualObjects
  );

  const { properties, mandates, leases, quittances, visits, inspections } = useRealEstateData();

  const totalRentRoll = useMemo(
    () =>
      leases
        .filter((l) => l.status === 'Active')
        .reduce((sum, l) => sum + (l.monthlyRentDzd || 0), 0),
    [leases]
  );

  const mandateRows: HomePreviewRow[] = useMemo(
    () =>
      mandates.slice(0, 4).map((m) => ({
        id: m.id,
        primary: `${m.mandateNumber} · ${m.propertyTitle}`,
        secondary: [m.ownerFullName, m.isExclusive ? 'Exclusif' : 'Simple'].join(' · '),
        trailing: formatMoney(m.askingPriceDzd, currency),
        statusTone:
          m.status === 'Active' ? 'positive' : m.status === 'Expiring' ? 'warning' : 'neutral',
      })),
    [mandates, currency]
  );

  const propertyRows: HomePreviewRow[] = useMemo(
    () =>
      properties.slice(0, 4).map((p) => ({
        id: p.id,
        primary: p.title,
        secondary: [p.cityWilaya, `${p.surfaceM2} m²`, p.listingType].join(' · '),
        trailing: formatMoney(p.priceDzd, currency),
        statusTone: p.status === 'Available' ? 'positive' : 'neutral',
      })),
    [properties, currency]
  );

  const leaseRows: HomePreviewRow[] = useMemo(
    () =>
      leases.slice(0, 4).map((l) => ({
        id: l.id,
        primary: `${l.propertyTitle} · ${l.tenantName}`,
        secondary: l.endDate,
        trailing: `${formatMoney(l.monthlyRentDzd, currency)}/m`,
        statusTone: (l.arrearsDzd || 0) > 0 ? 'danger' : 'positive',
      })),
    [leases, currency]
  );

  const visitRows: HomePreviewRow[] = useMemo(
    () =>
      visits.slice(0, 4).map((v) => ({
        id: v.id,
        primary: `${v.clientFullName} · ${v.propertyTitle}`,
        secondary: [v.negotiatorName, v.visitTimestamp?.slice(0, 10)].filter(Boolean).join(' · '),
        trailing: v.clientImpression || 'Visite',
        statusTone:
          v.clientImpression === 'OfferSubmitted' || v.clientImpression === 'Interested'
            ? 'positive'
            : 'neutral',
      })),
    [visits]
  );

  const quittanceRows: HomePreviewRow[] = useMemo(
    () =>
      quittances.slice(0, 4).map((q) => ({
        id: q.id,
        primary: `${q.quittanceNumber} · ${q.tenantName}`,
        secondary: `${q.propertyTitle} · ${q.periodMonth}/${q.periodYear}`,
        trailing: formatMoney(q.totalCollectedDzd, currency),
        statusTone: q.isDisbursedToOwner ? 'positive' : 'warning',
      })),
    [quittances, currency]
  );

  const historique = useMemo(
    () =>
      buildRealEstateHistorique({
        language,
        currency,
        branchName,
        role,
        visits,
        quittances,
        mandates,
        inspections,
        leases,
        properties,
      }),
    [language, currency, branchName, role, visits, quittances, mandates, inspections, leases, properties]
  );

  const isNegociateur = role === 'negociateur';
  const isLocatif = role === 'gestionnaire_locatif';
  const isNotaireCompta = role === 'notaire_compta';

  const quickActions: HomeQuickAction[] = [
    ...(!isLocatif
      ? [
          {
            id: 're-mandates',
            label: l3(language, 'Mandats Décret 09-18', 'Mandates Registry', 'الوكالات العقارية'),
            icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'realestate_mandates' as const,
            onClick: () => setScreenAction('realestate_mandates'),
          },
        ]
      : []),
    ...(!isNotaireCompta
      ? [
          {
            id: 're-properties',
            label: l3(language, 'Portefeuille Biens & Titres', 'Properties Portfolio', 'محفظة العقارات'),
            icon: <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => setScreenAction('members'),
          },
        ]
      : []),
    ...(!isNegociateur
      ? [
          {
            id: 're-leases',
            label: l3(language, 'Contrats & Baux', 'Leases & Renewals', 'عقود الكراء'),
            icon: <Key size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
  ];

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 're-side-activity',
        tone: 'brown',
        title: isLocatif
          ? l3(language, 'États des Lieux', 'Property Inspections', 'معاينة العقارات')
          : l3(language, 'Bons de Visite GPS', 'Signed Visit Slips', 'وصولات الزيارة'),
        icon: <FileCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: isLocatif ? inspections.length : visits.length,
        items: isLocatif
          ? inspections.slice(0, 4).map((ins) => ({
              id: ins.id,
              primary: ins.propertyTitle,
              secondary: `${ins.inspectionDate} · ${ins.generalCondition}`,
              trailing: ins.isSigned
                ? l3(language, 'Signé', 'Signed', 'موقع')
                : l3(language, 'Brouillon', 'Draft', 'مسودة'),
              statusTone: ins.isSigned ? 'positive' : 'warning',
            }))
          : visitRows,
        targetScreen: isNotaireCompta ? 'finance' : 'registrations',
        emptyTitle: l3(language, 'Aucune visite récente.', 'No recent visits logged.', 'لا توجد زيارات.'),
        emptyCtaLabel: l3(language, 'Voir suivi', 'Open view', 'عرض القائمة'),
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget="dashboard"
      setupOverrides={{ reProperties: properties }}
      testId={`home-realestate-${role}`}
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.real_estate}
        heroChildren={(() => {
          const arrearsCount = leases.filter((l) => (l.arrearsDzd || 0) > 0).length;
          return (
            <HomeAnchorCard
              eyebrow={l3(language, 'AGENCE IMMOBILIÈRE', 'REAL ESTATE', 'الوكالة العقارية')}
              headline={
                isNegociateur
                  ? mandates.length > 0
                    ? l3(
                        language,
                        `${mandates.length} MANDATS ACTIFS`,
                        `${mandates.length} ACTIVE MANDATES`,
                        `${mandates.length} وكالات نشطة`
                      )
                    : properties.length > 0
                    ? l3(
                        language,
                        `${properties.length} BIENS EN PORTEFEUILLE`,
                        `${properties.length} PROPERTIES LISTED`,
                        `${properties.length} عقارات مسجلة`
                      )
                    : l3(language, 'PORTEFEUILLE PRÊT', 'PORTFOLIO READY', 'المحفظة جاهزة')
                  : arrearsCount > 0
                  ? l3(
                      language,
                      `${arrearsCount} IMPAYÉ${arrearsCount > 1 ? 'S' : ''}`,
                      `${arrearsCount} ARREARS`,
                      `${arrearsCount} متأخرات`
                    )
                  : leases.length > 0
                  ? l3(
                      language,
                      `${leases.length} BAUX ACTIFS`,
                      `${leases.length} ACTIVE LEASES`,
                      `${leases.length} عقود جارية`
                    )
                  : properties.length > 0
                  ? l3(
                      language,
                      `${properties.length} BIENS EN GESTION`,
                      `${properties.length} MANAGED PROPERTIES`,
                      `${properties.length} عقارات تحت الإدارة`
                    )
                  : l3(language, 'AGENCE PRÊTE', 'AGENCY READY', 'الوكالة جاهزة')
              }
              summary={
                isNegociateur
                  ? l3(
                      language,
                      `${properties.length} bien(s) en portefeuille, ${visits.length} bon(s) de visite et ${mandates.length} mandat(s) 09-18.`,
                      `${properties.length} properties listed, ${visits.length} visit slip(s), and ${mandates.length} mandate(s).`,
                      `${properties.length} عقارات، ${visits.length} وصولات زيارة و${mandates.length} وكالات.`
                    )
                  : isNotaireCompta
                  ? l3(
                      language,
                      `${properties.length} bien(s) en vitrine, ${mandates.length} mandat(s) et ${visits.length} visite(s) terrain.`,
                      `${properties.length} property listing(s), ${mandates.length} mandate(s), and ${visits.length} field visit(s).`,
                      `${properties.length} عقارات، ${mandates.length} وكالات و${visits.length} زيارات ميدانية.`
                    )
                  : l3(
                      language,
                      `${formatMoney(totalRentRoll, currency)} de loyers mensuels sur ${leases.length} bail(aux) et ${quittances.length} quittance(s).`,
                      `${formatMoney(totalRentRoll, currency)} monthly rent roll across ${leases.length} lease(s) and ${quittances.length} receipt(s).`,
                      `${formatMoney(totalRentRoll, currency)} إيجارات شهرية عبر ${leases.length} عقود و${quittances.length} وصولات.`
                    )
              }
              stats={
                isNegociateur
                  ? [
                      { value: mandates.length, label: l3(language, 'Mandats', 'Mandates', 'الوكالات') },
                      { value: properties.length, label: l3(language, 'Biens', 'Properties', 'العقارات') },
                      { value: visits.length, label: l3(language, 'Visites', 'Visits', 'الزيارات') },
                    ]
                  : [
                      { value: properties.length, label: l3(language, 'Biens', 'Properties', 'العقارات') },
                      { value: leases.length, label: l3(language, 'Baux', 'Leases', 'العقود') },
                      { value: arrearsCount, label: l3(language, 'Impayés', 'Arrears', 'المتأخرات') },
                    ]
              }
              targetScreen="dashboard"
            />
          );
        })()}
        priorityTitle={
          isLocatif
            ? l3(language, 'États des Lieux Récents', 'Property Inspections', 'معاينة العقارات')
            : l3(language, 'Bons de Visite GPS', 'Signed Visit Slips', 'وصولات الزيارة')
        }
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Agence Immobilière', 'Real Estate Spaces', 'أقسام الوكالة')}
        displacedPriorityCard={priorityCardNode}
      >
        {!isLocatif && canAccessMandates && (
          <HomePreviewCard
            config={{
              id: 're-mandates',
              tone: 'terracotta',
              title: l3(language, 'Mandats Décret 09-18', 'Sales Mandates', 'الوكالات القانونية'),
              icon: <FileText size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: mandates.length,
              items: mandateRows,
              targetScreen: 'realestate_mandates',
              emptyTitle: l3(language, 'Aucun mandat enregistré.', 'No mandates registered.', 'لا توجد وكالات.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Nouveau mandat', 'Add mandate', 'إضافة وكالة') : undefined,
            }}
          />
        )}

        {!isNotaireCompta && canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 're-properties',
              tone: 'lavender',
              title: l3(language, 'Biens & Livrets Fonciers', 'Properties & Titles', 'العقارات والدفاتر العقارية'),
              icon: <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: properties.length,
              items: propertyRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Aucun bien répertorié.', 'No properties listed.', 'لا توجد عقارات.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Ajouter bien', 'Add property', 'إضافة عقار') : undefined,
            }}
          />
        )}

        {!isNegociateur && canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 're-leases',
              tone: 'brown',
              title: l3(language, 'Baux & Locations', 'Active Leases', 'عقود الإيجار'),
              icon: <Key size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: leases.length,
              items: leaseRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucun bail actif.', 'No active leases.', 'لا توجد عقود إيجار.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Créer bail', 'Open leases', 'فتح العقود') : undefined,
            }}
          />
        )}

        {!isNegociateur && canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 're-finance',
              tone: 'sage',
              title: l3(language, 'Quittances & Règlements', 'Receipts & Owner Payouts', 'الوصولات وتسوية الملاك'),
              icon: <Wallet size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: quittances.length,
              items: quittanceRows,
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucune quittance émise.', 'No rent receipts issued.', 'لا توجد وصولات.'),
              emptyCtaLabel: l3(language, 'Ouvrir caisse', 'Open finance', 'فتح المالية'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};

// ============================================================================
// 12. MANUFACTURING & PRODUCTION (manufacturing_production) — 4-Row Bento Home (36 / 64)
// ============================================================================
export const ManufacturingHomeView: React.FC<HomeViewProps> = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const canAccessScheduler = useCanAccessScreen('scheduler');
  const canAccessMembers = useCanAccessScreen('members');
  const canAccessShop = useCanAccessScreen('shop');
  const canAccessFinance = useCanAccessScreen('finance');
  const { role, currency, branchName } = useAtriumSelector(
    (s) => ({
      role: s.activeManufacturingRole || 'gerant',
      currency: selectCurrentBusinessConfigFromState(s).currency || 'DZD',
      branchName: selectCurrentBranchFromState(s)?.name || 'Usine',
    }),
    shallowEqualObjects
  );

  const { boms, orders, materials, vouchers, qcRecords } = useManufacturingData();

  const activeOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'InProduction' || o.status === 'MaterialsIssued' || o.status === 'QC'
      ).length,
    [orders]
  );

  const lowMaterialsCount = useMemo(
    () => materials.filter((m) => m.availableStock <= m.reorderThreshold).length,
    [materials]
  );

  const orderRows: HomePreviewRow[] = useMemo(
    () =>
      orders.slice(0, 4).map((o) => ({
        id: o.id,
        primary: `${o.orderNumber} · ${o.productName}`,
        secondary: [`${o.actualQuantityProduced || 0}/${o.targetQuantity}`, o.dueDate].join(' · '),
        trailing: o.status,
        statusTone:
          o.status === 'Completed'
            ? 'positive'
            : o.status === 'QC' || o.status === 'QC_Pending'
            ? 'warning'
            : 'neutral',
      })),
    [orders]
  );

  const bomRows: HomePreviewRow[] = useMemo(
    () =>
      boms.slice(0, 4).map((b) => ({
        id: b.id,
        primary: `${b.bomCode} · ${b.finishedProductName}`,
        secondary: `${b.components.length} comp. · ${b.batchYield} ${b.unit}`,
        trailing: formatMoney(b.estimatedCostDzd, currency),
        statusTone: b.isActive ? 'positive' : 'neutral',
      })),
    [boms, currency]
  );

  const materialRows: HomePreviewRow[] = useMemo(
    () =>
      materials.slice(0, 4).map((m) => ({
        id: m.id,
        primary: m.name,
        secondary: [m.sku, m.warehouseLocation].filter(Boolean).join(' · '),
        trailing: `${m.availableStock} ${m.unit}`,
        statusTone: m.availableStock <= m.reorderThreshold ? 'danger' : 'positive',
      })),
    [materials]
  );

  const qcRows: HomePreviewRow[] = useMemo(
    () =>
      qcRecords.slice(0, 4).map((q) => ({
        id: q.id,
        primary: `${q.inspectionNumber} · ${q.productName}`,
        secondary: [q.orderNumber, `Lot ${q.batchLotNumber}`].join(' · '),
        trailing: `${q.acceptedQuantity}/${q.inspectedQuantity}`,
        statusTone:
          q.verdict === 'Accepted'
            ? 'positive'
            : q.verdict === 'Quarantined' || q.verdict === 'Scrapped'
            ? 'danger'
            : 'warning',
      })),
    [qcRecords]
  );

  const historique = useMemo(
    () =>
      buildManufacturingHistorique({
        language,
        currency,
        branchName,
        role,
        orders,
        qcRecords,
        materials,
        vouchers,
        boms,
      }),
    [language, currency, branchName, role, orders, qcRecords, materials, vouchers, boms]
  );

  // OPERATOR KIOSK ROLE (non-executive)
  if (role === 'operateur') {
    return (
      <HomeShell
        roleKey="operateur"
        quickActions={[
          {
            id: 'mfg-station',
            label: l3(language, 'Poste Machine Tactile', 'Open Machine Station', 'محطة الآلة'),
            icon: <Factory size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'dashboard',
            onClick: () => setScreenAction('dashboard'),
          },
          {
            id: 'mfg-tasks',
            label: l3(language, 'Mes Ordres OF', 'Assigned Orders', 'أوامر التصنيع'),
            icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler',
            onClick: () => setScreenAction('scheduler'),
          },
        ]}
        dashboardTarget="dashboard"
        dashboardLabel={l3(language, 'Ouvrir Poste Machine', 'Open Station', 'فتح محطة الآلة')}
        setupOverrides={{ mfgBomRecipes: boms }}
        testId="home-manufacturing-operateur"
      >
        <HomeHeroRow
          ratio={CATEGORY_HOME_RATIO.manufacturing_production}
          heroChildren={
            <HomeAnchorCard
              eyebrow={l3(language, 'USINE · LIGNE ACTIVE', 'FACTORY · SHOP FLOOR', 'المصنع · الخط النشط')}
              headline={
                activeOrdersCount > 0
                  ? l3(
                      language,
                      `${activeOrdersCount} OF EN PRODUCTION`,
                      `${activeOrdersCount} LIVE BATCHES`,
                      `${activeOrdersCount} أوامر جارية`
                    )
                  : orders.length > 0
                  ? l3(
                      language,
                      `${orders.length} OF ASSIGNÉS`,
                      `${orders.length} ASSIGNED ORDERS`,
                      `${orders.length} أوامر مسندة`
                    )
                  : l3(language, 'POSTE EN VEILLE', 'STATION READY', 'المحطة جاهزة')
              }
              summary={l3(
                language,
                `${orders.length} ordre(s) de fabrication assigné(s), ${materials.length} matière(s) première(s) et ${qcRecords.length} contrôle(s) qualité.`,
                `${orders.length} production order(s) assigned, ${materials.length} raw material(s), and ${qcRecords.length} QC check(s).`,
                `${orders.length} أوامر تصنيع، ${materials.length} مواد أولية و${qcRecords.length} فحوصات جودة.`
              )}
              stats={[
                { value: activeOrdersCount, label: l3(language, 'OF actifs', 'Live OFs', 'أوامر جارية') },
                { value: materials.length, label: l3(language, 'Matières', 'Materials', 'المواد') },
                { value: qcRecords.length, label: l3(language, 'Contrôles QC', 'QC checks', 'الجودة') },
              ]}
              targetScreen="dashboard"
            />
          }
          priorityTitle={l3(language, 'Ordres Assignés', 'Assigned Fabrication Orders', 'الأوامر الموكلة')}
          priorityChildren={
            <HomePreviewCard
              config={{
                id: 'mfg-op-orders',
                tone: 'brown',
                title: l3(language, 'Ordres de Fabrication (OF)', 'Production Orders', 'أوامر التصنيع'),
                icon: <Factory size={20} strokeWidth={1.8} aria-hidden="true" />,
                count: orders.length,
                items: orderRows,
                targetScreen: 'scheduler',
                emptyTitle: l3(language, 'Aucun ordre de fabrication.', 'No orders assigned.', 'لا توجد أوامر.'),
                emptyCtaLabel: l3(language, 'Voir file', 'Open orders', 'عرض الأوامر'),
              }}
            />
          }
        />

        <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

        <HomeOperationalRow title={l3(language, 'Suivi Atelier & Consommation', 'Shop Floor Resources', 'موارد خط الإنتاج')}>
          <HomeKioskCard
            config={{
              id: 'mfg-workstation-kiosk',
              eyebrow: l3(language, 'Ligne Active', 'Shop Floor Live', 'الخط النشط'),
              title: l3(language, 'Chrono Poste & Déclaration Pièces', 'Run Timer & Scrap Declaration', 'تسجيل الإنتاج والقطع التالفة'),
              ctaLabel: l3(language, 'Ouvrir la Station', 'Launch Workstation', 'فتح محطة العمل'),
              icon: <Factory size={20} strokeWidth={1.8} aria-hidden="true" />,
              metricValue: activeOrdersCount,
              metricLabel: l3(language, 'OF actifs', 'Live OFs', 'أوامر جارية'),
              items: orderRows.slice(0, 3),
              targetScreen: 'dashboard',
            }}
          />
          <HomePreviewCard
            config={{
              id: 'mfg-op-materials',
              tone: 'terracotta',
              title: l3(language, 'Matières & Bons BSM', 'Assigned Raw Materials', 'المواد الأولية'),
              icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: materials.length,
              items: materialRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucune matière listée.', 'No raw materials listed.', 'لا توجد مواد.'),
              emptyCtaLabel: l3(language, 'Voir magasin', 'Open depot', 'فتح المخزن'),
            }}
          />
          <HomePreviewCard
            config={{
              id: 'mfg-op-qc',
              tone: 'sage',
              title: l3(language, 'Contrôles & Conformité Lots', 'Batch Quality Checks', 'فحوصات المطابقة'),
              icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: qcRecords.length,
              items: qcRows,
              targetScreen: 'dashboard',
              emptyTitle: l3(language, 'Aucun contrôle enregistré.', 'No QC inspections yet.', 'لا توجد فحوصات.'),
              emptyCtaLabel: l3(language, 'Voir QC', 'Open QC', 'فتح الجودة'),
            }}
          />
        </HomeOperationalRow>
      </HomeShell>
    );
  }

  const isStorekeeper = role === 'magasinier';
  const isQuality = role === 'qualite';

  const quickActions: HomeQuickAction[] = [
    ...(!isStorekeeper
      ? [
          {
            id: 'mfg-of',
            label: l3(language, 'Ordres de Fabrication (OF)', 'Production Orders', 'أوامر التصنيع'),
            icon: <Factory size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'scheduler' as const,
            onClick: () => setScreenAction('scheduler'),
          },
        ]
      : []),
    ...(!isQuality
      ? [
          {
            id: 'mfg-materials',
            label: l3(language, 'Matières Premières & BSM', 'Raw Materials', 'المواد الأولية'),
            icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'members' as const,
            onClick: () => setScreenAction('members'),
          },
        ]
      : []),
    ...(role !== 'magasinier'
      ? [
          {
            id: 'mfg-qc',
            label: l3(language, 'Contrôle Qualité & Lots', 'Quality Control', 'مراقبة الجودة'),
            icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
            targetScreen: 'finance' as const,
            onClick: () => setScreenAction('finance'),
          },
        ]
      : []),
  ];

  const priorityCardNode = (
    <HomePreviewCard
      config={{
        id: 'mfg-boms',
        tone: 'brown',
        title: isQuality
          ? l3(language, 'Lots en Quarantaine', 'Quarantined & Alert Batches', 'الدفعات المحجوزة')
          : l3(language, 'Nomenclatures (BOM)', 'Recipes & BOMs', 'وصفات التصنيع'),
        icon: isQuality ? <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" /> : <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
        count: isQuality ? qcRecords.length : boms.length,
        items: isQuality ? qcRows : bomRows,
        targetScreen: isQuality ? 'finance' : 'shop',
        emptyTitle: l3(language, 'Aucune fiche enregistrée.', 'No entries yet.', 'لا توجد بيانات.'),
        emptyCtaLabel: l3(language, 'Ouvrir module', 'Open module', 'فتح القسم'),
      }}
    />
  );

  return (
    <HomeShell
      roleKey={role}
      quickActions={quickActions}
      dashboardTarget="dashboard"
      setupOverrides={{ mfgBomRecipes: boms }}
      testId={`home-manufacturing-${role}`}
    >
      <HomeHeroRow
        ratio={CATEGORY_HOME_RATIO.manufacturing_production}
        heroChildren={
          <HomeAnchorCard
            eyebrow={l3(language, 'USINE & FABRICATION', 'MANUFACTURING', 'المصنع والإنتاج')}
            headline={
              isStorekeeper
                ? lowMaterialsCount > 0
                  ? l3(
                      language,
                      `${lowMaterialsCount} STOCKS BAS`,
                      `${lowMaterialsCount} LOW STOCK`,
                      `${lowMaterialsCount} نقص مخزون`
                    )
                  : materials.length > 0
                  ? l3(
                      language,
                      `${materials.length} MATIÈRES EN STOCK`,
                      `${materials.length} MATERIALS READY`,
                      `${materials.length} مواد متوفرة`
                    )
                  : l3(language, 'MAGASIN PRÊT', 'DEPOT READY', 'المخزن جاهز')
                : isQuality
                ? qcRecords.length > 0
                  ? l3(
                      language,
                      `${qcRecords.length} CONTRÔLES QC`,
                      `${qcRecords.length} QC LOGS`,
                      `${qcRecords.length} فحوصات جودة`
                    )
                  : l3(language, 'QUALITÉ CONFORME', 'QC COMPLIANT', 'الجودة مطابقة')
                : activeOrdersCount > 0
                ? l3(
                    language,
                    `${activeOrdersCount} OF EN PRODUCTION`,
                    `${activeOrdersCount} ACTIVE ORDERS`,
                    `${activeOrdersCount} أوامر نشطة`
                  )
                : boms.length > 0
                ? l3(
                    language,
                    `${boms.length} GAMMES BOM`,
                    `${boms.length} BOM RECIPES`,
                    `${boms.length} وصفات تصنيع`
                  )
                : l3(language, 'USINE PRÊTE', 'PLANT READY', 'المصنع جاهز')
            }
            summary={l3(
              language,
              `${boms.length} nomenclature(s) BOM, ${vouchers.length} bon(s) BSM et ${lowMaterialsCount} matière(s) sous seuil.`,
              `${boms.length} BOM recipe(s), ${vouchers.length} BSM voucher(s), and ${lowMaterialsCount} low stock item(s).`,
              `${boms.length} وصفات BOM، ${vouchers.length} سندات صرف و${lowMaterialsCount} مواد تحت الحد.`
            )}
            stats={[
              { value: activeOrdersCount, label: l3(language, 'OF actifs', 'Active OFs', 'أوامر نشطة') },
              { value: boms.length, label: l3(language, 'BOM', 'BOMs', 'الوصفات') },
              { value: lowMaterialsCount, label: l3(language, 'Alertes MP', 'Low stock', 'تنبيهات') },
            ]}
            targetScreen="dashboard"
          />
        }
        priorityTitle={
          isQuality
            ? l3(language, 'Lots & Arbitrages Qualité', 'Quarantined & QC Lots', 'الدفعات ومراقبة الجودة')
            : l3(language, 'Nomenclatures Actives (BOM)', 'Active Recipes & BOMs', 'وصفات التصنيع النشطة')
        }
        priorityChildren={priorityCardNode}
      />

      <HomeLiveHistoryPod events={historique.events} filters={historique.filters} />

      <HomeOperationalRow
        title={l3(language, 'Espaces Atelier & Stock', 'Factory Spaces', 'أقسام المصنع')}
        displacedPriorityCard={priorityCardNode}
      >
        {!isStorekeeper && canAccessScheduler && (
          <HomePreviewCard
            config={{
              id: 'mfg-orders',
              tone: 'terracotta',
              title: l3(language, 'Ordres de Fabrication (OF)', 'Production Orders', 'أوامر التصنيع'),
              icon: <Factory size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: orders.length,
              items: orderRows,
              targetScreen: 'scheduler',
              emptyTitle: l3(language, 'Aucun OF planifié.', 'No production orders.', 'لا توجد أوامر تصنيع.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Lancer un OF', 'Create order', 'إنشاء أمر') : undefined,
            }}
          />
        )}

        {!isQuality && canAccessMembers && (
          <HomePreviewCard
            config={{
              id: 'mfg-materials',
              tone: 'lavender',
              title: l3(language, 'Matières Premières & BSM', 'Raw Materials & Issues', 'المواد الأولية والمخزن'),
              icon: <Boxes size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: materials.length,
              countLabel: `${lowMaterialsCount} ${l3(language, 'alertes', 'alerts', 'تنبيهات')}`,
              items: materialRows,
              targetScreen: 'members',
              emptyTitle: l3(language, 'Magasin matières vide.', 'No raw materials yet.', 'لا توجد مواد أولية.'),
              emptyCtaLabel: l3(language, 'Ouvrir magasin', 'Open depot', 'فتح المخزن'),
            }}
          />
        )}

        {!isStorekeeper && !isQuality && canAccessShop && (
          <HomePreviewCard
            config={{
              id: 'mfg-bom-card',
              tone: 'brown',
              title: l3(language, 'Recettes & Gammes BOM', 'Bills of Materials', 'المقايييس والوصفات'),
              icon: <Layers size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: boms.length,
              items: bomRows,
              targetScreen: 'shop',
              emptyTitle: l3(language, 'Aucune nomenclature.', 'No BOMs created.', 'لا توجد وصفات.'),
              emptyCtaLabel: !isReadOnlyAuditor ? l3(language, 'Créer BOM', 'Open BOMs', 'فتح الوصفات') : undefined,
            }}
          />
        )}

        {!isStorekeeper && canAccessFinance && (
          <HomePreviewCard
            config={{
              id: 'mfg-qc',
              tone: 'sage',
              title: l3(language, 'Contrôle Qualité & Certificats', 'Quality Control & Metrology', 'مراقبة الجودة'),
              icon: <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />,
              count: qcRecords.length,
              items: qcRows,
              targetScreen: 'finance',
              emptyTitle: l3(language, 'Aucun contrôle enregistré.', 'No QC inspections yet.', 'لا توجد فحوصات.'),
              emptyCtaLabel: l3(language, 'Ouvrir QC', 'Open QC', 'فتح الجودة'),
            }}
          />
        )}
      </HomeOperationalRow>
    </HomeShell>
  );
};
