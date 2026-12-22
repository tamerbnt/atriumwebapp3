import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Wrench,
  BellRing,
  X,
  Eye,
  KeyRound,
  CalendarClock,
  Check,
  ShieldAlert,
  PackageX,
} from 'lucide-react';
import {
  useAtriumSelector,
  showToast,
  selectCurrentBranchFromState,
  selectCurrentBusinessConfigFromState,
  shallowEqualObjects,
  useAtriumActions,
} from '../../../services/store';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { computeScrapYield } from '../../../utils/manufacturingRules';
import {
  validateWorkstationStartPrerequisites,
  evaluateScrapToleranceAlert,
  evaluateMachineMaintenanceStatus,
} from '../../../utils/manufacturingDepth';
import { formatMoney } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { useManufacturingData } from './manufacturingData';
import { ManufacturingOrder, WorkstationSessionLog } from '../../../types';
import { useTranslation } from '../../../utils/useTranslation';
import { useSkeletonLoading } from '../../../hooks/useSkeletonLoading';
import { SkeletonKioskGrid } from '../../ui/skeleton/StructuralSkeletons';
import { OfflineRetryBanner } from '../../common/OfflineRetryBanner';
import { LiveSelect } from '../../ui/live/LiveSelect';
import { AtriumButton } from '../../ui/AtriumButton';
import {
  ScreenHeaderBar,
  ScreenKpiBanner,
  ScreenPod,
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorWideButton,
  ListAdvancedMenuButton,
  buildBranchesByIdMap,
  resolveRecordBranch,
} from '../../ui/kinetic';

const SCRAP_REASON_CODES = [
  {
    id: 'dim_flaw',
    labelFr: 'Défaut Calibrage / Dimensionnel',
    labelEn: 'Calibration / Dimensional Defect',
    labelAr: 'خطأ في الأبعاد والقياس',
  },
  {
    id: 'raw_defect',
    labelFr: 'Défaut Matière Première',
    labelEn: 'Raw Material Defect',
    labelAr: 'عيب في المادة الأولية',
  },
  {
    id: 'power_cut',
    labelFr: 'Coupure Courant Sonelgaz',
    labelEn: 'Sonelgaz Power Outage',
    labelAr: 'انقطاع التيار الكهربائي',
  },
  {
    id: 'tool_wear',
    labelFr: 'Usure / Casse Outil de Coupe',
    labelEn: 'Cutting Tool Wear / Breakage',
    labelAr: 'تآكل أو انكسار أداة القطع',
  },
  {
    id: 'handling',
    labelFr: 'Erreur Réglage / Manipulation',
    labelEn: 'Setup / Handling Error',
    labelAr: 'خطأ في الضبط والتشغيل',
  },
];

export const ManufacturingWorkstationView: React.FC = () => {
  const { language, isRtl } = useTranslation();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const {
    branches,
    staffList,
    currentUser,
    account,
    currentBusinessId,
    currentBranchId,
    isSyncing,
    networkMode,
    lastSyncedAt,
    isSyncTimeout,
    currentBusinessConfig,
    activeManufacturingRole,
  } = useAtriumSelector(
    (s) => ({
      branches: s.branches,
      staffList: s.staff || [],
      currentUser: s.currentUser,
      account: s.account,
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      lastSyncedAt: s.lastSyncedAt,
      isSyncTimeout: s.isSyncTimeout || false,
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      activeManufacturingRole: s.activeManufacturingRole,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, openSettingsTab } = useAtriumActions();
  const businessCurrency = useBusinessCurrency();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const categoryCaps = useMemo(
    () => resolveCategoryCapabilities('manufacturing_production', activeManufacturingRole, currentBusinessConfig),
    [activeManufacturingRole, currentBusinessConfig]
  );
  const hasExplicitModuleOrPreset = Boolean(
    currentBusinessConfig?.tradePresetId ||
      (Array.isArray(currentBusinessConfig?.enabledModules) && currentBusinessConfig.enabledModules.length > 0)
  );
  const isAndonAlertsEnabled =
    (categoryCaps.isModuleEnabled('andon_alerts') || !hasExplicitModuleOrPreset) &&
    !currentBusinessConfig?.disabledModules?.includes('andon_alerts');
  const scrapTolerancePercent = currentBusinessConfig?.categorySettings?.scrapTolerancePercent ?? 3;
  const currentBranch = useAtriumSelector(selectCurrentBranchFromState);
  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);
  const {
    orders,
    boms,
    materials,
    machines,
    maintenanceLogs,
    alerts,
    triggerAndonAlert,
    resolveAndonAlert,
    logWorkstationSession,
    recordScrapWithNcr,
    scheduleMaintenanceTicket,
    completeMaintenanceTicket,
  } = useManufacturingData();

  const branchOperators = useMemo(() => {
    const filtered = staffList.filter((s) =>
      !s.facilityId || !currentBranchId ? true : s.facilityId === currentBranchId || s.branchId === currentBranchId
    );
    if (filtered.length > 0) return filtered;
    if (!currentUser?.id) return [];
    return [
      {
        id: currentUser.id,
        fullName: currentUser.fullName || '',
        role: currentUser.role || '',
        pinCode: '',
      },
    ];
  }, [staffList, currentBranchId, currentUser]);

  const [selectedOperatorId, setSelectedOperatorId] = useState<string>(
    () => branchOperators[0]?.id || ''
  );
  const [operatorPinInput, setOperatorPinInput] = useState<string>('');
  const [pinVerifiedAt, setPinVerifiedAt] = useState<string | undefined>(undefined);
  const [ppeVerifiedAt, setPpeVerifiedAt] = useState<string | undefined>(undefined);

  const activeOperator = useMemo(
    () => branchOperators.find((op) => op.id === selectedOperatorId) || branchOperators[0] || null,
    [branchOperators, selectedOperatorId]
  );

  const [selectedOrderId, setSelectedOrderId] = useState<string>(() => {
    const inProg = orders.find((o) => o.status === 'InProduction');
    return inProg ? inProg.id : orders[0]?.id || '';
  });

  const currentOrder = useMemo<ManufacturingOrder | null>(() => {
    return orders.find((o) => o.id === selectedOrderId) || orders[0] || null;
  }, [orders, selectedOrderId]);

  const currentBom = useMemo(
    () => (currentOrder ? boms.find((b) => b.id === currentOrder.bomId) || null : null),
    [boms, currentOrder]
  );

  const activeMachine = useMemo(() => {
    if (!currentOrder) return machines[0] || null;
    return (
      machines.find((m) => currentOrder.assignedStation?.includes(m.code) || currentOrder.assignedStation === m.name) ||
      machines[0] ||
      null
    );
  }, [machines, currentOrder]);

  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'of' | 'epi' | 'yield'>('of');
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const [epiGlasses, setEpiGlasses] = useState(false);
  const [epiGloves, setEpiGloves] = useState(false);
  const [epiShoes, setEpiShoes] = useState(false);
  const [epiHelmet, setEpiHelmet] = useState(false);
  const epiCount = [epiGlasses, epiGloves, epiShoes, epiHelmet].filter(Boolean).length;
  const isSafetyChecklistComplete = epiCount === 4;

  const ppeChecklist = useMemo(
    () => ({ glasses: epiGlasses, gloves: epiGloves, shoes: epiShoes, helmet: epiHelmet }),
    [epiGlasses, epiGloves, epiShoes, epiHelmet]
  );

  const startPrereq = useMemo(
    () =>
      validateWorkstationStartPrerequisites({
        operator: activeOperator,
        enteredPin: operatorPinInput,
        ppeChecklist,
        order: currentOrder,
        bom: currentBom,
        materials,
      }),
    [activeOperator, operatorPinInput, ppeChecklist, currentOrder, currentBom, materials]
  );

  const openAlerts = useMemo(
    () => alerts.filter((a) => a.status === 'Open' || a.status === 'Acknowledged'),
    [alerts]
  );
  const andonActive = openAlerts.length > 0;

  const maintenanceEvals = useMemo(
    () => evaluateMachineMaintenanceStatus(machines, maintenanceLogs),
    [machines, maintenanceLogs]
  );

  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  const [isFinishModalOpen, setIsFinishModalOpen] = useState(false);
  const [goodQuantityInput, setGoodQuantityInput] = useState('1');
  const [scrapQuantityInput, setScrapQuantityInput] = useState('0');
  const [selectedScrapReason, setSelectedScrapReason] = useState(SCRAP_REASON_CODES[0].id);
  const [activeNumpadField, setActiveNumpadField] = useState<'good' | 'scrap'>('good');

  const finishScrapEval = useMemo(
    () =>
      evaluateScrapToleranceAlert({
        goodQty: parseInt(goodQuantityInput, 10) || 0,
        scrapQty: parseInt(scrapQuantityInput, 10) || 0,
        maxTolerancePercent: scrapTolerancePercent,
      }),
    [goodQuantityInput, scrapQuantityInput, scrapTolerancePercent]
  );

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isRunning) {
      interval = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning]);

  const formatTimer = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`;
  };

  const handleStartTimer = () => {
    if (isReadOnlyAuditor) return;
    if (!startPrereq.pinValid) {
      showToast(
        isAr
          ? 'يرجى إدخال الرمز السري الصحيح للمشغل (4 أرقام)'
          : isEn
          ? 'Operator PIN Gate: Enter a valid 4+ digit operator PIN before starting.'
          : 'Contrôle PIN Opérateur : Saisissez le code PIN valide (4 chiffres) avant démarrage.',
        'error'
      );
      return;
    }
    if (!startPrereq.ppeComplete) {
      showToast(
        isAr
          ? 'تنبيه: يجب تأكيد جميع تدابير السلامة والوقاية (قانون 88-07) قبل تشغيل الآلة'
          : isEn
          ? 'Loi 88-07 Safety: Validate all mandatory PPE items before starting the machine'
          : 'Sécurité Loi 88-07 : Veuillez valider tous les EPI obligatoires avant démarrage',
        'error'
      );
      return;
    }
    if (startPrereq.shortageDetected) {
      triggerAndonAlert({
        alertType: 'MaterialShortage',
        severity: 'warning',
        workstationId: activeMachine?.id,
        workstationName: activeMachine?.name || 'Poste 03 CNC',
        orderId: currentOrder?.id,
        orderNumber: currentOrder?.orderNumber,
        raisedByName: activeOperator?.fullName || currentUser?.fullName || 'Opérateur',
        raisedByStaffId: activeOperator?.id,
        message: `Rupture matière détectée (${startPrereq.shortageMaterials.join(', ')}) pour ${currentOrder?.orderNumber || 'OF'}.`,
      });
    }
    const nowIso = new Date().toISOString();
    setPinVerifiedAt(nowIso);
    setPpeVerifiedAt(nowIso);
    setIsRunning(true);
    if (!sessionStartTime) setSessionStartTime(Date.now());
    showToast(
      isAr
        ? 'تم بدء احتساب وقت دورة التشغيل'
        : isEn
        ? 'Machining cycle timer started'
        : "Chronomètre d'usinage lancé avec succès",
      'info'
    );
  };

  const handlePauseTimer = () => {
    if (isReadOnlyAuditor) return;
    setIsRunning(false);
    showToast(
      isAr
        ? 'تم إيقاف دورة التشغيل مؤقتاً'
        : isEn
        ? 'Production cycle paused'
        : 'Cycle de fabrication mis en pause',
      'info'
    );
  };

  const handleTriggerAndon = (alertType: 'AndonStop' | 'MaterialShortage' = 'AndonStop') => {
    if (isReadOnlyAuditor || !isAndonAlertsEnabled) return;
    const isShortage = alertType === 'MaterialShortage';
    triggerAndonAlert({
      alertType,
      severity: isShortage ? 'warning' : 'critical',
      workstationId: activeMachine?.id || 'wc_decoupe',
      workstationName: activeMachine?.name || 'Poste 03 Découpe & Usinage CNC',
      orderId: currentOrder?.id,
      orderNumber: currentOrder?.orderNumber,
      raisedByName: activeOperator?.fullName || currentUser?.fullName || 'Opérateur CNC',
      raisedByStaffId: activeOperator?.id || currentUser?.id,
      message: isShortage
        ? `Rupture matière signalée en cours de fabrication (${currentOrder?.orderNumber || 'Poste 03'}).`
        : `Arrêt d'urgence / Alerte Andon déclenchée sur ${activeMachine?.name || 'Poste 03 CNC'} (${currentOrder?.orderNumber || 'Atelier'}).`,
    });
    showToast(
      isAr
        ? 'تم إرسال إشعار نداء أندون عاجل لرئيس الورشة والمراقب'
        : isEn
        ? 'Andon alert triggered! Workshop lead & manager notified.'
        : "Alerte Andon persistée ! Le gérant et le chef d'atelier ont été notifiés.",
      'error'
    );
  };

  const handleCancelAndon = () => {
    if (isReadOnlyAuditor || !isAndonAlertsEnabled) return;
    const actor = activeOperator?.fullName || currentUser?.fullName || 'Chef Atelier';
    openAlerts.forEach((a) => {
      resolveAndonAlert(a.id, 'resolve', actor, 'Résolu depuis le terminal atelier');
    });
    showToast(
      isAr
        ? 'تم إلغاء نداء التنبيه العاجل'
        : isEn
        ? 'Andon alert resolved and closed'
        : 'Alerte(s) Andon résolue(s) et clôturée(s)',
      'success'
    );
  };

  const handleOpenFinishModal = () => {
    if (isReadOnlyAuditor) return;
    setIsRunning(false);
    setGoodQuantityInput('1');
    setScrapQuantityInput('0');
    setActiveNumpadField('good');
    setIsFinishModalOpen(true);
  };

  const handleNumpadPress = (digit: string) => {
    if (activeNumpadField === 'good') {
      if (digit === 'C') setGoodQuantityInput('0');
      else setGoodQuantityInput((prev) => (prev === '0' ? digit : prev + digit));
    } else if (digit === 'C') {
      setScrapQuantityInput('0');
    } else {
      setScrapQuantityInput((prev) => (prev === '0' ? digit : prev + digit));
    }
  };

  const handleConfirmFinish = () => {
    if (isReadOnlyAuditor || !currentOrder) return;
    const goodQty = parseInt(goodQuantityInput, 10) || 0;
    const scrapQty = parseInt(scrapQuantityInput, 10) || 0;
    const nowIso = new Date().toISOString();
    const durationSec = Math.max(60, elapsedSeconds);
    const pieceRateCentimes = currentOrder.unitPieceRateCentimes || 25_000;

    const sessionLog: WorkstationSessionLog = {
      id: `wsl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      accountId: currentBranch?.accountId || account?.id || '',
      businessId: currentBusinessId || 'biz_manufacturing',
      branchId: currentBranchId || 'branch_manufacturing_main',
      staffId: activeOperator?.id || currentUser?.id || '',
      operatorStaffId: activeOperator?.id || currentUser?.id || '',
      operatorName: activeOperator?.fullName || currentUser?.fullName || 'Opérateur CNC',
      pinVerified: startPrereq.pinValid,
      pinVerifiedAt: pinVerifiedAt || nowIso,
      ppeChecklist,
      ppeVerified: isSafetyChecklistComplete,
      ppeVerifiedAt: ppeVerifiedAt || nowIso,
      workCenterId: activeMachine?.id || 'wc_decoupe',
      workCenterName: activeMachine?.name || currentOrder.assignedStation || 'Poste 03 CNC',
      orderId: currentOrder.id,
      orderNumber: currentOrder.orderNumber,
      stepNumber: 1,
      operationName: currentOrder.productName,
      startTime: sessionStartTime ? new Date(sessionStartTime).toISOString() : nowIso,
      endTime: nowIso,
      durationSeconds: durationSec,
      pauseDurationSeconds: 0,
      goodQuantity: goodQty,
      scrapQuantity: scrapQty,
      scrapReason: scrapQty > 0 ? selectedScrapReason : undefined,
      pieceRateCentimes,
      status: 'Submitted',
      createdAt: nowIso,
    };

    const { pieceEntry } = logWorkstationSession(sessionLog, pieceRateCentimes);

    if (finishScrapEval.requiresNcr && scrapQty > 0) {
      const reasonObj = SCRAP_REASON_CODES.find((c) => c.id === selectedScrapReason);
      const reasonText = isAr
        ? reasonObj?.labelAr || `تجاوز نسبة الخردة >${scrapTolerancePercent}%`
        : isEn
        ? reasonObj?.labelEn || `Excess scrap >${scrapTolerancePercent}% tolerance`
        : reasonObj?.labelFr || `Dépassement tolérance rebut >${scrapTolerancePercent}%`;
      recordScrapWithNcr({
        orderId: currentOrder.id,
        orderNumber: currentOrder.orderNumber,
        batchLotNumber: currentOrder.batchLotNumber,
        productName: currentOrder.productName,
        inspectorName: activeOperator?.fullName || currentUser?.fullName || 'Opérateur Poste',
        scrappedQuantity: scrapQty,
        reason: `${reasonText} (${finishScrapEval.scrapPercent}% > ${scrapTolerancePercent}%)`,
        notes: 'NCR automatique fin de cycle poste (Gate 1 CMUP en attente)',
      });
      triggerAndonAlert({
        alertType: 'ExcessScrap',
        severity: 'critical',
        workstationId: activeMachine?.id,
        workstationName: activeMachine?.name || 'Poste 03 CNC',
        orderId: currentOrder.id,
        orderNumber: currentOrder.orderNumber,
        raisedByName: activeOperator?.fullName || 'Opérateur',
        raisedByStaffId: activeOperator?.id,
        message: `Taux de rebut critique ${finishScrapEval.scrapPercent}% (>${scrapTolerancePercent}%) sur ${currentOrder.orderNumber}. Fiche NCR ouverte.`,
      });
    }

    showToast(
      pieceEntry
        ? isAr
          ? `تم تسجيل ${goodQty} قطعة وحساب منحة الإنتاج`
          : `Cycle enregistré : +${goodQty} u · Prime pièce ${formatMoney(centimesToDzd(pieceEntry.grossAmountCentimes), businessCurrency)}`
        : isAr
        ? `تم تسجيل ${goodQty} قطعة`
        : `Cycle enregistré : +${goodQty} u (${scrapQty} rebuts)`,
      finishScrapEval.requiresNcr ? 'warning' : 'success'
    );

    setIsFinishModalOpen(false);
    setElapsedSeconds(0);
    setSessionStartTime(null);
  };

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: orders.length > 0,
  });

  const producedCount = currentOrder
    ? currentOrder.actualQuantityProduced || currentOrder.quantityProduced || 0
    : 0;
  const targetCount = currentOrder?.targetQuantity || 0;
  const scrapCount = currentOrder?.scrapQuantity || 0;
  const yieldStats = useMemo(
    () => computeScrapYield(targetCount, producedCount, scrapCount),
    [targetCount, producedCount, scrapCount]
  );

  if (showSkeleton && (orders.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
        <OfflineRetryBanner
          isOffline={isOffline}
          isTimedOut={isTimedOut || isSyncTimeout}
          lastSyncedAt={lastSyncedAt}
          onRetry={retryCloudSync || retry}
        />
        <div className="sq-elev-card">
          <div data-sq="panel" data-sq-border="none" className="p-3 bg-[var(--card)]">
            <SkeletonKioskGrid count={6} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200" dir={isRtl ? 'rtl' : 'ltr'}>
      <OfflineRetryBanner
        isOffline={isOffline}
        isTimedOut={isTimedOut || isSyncTimeout}
        lastSyncedAt={lastSyncedAt}
        onRetry={retryCloudSync || retry}
      />

      <ScreenHeaderBar
        icon={<Wrench size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الورشة' : isEn ? 'Workstation' : 'Atelier'}
        secondaryActions={
          <LiveSelect
            size="md"
            tone="soft"
            className="min-w-[230px]"
            value={selectedOrderId}
            onValueChange={(val) => {
              setSelectedOrderId(val);
              setElapsedSeconds(0);
              setIsRunning(false);
            }}
            aria-label={
              isAr
                ? 'اختيار أمر التصنيع'
                : isEn
                ? 'Select Manufacturing Order'
                : 'Sélectionner Ordre de Fabrication'
            }
            options={orders.map((o) => ({
              value: o.id,
              label: `${o.orderNumber} - ${o.productName} (${o.actualQuantityProduced || o.quantityProduced || 0}/${o.targetQuantity})`,
            }))}
          />
        }
        primaryAction={
          isReadOnlyAuditor || !isAndonAlertsEnabled
            ? undefined
            : {
                label: andonActive
                  ? isAr
                    ? 'إلغاء نداء أندون العاجل'
                    : isEn
                    ? 'Resolve Andon Alert'
                    : `Résoudre Andon (${openAlerts.length})`
                  : isAr
                  ? 'نداء الطوارئ / أندون'
                  : isEn
                  ? 'Workshop Andon Alert'
                  : "Appel Chef d'Atelier (Andon)",
                icon: andonActive ? (
                  <BellRing size={16} strokeWidth={2} aria-hidden="true" className="animate-spin" />
                ) : (
                  <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />
                ),
                onClick: () => (andonActive ? handleCancelAndon() : handleTriggerAndon('AndonStop')),
                dataAction: 'andon-alert',
              }
        }
      />

      {andonActive && isAndonAlertsEnabled && (
        <div className="sq-elev-card">
          <div
            role="alert"
            data-sq="card"
            data-sq-border="none"
            className="bg-red-600 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <BellRing size={20} strokeWidth={1.8} aria-hidden="true" className="animate-bounce shrink-0" />
              <div>
                <p className="t-small font-semibold">
                  {openAlerts[0]?.alertNumber || 'ANDN'} — {openAlerts[0]?.workstationName || 'Poste 03 CNC'}
                </p>
                <p className="t-cap text-white/90">
                  {openAlerts[0]?.message} ({openAlerts.length}{' '}
                  {isAr ? 'تنبيه مفتوح' : isEn ? 'open alert(s)' : 'alerte(s) active(s) — Gérant & Chef Atelier notifiés'})
                </p>
              </div>
            </div>
            {!isReadOnlyAuditor && (
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl-sm"
                data-sq-border="none"
                onClick={handleCancelAndon}
                className="px-4 py-2 bg-white text-red-700 t-small font-semibold hover:bg-red-50 transition-colors cursor-pointer shrink-0"
              >
                {isAr ? 'إغلاق النداء' : isEn ? 'Close Alert' : 'Clôturer Andon'}
              </button>
            )}
          </div>
        </div>
      )}

      <ScreenKpiBanner
        heading={
          isAr
            ? 'مؤشرات الإنتاجية والسلامة المهنية (قانون 88-07)'
            : isEn
            ? 'Workstation Output & Loi 88-07 Safety Indicators'
            : 'Pilotage Cadence Poste CNC & Conformité EPI (Loi 88-07)'
        }
        language={language}
        primaryCard={{
          label: isAr
            ? 'القطع المطابقة / الهدف'
            : isEn
            ? 'Conforming / Target'
            : 'Conformes / Cible OF',
          count: producedCount,
          formatValue: (v) => `${v}/${targetCount}`,
          badgeText: `${yieldStats.yieldPercent}% ${isAr ? 'جودة' : isEn ? 'yield' : 'rendement'}`,
          tone: 'emerald',
          isActive: isInspectorOpen && inspectorTab === 'of',
          onToggle: () => {
            setInspectorTab('of');
            setIsInspectorOpen((prev) => (inspectorTab === 'of' ? !prev : true));
          },
          filteredLabel: isAr ? 'المعاينة مفتوحة' : isEn ? 'Inspecting' : 'Inspecteur ouvert',
        }}
        secondaryCard={{
          label: isAr ? 'الخردة المسجلة' : isEn ? 'Cumulative Scrap' : 'Rebuts Cumulés',
          count: scrapCount,
          badgeText: isAr ? 'قطعة' : isEn ? 'units' : 'pièces',
          tone: 'terracotta',
          isActive: isInspectorOpen && inspectorTab === 'yield',
          onToggle: () => {
            setInspectorTab('yield');
            setIsInspectorOpen((prev) => (inspectorTab === 'yield' ? !prev : true));
          },
          filteredLabel: isAr ? 'تحليل المردود' : isEn ? 'Yield View' : 'Vue Rendement',
        }}
        darkCard={{
          label: isAr
            ? 'وقت الدورة والتوافر'
            : isEn
            ? 'Cycle Time & Availability'
            : 'Temps de Cycle & Disponibilité',
          valueCount: elapsedSeconds,
          formatValue: (v) => formatTimer(Math.round(v)),
          badgeCount: epiCount,
          badgePrefix: 'EPI Loi 88-07 · ',
          badgeSuffix: '/4',
          caption: isRunning
            ? isAr
              ? 'الآلة قيد التشغيل · التوافر 96.4%'
              : isEn
              ? 'Running · Availability 96.4%'
              : 'Cycle actif · Disponibilité 96.4%'
            : isAr
            ? 'وضع الاستعداد · التوافر 96.4%'
            : isEn
            ? 'Standby · Availability 96.4%'
            : 'Poste prêt · Disponibilité 96.4%',
        }}
      />

      <ScreenPod>
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="t-pod text-[var(--text-1)] dark:text-white">
            {isAr ? 'محطة الإنتاج المباشرة' : isEn ? 'Workstation Console' : 'Poste de Production'}
          </h2>
          <ListAdvancedMenuButton language={language} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-5">
            <div className="sq-elev-card">
              <div data-sq="card" data-sq-border="none" className="bg-[var(--card)] p-3 space-y-3">
                <div className="flex items-center justify-between px-1 pt-1">
                  <span className="t-small font-semibold text-[var(--muted)]">
                    {isAr
                      ? 'أمر التصنيع المخصص'
                      : isEn
                      ? 'Assigned Manufacturing Order'
                      : 'Ordre de Fabrication Actif'}
                  </span>
                  <span className="t-small tabular-nums font-semibold text-[var(--brand-text)]">
                    {orders.length} {isAr ? 'أوامر متاحة' : isEn ? 'available' : 'OFs disponibles'}
                  </span>
                </div>

                {currentOrder ? (
                  <div data-sq="ctl" data-sq-border="none" className="p-4 bg-[var(--pod)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="t-small font-semibold text-[var(--muted)] tabular-nums">
                      Lot: {currentOrder.batchLotNumber || 'LOT-2026-05'}
                    </span>
                    <span
                      className={`t-small font-semibold px-2.5 py-1 rounded-full ${
                        currentOrder.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : currentOrder.status === 'InProduction'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
                      }`}
                    >
                      {currentOrder.status}
                    </span>
                  </div>
                  <div className="t-card font-semibold text-[var(--ink)]">
                    {currentOrder.productName}
                  </div>
                  <div className="t-cap tabular-nums text-[var(--muted)]">
                    {currentOrder.orderNumber}
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--atr-divider)] t-cap">
                    <div>
                      <span className="text-[var(--muted)] block t-cap">
                        {isAr ? 'الهدف' : isEn ? 'OF Target' : 'Cible OF'}
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--ink)] t-label">
                        {currentOrder.targetQuantity} {isAr ? 'وحدة' : isEn ? 'units' : 'unités'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--muted)] block t-cap">
                        {isAr ? 'المنجز' : isEn ? 'Conforming' : 'Conformes'}
                      </span>
                      <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 t-label">
                        {producedCount} {isAr ? 'وحدة' : isEn ? 'units' : 'unités'}
                      </span>
                    </div>
                  </div>
                  <div className="pt-2">
                      <button
                        type="button"
                        data-no-liquid="true"
                        data-sq="ctl"
                        data-sq-border="none"
                        onClick={(e) => {
                          setDrawerOpenerEl(e.currentTarget);
                          setInspectorTab('of');
                          setIsInspectorOpen(true);
                        }}
                        className="w-full py-2 px-3 bg-[var(--card)] hover:bg-[var(--hover)] t-small font-semibold text-[var(--ink)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Eye size={16} strokeWidth={2} aria-hidden="true" /></span>
                        <span>
                          {isAr ? 'معاينة أمر التصنيع والمواصفات' : isEn ? 'Inspect MO & Specs' : 'Inspecter OF / Specs'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div data-sq="ctl" data-sq-border="none" className="p-4 bg-[var(--pod)] t-cap text-[var(--muted)]">
                    {isAr ? 'لا يوجد أمر تصنيع محدد' : isEn ? 'No manufacturing order selected' : 'Aucun OF sélectionné'}
                  </div>
                )}
              </div>
            </div>

            <div className="sq-elev-card">
              <div data-sq="card" data-sq-border="none" className="bg-[var(--card)] p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><KeyRound size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                    <h3 className="t-label font-semibold text-[var(--ink)]">
                      {isAr ? 'تعريف المشغل (PIN)' : isEn ? 'Operator PIN Login' : 'Authentification Opérateur (PIN)'}
                    </h3>
                  </div>
                  <span
                    className={`t-small font-semibold px-2.5 py-0.5 rounded-full ${
                      startPrereq.pinValid
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {startPrereq.pinValid ? 'PIN OK ✓' : isAr ? 'مطلوب PIN' : 'PIN requis'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <LiveSelect
                    size="sm"
                    tone="soft"
                    value={selectedOperatorId}
                    onValueChange={(val) => {
                      setSelectedOperatorId(val);
                      setPinVerifiedAt(undefined);
                    }}
                    aria-label="Workstation Operator"
                    options={branchOperators.map((op) => ({
                      value: op.id,
                      label: `${op.fullName} (${op.role || 'Opérateur'})`,
                    }))}
                  />
                  <input
                    data-testid="mfg-operator-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={operatorPinInput}
                    onChange={(e) => setOperatorPinInput(e.target.value)}
                    placeholder={
                      activeOperator?.pinCode
                        ? 'Code PIN (4+ chiffres)'
                        : 'Code PIN opérateur'
                    }
                    className="h-9 px-3 rounded-[var(--r-ctl,10px)] bg-[var(--pod)] border border-[var(--atr-divider)] t-small text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                </div>
                {startPrereq.shortageDetected && (
                  <div className="p-2.5 rounded-[var(--r-ctl,10px)] bg-amber-50 dark:bg-amber-950/35 border border-amber-400/50 text-amber-900 dark:text-amber-200 t-small flex items-center justify-between gap-2">
                    <span>
                      {isAr ? 'تنبيه نفاد مادة:' : 'Alerte stock matière:'} {startPrereq.shortageMaterials.join(', ')}
                    </span>
                    {!isReadOnlyAuditor && isAndonAlertsEnabled && (
                      <button
                        type="button"
                        onClick={() => handleTriggerAndon('MaterialShortage')}
                        className="underline font-semibold cursor-pointer shrink-0"
                      >
                        {isAr ? 'إرسال تنبيه' : 'Alerter'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="sq-elev-card">
              <div data-sq="card" data-sq-border="none" className="bg-[var(--card)] p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                  <h3 className="t-label font-semibold text-[var(--ink)]">
                    {isAr
                      ? 'إجراءات السلامة والوقاية (قانون 88-07)'
                      : isEn
                      ? 'PPE Safety Check (Loi 88-07)'
                      : 'Contrôle Sécurité EPI (Loi 88-07)'}
                  </h3>
                </div>
                <span
                  className={`t-small font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                    isSafetyChecklistComplete
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {isSafetyChecklistComplete
                    ? isAr
                      ? 'مطابق للسلامة'
                      : isEn
                      ? 'PPE Verified'
                      : 'EPI Conformes'
                    : isAr
                    ? 'التحقق مطلوب'
                    : isEn
                    ? 'Required'
                    : 'Validation Requise'}
                </span>
              </div>
              <p className="t-cap text-[var(--muted)]">
                {isAr
                  ? 'وفقاً للتشريع الجزائري، يُلزم المشغل بارتداء معدات الحماية قبل تفعيل محطة التشغيل.'
                  : isEn
                  ? 'Per Algerian occupational safety law, confirm all mandatory PPE before starting the workstation.'
                  : "Conformément à la réglementation de sécurité au travail, cochez les EPI obligatoires avant d'actionner le poste."}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    active: epiGlasses,
                    toggle: () => setEpiGlasses((v) => !v),
                    label: isAr ? 'نظارات واقية' : isEn ? 'Safety Glasses' : 'Lunettes de protection',
                  },
                  {
                    active: epiGloves,
                    toggle: () => setEpiGloves((v) => !v),
                    label: isAr ? 'قفازات تقنية' : isEn ? 'Cut-Resistant Gloves' : 'Gants anti-coupure',
                  },
                  {
                    active: epiShoes,
                    toggle: () => setEpiShoes((v) => !v),
                    label: isAr ? 'أحذية سلامة S3' : isEn ? 'Safety Shoes S3' : 'Chaussures de sécurité',
                  },
                  {
                    active: epiHelmet,
                    toggle: () => setEpiHelmet((v) => !v),
                    label: isAr ? 'خوذة / واقي أذن' : isEn ? 'Helmet / Ear Protection' : 'Casque / Anti-bruit',
                  },
                ].map((epi, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-no-liquid="true"
                    data-sq="ctl"
                    data-sq-border="none"
                    aria-pressed={epi.active}
                    disabled={isReadOnlyAuditor}
                    onClick={isReadOnlyAuditor ? undefined : epi.toggle}
                    className={`p-4 text-left rtl:text-right flex items-center gap-3 transition-all ${
                      isReadOnlyAuditor ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                    } ${
                      epi.active
                        ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)] font-semibold ring-2 ring-emerald-500/40'
                        : 'bg-[var(--chip)] hover:bg-[var(--hover)] text-[var(--atr-ink-2)]'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-[var(--r-check,6px)] flex items-center justify-center t-small font-semibold shrink-0 ${
                        epi.active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[var(--chip)] text-[var(--muted)]'
                      }`}
                    >
                      ✓
                    </div>
                    <span className="t-cap leading-snug">{epi.label}</span>
                  </button>
                ))}
              </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="sq-elev-card">
              <div data-sq="card" data-sq-border="none" className="bg-[var(--card)] p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-6">
              <div className="flex items-center gap-2 t-small font-semibold text-[var(--muted)]">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <span>
                  {isAr
                    ? 'عداد وقت التشغيل النشط'
                    : isEn
                    ? 'Active Machine Cycle Timer'
                    : 'Temps de Cycle Machine'}
                </span>
              </div>
              <div className="tabular-nums text-6xl lg:text-8xl text-[var(--ink)] select-none">
                {formatTimer(elapsedSeconds)}
              </div>
              <div className="flex items-center gap-3 t-cap text-[var(--muted)]">
                <span
                  className={`w-3 h-3 rounded-full ${
                    isRunning ? 'bg-emerald-500 animate-ping' : 'bg-neutral-300 dark:bg-neutral-600'
                  }`}
                />
                <span className="font-medium">
                  {isRunning
                    ? isAr
                      ? 'الآلة قيد التشغيل والإنتاج'
                      : isEn
                      ? 'Machine running · Active cycle'
                      : 'Machine en marche • Cycle actif'
                    : isAr
                    ? 'الآلة في وضع الاستعداد أو التوقف'
                    : isEn
                    ? 'Station on standby / paused'
                    : 'Poste en pause / attente'}
                </span>
              </div>
              {!isReadOnlyAuditor && (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--atr-divider)]">
                  {!isRunning ? (
                    <div className="sq-elev-card w-full">
                      <button
                        type="button"
                        data-no-liquid="true"
                        data-sq="ctl"
                        data-sq-border="none"
                        onClick={handleStartTimer}
                        className="w-full h-16 bg-[var(--pri)] hover:bg-[var(--pri-h)] active:scale-[0.98] text-[var(--on-pri)] font-semibold t-card flex items-center justify-center gap-3 transition-all cursor-pointer"
                      >
                        <Play size={16} strokeWidth={2} aria-hidden="true" />
                        <span>
                          {isAr ? 'بدء تشغيل الدورة' : isEn ? 'Start Cycle' : 'Démarrer Cycle'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="sq-elev-card w-full">
                      <button
                        type="button"
                        data-no-liquid="true"
                        data-sq="ctl"
                        data-sq-border="none"
                        onClick={handlePauseTimer}
                        className="w-full h-16 bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white font-semibold t-card flex items-center justify-center gap-3 transition-all cursor-pointer"
                      >
                        <Pause size={16} strokeWidth={2} aria-hidden="true" />
                        <span>{isAr ? 'إيقاف مؤقت' : isEn ? 'Pause Cycle' : 'Mettre en Pause'}</span>
                      </button>
                    </div>
                  )}
                  <div className="sq-elev-card w-full">
                    <button
                      type="button"
                      data-no-liquid="true"
                      data-sq="ctl"
                      data-sq-border="none"
                      onClick={handleOpenFinishModal}
                      disabled={elapsedSeconds === 0 && !isRunning}
                      className={`w-full h-16 font-semibold t-card flex items-center justify-center gap-3 transition-all ${
                        elapsedSeconds > 0 || isRunning
                          ? 'bg-[var(--hero)] hover:opacity-90 text-[var(--hero-t)] active:scale-[0.98] cursor-pointer'
                          : 'bg-[var(--chip)] text-black/45 dark:text-white/40 cursor-not-allowed'
                      }`}
                    >
                      <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                      <span>
                        {isAr
                          ? 'إنهاء وتسجيل القطع'
                          : isEn
                          ? 'Declare Units'
                          : 'Déclarer Pièces'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] text-center">
                  <span className="t-small text-[var(--muted)] font-semibold block">
                    {isAr ? 'الوقت المستهدف' : isEn ? 'Target Rate' : 'Cadence Prévue'}
                  </span>
                  <span className="tabular-nums font-semibold t-card text-[var(--ink)]">
                    12 min / u
                  </span>
                </div>
              </div>
              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] text-center">
                  <span className="t-small text-[var(--muted)] font-semibold block">
                    {isAr ? 'معدل التوافر' : isEn ? 'Availability' : 'Disponibilité'}
                  </span>
                  <span className="tabular-nums font-semibold t-card text-emerald-600 dark:text-emerald-400">
                    96.4%
                  </span>
                </div>
              </div>
              <div className="sq-elev-card">
                <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)] text-center">
                  <span className="t-small text-[var(--muted)] font-semibold block">
                    {isAr ? 'الخردة المسجلة' : isEn ? 'Total Scrap' : 'Rebuts Cumulés'}
                  </span>
                  <span className="tabular-nums font-semibold t-card text-amber-600 dark:text-amber-400">
                    {scrapCount} u
                  </span>
                </div>
              </div>
            </div>

            {!isReadOnlyAuditor && isAndonAlertsEnabled && (
              <div className="flex justify-end">
                <AtriumButton
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={<PackageX size={16} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => handleTriggerAndon('MaterialShortage')}
                >
                  {isAr ? 'إبلاغ عن نقص مادة أولية' : isEn ? 'Report Material Shortage' : 'Signaler Rupture Matière'}
                </AtriumButton>
              </div>
            )}
          </div>
        </div>
      </ScreenPod>

      <ScreenPod>
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <h2 className="t-pod text-[var(--text-1)] dark:text-white flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><CalendarClock size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span>
              {isAr ? 'الصيانة الوقائية للآلات GMAO' : isEn ? 'Preventive Machine Maintenance' : 'Maintenance Préventive Machines (GMAO)'}
            </span>
          </h2>
          <span className="t-cap text-[var(--muted)] tabular-nums">
            {maintenanceEvals.filter((e) => e.isOverdue).length} {isAr ? 'متأخرة' : 'échue(s)'} · {machines.length} {isAr ? 'آلات' : 'équipements'}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 t-cap">
          {machines.length === 0 && (
            <div
              data-sq="card"
              data-sq-border="solid"
              className="md:col-span-3 p-6 bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="t-small font-semibold text-[var(--ink)]">
                  {isAr
                    ? 'لم يتم تسجيل أي آلات أو محطات عمل بعد'
                    : isEn
                    ? 'No workshop machines configured yet'
                    : 'Aucune machine ou poste d’atelier configuré'}
                </div>
                <p className="t-cap text-[var(--muted)] mt-1">
                  {isAr
                    ? 'أضف آلات الإنتاج وحدود الصيانة الوقائية من إعدادات الفئة.'
                    : isEn
                    ? 'Add production machines and preventive PM thresholds in Settings.'
                    : 'Ajoutez vos machines et seuils GMAO depuis les paramètres métier.'}
                </p>
              </div>
              {!isReadOnlyAuditor && (
                <AtriumButton
                  type="button"
                  size="sm"
                  onClick={() => openSettingsTab('business_fiscal', 'mfg_machines', 'category_rules')}
                >
                  {isAr ? 'إضافة آلات في الإعدادات' : isEn ? 'Configure Machines' : 'Configurer Machines'}
                </AtriumButton>
              )}
            </div>
          )}
          {machines.map((machine) => {
            const evalRow = maintenanceEvals.find((e) => e.machineId === machine.id);
            const openTicket = maintenanceLogs.find(
              (l) => l.machineId === machine.id && (l.status === 'Scheduled' || l.status === 'InProgress' || l.status === 'Overdue')
            );
            return (
              <div key={machine.id} data-sq="card" data-sq-border="solid" className="p-4 bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="t-small font-semibold text-[var(--brand-text)]">{machine.code}</div>
                    <div className="font-semibold text-[var(--ink)]">{machine.name}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full t-small font-semibold shrink-0 ${
                      evalRow?.isOverdue
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        : evalRow?.isWarning
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {evalRow?.isOverdue ? 'PM Échue' : evalRow?.isWarning ? 'PM Proche' : 'OK'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 tabular-nums py-2 border-y border-[var(--atr-divider)]">
                  <div>
                    <span className="t-small text-[var(--muted)] block">Compteur / Seuil</span>
                    <span className="font-semibold text-[var(--ink)]">
                      {machine.runningHours}h / {machine.maintenanceIntervalHours}h
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="t-small text-[var(--muted)] block">Reste</span>
                    <span className="font-semibold text-[var(--ink)]">{evalRow?.hoursRemaining ?? 0}h</span>
                  </div>
                </div>
                {openTicket && (
                  <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 t-small">
                    <div className="font-semibold">{openTicket.ticketNumber} · {openTicket.status}</div>
                    <div className="truncate">{openTicket.triggerReason}</div>
                  </div>
                )}
                {!isReadOnlyAuditor && (
                  <div className="flex items-center gap-2 pt-1">
                    {openTicket ? (
                      <AtriumButton
                        type="button"
                        size="sm"
                        variant="primary"
                        icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
                        className="w-full justify-center"
                        onClick={() => {
                          completeMaintenanceTicket({
                            maintenanceId: openTicket.id,
                            technicianName: activeOperator?.fullName || currentUser?.fullName || 'Technicien GMAO',
                          });
                          showToast(
                            isAr ? `تم إتمام الصيانة ${openTicket.ticketNumber}` : `Maintenance ${openTicket.ticketNumber} clôturée`,
                            'success'
                          );
                        }}
                      >
                        {isAr ? 'إتمام الصيانة' : isEn ? 'Complete PM' : 'Clôturer PM'}
                      </AtriumButton>
                    ) : (
                      <AtriumButton
                        type="button"
                        size="sm"
                        variant="outline"
                        icon={<CalendarClock size={16} strokeWidth={2} aria-hidden="true" />}
                        className="w-full justify-center"
                        onClick={() => {
                          const ticket = scheduleMaintenanceTicket({
                            machine,
                            maintenanceType: 'Preventive',
                            triggerReason: evalRow?.isOverdue
                              ? `Intervalle ${machine.maintenanceIntervalHours}h dépassé`
                              : 'Visite préventive planifiée',
                            scheduledDate: new Date().toISOString().split('T')[0],
                            technicianName: currentUser?.fullName || 'Équipe GMAO',
                          });
                          showToast(
                            isAr ? `تمت جدولة الصيانة ${ticket.ticketNumber}` : `Ticket ${ticket.ticketNumber} planifié`,
                            'info'
                          );
                        }}
                      >
                        {isAr ? 'جدولة صيانة' : isEn ? 'Schedule PM' : 'Planifier PM'}
                      </AtriumButton>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </ScreenPod>

      <KineticModalShell
        isOpen={!isReadOnlyAuditor && isFinishModalOpen}
        onClose={() => setIsFinishModalOpen(false)}
        maxWidthClass="max-w-xl"
        zIndexClass="z-50"
        scrimClassName="bg-black/60"
      >
        <div
          data-sq="panel"
          data-sq-border="solid"
          dir={isAr ? 'rtl' : 'ltr'}
          className="bg-[var(--atr-pop)] w-full flex flex-col max-h-[90dvh] overflow-hidden [--sq-stroke:var(--sq-stroke-pop)]"
        >
          <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-3">
              <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center font-semibold shrink-0">
                <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3 className="t-pod font-semibold text-[var(--ink)]">
                {isAr
                  ? 'تسجيل كميات الإنتاج والخردة'
                  : isEn
                  ? 'Declare Output & Scrap'
                  : 'Déclaration de Fin de Cycle & Rebuts'}
              </h3>
            </div>
            <button
              type="button"
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
              onClick={() => setIsFinishModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]/80 hover:bg-[var(--hover)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                data-no-liquid="true"
                data-sq="card"
                data-sq-border="none"
                onClick={() => setActiveNumpadField('good')}
                className={`p-4 text-center transition-all cursor-pointer ${
                  activeNumpadField === 'good'
                    ? 'bg-[var(--atr-hl)] ring-2 ring-[var(--pri)]/60'
                    : 'bg-[var(--panel)] hover:bg-[var(--hover)]'
                }`}
              >
                <span className="t-small font-semibold text-emerald-700 dark:text-emerald-400 block mb-1">
                  {isAr
                    ? 'القطع السليمة المطابقة'
                    : isEn
                    ? 'Conforming Units'
                    : 'Pièces Bonnes (Conformes)'}
                </span>
                <span className="t-kpi-m uppercase text-[var(--ink)] tabular-nums">
                  {goodQuantityInput}
                </span>
              </button>

              <button
                type="button"
                data-no-liquid="true"
                data-sq="card"
                data-sq-border="none"
                onClick={() => setActiveNumpadField('scrap')}
                className={`p-4 text-center transition-all cursor-pointer ${
                  activeNumpadField === 'scrap'
                    ? 'bg-red-50 dark:bg-red-950/35 ring-2 ring-red-500/60'
                    : 'bg-[var(--panel)] hover:bg-[var(--hover)]'
                }`}
              >
                <span className="t-small font-semibold text-red-600 dark:text-red-400 block mb-1">
                  {isAr
                    ? 'القطع المرفوضة / خردة'
                    : isEn
                    ? 'Scrapped Units'
                    : 'Pièces Rebutées (Chutes)'}
                </span>
                <span className="t-kpi-m uppercase text-red-600 dark:text-red-400 tabular-nums">
                  {scrapQuantityInput}
                </span>
              </button>
            </div>

            {finishScrapEval.requiresNcr && (
              <div
                data-testid="mfg-excess-scrap-alert"
                className="p-3 rounded-[var(--r-ctl,12px)] bg-red-50 dark:bg-red-950/35 border border-red-400/50 text-red-800 dark:text-red-200 t-cap flex items-start gap-2"
              >
                <ShieldAlert size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    {isAr
                      ? `تجاوز نسبة الهدر (${finishScrapEval.scrapPercent}% > ${scrapTolerancePercent}%)`
                      : `Taux de rebut critique (${finishScrapEval.scrapPercent}% > ${scrapTolerancePercent}%)`}
                  </div>
                  <div className="t-small">
                    {isAr
                      ? 'سيتم فتح بطاقة عدم مطابقة NCR وتنبيه أندون تلقائياً (تجميد CMUP Gate 1).'
                      : 'Une fiche NCR (CMUP en attente Gate 1) et une alerte Andon seront générées automatiquement.'}
                  </div>
                </div>
              </div>
            )}

            {parseInt(scrapQuantityInput, 10) > 0 && (
              <div className="space-y-2">
                <label className="t-small font-semibold text-[var(--atr-ink-2)] block">
                  {isAr
                    ? 'سبب رفض القطع (التشريع الصناعي)'
                    : isEn
                    ? 'Scrap Reason Code'
                    : 'Motif de Rebut Déclaré'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {SCRAP_REASON_CODES.map((code) => (
                    <button
                      key={code.id}
                      type="button"
                      data-no-liquid="true"
                      data-sq="ctl"
                      data-sq-border="none"
                      onClick={() => setSelectedScrapReason(code.id)}
                      className={`p-3 t-cap text-start cursor-pointer transition-all ${
                        selectedScrapReason === code.id
                          ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold ring-2 ring-red-500/60'
                          : 'bg-[var(--chip)] hover:bg-[var(--hover)] text-[var(--atr-ink-2)]'
                      }`}
                    >
                      {isAr ? code.labelAr : isEn ? code.labelEn : code.labelFr}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '00'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  data-no-liquid="true"
                  data-sq="ctl"
                  data-sq-border="none"
                  onClick={() => handleNumpadPress(digit)}
                  className={`h-14 tabular-nums t-dialog font-semibold flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                    digit === 'C'
                      ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 hover:bg-red-200 dark:hover:bg-red-950/80'
                      : 'bg-[var(--chip)] text-[var(--ink)] hover:bg-[var(--hover)]'
                  }`}
                >
                  {digit}
                </button>
              ))}
            </div>
          </div>

          <div className="shrink-0 px-6 py-4 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex items-center gap-3">
            <button
              type="button"
              data-no-liquid="true"
              data-sq="ctl"
              data-sq-border="none"
              onClick={() => setIsFinishModalOpen(false)}
              className="flex-1 py-3.5 bg-[var(--chip)] hover:bg-[var(--hover)] text-[var(--atr-ink-2)] font-semibold t-label transition-colors cursor-pointer"
            >
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </button>
            <div className="sq-elev-card flex-2">
              <button
                type="button"
                data-no-liquid="true"
                data-sq="ctl"
                data-sq-border="none"
                onClick={handleConfirmFinish}
                className="w-full py-3.5 bg-[var(--pri)] hover:bg-[var(--pri-h)] text-[var(--on-pri)] font-semibold t-label cursor-pointer transition-all"
              >
                {isAr
                  ? 'تأكيد التسجيل وتحديث أمر التصنيع'
                  : isEn
                  ? 'Confirm Output Declaration'
                  : 'Valider la Déclaration'}
              </button>
            </div>
          </div>
        </div>
      </KineticModalShell>
      <KineticSlideOverInspector<ManufacturingOrder>
        isOpen={isInspectorOpen && Boolean(currentOrder)}
        item={currentOrder}
        allItems={orders}
        keyExtractor={(o) => o.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={currentOrder?.orderNumber || ''}
        subtitle={
          currentOrder
            ? `${currentOrder.productName} · Lot ${currentOrder.batchLotNumber || 'LOT-2026-05'}`
            : ''
        }
        avatarText="OF"
        avatarColor="var(--pri)"
        categoryLabel={isAr ? 'محطة 03 CNC' : isEn ? 'Station 03 CNC' : 'Poste 03 CNC'}
        branchName={
          currentOrder
            ? resolveRecordBranch(currentOrder, branchesById, currentBranch, language).name
            : ''
        }
        statusLabel={currentOrder?.status || ''}
        statusClassName={
          currentOrder?.status === 'Completed'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : currentOrder?.status === 'InProduction'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : 'bg-[var(--chip)] text-[var(--atr-ink-2)]'
        }
        tabs={[
          { id: 'of', label: isAr ? 'أمر التصنيع' : isEn ? 'MO & Specs' : 'Fiche OF' },
          { id: 'epi', label: isAr ? 'السلامة EPI' : isEn ? 'Safety Loi 88-07' : 'Sécurité EPI' },
          { id: 'yield', label: isAr ? 'المردود والخردة' : isEn ? 'Yield & Scrap' : 'Rendement' },
        ]}
        activeTab={inspectorTab}
        onTabChange={(t) => setInspectorTab(t as 'of' | 'epi' | 'yield')}
        onSelectItem={(o) => {
          setSelectedOrderId(o.id);
          setElapsedSeconds(0);
          setIsRunning(false);
        }}
        onClose={() => setIsInspectorOpen(false)}
        renderBody={(ord, tab) => {
          const ordProduced = ord.actualQuantityProduced || ord.quantityProduced || 0;
          const ordScrap = ord.scrapQuantity || 0;
          const ordYield = computeScrapYield(ord.targetQuantity, ordProduced, ordScrap);
          const br = resolveRecordBranch(ord, branchesById, currentBranch, language);
          if (tab === 'epi') {
            return (
              <div className="space-y-4">
                <InspectorSection
                  index={0}
                  title={isAr ? 'معدات الحماية الإلزامية (قانون 88-07)' : isEn ? 'Mandatory PPE Checklist (Loi 88-07)' : 'Contrôle EPI Obligatoire (Loi 88-07)'}
                >
                  <InspectorBigStat
                    value={`${epiCount} / 4`}
                    tone={isSafetyChecklistComplete ? 'ok' : 'accent'}
                    caption={
                      isSafetyChecklistComplete
                        ? isAr ? 'جميع شروط السلامة مؤكدة' : isEn ? 'All PPE items verified' : 'Poste conforme pour démarrage'
                        : isAr ? 'يرجى تأكيد العناصر الأربعة' : isEn ? 'Verify all 4 PPE items' : 'Validation requise avant cycle'
                    }
                  />
                  <InspectorCard>
                    <InspectorKeyValue label={isAr ? 'نظارات واقية' : isEn ? 'Safety Glasses' : 'Lunettes de protection'} value={epiGlasses ? '✓ OK' : 'En attente'} tone={epiGlasses ? 'ok' : 'warn'} />
                    <InspectorKeyValue label={isAr ? 'قفازات تقنية' : isEn ? 'Cut-Resistant Gloves' : 'Gants anti-coupure'} value={epiGloves ? '✓ OK' : 'En attente'} tone={epiGloves ? 'ok' : 'warn'} />
                    <InspectorKeyValue label={isAr ? 'أحذية سلامة S3' : isEn ? 'Safety Shoes S3' : 'Chaussures S3'} value={epiShoes ? '✓ OK' : 'En attente'} tone={epiShoes ? 'ok' : 'warn'} />
                    <InspectorKeyValue label={isAr ? 'خوذة / واقي أذن' : isEn ? 'Helmet / Ear Protection' : 'Casque / Anti-bruit'} value={epiHelmet ? '✓ OK' : 'En attente'} tone={epiHelmet ? 'ok' : 'warn'} isLast />
                  </InspectorCard>
                </InspectorSection>
                {!isReadOnlyAuditor && isAndonAlertsEnabled && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={
                        andonActive
                          ? isAr ? 'إلغاء نداء أندون' : isEn ? 'Resolve Andon Alert' : 'Résoudre Alerte Andon'
                          : isAr ? 'إرسال نداء أندون' : isEn ? 'Trigger Andon Alert' : 'Déclencher Appel Andon'
                      }
                      icon={<AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />}
                      tone={andonActive ? 'dark' : 'accent'}
                      onClick={() => (andonActive ? handleCancelAndon() : handleTriggerAndon('AndonStop'))}
                    />
                  </InspectorSection>
                )}
              </div>
            );
          }
          if (tab === 'yield') {
            return (
              <div className="space-y-4">
                <InspectorSection index={0} title={isAr ? 'نسبة المطابقة والمردود' : isEn ? 'Cycle Yield & Scrap' : 'Rendement & Maîtrise Rebuts'}>
                  <InspectorBigStat
                    value={`${ordYield.yieldPercent}%`}
                    tone={ordYield.yieldPercent >= 95 ? 'ok' : 'accent'}
                    caption={`${ordProduced} ${isAr ? 'مطابق' : 'conformes'} / ${ordScrap} ${isAr ? 'خردة' : 'rebuts'}`}
                  />
                  <InspectorCard>
                    <InspectorKeyValue label={isAr ? 'الهدف' : isEn ? 'Target Qty' : 'Quantité Cible'} value={`${ord.targetQuantity} u`} mono />
                    <InspectorKeyValue label={isAr ? 'المنجز' : isEn ? 'Produced' : 'Conformes Produits'} value={`${ordProduced} u`} mono tone="ok" />
                    <InspectorKeyValue label={isAr ? 'الخردة' : isEn ? 'Scrap' : 'Rebuts Cumulés'} value={`${ordScrap} u`} mono tone={ordScrap > 0 ? 'warn' : 'ok'} />
                    <InspectorKeyValue label={isAr ? 'التكلفة الإجمالية' : isEn ? 'Total Cost' : 'Coût Engagé'} value={formatMoney(ord.totalCostDzd, businessCurrency)} mono isLast />
                  </InspectorCard>
                </InspectorSection>
                {!isReadOnlyAuditor && (
                  <InspectorSection index={1}>
                    <InspectorWideButton
                      label={isAr ? 'تصريح الإنتاج والخردة' : isEn ? 'Declare Output & Scrap' : 'Déclarer Pièces & Rebuts'}
                      icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                      tone="accent"
                      onClick={handleOpenFinishModal}
                    />
                  </InspectorSection>
                )}
              </div>
            );
          }
          return (
            <div className="space-y-4">
              {!isReadOnlyAuditor && (
                <InspectorSection index={0} title={isAr ? 'التحكم السريع بالمحطة' : isEn ? 'Quick Workstation Actions' : 'Pilotage Rapide Poste'}>
                  <InspectorQuickActions
                    actions={[
                      isRunning
                        ? {
                            id: 'pause',
                            label: isAr ? 'إيقاف مؤقت' : isEn ? 'Pause' : 'Pause',
                            icon: <Pause size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: handlePauseTimer,
                          }
                        : {
                            id: 'start',
                            label: isAr ? 'تشغيل' : isEn ? 'Start' : 'Démarrer',
                            icon: <Play size={16} strokeWidth={2} aria-hidden="true" />,
                            primary: true,
                            onClick: handleStartTimer,
                          },
                      {
                        id: 'declare',
                        label: isAr ? 'تسجيل' : isEn ? 'Declare' : 'Déclarer',
                        icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                        onClick: handleOpenFinishModal,
                      },
                      ...(isAndonAlertsEnabled
                        ? [
                            {
                              id: 'andon',
                              label: andonActive ? 'Clôturer' : 'Andon',
                              icon: <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />,
                              onClick: () => (andonActive ? handleCancelAndon() : handleTriggerAndon('AndonStop')),
                            },
                          ]
                        : []),
                    ]}
                  />
                </InspectorSection>
              )}
              <InspectorSection index={1} title={isAr ? 'مواصفات أمر التصنيع' : isEn ? 'MO Specifications' : 'Spécifications OF'}>
                <InspectorCard>
                  <InspectorKeyValue label="N° OF" value={ord.orderNumber} mono />
                  <InspectorKeyValue label={isAr ? 'المنتج' : isEn ? 'Product' : 'Produit'} value={ord.productName} />
                  <InspectorKeyValue label="Lot" value={ord.batchLotNumber || 'LOT-2026-05'} mono />
                  <InspectorKeyValue label={isAr ? 'الوحدة / الفرع' : isEn ? 'Branch' : 'Unité / Atelier'} value={br.name} />
                  <InspectorKeyValue label={isAr ? 'التقدم' : isEn ? 'Progress' : 'Avancement'} value={`${ordProduced} / ${ord.targetQuantity}`} mono isLast />
                </InspectorCard>
              </InspectorSection>
            </div>
          );
        }}
      />
    </div>
  );
};
