import React, { useMemo, useState, useCallback } from 'react';
import { Undo2, Redo2, Trash2, Clock, Layers } from 'lucide-react';
import {
  useUndoHistory,
  getVerticalDisplayName,
  getOperationDisplayName,
  getUndoButtonLabel,
  getRedoButtonLabel,
} from '../../services/undoEngine';
import {
  SupportedLanguage,
  UndoHistoryEntry,
  UndoVerticalKey,
} from '../../types/index';
import { EmptyState } from '../../atrium/components/EmptyState';
import { useIsReadOnlyAuditor } from '../../hooks/useIsReadOnlyAuditor';
import { LiveButton, LiveIconButton, LiveSegmentedControl, SegmentedOption } from './live';
import {
  ScreenPod,
  ScreenCollectionToolbar,
  KineticEmptyStateMotion,
  KINETIC_STATUS_PILLS,
  computeInitialsColor,
} from './kinetic';

export type UndoStatusFilter = 'undone' | 'available';
export type UndoScopeMode = 'vertical' | 'facility';

export interface EmbeddedUndoHistoryPanelProps {
  businessId: string;
  branchId: string;
  vertical: UndoVerticalKey;
  language: SupportedLanguage;
  externalSearchQuery?: string;
  onExternalSearchChange?: (q: string) => void;
  lockVerticalScope?: boolean;
  /** Controlled status filter ('undone' | 'available'). Defaults to 'undone'. */
  statusFilter?: UndoStatusFilter;
  onStatusFilterChange?: (next: UndoStatusFilter) => void;
  /** Controlled scope mode ('vertical' | 'facility'). Defaults to 'vertical'. */
  scopeMode?: UndoScopeMode;
  onScopeModeChange?: (next: UndoScopeMode) => void;
  /** Show the panel's toolbar. Set false when hosted inside a parent ScreenCollectionToolbar. */
  showToolbar?: boolean;
  /** Wrap the panel inside its own ScreenPod container. Set true for standalone tabs like StaffHistorySubView. */
  wrapInPod?: boolean;
}

function getUndoLabels(language: SupportedLanguage) {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const l3 = (ar: string, fr: string, en: string) => (isAr ? ar : isEn ? en : fr);
  return {
    isAr,
    isEn,
    l3,
    title: l3('الإلغاءات', 'Annulations', 'Undos'),
    searchPlaceholder: l3('بحث في الإلغاءات...', 'Rechercher une annulation...', 'Search undos...'),
    // Single-word labels match LiveSegmentedControl's compactFilterLabel contract
    undoneLabel: l3('ملغاة', 'Annulés', 'Undone'),
    undoneTooltip: l3('العمليات التي تم التراجع عنها', 'Opérations déjà annulées', 'Already undone operations'),
    availableLabel: l3('متاحة', 'Annulables', 'Reversible'),
    availableTooltip: l3('العمليات القابلة للتراجع', 'Opérations annulables', 'Reversible operations'),
    thisModuleLabel: l3('القسم', 'Module', 'Module'),
    thisModuleTooltip: l3('هذا القسم', 'Ce module', 'This module'),
    wholeFacilityLabel: l3('المؤسسة', 'Établissement', 'Facility'),
    wholeFacilityTooltip: l3('كامل المؤسسة', "Tout l'établissement", 'Whole facility'),
    clearLog: l3('مسح السجل', "Vider l'historique", 'Clear log'),
    recordsWord: l3('عمليات', 'opérations', 'operations'),
  };
}

function formatRelativeTime(ts: number, language: SupportedLanguage): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) {
    return language === 'ar' ? 'الآن' : language === 'fr' ? "À l'instant" : 'Just now';
  }
  if (diffSec < 60) {
    return language === 'ar' ? `منذ ${diffSec} ث` : language === 'fr' ? `Il y a ${diffSec}s` : `${diffSec}s ago`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return language === 'ar' ? `منذ ${diffMin} د` : language === 'fr' ? `Il y a ${diffMin} min` : `${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return language === 'ar' ? `منذ ${diffHr} س` : language === 'fr' ? `Il y a ${diffHr}h` : `${diffHr}h ago`;
  }
  const diffDay = Math.floor(diffHr / 24);
  return language === 'ar' ? `منذ ${diffDay} ي` : language === 'fr' ? `Il y a ${diffDay}j` : `${diffDay}d ago`;
}

function formatClockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getOpInitials(op: UndoHistoryEntry['operationType']): string {
  switch (op) {
    case 'create':
      return 'CR';
    case 'edit':
      return 'MD';
    case 'status':
      return 'ST';
    case 'delete':
      return 'SP';
    case 'bulk':
      return 'LT';
    default:
      return 'OP';
  }
}

export function useScopedUndoEntries(
  businessId: string,
  branchId: string,
  vertical: UndoVerticalKey,
  scopeMode: UndoScopeMode = 'vertical',
  lockVerticalScope = false
) {
  const { entries, undoById, redoById, clearHistory } = useUndoHistory(businessId, branchId);

  const scopedEntries = useMemo(() => {
    if (!lockVerticalScope && scopeMode === 'facility') {
      return entries;
    }
    return entries.filter((entry) => {
      if (vertical === 'staff' || lockVerticalScope) {
        return entry.vertical === vertical;
      }
      return entry.vertical === vertical || entry.vertical === 'settings';
    });
  }, [entries, lockVerticalScope, scopeMode, vertical]);

  const undoneCount = useMemo(
    () => scopedEntries.filter((e) => e.status === 'undone').length,
    [scopedEntries]
  );

  const availableCount = useMemo(
    () => scopedEntries.filter((e) => e.status !== 'undone').length,
    [scopedEntries]
  );

  return {
    allEntries: entries,
    scopedEntries,
    undoneCount,
    availableCount,
    undoById,
    redoById,
    clearHistory,
  };
}

export function buildUndoStatusOptions(
  undoneCount: number,
  availableCount: number,
  language: SupportedLanguage
): SegmentedOption[] {
  const t = getUndoLabels(language);
  return [
    { value: 'undone', label: t.undoneLabel, tooltip: t.undoneTooltip, count: undoneCount },
    { value: 'available', label: t.availableLabel, tooltip: t.availableTooltip, count: availableCount },
  ];
}

export interface UndoToolbarControlsProps {
  language: SupportedLanguage;
  scopeMode: UndoScopeMode;
  onScopeModeChange: (next: UndoScopeMode) => void;
  lockVerticalScope?: boolean;
  canClear?: boolean;
  onClearHistory?: () => void;
}

export const UndoToolbarTrailingControls: React.FC<UndoToolbarControlsProps> = ({
  language,
  scopeMode,
  onScopeModeChange,
  lockVerticalScope = false,
  canClear = false,
  onClearHistory,
}) => {
  const t = getUndoLabels(language);
  const scopeOptions = useMemo<SegmentedOption[]>(
    () => [
      { value: 'vertical', label: t.thisModuleLabel, tooltip: t.thisModuleTooltip },
      {
        value: 'facility',
        label: t.wholeFacilityLabel,
        tooltip: t.wholeFacilityTooltip,
        icon: <Layers size={15} strokeWidth={2} aria-hidden="true" />,
      },
    ],
    [t.thisModuleLabel, t.thisModuleTooltip, t.wholeFacilityLabel, t.wholeFacilityTooltip]
  );

  if (lockVerticalScope && !canClear) return null;

  return (
    <>
      {!lockVerticalScope && (
        <div className="shrink-0">
          <LiveSegmentedControl
            size="md"
            className="seg-surface-white"
            options={scopeOptions}
            value={scopeMode}
            onValueChange={(v) => onScopeModeChange(v === 'facility' ? 'facility' : 'vertical')}
            aria-label={t.l3('نطاق العرض', 'Portée', 'Scope')}
          />
        </div>
      )}
      {canClear && onClearHistory && (
        <LiveIconButton
          type="button"
          size={40}
          shape="squircle"
          tone="ghost"
          onClick={onClearHistory}
          title={t.clearLog}
          aria-label={t.clearLog}
          className="hover:text-[var(--danger-fg)]"
          icon={<Trash2 size={16} strokeWidth={2} aria-hidden="true" />}
        />
      )}
    </>
  );
};

export interface UseUndoToolbarControllerParams {
  businessId: string;
  branchId: string;
  vertical: UndoVerticalKey;
  language: SupportedLanguage;
  lockVerticalScope?: boolean;
}

/**
 * Shared controller for History screens that host the Annulations switcher inside their
 * primary ScreenCollectionToolbar, keeping badge counts, scope, and clear actions in sync.
 */
export function useUndoToolbarController({
  businessId,
  branchId,
  vertical,
  language,
  lockVerticalScope = false,
}: UseUndoToolbarControllerParams) {
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const [statusFilter, setStatusFilter] = useState<UndoStatusFilter>('undone');
  const [scopeMode, setScopeMode] = useState<UndoScopeMode>('vertical');

  const { allEntries, undoneCount, availableCount, clearHistory } = useScopedUndoEntries(
    businessId,
    branchId,
    vertical,
    scopeMode,
    lockVerticalScope
  );

  const statusOptions = useMemo(
    () => buildUndoStatusOptions(undoneCount, availableCount, language),
    [undoneCount, availableCount, language]
  );

  const labels = useMemo(() => getUndoLabels(language), [language]);

  const trailingControls = useMemo(
    () => (
      <UndoToolbarTrailingControls
        language={language}
        scopeMode={scopeMode}
        onScopeModeChange={setScopeMode}
        lockVerticalScope={lockVerticalScope}
        canClear={!isReadOnlyAuditor && allEntries.length > 0}
        onClearHistory={() => clearHistory()}
      />
    ),
    [language, scopeMode, lockVerticalScope, isReadOnlyAuditor, allEntries.length, clearHistory]
  );

  return {
    title: labels.title,
    searchPlaceholder: labels.searchPlaceholder,
    liveRegionText: `${statusFilter === 'undone' ? undoneCount : availableCount} ${labels.recordsWord}`,
    statusFilter,
    setStatusFilter,
    scopeMode,
    setScopeMode,
    undoneCount,
    availableCount,
    statusOptions,
    trailingControls,
  };
}

export const EmbeddedUndoHistoryPanel: React.FC<EmbeddedUndoHistoryPanelProps> = ({
  businessId,
  branchId,
  vertical,
  language,
  externalSearchQuery,
  onExternalSearchChange,
  lockVerticalScope = false,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  scopeMode: controlledScopeMode,
  onScopeModeChange,
  showToolbar = true,
  wrapInPod = false,
}) => {
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const t = useMemo(() => getUndoLabels(language), [language]);

  const [internalStatusFilter, setInternalStatusFilter] = useState<UndoStatusFilter>('undone');
  const [internalScopeMode, setInternalScopeMode] = useState<UndoScopeMode>('vertical');
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const statusFilter = controlledStatusFilter ?? internalStatusFilter;
  const setStatusFilter = onStatusFilterChange ?? setInternalStatusFilter;
  const scopeMode = controlledScopeMode ?? internalScopeMode;
  const setScopeMode = onScopeModeChange ?? setInternalScopeMode;
  const effectiveSearch = externalSearchQuery !== undefined ? externalSearchQuery : internalSearchQuery;
  const setEffectiveSearch = onExternalSearchChange || setInternalSearchQuery;

  const { allEntries, scopedEntries, undoneCount, availableCount, undoById, redoById, clearHistory } =
    useScopedUndoEntries(businessId, branchId, vertical, scopeMode, lockVerticalScope);

  const filteredEntries = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return scopedEntries.filter((entry) => {
      if (statusFilter === 'undone' && entry.status !== 'undone') return false;
      if (statusFilter === 'available' && entry.status === 'undone') return false;
      if (q) {
        const hay = `${entry.summary} ${entry.entityLabel || ''} ${getVerticalDisplayName(
          entry.vertical,
          language
        )} ${getOperationDisplayName(entry.operationType, language)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedEntries, statusFilter, effectiveSearch, language]);

  const statusOptions = useMemo(
    () => buildUndoStatusOptions(undoneCount, availableCount, language),
    [undoneCount, availableCount, language]
  );

  const handleUndo = useCallback(
    async (entryId: string) => {
      setBusyId(entryId);
      try {
        await undoById(entryId);
      } finally {
        setBusyId(null);
      }
    },
    [undoById]
  );

  const handleRedo = useCallback(
    async (entryId: string) => {
      setBusyId(entryId);
      try {
        await redoById(entryId);
      } finally {
        setBusyId(null);
      }
    },
    [redoById]
  );

  const isUndoneView = statusFilter === 'undone';
  const hasSearch = effectiveSearch.trim().length > 0;
  const emptyTitle = hasSearch
    ? t.l3('لا توجد نتائج مطابقة', 'Aucun résultat correspondant', 'No matching results')
    : isUndoneView
    ? t.l3('لا توجد عمليات ملغاة', 'Aucune opération annulée', 'No undone operations')
    : t.l3('لا توجد عمليات قابلة للتراجع', 'Aucune opération annulable', 'No reversible operations');

  const emptyDescription = hasSearch
    ? t.l3(
        'جرب كلمة بحث أخرى أو امسح البحث.',
        'Essayez un autre mot-clé ou réinitialisez la recherche.',
        'Try another keyword or clear your search.'
      )
    : isUndoneView
    ? availableCount > 0
      ? t.l3(
          `توجد ${availableCount} عملية متاحة في قسم متاحة.`,
          `${availableCount} opération${availableCount > 1 ? 's' : ''} disponible${availableCount > 1 ? 's' : ''} dans Annulables.`,
          `${availableCount} reversible operation${availableCount > 1 ? 's' : ''} available under Reversible.`
        )
      : t.l3(
          'ستظهر العمليات التي تم التراجع عنها هنا.',
          'Les opérations que vous annulez apparaîtront ici.',
          'Operations you cancel or undo will appear here.'
        )
    : t.l3(
        'ستظهر التعديلات والإنشاءات الحديثة هنا لإلغائها عند الحاجة.',
        'Les créations, modifications et suppressions récentes apparaîtront ici pour pouvoir les annuler.',
        'Recent creates, edits, and deletes appear here so you can undo them.'
      );

  const emptyAction = hasSearch
    ? {
        label: t.l3('مسح البحث', 'Réinitialiser la recherche', 'Clear search'),
        onClick: () => setEffectiveSearch(''),
      }
    : isUndoneView && availableCount > 0
    ? {
        label: t.l3('عرض المتاحة', 'Voir les annulables', 'View reversible'),
        onClick: () => setStatusFilter('available'),
      }
    : !isUndoneView && undoneCount > 0
    ? {
        label: t.l3('عرض الملغاة', 'Voir les annulés', 'View undone'),
        onClick: () => setStatusFilter('undone'),
      }
    : undefined;

  const trailingControls = (
    <UndoToolbarTrailingControls
      language={language}
      scopeMode={scopeMode}
      onScopeModeChange={setScopeMode}
      lockVerticalScope={lockVerticalScope}
      canClear={!isReadOnlyAuditor && allEntries.length > 0}
      onClearHistory={() => clearHistory()}
    />
  );

  const listContent =
    filteredEntries.length === 0 ? (
      <div className="py-4">
        <KineticEmptyStateMotion motionKey={`undo-empty-${statusFilter}-${hasSearch ? 'q' : 'idle'}-${language}`}>
          <EmptyState
            variant="compact"
            tone="neutral"
            icon={<Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
            title={emptyTitle}
            description={emptyDescription}
            primaryAction={emptyAction}
          />
        </KineticEmptyStateMotion>
      </div>
    ) : (
      <div role="list" aria-label={t.title} className="flex flex-col gap-[var(--row-gap,8px)]">
        {filteredEntries.map((entry) => {
          const isUndone = entry.status === 'undone';
          const isError = entry.status === 'error';
          const isBusy = busyId === entry.id;
          const verticalLabel = getVerticalDisplayName(entry.vertical, language);
          const opLabel = getOperationDisplayName(entry.operationType, language);
          const avatarBg = computeInitialsColor(verticalLabel);
          const avatarFg = avatarBg === 'var(--pri)' ? 'var(--on-pri)' : '#FFFFFF';
          const eventTs = isUndone && entry.undoneAt ? entry.undoneAt : entry.createdAt;
          const relTime = formatRelativeTime(eventTs, language);
          const clockTime = formatClockTime(eventTs);

          const statusLabel = isUndone
            ? t.l3('ملغاة', 'Annulé', 'Undone')
            : isError
            ? t.l3('خطأ', 'Erreur', 'Error')
            : t.l3('قابل للتراجع', 'Annulable', 'Reversible');

          const statusClass = isUndone
            ? KINETIC_STATUS_PILLS.neutral
            : isError
            ? KINETIC_STATUS_PILLS.blocked
            : KINETIC_STATUS_PILLS.warning;

          const isReplayable = entry.replayable !== false;
          const canUndoAction = !isReadOnlyAuditor && !isUndone && isReplayable;
          const canRedoAction = !isReadOnlyAuditor && isUndone && isReplayable && entry.canRedo && Boolean(entry.redo);

          return (
            <div
              key={entry.id}
              role="listitem"
              data-sq="row"
              data-sq-border="solid"
              className="relative bg-[var(--card)] [--sq-stroke:var(--sq-css-row)] px-[var(--row-inset,14px)] py-[var(--s3,12px)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)] transition-colors hover:bg-[var(--hover)]"
            >
              {/* Left: Avatar + Operation summary + unboxed metadata */}
              <div className="flex items-center gap-[var(--av-to-text,12px)] min-w-0 flex-1">
                <span
                  className="w-[var(--av-table,40px)] h-[var(--av-table,40px)] rounded-full grid place-items-center t-label font-semibold shrink-0 select-none"
                  style={{ backgroundColor: avatarBg, color: avatarFg }}
                  aria-hidden="true"
                >
                  {getOpInitials(entry.operationType)}
                </span>

                <div className="flex flex-col gap-[var(--name-sub-gap,2px)] min-w-0 flex-1">
                  <p
                    className={`t-label truncate ${
                      isUndone
                        ? 'text-[var(--muted)] line-through font-medium'
                        : 'text-[var(--ink)] font-semibold'
                    }`}
                    title={entry.summary}
                  >
                    {entry.summary}
                  </p>
                  <div className="flex items-center gap-1.5 t-cap text-[var(--muted)] flex-wrap">
                    <span className="text-[var(--ink)]/80 font-medium">{verticalLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{opLabel}</span>
                    {entry.entityLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[180px]">{entry.entityLabel}</span>
                      </>
                    )}
                    {entry.affectedCount && entry.affectedCount > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {entry.affectedCount} {t.l3('عناصر', 'éléments', 'items')}
                        </span>
                      </>
                    )}
                    {isError && entry.lastError && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--danger-fg)] truncate max-w-[220px]" title={entry.lastError}>
                          {entry.lastError}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Status + Timestamp + Action */}
              <div className="flex items-center justify-between sm:justify-end gap-[var(--s3,12px)] shrink-0">
                <span className={`inline-flex items-center h-[var(--pill-h,24px)] px-[var(--pill-px,10px)] rounded-full t-small whitespace-nowrap ${statusClass}`}>
                  {statusLabel}
                </span>

                <div className="flex flex-col items-end gap-[var(--name-sub-gap,2px)] min-w-[76px] tabular-nums">
                  <span className="t-label font-medium text-[var(--ink)] whitespace-nowrap">{relTime}</span>
                  <span className="t-cap text-[var(--muted)] whitespace-nowrap">{clockTime}</span>
                </div>

                {canUndoAction && (
                  <LiveButton
                    type="button"
                    size="sm"
                    tone="soft"
                    disabled={isBusy}
                    onClick={() => void handleUndo(entry.id)}
                    className="whitespace-nowrap inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Undo2 size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{getUndoButtonLabel(language)}</span>
                  </LiveButton>
                )}

                {canRedoAction && (
                  <LiveButton
                    type="button"
                    size="sm"
                    tone="ghost"
                    disabled={isBusy}
                    onClick={() => void handleRedo(entry.id)}
                    className="whitespace-nowrap inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Redo2 size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{getRedoButtonLabel(language)}</span>
                  </LiveButton>
                )}
                {!isReplayable && !isUndone && (
                  <span className="t-cap text-[var(--muted)] whitespace-nowrap px-2">
                    {t.l3('للعرض فقط', 'Audit uniquement', 'Audit only')}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );

  if (wrapInPod) {
    return (
      <ScreenPod>
        <ScreenCollectionToolbar
          title={t.title}
          liveRegionText={`${filteredEntries.length} ${t.recordsWord}`}
          language={language}
          searchQuery={effectiveSearch}
          onSearchChange={setEffectiveSearch}
          searchPlaceholder={t.searchPlaceholder}
          statusOptions={statusOptions}
          statusValue={statusFilter}
          onStatusChange={(v) => setStatusFilter(v === 'available' ? 'available' : 'undone')}
          viewMode="list"
          onViewModeChange={() => {}}
          showViewToggle={false}
          extraTrailingControls={trailingControls}
        />
        {listContent}
      </ScreenPod>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--card-gap,12px)]">
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-[var(--s2,8px)] px-[var(--s3,12px)]">
          <LiveSegmentedControl
            size="md"
            className="seg-surface-white"
            options={statusOptions}
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v === 'available' ? 'available' : 'undone')}
            aria-label={t.title}
          />
          <div className="flex flex-wrap items-center gap-[var(--s2,8px)] ms-auto">
            {trailingControls}
          </div>
        </div>
      )}
      {listContent}
    </div>
  );
};

export default EmbeddedUndoHistoryPanel;
