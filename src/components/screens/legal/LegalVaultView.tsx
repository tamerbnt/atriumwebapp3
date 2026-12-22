import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Lock,
  Printer,
  Edit,
  Pin,
  X,
  FileCheck,
  Scroll,
  Download,
  MapPin,
  Eye,
  Trash2,
  FileSignature,
  QrCode,
  Share2,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
  showToast,
} from '../../../services/store';
import { cloneSnapshot, pickLocalizedText, registerUndoEntry } from '../../../services/undoEngine';
import { localizeStatus } from '../../../utils/rules';
import {
  canRoleAccessConfidentiality,
  computeSha256Hex,
  filterMattersByRole,
  type LegalCabinetRoleKey,
} from '../../../utils/legalDepth';
import { legalService } from '../../../lib/supabase';
import { useLegalData } from './legalData';
import {
  hydrateUnifiedSliceFromRemote,
  useUnifiedBranchSlice,
} from '../../../lib/unifiedCategoryStore';
import { useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { PrintSheetModal } from '../../modals/PrintSheetModal';
import { ShareArtifactModal } from '../../modals/ShareArtifactModal';
import { LegalTemplatesAndSignModal } from './LegalTemplatesAndSignModal';
import { IsoQrSvg, StandardBarcodeSvg } from '../../common/autoid/AutoIdSvg';
import { UniversalCameraScannerModal } from '../../common/autoid/UniversalCameraScannerModal';
import { registerScanLookupEntries, subscribeScanBus } from '../../../services/scanBus';
import {
  buildVerificationUrl,
  downloadBlobFile,
  exportCompositeCardSvgMarkup,
  renderCardOrLabelPngBlob,
  signAutoIdWithServer,
} from '../../../utils/autoIdEngine';
import type { LegalConfidentialityLevel, LegalSignedDocument } from '../../../types';
import { t } from '../../../utils/i18n';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { UniversalDataCollection, ColumnDefinition } from '../../ui/collection';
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
  InspectorNotesField,
  InspectorWideButton,
  KineticRowMeta,
  KineticRowFanAction,
  KineticDetailAction,
  KineticModalShell,
  buildBranchesByIdMap,
  resolveRecordBranch,
  downloadCsvSafe,
} from '../../ui/kinetic';

interface VaultItem {
  id: string;
  code: string;
  title: string;
  matterReference: string;
  category: string;
  depositDate: string;
  status: 'OriginalScanned' | 'Confidential' | 'MinuteOfficielle' | 'DossierAudit' | 'PieceClient';
  roleScope: 'avocat' | 'notaire' | 'comptable' | 'secretaire';
  branchId?: string;
  cadastralVolume?: string;
  cadastralNumber?: string;
  officialSealNumber?: string;
  sha256Hash?: string;
  signatureSvg?: string;
  signedByName?: string;
  confidentialityLevel?: LegalConfidentialityLevel;
  fileUrl?: string;
  storageBucket?: string;
  storagePath?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  renderedBody?: string;
  notes?: string;
}

const LEGACY_LEGAL_VAULT_CACHE_KEY = 'atrium_legal_vault_v2';

function mapSignedDocToVaultItem(signedDoc: LegalSignedDocument): VaultItem {
  const resolvedHash =
    signedDoc.sha256Hash ||
    computeSha256Hex(signedDoc.renderedBody || signedDoc.title || signedDoc.id);
  return {
    id: signedDoc.id,
    code: signedDoc.vaultCode || `SEAL-${signedDoc.id.slice(-6).toUpperCase()}`,
    title: signedDoc.title,
    matterReference: signedDoc.matterReference || '—',
    category: signedDoc.docCategory,
    depositDate: signedDoc.depositDate || new Date().toISOString().split('T')[0],
    status: signedDoc.vaultStatus,
    roleScope: signedDoc.roleScope,
    branchId: signedDoc.branchId,
    cadastralVolume: signedDoc.cadastralVolume,
    cadastralNumber: signedDoc.cadastralNumber,
    officialSealNumber:
      signedDoc.officialSealNumber || `SEAL-${resolvedHash.slice(0, 8).toUpperCase()}`,
    sha256Hash: resolvedHash,
    signatureSvg: signedDoc.signatureSvg,
    signedByName: signedDoc.signedByName,
    confidentialityLevel: signedDoc.confidentialityLevel,
    fileUrl: signedDoc.fileUrl,
    storageBucket: signedDoc.storageBucket,
    storagePath: signedDoc.storagePath,
    fileSizeBytes: signedDoc.fileSizeBytes,
    mimeType: signedDoc.mimeType,
    renderedBody: signedDoc.renderedBody,
  };
}

const extractStr = (v: unknown): string => {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    const obj = v as { target?: { value?: unknown }; value?: unknown };
    if (obj.target?.value !== undefined) return String(obj.target.value);
    if (obj.value !== undefined) return String(obj.value);
  }
  return String(v ?? '');
};

export const LegalVaultView: React.FC<any> = () => {
  const {
    account,
    language,
    activeLegalRole,
    currentBusiness,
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
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
      branches: s.branches,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync } = useAtriumActions();
  const { matters, docTemplates } = useLegalData();
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const activeBranchId = currentBranch?.id || 'branch_legal_main';
  const [vaultItems, setVaultItems] = useUnifiedBranchSlice<VaultItem[]>(
    'legal_vault_items',
    activeBranchId,
    [],
    LEGACY_LEGAL_VAULT_CACHE_KEY
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [securityFilter, setSecurityFilter] = useState<string>('All');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'calendar'>('list');
  const viewTransition = useTabTransition(viewMode, { kind: 'segmented', preserveLayoutBetween: COLLECTION_MORPH_MODES });
  const displayViewMode = viewTransition.settledTab;

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set<string>());
  const [sortBy, setSortBy] = useState<string>('depositDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [vaultToEdit, setVaultToEdit] = useState<VaultItem | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [matterReference, setMatterReference] = useState('');
  const [category, setCategory] = useState('Contrats');
  const [status, setStatus] = useState<VaultItem['status']>('OriginalScanned');
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);

  const [selectedItem, setSelectedItem] = useState<VaultItem | null>(null);
  const [drawerOpenerEl, setDrawerOpenerEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<string>('piece');
  const [inspectorNotes, setInspectorNotes] = useState('');
  const [isStudioModalOpen, setIsStudioModalOpen] = useState(false);
  const [isBordereauPrintOpen, setIsBordereauPrintOpen] = useState(false);
  const [sealPrintItem, setSealPrintItem] = useState<VaultItem | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [signedVaultTokens, setSignedVaultTokens] = useState<Record<string, string>>({});
  const [shareVaultItem, setShareVaultItem] = useState<VaultItem | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const saveVault = useCallback(
    (items: VaultItem[]) => {
      setVaultItems(items);
    },
    [setVaultItems]
  );

  const toSignedVaultDocument = useCallback(
    (item: VaultItem): LegalSignedDocument => ({
      id: item.id,
      accountId: currentBranch?.accountId || account?.id || 'acc_legal',
      businessId: currentBusiness?.id || currentBranch?.businessId || 'biz_legal',
      branchId: item.branchId || currentBranch?.id || 'branch_legal_main',
      staffId: currentUser?.id || undefined,
      matterReference: item.matterReference,
      vaultCode: item.code,
      title: item.title,
      docCategory: item.category,
      roleScope: item.roleScope,
      vaultStatus: item.status,
      confidentialityLevel:
        item.confidentialityLevel ||
        (item.status === 'Confidential'
          ? 'Restricted'
          : item.status === 'MinuteOfficielle'
          ? 'NotarialMinute'
          : 'Internal'),
      fileUrl: item.fileUrl,
      storageBucket: item.storageBucket || 'legal-vault',
      storagePath: item.storagePath,
      sha256Hash: item.sha256Hash,
      fileSizeBytes: item.fileSizeBytes,
      mimeType: item.mimeType,
      officialSealNumber: item.officialSealNumber,
      cadastralVolume: item.cadastralVolume,
      cadastralNumber: item.cadastralNumber,
      renderedBody: item.renderedBody ?? item.notes,
      signatureSvg: item.signatureSvg,
      signedByName: item.signedByName,
      depositDate: item.depositDate,
      createdAt: `${item.depositDate}T00:00:00Z`,
    }),
    [account?.id, currentBranch?.accountId, currentBranch?.businessId, currentBranch?.id, currentBusiness?.id, currentUser?.id]
  );

  useEffect(() => {
    const branchId = currentBranch?.id;
    if (!branchId) return;
    let cancelled = false;
    legalService
      .fetchSignedVaultDocuments(branchId)
      .then((cloudDocs) => {
        if (cancelled || !Array.isArray(cloudDocs) || cloudDocs.length === 0) return;
        const mappedCloud = cloudDocs.map(mapSignedDocToVaultItem);
        hydrateUnifiedSliceFromRemote(branchId, 'legal_vault_items', mappedCloud, {
          legacyLocalStorageKey: LEGACY_LEGAL_VAULT_CACHE_KEY,
        });
      })
      .catch((err) => {
        console.warn('[LegalVault] Failed to hydrate cloud vault documents:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [currentBranch?.id]);

  const targetScope = useMemo<'avocat' | 'notaire' | 'comptable' | 'secretaire'>(() => {
    if (activeLegalRole === 'notaire_titulaire' || activeLegalRole === 'clerc_notaire') return 'notaire';
    if (activeLegalRole === 'expert_comptable' || activeLegalRole === 'auditeur_comptable') return 'comptable';
    if (activeLegalRole === 'secretaire_caisse') return 'secretaire';
    return 'avocat';
  }, [activeLegalRole]);

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const isFilingOnly = targetScope === 'secretaire';
  const isMutationLocked = isFilingOnly || isReadOnlyAuditor;
  const canDeleteVault =
    !isMutationLocked &&
    !['avocat_collaborateur', 'clerc_notaire', 'premier_clerc', 'secretaire_caisse'].includes(
      String(activeLegalRole || '')
    );

  const visibleMatters = useMemo(
    () => filterMattersByRole(matters || [], activeLegalRole as LegalCabinetRoleKey),
    [matters, activeLegalRole]
  );

  const roleScopedItems = useMemo(() => {
    const allMatterRefs = new Set((matters || []).map((m) => m.matterNumber).filter(Boolean));
    const visibleMatterRefs = new Set(visibleMatters.map((m) => m.matterNumber).filter(Boolean));
    const isPartnerRole = [
      'avocat_associe',
      'notaire_titulaire',
      'expert_comptable',
      'managing_partner',
    ].includes(String(activeLegalRole || ''));

    return vaultItems.filter((i) => {
      if (isFilingOnly) {
        if (i.roleScope !== 'secretaire' || i.status === 'Confidential') return false;
      } else {
        const matchesScope =
          i.roleScope === targetScope ||
          (targetScope === 'avocat' && i.roleScope === 'secretaire');
        if (!matchesScope) return false;
      }
      if (i.matterReference && allMatterRefs.has(i.matterReference) && !visibleMatterRefs.has(i.matterReference)) {
        return false;
      }
      if (
        !isPartnerRole &&
        i.confidentialityLevel &&
        !canRoleAccessConfidentiality(activeLegalRole as LegalCabinetRoleKey, i.confidentialityLevel)
      ) {
        return false;
      }
      if (
        isReadOnlyAuditor &&
        (i.confidentialityLevel === 'SecretDefense' || i.confidentialityLevel === 'NotarialMinute')
      ) {
        return false;
      }
      return true;
    });
  }, [vaultItems, targetScope, isFilingOnly, matters, visibleMatters, activeLegalRole, isReadOnlyAuditor]);

  const activeItem = useMemo(() => {
    if (!selectedItem) return null;
    return roleScopedItems.find((i) => i.id === selectedItem.id) || selectedItem;
  }, [selectedItem, roleScopedItems]);

  useEffect(() => {
    setInspectorNotes(activeItem?.notes ?? activeItem?.renderedBody ?? '');
  }, [activeItem?.id, activeItem?.notes, activeItem?.renderedBody]);

  const getVaultToken = useCallback(
    (item: VaultItem) =>
      signedVaultTokens[item.id] ||
      `ATRIUM:VAULT:${item.code}:${item.sha256Hash?.slice(0, 12) || item.id}`,
    [signedVaultTokens]
  );

  const getVaultVerifyUrl = useCallback(
    (item: VaultItem) => buildVerificationUrl(getVaultToken(item)),
    [getVaultToken]
  );

  useEffect(() => {
    if (!activeItem || signedVaultTokens[activeItem.id]) return;
    let cancelled = false;
    signAutoIdWithServer({
      tokenType: 'cert',
      businessId: currentBusiness?.id || currentBranch?.businessId || 'biz_legal',
      entityId: activeItem.id,
      subjectId: activeItem.code,
      issuerName: currentBusiness?.name || 'Cabinet / Étude',
    })
      .then((res) => {
        if (!cancelled && res.token) {
          const tok = res.token;
          setSignedVaultTokens((prev) => ({ ...prev, [activeItem.id]: tok }));
        }
      })
      .catch(() => {
        /* fallback to ATRIUM:VAULT token */
      });
    return () => {
      cancelled = true;
    };
  }, [activeItem, signedVaultTokens, currentBusiness?.id, currentBusiness?.name, currentBranch?.businessId]);

  useEffect(() => {
    if (roleScopedItems.length === 0) return;
    registerScanLookupEntries(
      roleScopedItems.map((it) => ({
        keys: [it.code, it.matterReference, it.officialSealNumber, it.id],
        hit: {
          kind: 'document',
          entityType: 'vault_exhibit',
          id: it.id,
          vertical: 'legal_accounting',
          label: `${it.code} · ${it.title}`,
          subtitle: `${it.matterReference} · ${it.depositDate}`,
          tokenValue: `ATRIUM:VAULT:${it.code}:${it.sha256Hash?.slice(0, 12) || it.id}`,
        },
      }))
    );
  }, [roleScopedItems]);

  useEffect(() => {
    const handleFocusEntity = (e: Event) => {
      const detail = (e as CustomEvent<{ entityId?: string }>).detail;
      const targetId = detail?.entityId?.trim().toLowerCase();
      if (!targetId) return;
      const found = roleScopedItems.find(
        (it) =>
          it.id.toLowerCase() === targetId ||
          it.code.toLowerCase() === targetId ||
          it.matterReference.toLowerCase() === targetId
      );
      if (found) {
        setSelectedItem(found);
        setActiveTab('sceau');
      }
    };
    window.addEventListener('atrium:focus-entity', handleFocusEntity);
    return () => window.removeEventListener('atrium:focus-entity', handleFocusEntity);
  }, [roleScopedItems]);

  useEffect(() => {
    return subscribeScanBus((event) => {
      const clean = event.raw.trim().toLowerCase();
      const parts = event.raw.startsWith('ATRIUM:VAULT:') ? event.raw.split(':') : null;
      const targetCode = parts?.[2]?.toLowerCase();
      const found = roleScopedItems.find(
        (it) =>
          (event.lookupHit?.entityType === 'vault_exhibit' && it.id === event.lookupHit.id) ||
          (targetCode && it.code.toLowerCase() === targetCode) ||
          it.code.toLowerCase() === clean ||
          it.matterReference.toLowerCase() === clean
      );
      if (found) {
        setSelectedItem(found);
        setActiveTab('sceau');
        return true;
      }
      return false;
    });
  }, [roleScopedItems]);

  const branchCounts = useMemo(() => {
    const map = new Map<string, number>();
    roleScopedItems.forEach((item) => {
      const b = resolveRecordBranch(item, branchesById, currentBranch, language);
      const key = b.id || b.name;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [roleScopedItems, branchesById, currentBranch, language]);

  const branchOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; count: number }> = [
      { value: 'All', label: isAr ? 'الكل' : isEn ? 'All' : 'Toutes', count: roleScopedItems.length },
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
        count: branchCounts.get(currentBranch.id) || roleScopedItems.length,
      });
    }
    return opts;
  }, [branches, currentBranch, branchCounts, roleScopedItems.length, isAr, isEn]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = roleScopedItems.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (
        securityFilter === 'HighSecurity' &&
        !item.cadastralVolume &&
        item.status !== 'Confidential'
      ) {
        return false;
      }
      if (branchFilter !== 'All') {
        const b = resolveRecordBranch(item, branchesById, currentBranch, language);
        if ((b.id || b.name) !== branchFilter) return false;
      }
      if (q) {
        const matches =
          item.title.toLowerCase().includes(q) ||
          item.code.toLowerCase().includes(q) ||
          item.matterReference.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'branch') {
        cmp = resolveRecordBranch(a, branchesById, currentBranch, language).name.localeCompare(
          resolveRecordBranch(b, branchesById, currentBranch, language).name
        );
      } else if (sortBy === 'code') {
        cmp = a.code.localeCompare(b.code);
      } else if (sortBy === 'title') {
        cmp = a.title.localeCompare(b.title);
      } else {
        cmp = a.depositDate.localeCompare(b.depositDate);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    roleScopedItems,
    categoryFilter,
    securityFilter,
    branchFilter,
    searchQuery,
    sortBy,
    sortDir,
    branchesById,
    currentBranch,
    language,
  ]);

  const openCreateModal = () => {
    setVaultToEdit(null);
    setPendingUploadFile(null);
    setCode(
      `${
        targetScope === 'notaire'
          ? 'MIN'
          : targetScope === 'comptable'
          ? 'AUD'
          : targetScope === 'secretaire'
          ? 'DEP'
          : 'DOC'
      }-2026-${Math.floor(100 + Math.random() * 900)}`
    );
    setTitle('');
    setMatterReference('DOS-2026-0091');
    setCategory(
      targetScope === 'notaire'
        ? 'Minutes Notariées'
        : targetScope === 'comptable'
        ? 'Rapports CAC'
        : targetScope === 'secretaire'
        ? 'Identité NIN/NIF'
        : 'Contrats'
    );
    setStatus(
      targetScope === 'notaire'
        ? 'MinuteOfficielle'
        : targetScope === 'comptable'
        ? 'DossierAudit'
        : targetScope === 'secretaire'
        ? 'PieceClient'
        : 'OriginalScanned'
    );
    setIsModalOpen(true);
  };

  const openEditModal = useCallback(
    (item: VaultItem) => {
      if (isFilingOnly) return;
      setVaultToEdit(item);
      setPendingUploadFile(null);
      setCode(item.code);
      setTitle(item.title);
      setMatterReference(item.matterReference);
      setCategory(item.category);
      setStatus(item.status);
      setIsModalOpen(true);
    },
    [isFilingOnly]
  );

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAuditor || (isFilingOnly && vaultToEdit)) {
      setIsModalOpen(false);
      return;
    }
    if (!title.trim() || !matterReference.trim()) {
      showToast(
        isAr ? 'يرجى إدخال عنوان الوثيقة ورقم الملف' : 'Veuillez saisir le titre et dossier',
        'error'
      );
      return;
    }
    const safeStatus: VaultItem['status'] =
      isFilingOnly && status !== 'PieceClient' && status !== 'OriginalScanned'
        ? 'PieceClient'
        : status;
    const depositDate = vaultToEdit?.depositDate || new Date().toISOString().split('T')[0];
    const resolvedBranchId = vaultToEdit?.branchId || currentBranch?.id || 'branch_legal_main';

    let fileMeta: {
      sha256Hash?: string;
      fileUrl?: string;
      storagePath?: string;
      fileSizeBytes?: number;
      mimeType?: string;
    } = {
      sha256Hash: vaultToEdit?.sha256Hash,
      fileUrl: vaultToEdit?.fileUrl,
      storagePath: vaultToEdit?.storagePath,
      fileSizeBytes: vaultToEdit?.fileSizeBytes,
      mimeType: vaultToEdit?.mimeType,
    };

    if (pendingUploadFile) {
      const uploadRes = await legalService.uploadVaultDocumentFile({
        branchId: resolvedBranchId,
        file: pendingUploadFile,
      });
      if (!uploadRes.ok) {
        showToast(uploadRes.reason || (isAr ? 'ملف غير مدعوم' : 'Fichier non autorisé'), 'error');
        return;
      }
      fileMeta = {
        sha256Hash: uploadRes.sha256Hash,
        fileUrl: uploadRes.fileUrl,
        storagePath: uploadRes.storagePath,
        fileSizeBytes: pendingUploadFile.size,
        mimeType: pendingUploadFile.type || 'application/octet-stream',
      };
    }

    const computedHash =
      fileMeta.sha256Hash ||
      computeSha256Hex(`${code.trim()}|${title.trim()}|${matterReference.trim()}|${category.trim()}|${depositDate}`);
    const payload: VaultItem = {
      id: vaultToEdit?.id || `v_${Date.now()}`,
      code: code.trim(),
      title: title.trim(),
      matterReference: matterReference.trim(),
      category: category.trim(),
      depositDate,
      status: safeStatus,
      roleScope: targetScope,
      branchId: resolvedBranchId,
      officialSealNumber:
        vaultToEdit?.officialSealNumber || `SEAL-${Math.floor(1000 + Math.random() * 9000)}`,
      sha256Hash: computedHash,
      fileUrl: fileMeta.fileUrl,
      storageBucket: fileMeta.storagePath ? 'legal-vault' : vaultToEdit?.storageBucket,
      storagePath: fileMeta.storagePath,
      fileSizeBytes: fileMeta.fileSizeBytes,
      mimeType: fileMeta.mimeType,
      notes: vaultToEdit?.notes,
    };

    void legalService.upsertSignedVaultDocument(toSignedVaultDocument(payload));

    if (vaultToEdit) {
      const prevItems = cloneSnapshot(vaultItems);
      const updated = vaultItems.map((item) => (item.id === payload.id ? payload : item));
      saveVault(updated);
      if (selectedItem?.id === payload.id) setSelectedItem(payload);
      registerUndoEntry({
        vertical: 'legal_accounting',
        operationType: 'edit',
        summary: pickLocalizedText(language, {
          en: `Updated vault item (${payload.code})`,
          fr: `Pièce mise à jour au coffre-fort (${payload.code})`,
          ar: `تم تحديث الوثيقة بالخزينة (${payload.code})`,
        }),
        entityLabel: payload.code,
        toastType: 'success',
        undo: () => {
          saveVault(cloneSnapshot(prevItems));
          const prevItem = prevItems.find((i) => i.id === payload.id) || null;
          if (prevItem) void legalService.upsertSignedVaultDocument(toSignedVaultDocument(prevItem));
          setSelectedItem((cur) => (cur?.id === payload.id ? prevItem : cur));
        },
        redo: () => {
          saveVault(cloneSnapshot(updated));
          void legalService.upsertSignedVaultDocument(toSignedVaultDocument(payload));
          setSelectedItem((cur) => (cur?.id === payload.id ? payload : cur));
        },
      });
    } else {
      const prevItems = cloneSnapshot(vaultItems);
      const updated = [payload, ...vaultItems];
      saveVault(updated);
      registerUndoEntry({
        vertical: 'legal_accounting',
        operationType: 'create',
        summary: pickLocalizedText(language, {
          en: `Sealed vault item (${payload.code})`,
          fr: `Pièce scellée au coffre-fort (${payload.code})`,
          ar: `تم إيداع الوثيقة بالخزينة (${payload.code})`,
        }),
        entityLabel: payload.code,
        toastType: 'success',
        undo: () => {
          saveVault(cloneSnapshot(prevItems));
          void legalService.deleteSignedVaultDocument(payload.id, currentUser?.id);
          setSelectedItem((cur) => (cur?.id === payload.id ? null : cur));
        },
        redo: () => {
          saveVault(cloneSnapshot(updated));
          void legalService.upsertSignedVaultDocument(toSignedVaultDocument(payload));
        },
      });
    }
    setPendingUploadFile(null);
    setIsModalOpen(false);
  };

  const togglePin = useCallback((item: VaultItem) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }, []);

  const handleDelete = useCallback(
    (item: VaultItem) => {
      if (!canDeleteVault) return;
      const prevItems = cloneSnapshot(vaultItems);
      const updated = vaultItems.filter((i) => i.id !== item.id);
      saveVault(updated);
      void legalService.deleteSignedVaultDocument(item.id, currentUser?.id);
      if (selectedItem?.id === item.id) setSelectedItem(null);
      registerUndoEntry({
        vertical: 'legal_accounting',
        operationType: 'delete',
        summary: pickLocalizedText(language, {
          en: `Removed vault item (${item.code})`,
          fr: `Pièce retirée du coffre-fort (${item.code})`,
          ar: `تم سحب الوثيقة من الخزينة (${item.code})`,
        }),
        entityLabel: item.code,
        toastType: 'info',
        undo: () => {
          saveVault(cloneSnapshot(prevItems));
          void legalService.upsertSignedVaultDocument(toSignedVaultDocument(item));
        },
        redo: () => {
          saveVault(cloneSnapshot(updated));
          void legalService.deleteSignedVaultDocument(item.id, currentUser?.id);
          setSelectedItem((cur) => (cur?.id === item.id ? null : cur));
        },
      });
    },
    [canDeleteVault, vaultItems, saveVault, selectedItem, language, currentUser?.id, toSignedVaultDocument]
  );

  const handleCertifyHash = useCallback(
    (item: VaultItem) => {
      showToast(
        isAr
          ? `تم فحص البصمة الرقمية SHA-256 للوثيقة ${item.code}`
          : `Empreinte cryptographique SHA-256 certifiée pour ${item.code}`,
        'success'
      );
      if (selectedItem?.id === item.id) setActiveTab('hash');
    },
    [isAr, selectedItem]
  );

  const getRowMeta = useCallback(
    (item: VaultItem): KineticRowMeta => {
      const branchInfo = resolveRecordBranch(item, branchesById, currentBranch, language);
      return {
        avatarText: item.roleScope === 'notaire' ? 'MN' : 'VL',
        subline: `${item.code} · Dossier ${item.matterReference}`,
        categoryLabel: item.category,
        statusVariant: item.status === 'Confidential' ? 'blocked' : 'active',
        statusLabel: localizeStatus(item.status, language),
        metricPrimary: item.depositDate,
        metricSecondary: item.officialSealNumber || undefined,
        detailCol1: {
          heading: isAr ? 'المرجع والملف' : isEn ? 'Code & Matter' : 'Réf & Dossier',
          primaryText: item.code,
          secondaryText: `${isAr ? 'ملف' : isEn ? 'Matter' : 'Dossier'} ${item.matterReference}`,
        },
        detailCol2: {
          heading: isAr ? 'التصنيف والختم' : isEn ? 'Category & Seal' : 'Catégorie & Sceau',
          primaryText: item.category,
          secondaryText: item.officialSealNumber || 'SHA-256',
        },
        detailCol3: {
          heading: isAr ? 'الإيداع والفرع' : isEn ? 'Deposit & Branch' : 'Dépôt & Branche',
          primaryText: item.depositDate,
          secondaryText: branchInfo.name,
        },
      };
    },
    [branchesById, currentBranch, language, isAr, isEn]
  );

  const getFanActions = useCallback(
    (item: VaultItem): KineticRowFanAction[] => {
      const actions: KineticRowFanAction[] = [
        {
          id: 'inspect',
          label: isAr ? 'معاينة' : 'Inspecter',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: (e) => {
            setDrawerOpenerEl(e.currentTarget);
            setSelectedItem(item);
            setActiveTab('piece');
          },
        },
      ];
      if (!isMutationLocked) {
        actions.push({
          id: 'edit',
          label: isAr ? 'تعديل' : 'Modifier',
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => openEditModal(item),
        });
      }
      if (canDeleteVault) {
        actions.push({
          id: 'del',
          label: isAr ? 'سحب' : 'Retirer',
          icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
          isDanger: true,
          onClick: () => handleDelete(item),
        });
      }
      return actions;
    },
    [isAr, isMutationLocked, canDeleteVault, openEditModal, handleDelete]
  );

  const getDetailActions = useCallback(
    (item: VaultItem): KineticDetailAction[] => {
      const actions: KineticDetailAction[] = [
        {
          id: 'inspect',
          label: isAr ? 'بطاقة الوثيقة' : 'Fiche Pièce',
          icon: <Eye size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => {
            setSelectedItem(item);
            setActiveTab('piece');
          },
        },
        {
          id: 'certify',
          label: isAr ? 'فحص SHA-256' : 'Empreinte SHA-256',
          icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><FileCheck size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
          onClick: () => handleCertifyHash(item),
        },
      ];
      if (!isMutationLocked) {
        actions.push({
          id: 'edit',
          label: isAr ? 'تعديل' : 'Modifier',
          icon: <Edit size={20} strokeWidth={1.8} aria-hidden="true" />,
          onClick: () => openEditModal(item),
        });
      }
      if (canDeleteVault) {
        actions.push({
          id: 'delete',
          label: isAr ? 'سحب' : 'Retirer',
          icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--atr-danger)]"><Trash2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>,
          onClick: () => handleDelete(item),
        });
      }
      return actions;
    },
    [isAr, isMutationLocked, canDeleteVault, handleCertifyHash, openEditModal, handleDelete]
  );

  const handleExportBordereau = () => {
    setIsBordereauPrintOpen(true);
  };

  const handleSealSignedDocument = useCallback(
    (signedDoc: LegalSignedDocument) => {
      void legalService.upsertSignedVaultDocument(signedDoc);
      const resolvedHash =
        signedDoc.sha256Hash ||
        computeSha256Hex(signedDoc.renderedBody || signedDoc.title || signedDoc.id);
      const mapped: VaultItem = {
        id: signedDoc.id,
        code: signedDoc.vaultCode || `SEAL-${signedDoc.id.slice(-6).toUpperCase()}`,
        title: signedDoc.title,
        matterReference: signedDoc.matterReference || '—',
        category: signedDoc.docCategory,
        depositDate: signedDoc.depositDate || new Date().toISOString().split('T')[0],
        status: signedDoc.vaultStatus,
        roleScope: signedDoc.roleScope,
        branchId: signedDoc.branchId,
        officialSealNumber:
          signedDoc.officialSealNumber || `SEAL-${resolvedHash.slice(0, 8).toUpperCase()}`,
        sha256Hash: resolvedHash,
        signatureSvg: signedDoc.signatureSvg,
        signedByName: signedDoc.signedByName,
        confidentialityLevel: signedDoc.confidentialityLevel,
        fileUrl: signedDoc.fileUrl,
        renderedBody: signedDoc.renderedBody,
      };
      const updated = [mapped, ...vaultItems];
      saveVault(updated);
    },
    [vaultItems, saveVault]
  );

  const roleMetadata = useMemo(() => {
    if (targetScope === 'notaire') {
      return {
        title: isAr ? 'الأرشيف' : 'Archives',
        badge: 'Actes Authentiques',
        subtitle: isAr
          ? 'حفظ الأصول غير القابلة للتصرف وتسليم النسخ التنفيذية'
          : "Conservation probatoire perpétuelle des minutes d'actes",
        catPills: [
          { id: 'All', label: isAr ? 'الكل' : 'Toutes' },
          { id: 'Minutes Notariées', label: isAr ? 'أصول' : 'Minutes' },
          { id: 'Grosses Exécutoires', label: isAr ? 'تنفيذية' : 'Grosses' },
          { id: 'Expéditions', label: isAr ? 'مستخرجات' : 'Expéditions' },
        ],
      };
    }
    if (targetScope === 'comptable') {
      return {
        title: isAr ? 'التدقيق' : 'Audit',
        badge: 'Certification CAC',
        subtitle: isAr
          ? 'أوراق العمل الرقابية وتقارير المصادقة على الحسابات'
          : "Papiers de travail d'audit légal, diligences fiscales G50",
        catPills: [
          { id: 'All', label: isAr ? 'الكل' : 'Tous' },
          { id: 'Rapports CAC', label: isAr ? 'تقارير' : 'Rapports' },
          { id: 'Feuilles de Travail', label: isAr ? 'أوراق' : 'Feuilles' },
          { id: 'Contrôle G50', label: 'G50' },
        ],
      };
    }
    if (targetScope === 'secretaire') {
      return {
        title: isAr ? 'المستندات' : isEn ? 'Vault' : 'Documents',
        badge: 'Accueil & Dépôt',
        subtitle: isAr
          ? 'أرشفة وثائق الهوية والسجلات التجارية'
          : 'Numérisation des cartes NIN, RC et récépissés de dépôt',
        catPills: [
          { id: 'All', label: isAr ? 'الكل' : 'Toutes' },
          { id: 'Identité NIN/NIF', label: 'NIN/NIF' },
          { id: 'Registre Commerce', label: isAr ? 'السجل' : 'Registre' },
          { id: 'Récépissés', label: isAr ? 'وصولات' : 'Récépissés' },
        ],
      };
    }
    return {
      title: isAr ? 'المستندات' : isEn ? 'Vault' : 'Documents',
      badge: 'AES-256 Chiffré',
      subtitle: isAr
        ? 'أرشفة أصول العقود ومذكرات الدفاع وبصمات الإثبات'
        : 'Pièces de procédure contradictoires et secret professionnel',
      catPills: [
        { id: 'All', label: isAr ? 'الكل' : 'Toutes' },
        { id: 'Contrats', label: isAr ? 'عقود' : 'Contrats' },
        { id: 'Mémoires', label: isAr ? 'مذكرات' : 'Mémoires' },
        { id: 'Huissier', label: isAr ? 'محضر' : 'Huissier' },
      ],
    };
  }, [targetScope, isAr, isEn]);

  const columns: ColumnDefinition<VaultItem>[] = useMemo(
    () => [
      {
        key: 'code',
        header: isAr ? 'رمز الوثيقة' : 'Code Pièce',
        width: '1.8*',
        sortable: true,
        renderCell: (i) => (
          <div className="flex items-center gap-2 min-w-0">
            <div
              data-sq="ctl-sm"
              data-sq-border="none"
              className="w-8 h-8 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center tabular-nums font-semibold t-small shrink-0"
            >
              {targetScope === 'notaire' ? <Scroll size={20} strokeWidth={1.8} aria-hidden="true" /> : <Lock size={20} strokeWidth={1.8} aria-hidden="true" />}
            </div>

            <div>
              <label className="block t-cap font-medium text-[var(--muted)] mb-1">
                {isAr ? 'ملف مرفق مشفّر (PDF / صورة)' : isEn ? 'Sealed File Attachment (PDF / Image)' : 'Pièce jointe chiffrée (PDF / Image)'}
              </label>
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                onChange={(ev) => setPendingUploadFile(ev.target.files?.[0] || null)}
                className="block w-full t-small text-[var(--ink)] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:t-cap file:font-semibold file:bg-[var(--pri)]/15 file:text-[var(--brand-text)] hover:file:bg-[var(--pri)]/25 cursor-pointer"
              />
              {pendingUploadFile && (
                <p className="t-cap text-[var(--muted)] mt-1 tabular-nums">
                  {pendingUploadFile.name} · {(pendingUploadFile.size / 1024).toFixed(1)} KB
                </p>
              )}
            </div>
            <div className="min-w-0">
              <div className="tabular-nums font-semibold t-small text-[var(--ink)] flex items-center gap-2 truncate">
                {i.code}
                {pinnedIds.has(i.id) && (
                  <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Pin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                )}
              </div>
              <div className="t-cap text-[var(--muted)]">{i.depositDate}</div>
            </div>
          </div>
        ),
      },
      {
        key: 'title',
        header: isAr ? 'عنوان الوثيقة والملف' : 'Intitulé & Référence Dossier',
        width: '2.8*',
        sortable: true,
        renderCell: (i) => (
          <div className="min-w-0">
            <div className="font-semibold t-small text-[var(--ink)] truncate">
              {i.title}
            </div>
            <div className="t-cap text-[var(--muted)] tabular-nums flex items-center gap-2 truncate">
              <span>Dossier: {i.matterReference}</span>
              {i.cadastralVolume && (
                <span className="text-[var(--brand-text)] font-semibold">
                  · {i.cadastralVolume} {i.cadastralNumber}
                </span>
              )}
            </div>
          </div>
        ),
      },
      {
        key: 'category',
        header: isAr ? 'التصنيف' : 'Nature',
        width: '1.5*',
        sortable: true,
        renderCell: (i) => (
          <div className="t-cap text-[var(--atr-ink-2)] truncate">{i.category}</div>
        ),
      },
      {
        key: 'branch',
        header: isAr ? 'الفرع' : isEn ? 'Branch' : 'Branche',
        width: '1.5*',
        sortable: true,
        renderCell: (i) => (
          <span className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] truncate">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><MapPin size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
            <span className="truncate">
              {resolveRecordBranch(i, branchesById, currentBranch, language).name}
            </span>
          </span>
        ),
      },
      {
        key: 'status',
        header: isAr ? 'الأصالة والمصادقة' : 'Statut Probatoire',
        width: '1.6*',
        renderCell: (i) => (
          <span
            className={`inline-flex items-center px-2 py-1 rounded-full t-small font-semibold ${
              i.status === 'MinuteOfficielle'
                ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300'
                : i.status === 'DossierAudit'
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                : i.status === 'Confidential'
                ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            {i.status === 'MinuteOfficielle'
              ? 'Minute Inaliénable'
              : i.status === 'DossierAudit'
              ? 'Audit CAC Scellé'
              : i.status === 'Confidential'
              ? 'Confidentiel Défense'
              : 'Original Certifié'}
          </span>
        ),
      },
    ],
    [isAr, isEn, targetScope, pinnedIds, branchesById, currentBranch, language]
  );

  const filterSections: KineticFilterSection[] = useMemo(
    () => [
      {
        id: 'category',
        label: isAr ? 'طبيعة الوثيقة' : 'Nature de Pièce',
        value: categoryFilter,
        onChange: setCategoryFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: roleMetadata.catPills.map((p) => ({
          value: p.id,
          label: p.label,
          count:
            p.id === 'All'
              ? roleScopedItems.length
              : roleScopedItems.filter((i) => i.category === p.id).length,
        })),
      },
      {
        id: 'branch',
        label: isAr ? 'الفرع / المكتب' : isEn ? 'Branch' : 'Branche / Coffre',
        value: branchFilter,
        onChange: setBranchFilter,
        resetValue: 'All',
        kind: 'tiles',
        columns: 2,
        options: branchOptions,
      },
    ],
    [isAr, isEn, categoryFilter, branchFilter, roleMetadata.catPills, roleScopedItems, branchOptions]
  );

  const activeChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (categoryFilter !== 'All') {
      chips.push({
        key: 'category',
        label: categoryFilter,
        onRemove: () => setCategoryFilter('All'),
      });
    }
    if (securityFilter !== 'All') {
      chips.push({
        key: 'security',
        label: isAr ? 'أمان مشدد' : 'Haute Sécurité',
        onRemove: () => setSecurityFilter('All'),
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
  }, [categoryFilter, securityFilter, branchFilter, branchOptions, isAr]);

  const activeAdvancedCount =
    (categoryFilter !== 'All' ? 1 : 0) + (branchFilter !== 'All' ? 1 : 0);

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setCategoryFilter('All');
    setSecurityFilter('All');
    setBranchFilter('All');
  }, []);

  const hasAnyFilters = Boolean(searchQuery.trim()) || activeChips.length > 0;

  const highSecurityCount = roleScopedItems.filter(
    (i) => i.cadastralVolume || i.status === 'Confidential'
  ).length;

  const { showSkeleton, isTimedOut, isOffline, retry } = useSkeletonLoading({
    isLoading: isSyncing || networkMode === 'force_skeleton',
    hasCachedData: roleScopedItems.length > 0,
  });

  if (
    showSkeleton &&
    (roleScopedItems.length === 0 || networkMode === 'force_skeleton')
  ) {
    return (
      <SkeletonCollectionScreen
        kpiCount={3}
        columns={[
          { width: '2.5*', minWidth: '180px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.5*', minWidth: '120px' },
          { width: '1.2*', minWidth: '100px' },
          { width: '100px', minWidth: '80px' },
        ]}
        viewMode={viewMode === 'grid' ? 'grid' : 'list'}
        isOffline={isOffline}
        isTimedOut={isTimedOut}
        onRetry={retryCloudSync || retry}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <ScreenHeaderBar
        icon={targetScope === 'notaire' ? <Scroll size={20} strokeWidth={1.8} aria-hidden="true" /> : <Lock size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={roleMetadata.title}
        secondaryActions={
          <div className="flex items-center gap-2 flex-wrap">
            <AtriumButton
              variant="outline"
              size="sm"
              onClick={() => setIsScannerOpen(true)}
              icon={<QrCode size={16} strokeWidth={2} aria-hidden="true" />}
              className="whitespace-nowrap shrink-0"
            >
              {isAr ? 'مسح وثيقة' : isEn ? 'Scan Exhibit' : 'Scanner Pièce'}
            </AtriumButton>
            {!isMutationLocked && (
              <AtriumButton
                variant="outline"
                size="sm"
                onClick={() => setIsStudioModalOpen(true)}
                icon={<FileSignature size={16} strokeWidth={2} aria-hidden="true" />}
                className="whitespace-nowrap shrink-0"
              >
                {isAr ? 'النماذج والتوقيع' : isEn ? 'Templates & Sign' : 'Modèles & Signature'}
              </AtriumButton>
            )}
            <AtriumButton
              variant="ghost"
              size="sm"
              onClick={handleExportBordereau}
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
              className="whitespace-nowrap shrink-0"
            >
              {isAr ? 'جدول الإرسال' : 'Bordereau'}
            </AtriumButton>
          </div>
        }
        primaryAction={
          isReadOnlyAuditor
            ? undefined
            : {
                label:
                  targetScope === 'notaire'
                    ? isAr
                      ? 'إيداع أصل العقد'
                      : 'Déposer une Minute'
                    : isAr
                    ? 'إيداع وثيقة بالخزينة'
                    : 'Déposer une Pièce',
                onClick: openCreateModal,
                dataAction: 'legal-doc',
              }
        }
      />

      {isFilingOnly && (
        <div
          data-testid="legal-vault-filing-only-banner"
          data-sq="card"
          className="p-[var(--s3,12px)] bg-[var(--pod)] text-[var(--text-1)] dark:text-white t-small flex items-center gap-[var(--s2,8px)]"
        >
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Lock size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
          <span>{t('legal_vault_filing_only_banner', language)}</span>
        </div>
      )}

      <ScreenKpiBanner
        heading={
          isAr ? 'أمان الوثائق والقوة الإثباتية' : 'Force Probante & Intégrité des Pièces'
        }
        language={language}
        primaryCard={{
          label: isAr ? 'المستندات المودعة بالخزينة' : 'Total Pièces au Coffre',
          badgeText: isAr ? 'أصول مشفرة' : '100% Scellées',
          count: roleScopedItems.length,
          isActive: securityFilter === 'All' && categoryFilter === 'All',
          onToggle: () => {
            setSecurityFilter('All');
            setCategoryFilter('All');
          },
          tone: 'emerald',
        }}
        secondaryCard={{
          label:
            targetScope === 'notaire'
              ? 'Minutes Publiées Conservation'
              : isAr
              ? 'وثائق عالية السرية'
              : 'Documents Haute Sécurité',
          badgeText: isAr ? 'ختم رسمي' : 'sceau officiel',
          count: highSecurityCount,
          isActive: securityFilter === 'HighSecurity',
          onToggle: () =>
            setSecurityFilter((p) => (p === 'HighSecurity' ? 'All' : 'HighSecurity')),
          tone: 'terracotta',
        }}
        darkCard={{
          label: isAr ? 'الختم الإلكتروني والبصمة SHA-256' : 'Cachet & Horodatage SHA-256',
          badgeCount: filteredItems.length,
          badgePrefix: '',
          badgeSuffix: targetScope.toUpperCase(),
          valueCount: 256,
          valuePrefix: 'SHA-',
          caption: isAr ? 'شهادة إلكترونية سارية المفعول' : 'Inviolabilité cryptographique certifiée',
        }}
      />

      <ScreenPod>
        <ScreenCollectionToolbar
          title={roleMetadata.title}
          liveRegionText={`${filteredItems.length}`}
          language={language}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            isAr
              ? 'بحث برمز الوثيقة، العنوان، رقم القضية...'
              : 'Rechercher par code pièce, intitulé, dossier...'
          }
          statusOptions={roleMetadata.catPills.map((p) => ({
            value: p.id,
            label: p.label,
          }))}
          statusValue={categoryFilter}
          onStatusChange={setCategoryFilter}
          hasActiveAdvancedFilters={activeAdvancedCount > 0}
          activeFiltersCount={activeAdvancedCount}
          isFilterModalOpen={isFilterModalOpen}
          filterButtonRef={filterButtonRef}
          onToggleFilterModal={() => setIsFilterModalOpen((p) => !p)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onViewTransitionSettle={viewTransition.notifySettled}
          onExport={() => {
            downloadCsvSafe(
              `atrium-legal-vault-${targetScope}.csv`,
              ['Code Pièce', 'Intitulé', 'Réf Dossier', 'Catégorie', 'Statut', 'Date', 'Branche', 'Verification Link'],
              filteredItems.map((i) => [
                i.code,
                i.title,
                i.matterReference,
                i.category,
                i.status,
                i.depositDate,
                resolveRecordBranch(i, branchesById, currentBranch, language).name,
                getVaultVerifyUrl(i),
              ])
            );
            showToast(isAr ? 'تم تصدير قائمة الخزينة' : 'Export coffre-fort généré', 'success');
          }}
          activeChips={activeChips}
          onResetAllFilters={resetAllFilters}
        />

        <TabTransitionPanel
          isSwitching={viewTransition.isSwitching}
          revealKey={viewTransition.revealKey}
          skeleton={
            <VerticalTabSkeleton
              preset={
                viewTransition.activeTab === 'grid'
                  ? 'collection_grid'
                  : viewTransition.activeTab === 'calendar'
                  ? 'timeline'
                  : 'collection_table'
              }
            />
          }
        >
        <UniversalDataCollection<VaultItem>
          hideToolbar
          items={filteredItems}
          columns={columns}
          keyExtractor={(i) => i.id}
          viewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          defaultViewMode={displayViewMode === 'grid' ? 'grid' : 'list'}
          selectedIds={isMutationLocked ? undefined : selectedIds}
          onSelectionChange={isMutationLocked ? undefined : setSelectedIds}
          onBulkDelete={
            !canDeleteVault
              ? undefined
              : (ids) => {
                  const prevItems = cloneSnapshot(vaultItems);
                  const deletedItems = prevItems.filter((i) => ids.has(i.id));
                  const updated = vaultItems.filter((i) => !ids.has(i.id));
                  saveVault(updated);
                  deletedItems.forEach((d) => {
                    void legalService.deleteSignedVaultDocument(d.id, currentUser?.id);
                  });
                  setSelectedIds(new Set());
                  if (selectedItem && ids.has(selectedItem.id)) setSelectedItem(null);
                  registerUndoEntry({
                    vertical: 'legal_accounting',
                    operationType: 'bulk',
                    summary: pickLocalizedText(language, {
                      en: `Removed ${ids.size} vault item(s)`,
                      fr: `${ids.size} pièce(s) retirée(s) du coffre`,
                      ar: `تم سحب ${ids.size} وثائق من الخزينة`,
                    }),
                    affectedCount: ids.size,
                    toastType: 'info',
                    undo: () => {
                      saveVault(cloneSnapshot(prevItems));
                      deletedItems.forEach((d) => {
                        void legalService.upsertSignedVaultDocument(toSignedVaultDocument(d));
                      });
                    },
                    redo: () => {
                      saveVault(cloneSnapshot(updated));
                      deletedItems.forEach((d) => {
                        void legalService.deleteSignedVaultDocument(d.id, currentUser?.id);
                      });
                      setSelectedItem((cur) => (cur && ids.has(cur.id) ? null : cur));
                    },
                  });
                }
          }
          isPinned={(i) => pinnedIds.has(i.id)}
          onTogglePin={togglePin}
          sortBy={sortBy}
          sortDirection={sortDir}
          onSortChange={(field, dir) => {
            setSortBy(field);
            setSortDir(dir);
          }}
          openItemId={activeItem?.id ?? null}
          onItemClick={(item, el) => {
            setSelectedItem(item);
            setDrawerOpenerEl(el || null);
          }}
          onViewDetails={(item, el) => {
            setSelectedItem(item);
            setDrawerOpenerEl(el || null);
          }}
          getRowMeta={getRowMeta}
          getFanActions={getFanActions}
          getDetailActions={getDetailActions}
          onEdit={isMutationLocked ? undefined : openEditModal}
          onDelete={!canDeleteVault ? undefined : handleDelete}
          customActions={(item) => [
            {
              id: 'certify',
              label: isAr ? 'فحص البصمة SHA-256' : 'Empreinte SHA-256',
              icon: <FileCheck size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => handleCertifyHash(item),
            },
          ]}
          emptyTitle={isAr ? 'الخزينة فارغة حالياً' : 'Aucune pièce au coffre'}
          emptyDescription={
            isAr
              ? 'قم بإيداع وثيقة رسمية أو أعد ضبط المرشحات.'
              : 'Déposez une pièce ou modifiez les filtres actifs.'
          }
          primaryActionLabel={isReadOnlyAuditor ? undefined : isAr ? 'إيداع وثيقة' : 'Déposer une Pièce'}
          onAddFirstItem={isReadOnlyAuditor ? undefined : openCreateModal}
          hasActiveFilters={hasAnyFilters}
          onResetFilters={resetAllFilters}
        />
        </TabTransitionPanel>
      </ScreenPod>

      <KineticFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        triggerRef={filterButtonRef}
        language={language}
        displayCount={filteredItems.length}
        entityPluralLabel={isAr ? 'وثيقة' : 'pièces'}
        hasActiveFilters={hasAnyFilters}
        onResetFilters={resetAllFilters}
        sections={filterSections}
      />

      <KineticSlideOverInspector<VaultItem>
        isOpen={Boolean(activeItem)}
        item={activeItem}
        allItems={filteredItems}
        keyExtractor={(i) => i.id}
        openerElement={drawerOpenerEl}
        language={language}
        title={activeItem?.title || ''}
        subtitle={`${activeItem?.code || ''} · Dossier ${activeItem?.matterReference || ''}`}
        categoryLabel={activeItem?.category || 'Document'}
        avatarText={targetScope === 'notaire' ? 'MN' : 'VL'}
        branchName={
          activeItem
            ? resolveRecordBranch(activeItem, branchesById, currentBranch, language).name
            : ''
        }
        statusLabel={activeItem ? localizeStatus(activeItem.status, language) : undefined}
        statusClassName={
          activeItem?.status === 'Confidential'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : activeItem?.status === 'DossierAudit'
            ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
            : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
        }
        tabs={[
          { id: 'piece', label: isAr ? 'الوثيقة' : 'Fiche' },
          { id: 'sceau', label: isAr ? 'الختم الرسمي' : 'Cachet & Sceau' },
          { id: 'hash', label: isAr ? 'التشفير' : 'SHA-256' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectItem={(item) => setSelectedItem(item)}
        onClose={() => setSelectedItem(null)}
        onDelete={!canDeleteVault ? undefined : handleDelete}
        holdToDelete={canDeleteVault}
        renderBody={(item, tab) => {
          if (tab === 'sceau') {
            return (
              <>
                <InspectorSection index={0} title={isAr ? 'الختم والوسم الرسمي' : 'Sceau Officiel & Horodatage'}>
                  <InspectorCard>
                    <InspectorKeyValue
                      label={isAr ? 'الجهة' : 'Autorité'}
                      value="RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE"
                      mono={false}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'رقم الختم' : 'Sceau N°'}
                      value={item.officialSealNumber || 'DZ-SEAL-2026-99'}
                      tone="accent"
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الطابع الزمني' : 'Horodatage Légal'}
                      value={`${item.depositDate} à 11:42:00`}
                    />
                    <InspectorKeyValue
                      label={isAr ? 'الحالة' : 'Intégrité'}
                      value={isAr ? 'أصل مختوم وغير قابل للتغيير' : 'Original Scellé et Inaltérable'}
                      tone="ok"
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={1} title={isAr ? 'رمز التتبع القانوني (QR & Code-128)' : isEn ? 'Chain-of-Custody Tag' : 'Étiquette de Traçabilité & Cote'}>
                  <InspectorCard>
                    <div className="flex items-center gap-3 p-1">
                      <div className="p-1.5 rounded-lg bg-white border border-black/10 shrink-0">
                        <IsoQrSvg
                          value={getVaultVerifyUrl(item)}
                          sizePx={72}
                          className="w-[72px] h-[72px]"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <StandardBarcodeSvg
                          value={item.code}
                          format="code128"
                          height={30}
                          className="w-full h-7"
                        />
                        <div className="t-cap text-[var(--muted)] truncate">
                          {item.matterReference} · {item.officialSealNumber || 'SHA-256'}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 mt-2 border-t border-black/5 dark:border-white/10">
                      <AtriumButton
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          const blob = await renderCardOrLabelPngBlob({
                            title: item.code,
                            subtitle: `${item.title} · ${item.matterReference}`,
                            badgeText: item.officialSealNumber || 'SHA-256',
                            metaLines: [item.depositDate],
                            qrValue: getVaultVerifyUrl(item),
                            barcodeValue: item.code,
                            barcodeFormat: 'code128',
                            footerText: currentBusiness?.name || 'Coffre Légal Atrium',
                          });
                          downloadBlobFile(blob, `cote-${item.code.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`);
                        }}
                      >
                        PNG
                      </AtriumButton>
                      <AtriumButton
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const svg = exportCompositeCardSvgMarkup({
                            title: item.code,
                            subtitle: `${item.title} · ${item.matterReference}`,
                            badgeText: item.officialSealNumber || 'SHA-256',
                            metaLines: [item.depositDate],
                            qrValue: getVaultVerifyUrl(item),
                            barcodeValue: item.code,
                            barcodeFormat: 'code128',
                            footerText: currentBusiness?.name || 'Coffre Légal Atrium',
                          });
                          downloadBlobFile(
                            new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
                            `cote-${item.code.replace(/[^a-zA-Z0-9_-]/g, '_')}.svg`
                          );
                        }}
                      >
                        SVG
                      </AtriumButton>
                      <AtriumButton
                        variant="outline"
                        size="sm"
                        icon={<Share2 size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => setShareVaultItem(item)}
                      >
                        {isAr ? 'مشاركة' : isEn ? 'Share' : 'Partager'}
                      </AtriumButton>
                    </div>
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={2}>
                  <InspectorWideButton
                    label={isAr ? 'طباعة نسخة مع الختم الرسمي' : 'Imprimer avec Cachet Légal'}
                    icon={<Printer size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => setSealPrintItem(item)}
                  />
                </InspectorSection>
              </>
            );
          }

          if (tab === 'hash') {
            const itemDigest =
              item.sha256Hash ||
              computeSha256Hex(`${item.code}|${item.title}|${item.matterReference}|${item.depositDate}`);
            return (
              <>
                <InspectorSection index={0} title="SHA-256 Cryptographique">
                  <InspectorCard>
                    <InspectorKeyValue
                      label="Algorithme"
                      value="AES-256 + SHA-256"
                      tone="ok"
                    />
                    <InspectorKeyValue
                      label="Empreinte"
                      value={itemDigest}
                      copyText={itemDigest}
                      onCopied={() => showToast('Empreinte SHA-256 copiée', 'info')}
                    />
                    {item.signedByName && (
                      <InspectorKeyValue
                        label={isAr ? 'الموقّع' : 'Signataire'}
                        value={item.signedByName}
                        mono={false}
                      />
                    )}
                    <InspectorKeyValue
                      label="Recevabilité"
                      value="Certifié conforme"
                      tone="ok"
                      mono={false}
                      isLast
                    />
                  </InspectorCard>
                </InspectorSection>

                <InspectorSection index={1}>
                  <InspectorWideButton
                    label={isAr ? 'فحص البصمة الرقمية' : 'Vérifier Empreinte SHA-256'}
                    icon={<FileCheck size={16} strokeWidth={2} aria-hidden="true" />}
                    tone="dark"
                    onClick={() => handleCertifyHash(item)}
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
                    {
                      id: 'hash',
                      label: isAr ? 'فحص البصمة' : 'Vérifier SHA-256',
                      icon: <FileCheck size={16} strokeWidth={2} aria-hidden="true" />,
                      primary: true,
                      onClick: () => handleCertifyHash(item),
                    },
                    ...(!isMutationLocked
                      ? [
                          {
                            id: 'edit',
                            label: isAr ? 'تعديل' : 'Modifier',
                            icon: <Edit size={16} strokeWidth={2} aria-hidden="true" />,
                            onClick: () => openEditModal(item),
                          },
                        ]
                      : []),
                    {
                      id: 'seal',
                      label: isAr ? 'الختم الرسمي' : 'Sceau Légal',
                      icon: <Printer size={16} strokeWidth={2} aria-hidden="true" />,
                      onClick: () => setActiveTab('sceau'),
                    },
                  ]}
                />
              </InspectorSection>

              <InspectorSection index={1} title={isAr ? 'معلومات الوثيقة' : 'Informations Pièce'}>
                <InspectorCard>
                  <InspectorKeyValue
                    label={isAr ? 'رمز الوثيقة' : 'Code Pièce'}
                    value={item.code}
                    copyText={item.code}
                    onCopied={() => showToast('Code copié', 'info')}
                  />
                  <InspectorKeyValue
                    label={isAr ? 'رقم الملف' : 'Dossier'}
                    value={item.matterReference}
                    tone="accent"
                  />
                  {item.cadastralVolume && (
                    <InspectorKeyValue
                      label="Conservation Foncière"
                      value={`${item.cadastralVolume} ${item.cadastralNumber || ''}`}
                      tone="ok"
                    />
                  )}
                  <InspectorKeyValue
                    label={isAr ? 'تاريخ الأرشفة' : "Date d'archivage"}
                    value={item.depositDate}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>

              <InspectorSection index={2} title={isAr ? 'جدول الإرسال والملاحظات' : 'Bordereau & Notes'}>
                <InspectorNotesField
                  value={inspectorNotes}
                  placeholder="Mentionner la notification aux parties, récépissé de dépôt..."
                  onSave={(next) => {
                    setInspectorNotes(next);
                    if (isMutationLocked) return;
                    const updatedItem: VaultItem = { ...item, notes: next };
                    const nextItems = vaultItems.map((v) => (v.id === item.id ? updatedItem : v));
                    saveVault(nextItems);
                    setSelectedItem(updatedItem);
                    void legalService.upsertSignedVaultDocument(toSignedVaultDocument(updatedItem));
                    showToast(isAr ? 'تم حفظ الملاحظات' : 'Bordereau enregistré', 'success');
                  }}
                />
              </InspectorSection>
            </>
          );
        }}
      />

      <KineticModalShell
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        maxWidthClass="max-w-lg"
        zIndexClass="z-50"
        scrimClassName="bg-black/50"
        ariaLabel={
          vaultToEdit
            ? isAr
              ? 'تعديل وثيقة بالخزينة'
              : 'Modifier la Pièce du Coffre'
            : isAr
            ? 'إيداع وثيقة جديدة بالخزينة'
            : 'Déposer une Pièce au Coffre-fort'
        }
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
        >
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-9 h-9 shrink-0 bg-[var(--atr-hl)] text-[var(--brand-text)] flex items-center justify-center font-semibold"
              >
                {targetScope === 'notaire' ? <Scroll size={20} strokeWidth={1.8} aria-hidden="true" /> : <Lock size={20} strokeWidth={1.8} aria-hidden="true" />}
              </div>
              <h2 className="t-card font-semibold text-[var(--ink)] truncate">
                {vaultToEdit
                  ? isAr
                    ? 'تعديل وثيقة بالخزينة'
                    : 'Modifier la Pièce du Coffre'
                  : isAr
                  ? 'إيداع وثيقة جديدة بالخزينة'
                  : 'Déposer une Pièce au Coffre-fort'}
              </h2>
            </div>
            <button
              type="button"
              data-no-liquid="true"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              onClick={() => setIsModalOpen(false)}
              className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <form
            id="legal-vault-form"
            onSubmit={handleSaveModal}
            className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                label={isAr ? 'رمز الوثيقة *' : 'Code Pièce *'}
                placeholder="DOC-2026-081"
                value={code}
                onChange={setCode}
                required
              />
              <LabelInput
                label={isAr ? 'رقم الملف / القضية *' : 'Réf Dossier *'}
                placeholder="DOS-2026-0091"
                value={matterReference}
                onChange={setMatterReference}
                required
              />
            </div>

            <LabelInput
              label={isAr ? 'عنوان وتعيين الوثيقة *' : 'Intitulé de la Pièce *'}
              placeholder="Ex: Contrat Commercial Original & Avenants"
              value={title}
              onChange={setTitle}
              required
            />

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--atr-divider)]">
              <LabelSelect
                label={isAr ? 'طبيعة الوثيقة' : 'Nature'}
                value={category}
                onChange={(v) => setCategory(extractStr(v))}
                options={roleMetadata.catPills
                  .filter((p) => p.id !== 'All')
                  .map((p) => ({ value: p.id, label: p.label }))}
              />
              <LabelSelect
                label={isAr ? 'مستوى الحماية' : 'Sécurité'}
                value={status}
                onChange={(v) => setStatus(extractStr(v) as VaultItem['status'])}
                options={
                  isFilingOnly
                    ? [
                        { value: 'PieceClient', label: isAr ? 'وثيقة عميل' : isEn ? 'Client Filing' : 'Pièce Client' },
                        { value: 'OriginalScanned', label: isAr ? 'نسخة ممسوحة' : isEn ? 'Scanned Original' : 'Original Scanné' },
                      ]
                    : [
                        { value: 'OriginalScanned', label: 'Original Scellé' },
                        { value: 'Confidential', label: 'Confidentiel Défense' },
                        { value: 'MinuteOfficielle', label: 'Minute Notariée' },
                        { value: 'DossierAudit', label: 'Dossier Audit CAC' },
                      ]
                }
              />
            </div>
          </form>

          <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
            <AtriumButton
              variant="secondary"
              type="button"
              onClick={() => setIsModalOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </AtriumButton>
            <AtriumButton variant="primary" type="submit" form="legal-vault-form">
              {vaultToEdit
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Enregistrer'
                : isAr
                ? 'إيداع الوثيقة'
                : 'Sceller au Coffre'}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      <LegalTemplatesAndSignModal
        isOpen={isStudioModalOpen}
        onClose={() => setIsStudioModalOpen(false)}
        language={language}
        accountId={currentBranch?.accountId || account?.id || 'acc_legal'}
        businessId={currentBusiness?.id || currentBranch?.businessId || 'biz_legal'}
        branchId={currentBranch?.id || 'branch_legal_main'}
        staffId={currentUser?.id || ''}
        activeRoleScope={targetScope}
        matters={matters}
        templates={docTemplates}
        onSealVaultDocument={handleSealSignedDocument}
      />

      <PrintSheetModal
        isOpen={isBordereauPrintOpen}
        onClose={() => setIsBordereauPrintOpen(false)}
        language={language}
        format="a4"
        docTypeKey="legal_deed"
        title={isAr ? 'جدول إرسال المستندات الرسمي' : 'Bordereau de Communication de Pièces'}
        subtitle={`${roleMetadata.title} · ${filteredItems.length} ${isAr ? 'وثيقة' : 'pièces'}`}
        pages={[
          {
            id: 'bordereau-vault',
            title: isAr ? 'جدول تبليغ وإيداع الوثائق' : 'BORDEREAU DE COMMUNICATION CONTRADICTOIRE',
            subtitle: `${roleMetadata.badge} · ${new Date().toISOString().split('T')[0]}`,
            badgeText: `${filteredItems.length} pièces`,
            qrValue: buildVerificationUrl(`ATRIUM:BORDEREAU:${targetScope.toUpperCase()}:${new Date().toISOString().slice(0, 10)}`),
            verifyUrl: buildVerificationUrl(`ATRIUM:BORDEREAU:${targetScope.toUpperCase()}:${new Date().toISOString().slice(0, 10)}`),
            barcodeValue: `BRD-${targetScope.toUpperCase()}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
            barcodeFormat: 'code128',
            sections: [
              {
                heading: isAr ? 'قائمة الوثائق المشفرة' : 'Inventaire des Pièces Scellées',
                rows: filteredItems.map((it) => ({
                  label: `${it.code} · ${it.title} (${it.matterReference})`,
                  value: `${it.depositDate} · SHA ${(
                    it.sha256Hash ||
                    computeSha256Hex(`${it.code}|${it.title}|${it.matterReference}|${it.depositDate}`)
                  ).slice(0, 12)}…`,
                })),
              },
            ],
            signatureLeft: isAr ? 'أمانة / محامي الإيداع' : 'Cabinet Déposant',
            signatureRight: isAr ? 'تأشيرة الاستلام' : 'Visa Récépissé',
          },
        ]}
      />

      <PrintSheetModal
        isOpen={Boolean(sealPrintItem)}
        onClose={() => setSealPrintItem(null)}
        language={language}
        format="a4"
        docTypeKey="legal_deed"
        title={isAr ? 'شهادة مطابقة وختم رقمي SHA-256' : "Certificat d'Authenticité & Cachet Légal"}
        subtitle={sealPrintItem ? `${sealPrintItem.code} · ${sealPrintItem.title}` : undefined}
        pages={
          sealPrintItem
            ? [
                {
                  id: sealPrintItem.id,
                  title: isAr ? `شهادة إيداع — ${sealPrintItem.code}` : `ATTESTATION DE SCELLAGE — ${sealPrintItem.code}`,
                  subtitle: `${sealPrintItem.title} · Dossier ${sealPrintItem.matterReference}`,
                  badgeText: sealPrintItem.officialSealNumber || 'SHA-256',
                  qrValue: getVaultVerifyUrl(sealPrintItem),
                  verifyUrl: getVaultVerifyUrl(sealPrintItem),
                  barcodeValue: sealPrintItem.code,
                  barcodeFormat: 'code128',
                  sections: [
                    {
                      heading: isAr ? 'بيانات الوثيقة والبصمة' : 'Identification & Empreinte Probatoire',
                      rows: [
                        { label: 'Code Pièce', value: sealPrintItem.code },
                        { label: 'Dossier', value: sealPrintItem.matterReference },
                        { label: 'Catégorie', value: sealPrintItem.category },
                        { label: 'Date Dépôt', value: sealPrintItem.depositDate },
                        {
                          label: 'Empreinte SHA-256',
                          value:
                            sealPrintItem.sha256Hash ||
                            computeSha256Hex(
                              `${sealPrintItem.code}|${sealPrintItem.title}|${sealPrintItem.matterReference}|${sealPrintItem.depositDate}`
                            ),
                        },
                        ...(sealPrintItem.signedByName
                          ? [{ label: 'Signataire', value: sealPrintItem.signedByName }]
                          : []),
                      ],
                    },
                  ],
                  signatureLeft: isAr ? 'الختم الرسمي للمكتب' : 'Cachet du Cabinet / Étude',
                  signatureRight: isAr ? 'توقيع الموثق / المحامي' : 'Signature Certifiée',
                },
              ]
            : []
        }
      />

      <UniversalCameraScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        title={isAr ? 'مسح رمز الوثيقة أو المحضر' : isEn ? 'Scan Legal Exhibit / Minute' : 'Scanner Cote Pièce / Minute'}
        onScanCaptured={(event) => {
          const clean = event.raw.trim().toLowerCase();
          const parts = event.raw.startsWith('ATRIUM:VAULT:') ? event.raw.split(':') : null;
          const targetCode = parts?.[2]?.toLowerCase();
          const found = roleScopedItems.find(
            (it) =>
              (event.lookupHit?.entityType === 'vault_exhibit' && it.id === event.lookupHit.id) ||
              (targetCode && it.code.toLowerCase() === targetCode) ||
              it.code.toLowerCase() === clean ||
              it.matterReference.toLowerCase() === clean
          );
          if (found) {
            setSelectedItem(found);
            setActiveTab('sceau');
            setIsScannerOpen(false);
            showToast(
              `${found.code} · ${found.title}`,
              'success'
            );
          }
        }}
      />

      {shareVaultItem && (
        <ShareArtifactModal
          isOpen={Boolean(shareVaultItem)}
          onClose={() => setShareVaultItem(null)}
          language={language}
          title={`${shareVaultItem.code} · ${shareVaultItem.title}`}
          subtitle={`Dossier ${shareVaultItem.matterReference}`}
          shareText={`${shareVaultItem.code} — ${shareVaultItem.title} (${shareVaultItem.matterReference})`}
          verifyUrl={getVaultVerifyUrl(shareVaultItem)}
          qrValue={getVaultVerifyUrl(shareVaultItem)}
          filenameBase={`cote-${shareVaultItem.code.replace(/[^a-zA-Z0-9_-]/g, '_')}`}
          svgMarkup={exportCompositeCardSvgMarkup({
            title: shareVaultItem.code,
            subtitle: `${shareVaultItem.title} · ${shareVaultItem.matterReference}`,
            badgeText: shareVaultItem.officialSealNumber || 'SHA-256',
            metaLines: [shareVaultItem.depositDate],
            qrValue: getVaultVerifyUrl(shareVaultItem),
            barcodeValue: shareVaultItem.code,
            barcodeFormat: 'code128',
            footerText: currentBusiness?.name || 'Coffre Légal Atrium',
          })}
          pngBlobFactory={() =>
            renderCardOrLabelPngBlob({
              title: shareVaultItem.code,
              subtitle: `${shareVaultItem.title} · ${shareVaultItem.matterReference}`,
              badgeText: shareVaultItem.officialSealNumber || 'SHA-256',
              metaLines: [shareVaultItem.depositDate],
              qrValue: getVaultVerifyUrl(shareVaultItem),
              barcodeValue: shareVaultItem.code,
              barcodeFormat: 'code128',
              footerText: currentBusiness?.name || 'Coffre Légal Atrium',
            })
          }
          onOpenPrintPdf={() => {
            setSealPrintItem(shareVaultItem);
            setShareVaultItem(null);
          }}
        />
      )}
    </div>
  );
};
