import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  FileCheck,
  Plus,
  Printer,
  Key,
  Zap,
  Flame,
  Droplets,
  Check,
  Share2,
  MapPin,
  Eye,
  Edit2,
  Trash2,
  Lock,
  CopyPlus,
  X,
} from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  useAtriumActions,
} from '../../../services/store';
import { useRealEstateData } from './realEstateData';
import { AtriumButton } from '../../ui/AtriumButton';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LabelTextarea } from '../../ui/LabelTextarea';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { RealEstateInspection, BonDeVisiteRecord } from '../../../types';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { t } from '../../../utils/i18n';
import { buildRealEstateInspectionShareText } from '../../../utils/step5Actions';
import { formatVisitGpsLabel } from '../../../utils/realEstateDepth';
import { PrintSheetModal, PrintSheetPage } from '../../modals/PrintSheetModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { buildVerificationUrl } from '../../../utils/autoIdEngine';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
import { BonDeVisiteModal } from './BonDeVisiteModal';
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
  KineticModalShell,
  KineticSlideOverInspector,
  InspectorSection,
  InspectorQuickActions,
  InspectorCard,
  InspectorKeyValue,
  InspectorBigStat,
  InspectorListItem,
  KineticRowData,
  KineticRowFanAction,
  KineticDetailAction,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

export const RealEstateInspectionsView: React.FC<any> = () => {
  const { language, currentBranch, branches, isSyncing, networkMode } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBranch: selectCurrentBranchFromState(s),
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const {
    inspections,
    visits,
    properties,
    leases,
    addVisit,
    addInspection,
    updateInspection,
    deleteInspection,
    validateInspection,
  } = useRealEstateData();

  const [mainTab, setMainTab] = useState<'inspections' | 'visits'>('inspections');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [impressionFilter, setImpressionFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');

  const tabTransition = useTabTransition(mainTab, { kind: 'bead' });
  const displayMainTab = tabTransition.settledTab;
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('inspectionDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [isBonDeVisiteModalOpen, setIsBonDeVisiteModalOpen] = useState(false);
  const [isInspectionModalOpen, setIsInspectionModalOpen] = useState(false);
  const [editingInspection, setEditingInspection] = useState<RealEstateInspection | null>(null);
  const [lockConfirmTarget, setLockConfirmTarget] = useState<RealEstateInspection | null>(null);
  const [isSavingInspection, setIsSavingInspection] = useState(false);
  const [inspForm, setInspForm] = useState({
    leaseId: '',
    propertyTitle: '',
    tenantName: '',
    inspectionType: 'CheckIn' as 'CheckIn' | 'CheckOut' | 'Periodic',
    inspectionDate: new Date().toISOString().slice(0, 10),
    inspectorName: '',
    generalCondition: 'Good' as RealEstateInspection['generalCondition'],
    electricKwh: '',
    gasM3: '',
    waterM3: '',
    keysCount: '2',
    observations: '',
  });
  const [selectedInspection, setSelectedInspection] = useState<RealEstateInspection | null>(null);
  const [selectedVisit, setSelectedVisit] = useState<BonDeVisiteRecord | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);

  const openCreateInspectionModal = useCallback(
    (prefillFrom?: RealEstateInspection) => {
      if (isReadOnlyAuditor) return;
      setEditingInspection(null);
      setInspForm({
        leaseId: prefillFrom?.leaseId || '',
        propertyTitle: prefillFrom?.propertyTitle || '',
        tenantName: prefillFrom?.tenantName || '',
        inspectionType:
          prefillFrom?.type === 'CheckOut' || prefillFrom?.type === 'Exit'
            ? 'CheckOut'
            : prefillFrom?.type === 'Periodic' || prefillFrom?.type === 'Périodique'
            ? 'Periodic'
            : 'CheckIn',
        inspectionDate: new Date().toISOString().slice(0, 10),
        inspectorName: prefillFrom?.inspectorName || '',
        generalCondition: prefillFrom?.generalCondition || 'Good',
        electricKwh: String(prefillFrom?.meterReadings?.electricKwh ?? prefillFrom?.meterElectricityKwh ?? ''),
        gasM3: String(prefillFrom?.meterReadings?.gasM3 ?? prefillFrom?.meterGasM3 ?? ''),
        waterM3: String(prefillFrom?.meterReadings?.waterM3 ?? prefillFrom?.meterWaterM3 ?? ''),
        keysCount: String(prefillFrom?.keysDeliveredCount ?? prefillFrom?.keysCount ?? 2),
        observations: prefillFrom
          ? `${isAr ? 'تصحيح للمحضر المقفل' : isEn ? 'Corrective report for locked' : 'Constat correctif suite au PV verrouillé'} ${prefillFrom.inspectionDate}`
          : '',
      });
      setIsInspectionModalOpen(true);
    },
    [isReadOnlyAuditor, isAr, isEn]
  );

  const openEditInspectionModal = useCallback(
    (insp: RealEstateInspection) => {
      if (isReadOnlyAuditor || insp.isLocked) return;
      setEditingInspection(insp);
      const rawType = insp.inspectionType || insp.type;
      setInspForm({
        leaseId: insp.leaseId || '',
        propertyTitle: insp.propertyTitle || '',
        tenantName: insp.tenantName || '',
        inspectionType:
          rawType === 'CheckOut' || rawType === 'Exit' || rawType === 'Sortie'
            ? 'CheckOut'
            : rawType === 'Periodic' || rawType === 'Périodique'
            ? 'Periodic'
            : 'CheckIn',
        inspectionDate: (insp.inspectionDate || new Date().toISOString()).slice(0, 10),
        inspectorName: insp.inspectorName || '',
        generalCondition: insp.generalCondition || 'Good',
        electricKwh: String(insp.meterReadings?.electricKwh ?? insp.meterElectricityKwh ?? ''),
        gasM3: String(insp.meterReadings?.gasM3 ?? insp.meterGasM3 ?? ''),
        waterM3: String(insp.meterReadings?.waterM3 ?? insp.meterWaterM3 ?? ''),
        keysCount: String(insp.keysDeliveredCount ?? insp.keysCount ?? 0),
        observations: insp.observations || insp.notes || '',
      });
      setIsInspectionModalOpen(true);
    },
    [isReadOnlyAuditor]
  );

  const handleSaveInspection = useCallback(() => {
    if (isSavingInspection || isReadOnlyAuditor) return;
    const title = inspForm.propertyTitle.trim();
    if (!title) {
      showToast({
        type: 'warning',
        title: isAr ? 'بيان مطلوب' : isEn ? 'Property Required' : 'Bien requis',
        message: isAr
          ? 'يرجى تحديد اسم العقار أو اختيار عقد إيجار.'
          : isEn
          ? 'Please enter a property title or link a lease.'
          : 'Veuillez renseigner le bien concerné ou sélectionner un bail.',
      });
      return;
    }
    const keys = Math.max(0, Math.round(Number(inspForm.keysCount || 0)));
    const elec = inspForm.electricKwh.trim() !== '' ? Math.max(0, Number(inspForm.electricKwh)) : undefined;
    const gas = inspForm.gasM3.trim() !== '' ? Math.max(0, Number(inspForm.gasM3)) : undefined;
    const water = inspForm.waterM3.trim() !== '' ? Math.max(0, Number(inspForm.waterM3)) : undefined;

    setIsSavingInspection(true);
    try {
      const meterReadings = {
        electricKwh: elec,
        gasM3: gas,
        waterM3: water,
      };
      if (editingInspection) {
        const res = updateInspection({
          ...editingInspection,
          leaseId: inspForm.leaseId,
          propertyTitle: title,
          tenantName: inspForm.tenantName.trim() || undefined,
          type: inspForm.inspectionType,
          inspectionType: inspForm.inspectionType,
          inspectionDate: inspForm.inspectionDate || new Date().toISOString().slice(0, 10),
          inspectorName: inspForm.inspectorName.trim() || undefined,
          generalCondition: inspForm.generalCondition,
          meterReadings,
          meterElectricityKwh: elec,
          meterGasM3: gas,
          meterWaterM3: water,
          keysCount: keys,
          keysDeliveredCount: keys,
          observations: inspForm.observations.trim() || undefined,
          notes: inspForm.observations.trim() || undefined,
        });
        if (!res.ok) return;
        if (selectedInspection?.id === editingInspection.id) {
          setSelectedInspection((prev) =>
            prev
              ? {
                  ...prev,
                  leaseId: inspForm.leaseId,
                  propertyTitle: title,
                  tenantName: inspForm.tenantName.trim() || undefined,
                  type: inspForm.inspectionType,
                  inspectionType: inspForm.inspectionType,
                  inspectionDate: inspForm.inspectionDate,
                  inspectorName: inspForm.inspectorName.trim() || undefined,
                  generalCondition: inspForm.generalCondition,
                  meterReadings,
                  meterElectricityKwh: elec,
                  meterGasM3: gas,
                  meterWaterM3: water,
                  keysCount: keys,
                  keysDeliveredCount: keys,
                  observations: inspForm.observations.trim() || undefined,
                  notes: inspForm.observations.trim() || undefined,
                }
              : prev
          );
        }
      } else {
        const newId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `insp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        addInspection({
          id: newId,
          accountId: '',
          businessId: '',
          branchId: '',
          staffId: '',
          leaseId: inspForm.leaseId,
          propertyTitle: title,
          tenantName: inspForm.tenantName.trim() || undefined,
          type: inspForm.inspectionType,
          inspectionType: inspForm.inspectionType,
          inspectionDate: inspForm.inspectionDate || new Date().toISOString().slice(0, 10),
          inspectorName: inspForm.inspectorName.trim() || undefined,
          generalCondition: inspForm.generalCondition,
          meterReadings,
          meterElectricityKwh: elec,
          meterGasM3: gas,
          meterWaterM3: water,
          keysCount: keys,
          keysDeliveredCount: keys,
          observations: inspForm.observations.trim() || undefined,
          notes: inspForm.observations.trim() || undefined,
          isSigned: false,
          isLocked: false,
          createdAt: new Date().toISOString(),
        });
      }
      setIsInspectionModalOpen(false);
      setEditingInspection(null);
    } finally {
      setIsSavingInspection(false);
    }
  }, [
    isSavingInspection,
    isReadOnlyAuditor,
    inspForm,
    editingInspection,
    updateInspection,
    addInspection,
    selectedInspection,
    isAr,
    isEn,
  ]);
  const [inspectorTab, setInspectorTab] = useState<string>('constat');
  const [visitTab, setVisitTab] = useState<string>('visite');
  const [printPage, setPrintPage] = useState<PrintSheetPage | null>(null);
  const [shareTarget, setShareTarget] = useState<{
    title: string;
    subtitle?: string;
    text: string;
    verifyUrl?: string;
    qrValue?: string;
    onPrintPdf?: () => void;
  } | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const entryCount = useMemo(
    () => inspections.filter((i) => i.inspectionType === 'MoveIn' || i.inspectionType === 'Entry').length,
    [inspections]
  );
  const exitCount = useMemo(
    () => inspections.filter((i) => i.inspectionType === 'MoveOut' || i.inspectionType === 'Exit').length,
    [inspections]
  );

  const activeRecords = mainTab === 'inspections' ? inspections : visits;

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    activeRecords.forEach((rec) => {
      const b = resolveRecordBranch(rec, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [activeRecords, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: activeRecords.length },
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
        count: branchCounts.get(currentBranch.id) || activeRecords.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, activeRecords.length, isAr, isEn]);

  const filteredInspections = useMemo(() => {
    return inspections.filter((insp) => {
      const isEntry = insp.inspectionType === 'MoveIn' || insp.inspectionType === 'Entry';
      const isExit = insp.inspectionType === 'MoveOut' || insp.inspectionType === 'Exit';
      if (filterType === 'entry' && !isEntry) return false;
      if (filterType === 'exit' && !isExit) return false;
      if (filterType === 'damages' && insp.generalCondition === 'Good' && !insp.notes?.toLowerCase().includes('dégât')) {
        return false;
      }
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(insp, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(insp, branchesById, currentBranch, language);
        const matches =
          insp.propertyTitle.toLowerCase().includes(q) ||
          (insp.inspectorName || '').toLowerCase().includes(q) ||
          (insp.notes || '').toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [inspections, filterType, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedInspections = useMemo(() => {
    const list = [...filteredInspections];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'property') cmp = a.propertyTitle.localeCompare(b.propertyTitle);
      else if (sortBy === 'inspectionDate') cmp = a.inspectionDate.localeCompare(b.inspectionDate);
      else if (sortBy === 'inspector') cmp = (a.inspectorName || '').localeCompare(b.inspectorName || '');
      else if (sortBy === 'branch') {
        const ba = resolveRecordBranch(a, branchesById, currentBranch, language).name;
        const bb = resolveRecordBranch(b, branchesById, currentBranch, language).name;
        cmp = ba.localeCompare(bb);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filteredInspections, sortBy, sortDir, branchesById, currentBranch, language]);

  const filteredVisits = useMemo(() => {
    return visits.filter((v) => {
      if (impressionFilter !== 'All' && v.clientImpression !== impressionFilter) return false;
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(v, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const b = resolveRecordBranch(v, branchesById, currentBranch, language);
        const matches =
          v.clientFullName.toLowerCase().includes(q) ||
          v.propertyTitle.toLowerCase().includes(q) ||
          v.negotiatorName.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [visits, impressionFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const openInspectionPrint = useCallback(
    (insp: RealEstateInspection) => {
      const verifyUrl = buildVerificationUrl(`ATRIUM:INSP:${insp.id}`);
      setPrintPage({
        id: insp.id,
        title: isAr ? `محضر معاينة — ${insp.propertyTitle}` : isEn ? `Property Inspection PV — ${insp.propertyTitle}` : `Procès-Verbal d'État des Lieux — ${insp.propertyTitle}`,
        subtitle: `${insp.inspectionDate} · ${insp.inspectorName || 'Expert Agence'}`,
        badgeText: insp.isLocked ? t('step5_re_inspection_locked_badge', language) : insp.generalCondition || 'Conforme',
        qrValue: verifyUrl,
        verifyUrl,
        barcodeValue: `INSP-${insp.id.slice(0, 10).toUpperCase()}`,
        barcodeFormat: 'code128',
        sections: [
          {
            heading: isAr ? 'بيانات المحضر والمفاتيح' : isEn ? 'Inspection & Keys' : 'Constat & Remise des clés',
            rows: [
              { label: isAr ? 'العقار' : 'Bien', value: insp.propertyTitle },
              { label: isAr ? 'النوع' : 'Type', value: String(insp.inspectionType || insp.type || 'Entry') },
              { label: isAr ? 'التاريخ' : 'Date', value: insp.inspectionDate },
              { label: isAr ? 'المفاتيح' : 'Clés remises', value: String(insp.keysDeliveredCount || insp.keysCount || 4) },
              { label: 'Électricité', value: `${insp.meterReadings?.electricKwh ?? insp.meterElectricityKwh ?? 0} kWh` },
              { label: 'Gaz / Eau', value: `${insp.meterReadings?.gasM3 ?? insp.meterGasM3 ?? 0} m³ / ${insp.meterReadings?.waterM3 ?? insp.meterWaterM3 ?? 0} m³` },
            ],
          },
        ],
        signatureLeft: isAr ? 'توقيع المستأجر' : 'Signature Occupant / Locataire',
        signatureRight: isAr ? 'توقيع الخبير / الوكالة' : 'Signature Inspecteur / Agence',
        footerNote: insp.isLocked
          ? `${t('step5_re_inspection_locked_badge', language)}${insp.validatedAt ? ` · ${insp.validatedAt.slice(0, 10)}` : ''}`
          : insp.notes || undefined,
      });
    },
    [isAr, isEn, language]
  );

  const openVisitPrint = useCallback(
    (v: BonDeVisiteRecord) => {
      const verifyUrl = buildVerificationUrl(`ATRIUM:VISIT:${v.id}`);
      setPrintPage({
        id: v.id,
        title: isAr ? `وصل زيارة عقارية — ${v.propertyTitle}` : isEn ? `Viewing Slip — ${v.propertyTitle}` : `Bon de Visite — ${v.propertyTitle}`,
        subtitle: `${v.clientFullName} · ${v.visitTimestamp.slice(0, 10)}`,
        badgeText: v.clientImpression || 'Interested',
        qrValue: verifyUrl,
        verifyUrl,
        barcodeValue: `VIS-${v.id.slice(0, 10).toUpperCase()}`,
        barcodeFormat: 'code128',
        sections: [
          {
            rows: [
              { label: isAr ? 'الزائر' : 'Visiteur', value: v.clientFullName },
              { label: isAr ? 'الهاتف' : 'Téléphone', value: v.clientPhone },
              { label: 'CNI', value: v.clientNationalId || '—' },
              { label: isAr ? 'المفاوض' : 'Négociateur', value: v.negotiatorName },
              { label: 'GPS', value: formatVisitGpsLabel(v, language) },
              ...(v.counterOfferDzd ? [{ label: 'Contre-Offre', value: formatMoney(v.counterOfferDzd, businessCurrency) }] : []),
            ],
          },
        ],
        signatureLeft: isAr ? 'توقيع الزائر' : 'Signature Visiteur',
        signatureRight: isAr ? 'توقيع الوكالة' : 'Cachet Agence',
      });
    },
    [isAr, isEn, language]
  );

  const openInspectionShare = useCallback(
    (insp: RealEstateInspection) => {
      const verifyUrl = buildVerificationUrl(`ATRIUM:INSP:${insp.id}`);
      setShareTarget({
        title: isAr ? `مشاركة محضر المعاينة — ${insp.propertyTitle}` : isEn ? `Share Inspection PV — ${insp.propertyTitle}` : `Partager PV — ${insp.propertyTitle}`,
        subtitle: `${insp.inspectionDate} · ${insp.inspectorName || 'Atrium'}`,
        text: buildRealEstateInspectionShareText(insp, language),
        verifyUrl,
        qrValue: verifyUrl,
        onPrintPdf: () => openInspectionPrint(insp),
      });
    },
    [isAr, isEn, language, openInspectionPrint]
  );

  const openVisitShare = useCallback(
    (v: BonDeVisiteRecord) => {
      const gps = formatVisitGpsLabel(v, language);
      const verifyUrl = buildVerificationUrl(`ATRIUM:VISIT:${v.id}`);
      const text = [
        `${isAr ? 'وصل زيارة عقارية' : isEn ? 'Property Viewing Slip' : 'Bon de Visite Immobilier'} — ${v.propertyTitle}`,
        `${isAr ? 'الزائر' : 'Visiteur'}: ${v.clientFullName} (${v.clientPhone})`,
        `${isAr ? 'المفاوض' : 'Négociateur'}: ${v.negotiatorName}`,
        `GPS: ${gps}`,
        v.counterOfferDzd ? `Offre: ${formatMoney(v.counterOfferDzd, businessCurrency)}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      setShareTarget({
        title: isAr ? `مشاركة وصل الزيارة — ${v.clientFullName}` : `Partager Bon de Visite — ${v.clientFullName}`,
        subtitle: v.propertyTitle,
        text,
        verifyUrl,
        qrValue: verifyUrl,
        onPrintPdf: () => openVisitPrint(v),
      });
    },
    [isAr, isEn, language, openVisitPrint]
  );

  const handleTogglePin = useCallback((item: { id: string }) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }, []);

  const handleExportCsv = useCallback(() => {
    if (mainTab === 'inspections') {
      const headers = ['ID', 'Bien Immobilier', 'Type', 'Date', 'Inspecteur', 'Agence / Branche', 'Élec (kWh)', 'Gaz (m³)', 'Clés', 'État'];
      const rows = sortedInspections.map((insp) => {
        const b = resolveRecordBranch(insp, branchesById, currentBranch, language);
        return [
          insp.id,
          insp.propertyTitle,
          insp.inspectionType || insp.type || 'Entry',
          insp.inspectionDate,
          insp.inspectorName || '',
          b.name,
          insp.meterReadings?.electricKwh || insp.meterElectricityKwh || 0,
          insp.meterReadings?.gasM3 || insp.meterGasM3 || 0,
          insp.keysDeliveredCount || insp.keysCount || 4,
          insp.generalCondition,
        ];
      });
      downloadCsvSafe(`etats_des_lieux_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    } else {
      const headers = ['ID', 'Acquéreur', 'Téléphone', 'Bien Visité', 'Négociateur', 'Agence / Branche', 'Date Visite', 'Impression', `Contre-Offre (${businessCurrency})`];
      const rows = filteredVisits.map((v) => {
        const b = resolveRecordBranch(v, branchesById, currentBranch, language);
        return [
          v.id,
          v.clientFullName,
          v.clientPhone,
          v.propertyTitle,
          v.negotiatorName,
          b.name,
          v.visitTimestamp.slice(0, 10),
          v.clientImpression || 'Interested',
          v.counterOfferDzd || 0,
        ];
      });
      downloadCsvSafe(`bons_de_visite_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }
    showToast(isAr ? 'تم التصدير بنجاح' : 'Export CSV généré avec succès', 'info');
  }, [mainTab, sortedInspections, filteredVisits, branchesById, currentBranch, language, isAr]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (branchFilter !== 'All') c++;
    if (mainTab === 'visits' && impressionFilter !== 'All') c++;
    return c;
  }, [branchFilter, mainTab, impressionFilter]);

  const hasAnyFilters =
    filterType !== 'all' || impressionFilter !== 'All' || branchFilter !== 'All' || searchQuery.trim().length > 0;

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilterType('all');
    setImpressionFilter('All');
    setBranchFilter('All');
  }, []);

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (mainTab === 'inspections' && filterType !== 'all') {
      chips.push({ key: 'type', label: filterType, onRemove: () => setFilterType('all') });
    }
    if (mainTab === 'visits' && impressionFilter !== 'All') {
      chips.push({ key: 'impression', label: impressionFilter, onRemove: () => setImpressionFilter('All') });
    }
    if (branchFilter !== 'All') {
      const bLabel = branchOptions.find((b) => b.value === branchFilter)?.label || branchFilter;
      chips.push({ key: 'branch', label: bLabel, onRemove: () => setBranchFilter('All') });
    }
    return chips;
  }, [mainTab, filterType, impressionFilter, branchFilter, branchOptions]);

  const filterSections: KineticFilterSection[] = useMemo(() => {
    const secs: KineticFilterSection[] = [];
    if (mainTab === 'visits') {
      secs.push({
        id: 'impression',
        label: isAr ? 'انطباع الزيارة' : 'Impression Visite',
        value: impressionFilter,
        onChange: setImpressionFilter,
        kind: 'tiles',
        columns: 2,
        options: [
          { value: 'All', label: isAr ? 'الكل' : 'Toutes', count: visits.length },
          { value: 'Interested', label: 'Intéressé', count: visits.filter((v) => v.clientImpression === 'Interested').length },
          { value: 'NeedsNegotiation', label: 'Négociation', count: visits.filter((v) => v.clientImpression === 'NeedsNegotiation').length },
          { value: 'OfferSubmitted', label: 'Offre Ferme', count: visits.filter((v) => v.clientImpression === 'OfferSubmitted').length },
        ],
      });
    }
    secs.push({
      id: 'branch',
      label: isAr ? 'الفرع / الوكالة' : isEn ? 'Branch' : 'Agence / Branche',
      value: branchFilter,
      onChange: setBranchFilter,
      kind: 'tiles',
      columns: 2,
      options: branchOptions,
    });
    return secs;
  }, [mainTab, impressionFilter, branchFilter, visits, branchOptions, isAr, isEn]);

  const inspectionColumns: ColumnDefinition<RealEstateInspection>[] = useMemo(
    () => [
      {
        key: 'property',
        header: isAr ? 'العقار' : 'Bien Immobilier',
        width: '2.6*',
        sortable: true,
        renderCell: (insp) => (
          <div>
            <span className="font-semibold t-small text-[var(--ink)] block truncate">{insp.propertyTitle}</span>
            <span className="t-cap text-[var(--muted)] tabular-nums">Date: {insp.inspectionDate}</span>
          </div>
        ),
      },
      {
        key: 'type',
        header: isAr ? 'النوع' : 'Type Constat',
        width: '1.3*',
        renderCell: (insp) => {
          const isEntry = insp.inspectionType === 'MoveIn' || insp.inspectionType === 'Entry';
          return (
            <span
              className={`t-small font-semibold px-2.5 py-1 rounded-full ${
                isEntry
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {isEntry ? (isAr ? 'معاينة دخول' : 'Entrée') : isAr ? 'معاينة خروج' : 'Sortie'}
            </span>
          );
        },
      },
      {
        key: 'branch',
        header: isAr ? 'الوكالة' : isEn ? 'Branch' : 'Agence',
        width: '1.5*',
        sortable: true,
        renderCell: (insp) => {
          const b = resolveRecordBranch(insp, branchesById, currentBranch, language);
          return (
            <div className="t-small font-medium text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'inspector',
        header: isAr ? 'الخبير المعاين' : 'Inspecteur Mandataire',
        width: '1.8*',
        sortable: true,
        renderCell: (insp) => <span className="t-small font-medium text-[var(--ink)] truncate">{insp.inspectorName}</span>,
      },
      {
        key: 'meters',
        header: isAr ? 'العدادات (سونلغاز / سيال)' : 'Index Compteurs',
        width: '1.8*',
        renderCell: (insp) => (
          <div className="tabular-nums t-cap text-[var(--muted)] space-y-0.5">
            <div>
              Élec:{' '}
              <strong className="text-[var(--ink)]">
                {insp.meterReadings?.electricKwh || insp.meterElectricityKwh || 0} kWh
              </strong>
            </div>
            <div>
              Gaz:{' '}
              <strong className="text-[var(--ink)]">
                {insp.meterReadings?.gasM3 || insp.meterGasM3 || 0} m³
              </strong>
            </div>
          </div>
        ),
      },
      {
        key: 'keys',
        header: isAr ? 'المفاتيح' : 'Clés',
        width: '1.1*',
        renderCell: (insp) => (
          <span className="t-small font-semibold text-emerald-600 flex items-center gap-1">
            <Key size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{insp.keysDeliveredCount || insp.keysCount || 4} clés</span>
          </span>
        ),
      },
    ],
    [branchesById, currentBranch, language, isAr, isEn]
  );

  const visitColumns: ColumnDefinition<BonDeVisiteRecord>[] = useMemo(
    () => [
      {
        key: 'client',
        header: isAr ? 'الزائر / المشتري' : 'Acquéreur / Visiteur',
        width: '2.2*',
        renderCell: (v) => (
          <div>
            <div className="font-semibold t-small text-[var(--ink)] truncate">{v.clientFullName}</div>
            <div className="t-cap tabular-nums text-[var(--muted)]">{v.clientPhone}</div>
          </div>
        ),
      },
      {
        key: 'property',
        header: isAr ? 'العقار المزار' : 'Bien Visité',
        width: '2.6*',
        renderCell: (v) => (
          <div>
            <div className="font-semibold t-small text-[var(--ink)] truncate">{v.propertyTitle}</div>
            <div className="t-cap text-[var(--muted)] truncate">{v.propertyAddress}</div>
          </div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الوكالة' : isEn ? 'Branch' : 'Agence',
        width: '1.5*',
        sortable: true,
        renderCell: (v) => {
          const b = resolveRecordBranch(v, branchesById, currentBranch, language);
          return (
            <div className="t-small font-medium text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
              <span className="truncate">{b.name}</span>
            </div>
          );
        },
      },
      {
        key: 'gps',
        header: 'GPS & Négociateur',
        width: '1.8*',
        renderCell: (v) => (
          <div className="t-cap">
            <div className="font-medium text-[var(--ink)] truncate">{v.negotiatorName}</div>
            <div className={`t-cap tabular-nums ${v.gpsStatus === 'captured' || (v.gpsLatitude != null && v.gpsStatus !== 'denied' && v.gpsStatus !== 'unavailable' && v.gpsStatus !== 'timeout') ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {formatVisitGpsLabel(v, language)}
            </div>
          </div>
        ),
      },
      {
        key: 'impression',
        header: isAr ? 'النتيجة' : 'Impression & Offre',
        width: '1.8*',
        renderCell: (v) => (
          <div>
            <span className="inline-flex px-2 py-1 rounded-full t-small font-semibold bg-[var(--pri)]/12 text-[var(--brand-text)]">
              {v.clientImpression || 'Interested'}
            </span>
            {v.counterOfferDzd && (
              <div className="t-small tabular-nums font-semibold text-[var(--ink)] mt-0.5">
                {formatMoney(v.counterOfferDzd, businessCurrency)}
              </div>
            )}
          </div>
        ),
      },
    ],
    [branchesById, currentBranch, language, isAr, isEn]
  );

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: inspections.length > 0 || visits.length > 0,
  });

  if (showSkeleton && (inspections.length === 0 && visits.length === 0 || networkMode === 'force_skeleton')) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2*', minWidth: '140px' },
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '100px', minWidth: '80px' },
        ]}
        hasIcon
        hasFacility
        hasActionBtn
        actionBtnWidth={140}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  const activeInspBranch = selectedInspection ? resolveRecordBranch(selectedInspection, branchesById, currentBranch, language) : null;
  const activeVisitBranch = selectedVisit ? resolveRecordBranch(selectedVisit, branchesById, currentBranch, language) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={<FileCheck size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={isAr ? 'الزيارات' : isEn ? 'Visits' : 'Visites'}
        secondaryActions={
          <AtriumButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              const target = selectedInspection || sortedInspections[0];
              if (target) {
                openInspectionPrint(target);
              } else {
                showToast({
                  type: 'warning',
                  title: isAr ? 'لا توجد محاضر' : isEn ? 'No inspections' : 'Aucun constat disponible',
                  message: isAr ? 'اختر محضر معاينة للطباعة.' : isEn ? 'Select an inspection record to print.' : 'Sélectionnez un état des lieux à imprimer.',
                });
              }
            }}
            icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {isAr ? 'طباعة محضر معاينة' : 'Imprimer Constat'}
          </AtriumButton>
        }
        primaryAction={
          !isReadOnlyAuditor
            ? mainTab === 'inspections'
              ? {
                  label: isAr
                    ? 'محضر معاينة جديد'
                    : isEn
                    ? 'New Inspection'
                    : 'Nouveau Constat',
                  onClick: () => openCreateInspectionModal(),
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  dataAction: 're-new-inspection',
                }
              : {
                  label: isAr
                    ? 'وصل معاينة جديد'
                    : isEn
                    ? 'New Visit Receipt'
                    : 'Nouveau Bon de Visite',
                  onClick: () => setIsBonDeVisiteModalOpen(true),
                  icon: <Plus size={16} strokeWidth={2} aria-hidden="true" />,
                  dataAction: 're-new-visit',
                }
            : undefined
        }
      />

      <BeadTabs
        value={mainTab}
        onValueChange={(v) => setMainTab(v as 'inspections' | 'visits')}
        onTransitionSettle={tabTransition.notifySettled}
        aria-label="Mode Mémorial"
        options={[
          { value: 'inspections', label: isAr ? 'محاضر تسليم الأماكن' : 'États des Lieux', count: inspections.length },
          { value: 'visits', label: isAr ? 'وصولات المعاينة GPS' : 'Bons de Visite', count: visits.length },
        ]}
      />

      <TabTransitionPanel
        isSwitching={tabTransition.isSwitching}
        revealKey={tabTransition.revealKey}
        className="space-y-6"
        skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
      >
      <ScreenKpiBanner
        heading={
          displayMainTab === 'inspections'
            ? isAr ? 'إحصائيات محاضر المعاينة' : 'Registre des États des Lieux'
            : isAr ? 'إحصائيات وصولات المعاينة GPS' : 'Bons de Visite GPS Certifiés'
        }
        language={language}
        primaryCard={
          displayMainTab === 'inspections'
            ? {
                label: isAr ? 'معاينات الدخول' : isEn ? 'Move-In Reports' : "États d'Entrée",
                badgeText: isAr ? 'دخول' : isEn ? 'Entry' : 'Entrant',
                count: entryCount,
                tone: 'emerald',
                isActive: filterType === 'entry',
                onToggle: () => setFilterType((prev) => (prev === 'entry' ? 'all' : 'entry')),
              }
            : {
                label: isAr ? 'عملاء مهتمون' : isEn ? 'Interested Clients' : 'Clients Intéressés',
                badgeText: isAr ? 'إيجابي' : isEn ? 'Qualified' : 'Qualifiés',
                count: visits.filter((v) => v.clientImpression === 'Interested').length,
                tone: 'emerald',
                isActive: impressionFilter === 'Interested',
                onToggle: () => setImpressionFilter((prev) => (prev === 'Interested' ? 'All' : 'Interested')),
              }
        }
        secondaryCard={
          displayMainTab === 'inspections'
            ? {
                label: isAr ? 'معاينات الخروج' : isEn ? 'Move-Out Reports' : 'États de Sortie',
                badgeText: isAr ? 'خروج' : isEn ? 'Exit' : 'Sortant',
                count: exitCount,
                tone: 'terracotta',
                isActive: filterType === 'exit',
                onToggle: () => setFilterType((prev) => (prev === 'exit' ? 'all' : 'exit')),
              }
            : {
                label: isAr ? 'قيد التفاوض' : isEn ? 'Needs Negotiation' : 'À Négocier',
                badgeText: isAr ? 'متابعة' : isEn ? 'Follow-up' : 'Suivi',
                count: visits.filter((v) => v.clientImpression === 'NeedsNegotiation').length,
                tone: 'terracotta',
                isActive: impressionFilter === 'NeedsNegotiation',
                onToggle: () => setImpressionFilter((prev) => (prev === 'NeedsNegotiation' ? 'All' : 'NeedsNegotiation')),
              }
        }
        darkCard={
          displayMainTab === 'inspections'
            ? {
                label: isAr ? 'الامتثال القانوني للمعاينة' : 'Conformité États des Lieux',
                badgeCount: inspections.length,
                badgePrefix: '',
                badgeSuffix: isAr ? ' محضر' : ' constats',
                valueCount: 100,
                valuePrefix: '',
                valueSuffix: '%',
                caption: isAr ? 'محاضر وبيانات عدادات مؤرشفة' : 'Procès-verbaux & compteurs archivés',
              }
            : {
                label: isAr ? 'توثيق وصولات المعاينة' : 'Traçabilité Visites GPS',
                badgeCount: visits.length,
                badgePrefix: '',
                badgeSuffix: isAr ? ' زيارة' : ' visites',
                valueCount: 100,
                valuePrefix: '',
                valueSuffix: '%',
                caption: isAr ? 'توقيع رقمي وموقع GPS محفوظ' : 'Signature tactile & GPS archivés',
              }
        }
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={
            displayMainTab === 'inspections'
              ? isAr ? 'محاضر تسليم واستلام الأماكن' : "Registre des États des Lieux d'Entrée & Sortie"
              : isAr ? 'وصولات المعاينة الرقمية' : 'Bons de Visite Numériques & GPS'
          }
          liveRegionText={`${displayMainTab === 'inspections' ? sortedInspections.length : filteredVisits.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            displayMainTab === 'inspections'
              ? isAr ? 'بحث بالعقار، الخبير المعاين...' : 'Rechercher bien, inspecteur, notes...'
              : isAr ? 'بحث بالمشتري، العقار، المفاوض...' : 'Rechercher visiteur, bien, négociateur...'
          }
          statusOptions={
            displayMainTab === 'inspections'
              ? [
                  { value: 'all', label: isAr ? 'الكل' : 'Tous', count: inspections.length },
                  { value: 'entry', label: isAr ? 'دخول' : 'Entrant', count: entryCount },
                  { value: 'exit', label: isAr ? 'خروج' : 'Sortant', count: exitCount },
                  { value: 'damages', label: isAr ? 'أضرار' : 'Sinistre' },
                ]
              : [
                  { value: 'All', label: isAr ? 'الكل' : 'Tous', count: visits.length },
                  { value: 'Interested', label: 'Intéressés', count: visits.filter((v) => v.clientImpression === 'Interested').length },
                  { value: 'NeedsNegotiation', label: 'Négo.', count: visits.filter((v) => v.clientImpression === 'NeedsNegotiation').length },
                ]
          }
          statusValue={displayMainTab === 'inspections' ? filterType : impressionFilter}
          onStatusChange={displayMainTab === 'inspections' ? setFilterType : setImpressionFilter}
          hasActiveAdvancedFilters={activeFiltersCount > 0}
          activeFiltersCount={activeFiltersCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((prev) => !prev)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={handleExportCsv}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={<VerticalTabSkeleton preset={viewMode === 'grid' ? 'collection_grid' : 'collection_table'} />}
        >
        {displayMainTab === 'inspections' ? (
          <UniversalDataCollection<RealEstateInspection>
            hideToolbar
            items={sortedInspections}
            keyExtractor={(insp) => insp.id}
            defaultViewMode="list"
            viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
            columns={inspectionColumns}
            sortBy={sortBy}
            sortDirection={sortDir}
            onSortChange={(col, dir) => {
              setSortBy(col);
              setSortDir(dir);
            }}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            isPinned={(insp) => pinnedIds.has(insp.id)}
            onTogglePin={handleTogglePin}
            openItemId={selectedInspection?.id}
            onItemClick={(insp, el) => {
              setSelectedVisit(null);
              setSelectedInspection(insp);
              setDrawerOpenerEl(el || null);
              setInspectorTab('constat');
            }}
            onViewDetails={(insp, el) => {
              setSelectedVisit(null);
              setSelectedInspection(insp);
              setDrawerOpenerEl(el || null);
              setInspectorTab('constat');
            }}
            getRowMeta={(insp): Partial<KineticRowData> => {
              const bInfo = resolveRecordBranch(insp, branchesById, currentBranch, language);
              const isEntry = insp.inspectionType === 'MoveIn' || insp.inspectionType === 'Entry';
              return {
                title: insp.propertyTitle,
                subline: `${insp.inspectionDate} · ${insp.inspectorName || ''}`,
                avatarText: isEntry ? 'EN' : 'SO',
                avatarColor: 'var(--pri)',
                categoryLabel: isEntry ? (isAr ? 'دخول' : 'Entrée') : isAr ? 'خروج' : 'Sortie',
                branchName: bInfo.name,
                branchCode: bInfo.code,
                isPinned: pinnedIds.has(insp.id),
                statusLabel: insp.generalCondition || 'Conforme',
                statusVariant: isEntry ? 'active' : 'warning',
                metricPrimary: `${insp.keysDeliveredCount || insp.keysCount || 4} clés`,
                metricSecondary: `${insp.meterReadings?.electricKwh || insp.meterElectricityKwh || 0} kWh`,
                detailCol1: { heading: isAr ? 'الخبير' : 'Inspecteur', primaryText: insp.inspectorName || '—' },
                detailCol2: { heading: 'Élec', primaryText: `${insp.meterReadings?.electricKwh || insp.meterElectricityKwh || 0} kWh` },
                detailCol3: { heading: 'Gaz', primaryText: `${insp.meterReadings?.gasM3 || insp.meterGasM3 || 0} m³` },
              };
            }}
            getFanActions={(insp): KineticRowFanAction[] => [
              {
                id: 'print',
                label: isAr ? 'طباعة PV' : 'Imprimer PV',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  openInspectionPrint(insp);
                },
              },
              ...(!isReadOnlyAuditor
                ? [
                    ...(!insp.isLocked
                      ? [
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: (e: React.MouseEvent) => {
                              e.stopPropagation();
                              openEditInspectionModal(insp);
                            },
                          },
                        ]
                      : []),
                    {
                      id: 'validate',
                      label: insp.isLocked ? t('step5_re_inspection_locked_badge', language) : isAr ? 'اعتماد وقفل' : isEn ? 'Validate & Lock' : 'Valider',
                      icon: insp.isLocked ? <Lock size={16} strokeWidth={2} aria-hidden="true" /> : <Check size={16} strokeWidth={2} aria-hidden="true" />,
                      disabled: Boolean(insp.isLocked),
                      tooltip: insp.isLocked ? t('step5_re_inspection_locked_badge', language) : undefined,
                      onClick: (e: React.MouseEvent) => {
                        e.stopPropagation();
                        setLockConfirmTarget(insp);
                      },
                    },
                    ...(!insp.isLocked
                      ? [
                          {
                            id: 'delete',
                            label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
                            icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: (e: React.MouseEvent) => {
                              e.stopPropagation();
                              deleteInspection(insp.id);
                              if (selectedInspection?.id === insp.id) setSelectedInspection(null);
                            },
                          },
                        ]
                      : []),
                  ]
                : []),
              {
                id: 'inspect',
                label: isAr ? 'عرض' : 'Détails',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  setSelectedVisit(null);
                  setSelectedInspection(insp);
                  setDrawerOpenerEl(e.currentTarget);
                  setInspectorTab('constat');
                },
              },
            ]}
            getDetailActions={(insp): KineticDetailAction[] => [
              {
                id: 'print',
                label: isAr ? 'طباعة PV' : 'Imprimer PV',
                icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => openInspectionPrint(insp),
              },
              ...(!isReadOnlyAuditor
                ? [
                    ...(!insp.isLocked
                      ? [
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                            icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditInspectionModal(insp),
                          },
                        ]
                      : [
                          {
                            id: 'corrective',
                            label: isAr ? 'محضر تصحيحي' : isEn ? 'Corrective' : 'Constat correctif',
                            icon: <CopyPlus size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openCreateInspectionModal(insp),
                          },
                        ]),
                    {
                      id: 'validate',
                      label: insp.isLocked ? t('step5_re_inspection_locked_badge', language) : isAr ? 'اعتماد وقفل' : isEn ? 'Validate & Lock' : 'Valider État',
                      icon: insp.isLocked ? <Lock size={16} strokeWidth={2} aria-hidden="true" /> : <Check size={16} strokeWidth={2} aria-hidden="true" />,
                      disabled: Boolean(insp.isLocked),
                      tooltip: insp.isLocked ? t('step5_re_inspection_locked_badge', language) : undefined,
                      onClick: () => setLockConfirmTarget(insp),
                    },
                    ...(!insp.isLocked
                      ? [
                          {
                            id: 'delete',
                            label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
                            icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => {
                              deleteInspection(insp.id);
                              if (selectedInspection?.id === insp.id) setSelectedInspection(null);
                            },
                          },
                        ]
                      : []),
                  ]
                : []),
              {
                id: 'share',
                label: isAr ? 'مشاركة المحضر' : 'Partager PV',
                icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => openInspectionShare(insp),
              },
            ]}
            emptyTitle={isAr ? 'لا توجد محاضر معاينة' : 'Aucun état des lieux'}
            emptyDescription={isAr ? 'أعد ضبط المرشحات أو أضف معاينة جديدة' : 'Modifiez vos filtres ou créez un nouveau constat'}
            primaryActionLabel={isAr ? 'محضر معاينة جديد' : isEn ? 'New Inspection' : 'Nouveau Constat'}
            onAddFirstItem={!isReadOnlyAuditor ? () => openCreateInspectionModal() : undefined}
            onResetFilters={resetAllFilters}
            hasActiveFilters={hasAnyFilters}
          />
        ) : (
          <UniversalDataCollection
            hideToolbar
            items={filteredVisits}
            keyExtractor={(v) => v.id}
            defaultViewMode="list"
            viewMode={viewTransition.settledTab === 'grid' ? 'grid' : 'list'}
            columns={visitColumns}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            openItemId={selectedVisit?.id}
            onItemClick={(v, el) => {
              setSelectedInspection(null);
              setSelectedVisit(v);
              setDrawerOpenerEl(el || null);
              setVisitTab('visite');
            }}
            onViewDetails={(v, el) => {
              setSelectedInspection(null);
              setSelectedVisit(v);
              setDrawerOpenerEl(el || null);
              setVisitTab('visite');
            }}
            getRowMeta={(v): Partial<KineticRowData> => {
              const bInfo = resolveRecordBranch(v, branchesById, currentBranch, language);
              return {
                title: v.clientFullName,
                subline: `${v.propertyTitle} · ${v.clientPhone}`,
                avatarText: (v.clientFullName || 'BV').slice(0, 2).toUpperCase(),
                avatarColor: 'var(--pri)',
                categoryLabel: v.negotiatorName,
                branchName: bInfo.name,
                branchCode: bInfo.code,
                statusLabel: v.clientImpression || 'Interested',
                statusVariant: v.clientImpression === 'OfferSubmitted' ? 'active' : 'info',
                metricPrimary: v.counterOfferDzd ? formatMoney(v.counterOfferDzd, businessCurrency) : v.visitTimestamp.slice(0, 10),
                metricSecondary: formatVisitGpsLabel(v, language),
                detailCol1: { heading: isAr ? 'المفاوض' : 'Négociateur', primaryText: v.negotiatorName },
                detailCol2: { heading: 'GPS', primaryText: formatVisitGpsLabel(v, language) },
                detailCol3: { heading: isAr ? 'التاريخ' : 'Date', primaryText: v.visitTimestamp.slice(0, 10) },
              };
            }}
            getFanActions={(v): KineticRowFanAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'عرض' : 'Détails',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: (e) => {
                  e.stopPropagation();
                  setSelectedInspection(null);
                  setSelectedVisit(v);
                  setDrawerOpenerEl(e.currentTarget);
                  setVisitTab('visite');
                },
              },
            ]}
            getDetailActions={(v): KineticDetailAction[] => [
              {
                id: 'inspect',
                label: isAr ? 'تفاصيل الزيارة' : 'Fiche Visite GPS',
                icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />,
                onClick: () => {
                  setSelectedInspection(null);
                  setSelectedVisit(v);
                  setVisitTab('visite');
                },
              },
            ]}
            emptyTitle={isAr ? 'لا توجد وصولات معاينة' : 'Aucun bon de visite'}
            emptyDescription={isAr ? 'سجل أول زيارة رقمية موثقة بالـ GPS' : 'Créez un premier bon de visite numérique avec GPS'}
            primaryActionLabel={isAr ? 'وصل معاينة جديد' : 'Nouveau Bon de Visite'}
            onAddFirstItem={!isReadOnlyAuditor ? () => setIsBonDeVisiteModalOpen(true) : undefined}
            onResetFilters={resetAllFilters}
            hasActiveFilters={hasAnyFilters}
          />
        )}
        </TabTransitionPanel>
      </ScreenPod>
      </TabTransitionPanel>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={mainTab === 'inspections' ? sortedInspections.length : filteredVisits.length}
        entityPluralLabel={mainTab === 'inspections' ? (isAr ? 'محضر' : 'constats') : isAr ? 'زيارة' : 'visites'}
        hasActiveFilters={activeFiltersCount > 0}
        onResetFilters={() => {
          setImpressionFilter('All');
          setBranchFilter('All');
        }}
        sections={filterSections}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(selectedInspection)}
        item={selectedInspection}
        allItems={sortedInspections}
        keyExtractor={(i) => i.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={selectedInspection?.propertyTitle || ''}
        subtitle={selectedInspection ? `${selectedInspection.inspectionDate} · ${selectedInspection.inspectorName}` : ''}
        avatarText="ED"
        avatarColor="var(--pri)"
        branchName={activeInspBranch?.name}
        statusLabel={
          selectedInspection?.isLocked
            ? t('step5_re_inspection_locked_badge', language)
            : selectedInspection?.generalCondition || 'Conforme'
        }
        statusClassName="bg-[var(--ok-bg)] text-[var(--ok-fg)]"
        tabs={[
          { id: 'constat', label: isAr ? 'المحضر والمفاتيح' : 'Constat & Clés' },
          { id: 'compteurs', label: isAr ? 'العدادات' : 'Compteurs' },
          { id: 'pieces', label: isAr ? 'حالة الغرف' : 'Pièces' },
        ]}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        onSelectItem={(insp) => setSelectedInspection(insp)}
        onClose={() => setSelectedInspection(null)}
        renderBody={(insp, tab) => (
          <div className="space-y-4">
            <InspectorSection index={0}>
              <InspectorQuickActions
                actions={[
                  {
                    id: 'print',
                    label: isAr ? 'طباعة المحضر' : 'Imprimer PV',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    primary: true,
                    onClick: () => openInspectionPrint(insp),
                  },
                  ...(!isReadOnlyAuditor
                    ? [
                        ...(!insp.isLocked
                          ? [
                              {
                                id: 'edit',
                                label: isAr ? 'تعديل' : isEn ? 'Edit' : 'Modifier',
                                icon: <Edit2 size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => openEditInspectionModal(insp),
                              },
                            ]
                          : [
                              {
                                id: 'corrective',
                                label: isAr ? 'تصحيحي' : isEn ? 'Corrective' : 'Correctif',
                                icon: <CopyPlus size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => openCreateInspectionModal(insp),
                              },
                            ]),
                        {
                          id: 'validate',
                          label: insp.isLocked ? t('step5_re_inspection_locked_badge', language) : isAr ? 'اعتماد وقفل' : isEn ? 'Lock' : 'Valider',
                          icon: insp.isLocked ? <Lock size={16} strokeWidth={2} aria-hidden="true" /> : <Check size={16} strokeWidth={2} aria-hidden="true" />,
                          disabled: Boolean(insp.isLocked),
                          onClick: () => setLockConfirmTarget(insp),
                        },
                        ...(!insp.isLocked
                          ? [
                              {
                                id: 'delete',
                                label: isAr ? 'حذف' : isEn ? 'Delete' : 'Supprimer',
                                icon: <Trash2 size={16} strokeWidth={2} aria-hidden="true" />,
                                onClick: () => {
                                  deleteInspection(insp.id);
                                  setSelectedInspection(null);
                                },
                              },
                            ]
                          : []),
                      ]
                    : []),
                  {
                    id: 'share',
                    label: isAr ? 'مشاركة' : 'Partager',
                    icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => openInspectionShare(insp),
                  },
                ]}
              />
            </InspectorSection>

            {tab === 'constat' && (
              <>
                <InspectorSection index={1} title={isAr ? 'بيانات المحضر' : 'Informations sur le Constat'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Bien concerné" value={insp.propertyTitle} mono={false} />
                    <InspectorKeyValue label="Date de visite" value={insp.inspectionDate} />
                    <InspectorKeyValue label="Inspecteur agence" value={insp.inspectorName || '—'} mono={false} />
                    <InspectorKeyValue
                      label="Trousseau de clés"
                      value={`${insp.keysDeliveredCount || insp.keysCount || 4} clés remises`}
                      tone="ok"
                      isLast={!insp.notes}
                    />
                    {insp.notes && <InspectorKeyValue label="Observations" value={insp.notes} mono={false} isLast />}
                  </InspectorCard>
                </InspectorSection>
              </>
            )}

            {tab === 'compteurs' && (
              <InspectorSection index={1} title={isAr ? 'قراءة العدادات' : 'Index Compteurs Énergétiques'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label="Électricité (Sonelgaz)"
                    icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><Zap size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                    value={`${insp.meterReadings?.electricKwh || insp.meterElectricityKwh || 14200} kWh`}
                  />
                  <InspectorKeyValue
                    label="Gaz Naturel"
                    icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><Flame size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                    value={`${insp.meterReadings?.gasM3 || insp.meterGasM3 || 450} m³`}
                  />
                  <InspectorKeyValue
                    label="Eau (Seaal)"
                    icon={<span className="inline-flex items-center justify-center shrink-0 text-[var(--info-fg)]"><Droplets size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                    value={`${insp.meterReadings?.waterM3 || insp.meterWaterM3 || 88} m³`}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            )}

            {tab === 'pieces' && (
              <InspectorSection index={1} title={isAr ? 'حالة الغرف' : 'État par Pièce & Équipements'}>
                <InspectorCard>
                  {[
                    { room: 'Salon & Salle à Manger', condition: 'Parfait', note: 'Murs et sols sans impact' },
                    { room: 'Cuisine Équipée', condition: 'Bon', note: 'Hotte et plaques testées fonctionnelles' },
                    { room: 'Chambre Principale', condition: 'Très Bon', note: 'Placards muraux propres' },
                    { room: 'Salle de Bain / Sanitaires', condition: 'Bon', note: 'Robinetterie et évacuations sans fuite' },
                  ].map((roomItem, i, arr) => (
                    <InspectorListItem
                      key={i}
                      title={roomItem.room}
                      subtitle={roomItem.note}
                      badge={{ label: roomItem.condition, tone: 'ok' }}
                      isLast={i === arr.length - 1}
                    />
                  ))}
                </InspectorCard>
              </InspectorSection>
            )}
          </div>
        )}
      />

      <KineticSlideOverInspector
        isOpen={Boolean(selectedVisit)}
        item={selectedVisit}
        allItems={filteredVisits}
        keyExtractor={(v) => v.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={selectedVisit?.clientFullName || ''}
        subtitle={selectedVisit?.propertyTitle}
        avatarText={(selectedVisit?.clientFullName || 'BV').slice(0, 2).toUpperCase()}
        avatarColor="var(--pri)"
        branchName={activeVisitBranch?.name}
        statusLabel={selectedVisit?.clientImpression || 'Interested'}
        statusClassName="bg-[var(--info-bg)] text-[var(--info-fg)]"
        tabs={[
          { id: 'visite', label: 'Bon de Visite' },
          { id: 'offre', label: 'Offre & Feedback' },
          { id: 'gps', label: 'GPS & Signature' },
        ]}
        activeTab={visitTab}
        onTabChange={setVisitTab}
        onSelectItem={(v) => setSelectedVisit(v)}
        onClose={() => setSelectedVisit(null)}
        renderBody={(v, tab) => (
          <div className="space-y-4">
            <InspectorSection index={0}>
              <InspectorQuickActions
                actions={[
                  {
                    id: 'print',
                    label: isAr ? 'طباعة الوصل' : 'Imprimer Bon',
                    icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                    primary: true,
                    onClick: () => openVisitPrint(v),
                  },
                  {
                    id: 'share',
                    label: isAr ? 'مشاركة' : 'Partager GPS',
                    icon: <Share2 size={16} strokeWidth={2} aria-hidden="true" />,
                    onClick: () => openVisitShare(v),
                  },
                ]}
              />
            </InspectorSection>

            {tab === 'visite' && (
              <InspectorSection index={1} title={isAr ? 'بيانات الزائر' : 'Identité Visiteur & Bien'}>
                <InspectorCard>
                  <InspectorKeyValue label="Visiteur" value={v.clientFullName} mono={false} />
                  <InspectorKeyValue label="Téléphone" value={v.clientPhone} copyText={v.clientPhone} />
                  <InspectorKeyValue label="CNI" value={v.clientNationalId} copyText={v.clientNationalId} />
                  <InspectorKeyValue label="Bien visité" value={v.propertyTitle} mono={false} />
                  <InspectorKeyValue label="Négociateur" value={v.negotiatorName} mono={false} isLast />
                </InspectorCard>
              </InspectorSection>
            )}

            {tab === 'offre' && (
              <>
                {v.counterOfferDzd && (
                  <InspectorSection index={1} title={isAr ? 'العرض المالي' : 'Contre-Offre Client'}>
                    <InspectorBigStat
                      value={formatMoney(v.counterOfferDzd, businessCurrency)}
                      tone="accent"
                      caption={v.clientImpression || 'Interested'}
                    />
                  </InspectorSection>
                )}
                <InspectorSection index={2} title={isAr ? 'الانطباع والملاحظات' : 'Feedback & Notes'}>
                  <InspectorCard>
                    <InspectorKeyValue label="Impression" value={v.clientImpression || 'Interested'} mono={false} isLast={!v.clientFeedbackNotes} />
                    {v.clientFeedbackNotes && <InspectorKeyValue label="Notes" value={v.clientFeedbackNotes} mono={false} isLast />}
                  </InspectorCard>
                </InspectorSection>
              </>
            )}

            {tab === 'gps' && (
              <InspectorSection index={1} title={isAr ? 'التوثيق الجغرافي' : 'Géolocalisation & Signature'}>
                <InspectorCard>
                  <InspectorKeyValue label="GPS" value={formatVisitGpsLabel(v, language)} tone={v.gpsLatitude != null ? 'ok' : 'warn'} />
                  <InspectorKeyValue label="Horodatage" value={new Date(v.visitTimestamp).toLocaleString()} isLast />
                </InspectorCard>
                {v.signatureSvgData && (
                  <div data-sq="card" data-sq-border="none" className="mt-3 p-3 bg-[var(--panel)]">
                    <div className="t-small font-semibold text-[var(--muted)] mb-2">Signature Certifiée</div>
                    <img src={v.signatureSvgData} alt="Signature acquéreur" width={240} height={96} loading="lazy" decoding="async" className="h-24 mx-auto object-contain" />
                  </div>
                )}
              </InspectorSection>
            )}
          </div>
        )}
      />

      <BonDeVisiteModal
        isOpen={isBonDeVisiteModalOpen}
        onClose={() => setIsBonDeVisiteModalOpen(false)}
        properties={properties}
        onSave={(visit) => {
          addVisit(visit);
          setIsBonDeVisiteModalOpen(false);
        }}
      />

      <PrintSheetModal
        isOpen={Boolean(printPage)}
        onClose={() => setPrintPage(null)}
        language={language}
        format="a4"
        title={printPage?.title || 'Procès-Verbal'}
        subtitle={printPage?.subtitle}
        pages={printPage ? [printPage] : []}
      />

      <ShareArtifactModal
        isOpen={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        language={language}
        title={shareTarget?.title || 'Partager'}
        subtitle={shareTarget?.subtitle}
        shareText={shareTarget?.text || ''}
        verifyUrl={shareTarget?.verifyUrl}
        qrValue={shareTarget?.qrValue}
        onOpenPrintPdf={shareTarget?.onPrintPdf}
      />

      <KineticModalShell
        isOpen={isInspectionModalOpen}
        onClose={() => {
          setIsInspectionModalOpen(false);
          setEditingInspection(null);
        }}
        maxWidthClass="max-w-xl"
      >
        <div
          data-sq="modal"
          data-sq-border="none"
          className="bg-[var(--card)] text-[var(--ink)] p-6 space-y-4 w-full"
          dir={isAr ? 'rtl' : 'ltr'}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="t-h3 font-semibold text-[var(--ink)]">
              {editingInspection
                ? isAr
                  ? 'تعديل محضر المعاينة'
                  : isEn
                  ? 'Edit Inspection'
                  : "Modifier l'état des lieux"
                : isAr
                ? 'محضر معاينة جديد'
                : isEn
                ? 'New Inspection'
                : 'Nouveau constat / État des lieux'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setIsInspectionModalOpen(false);
                setEditingInspection(null);
              }}
              className="p-1.5 rounded-full text-[var(--muted)] hover:bg-[var(--hover)] cursor-pointer"
              aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
            >
              <X size={18} strokeWidth={2} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelSelect
              label={isAr ? 'ربط بعقد إيجار (اختياري)' : isEn ? 'Linked Lease (optional)' : 'Bail associé (optionnel)'}
              value={inspForm.leaseId}
              onChange={(val) => {
                const matched = leases.find((l) => l.id === val);
                setInspForm((prev) => ({
                  ...prev,
                  leaseId: val,
                  propertyTitle: matched?.propertyTitle || prev.propertyTitle,
                  tenantName: matched?.tenantName || prev.tenantName,
                }));
              }}
              options={[
                { value: '', label: isAr ? '— بدون عقد —' : isEn ? '— Standalone —' : '— Sans bail —' },
                ...leases.map((l) => ({
                  value: l.id,
                  label: `${l.propertyTitle} · ${l.tenantName}`,
                })),
              ]}
            />
            <LabelSelect
              label={isAr ? 'نوع المعاينة' : isEn ? 'Inspection Type' : 'Type de constat'}
              value={inspForm.inspectionType}
              onChange={(val) =>
                setInspForm((prev) => ({
                  ...prev,
                  inspectionType: val as 'CheckIn' | 'CheckOut' | 'Periodic',
                }))
              }
              options={[
                { value: 'CheckIn', label: isAr ? 'دخول (Entrée)' : isEn ? 'Move-In (Entry)' : 'Entrée' },
                { value: 'CheckOut', label: isAr ? 'خروج (Sortie)' : isEn ? 'Move-Out (Exit)' : 'Sortie' },
                { value: 'Periodic', label: isAr ? 'دورية (Périodique)' : isEn ? 'Periodic' : 'Périodique' },
              ]}
            />
            <LabelInput
              label={isAr ? 'العقار المعني *' : isEn ? 'Property Title *' : 'Bien concerné *'}
              value={inspForm.propertyTitle}
              onChange={(val) => setInspForm((prev) => ({ ...prev, propertyTitle: val }))}
              placeholder={isAr ? 'مثال: شقة F4 حيدرة' : isEn ? 'e.g. Apt F4 Hydra' : 'Ex: Appartement F4 Hydra'}
            />
            <LabelInput
              label={isAr ? 'المستأجر' : isEn ? 'Tenant Name' : 'Locataire'}
              value={inspForm.tenantName}
              onChange={(val) => setInspForm((prev) => ({ ...prev, tenantName: val }))}
            />
            <LabelInput
              label={isAr ? 'تاريخ المعاينة' : isEn ? 'Inspection Date' : 'Date du constat'}
              type="date"
              value={inspForm.inspectionDate}
              onChange={(val) => setInspForm((prev) => ({ ...prev, inspectionDate: val }))}
            />
            <LabelInput
              label={isAr ? 'المراقب / المكلف' : isEn ? 'Inspector' : 'Inspecteur'}
              value={inspForm.inspectorName}
              onChange={(val) => setInspForm((prev) => ({ ...prev, inspectorName: val }))}
            />
            <LabelSelect
              label={isAr ? 'الحالة العامة' : isEn ? 'Overall Condition' : 'État général'}
              value={inspForm.generalCondition}
              onChange={(val) =>
                setInspForm((prev) => ({
                  ...prev,
                  generalCondition: val as RealEstateInspection['generalCondition'],
                }))
              }
              options={[
                { value: 'Excellent', label: isAr ? 'ممتاز' : 'Excellent' },
                { value: 'Good', label: isAr ? 'جيد' : isEn ? 'Good' : 'Bon' },
                { value: 'Fair', label: isAr ? 'متوسط' : isEn ? 'Fair' : 'Moyen' },
                { value: 'Poor', label: isAr ? 'يحتاج ترميم' : isEn ? 'Poor' : 'Dégradé' },
              ]}
            />
            <LabelInput
              label={isAr ? 'عدد المفاتيح' : isEn ? 'Keys Count' : 'Nombre de clés'}
              type="number"
              value={inspForm.keysCount}
              onChange={(val) => setInspForm((prev) => ({ ...prev, keysCount: val }))}
            />
            <LabelInput
              label={isAr ? 'عداد الكهرباء (kWh)' : isEn ? 'Electricity (kWh)' : 'Électricité (kWh)'}
              type="number"
              value={inspForm.electricKwh}
              onChange={(val) => setInspForm((prev) => ({ ...prev, electricKwh: val }))}
            />
            <LabelInput
              label={isAr ? 'عداد الغاز (m³)' : isEn ? 'Gas (m³)' : 'Gaz (m³)'}
              type="number"
              value={inspForm.gasM3}
              onChange={(val) => setInspForm((prev) => ({ ...prev, gasM3: val }))}
            />
            <LabelInput
              label={isAr ? 'عداد الماء (m³)' : isEn ? 'Water (m³)' : 'Eau (m³)'}
              type="number"
              value={inspForm.waterM3}
              onChange={(val) => setInspForm((prev) => ({ ...prev, waterM3: val }))}
            />
          </div>

          <LabelTextarea
            label={isAr ? 'الملاحظات والتحفظات' : isEn ? 'Observations & Notes' : 'Observations et réserves'}
            value={inspForm.observations}
            onChange={(val) => setInspForm((prev) => ({ ...prev, observations: val }))}
            rows={3}
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              tone="soft"
              size={38}
              onClick={() => {
                setIsInspectionModalOpen(false);
                setEditingInspection(null);
              }}
            >
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </Button>
            <Button
              type="button"
              tone="accent"
              size={38}
              disabled={isSavingInspection}
              onClick={handleSaveInspection}
            >
              {editingInspection
                ? isAr
                  ? 'حفظ التعديلات'
                  : isEn
                  ? 'Save Changes'
                  : 'Enregistrer'
                : isAr
                ? 'إنشاء المحضر'
                : isEn
                ? 'Create Inspection'
                : 'Créer le constat'}
            </Button>
          </div>
        </div>
      </KineticModalShell>

      <KineticModalShell
        isOpen={Boolean(lockConfirmTarget)}
        onClose={() => setLockConfirmTarget(null)}
        maxWidthClass="max-w-md"
        role="alertdialog"
      >
        <div
          data-sq="modal"
          data-sq-border="none"
          className="bg-[var(--card)] text-[var(--ink)] p-6 space-y-4 w-full"
          dir={isAr ? 'rtl' : 'ltr'}
        >
          <div className="flex items-center gap-2 text-[var(--warn-fg)]">
            <Lock size={20} strokeWidth={2} aria-hidden="true" />
            <h3 className="t-h3 font-semibold text-[var(--ink)]">
              {isAr ? 'تأكيد الاعتماد والقفل النهائي' : isEn ? 'Confirm Permanent Lock' : 'Confirmer la validation définitive'}
            </h3>
          </div>
          <p className="t-small text-[var(--atr-ink-2)]">
            {isAr
              ? `بعد مصادقة محضر "${lockConfirmTarget?.propertyTitle || ''}" وقفله، يصبح غير قابل للتعديل أو الحذف نهائياً.`
              : isEn
              ? `Once "${lockConfirmTarget?.propertyTitle || ''}" is validated and locked, it becomes permanently immutable and cannot be edited or deleted.`
              : `Une fois le constat « ${lockConfirmTarget?.propertyTitle || ''} » validé et verrouillé, il devient définitif et ne pourra plus être modifié ni supprimé.`}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" tone="soft" size={36} onClick={() => setLockConfirmTarget(null)}>
              {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
            </Button>
            <Button
              type="button"
              tone="accent"
              size={36}
              leading={<Lock size={15} strokeWidth={2} aria-hidden="true" />}
              onClick={() => {
                if (!lockConfirmTarget) return;
                const res = validateInspection(lockConfirmTarget.id);
                if (res.ok && selectedInspection?.id === lockConfirmTarget.id) {
                  setSelectedInspection((prev) =>
                    prev ? { ...prev, isLocked: true, isSigned: true, validatedAt: new Date().toISOString() } : prev
                  );
                }
                setLockConfirmTarget(null);
              }}
            >
              {isAr ? 'اعتماد وقفل نهائي' : isEn ? 'Validate & Lock' : 'Valider et verrouiller'}
            </Button>
          </div>
        </div>
      </KineticModalShell>
    </div>
  );
};
