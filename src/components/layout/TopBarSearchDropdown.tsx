import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import { computePosition } from '../../atrium/components/Panel/position';
import {
  getGlobalState,
  subscribeAtriumStore,
} from '../../services/store';
import type { SupportedLanguage } from '../../types/index';
import {
  bumpSearchStorageRevision,
  runEnterpriseSearch,
  subscribeSearchIndexProgress,
} from '../../utils/search/enterpriseSearchEngine';
import {
  executeSearchNavigationAction,
  type SearchExecutionCallbacks,
} from '../../utils/search/searchExecutor';
import type { SearchGroupKey, SearchMatch } from '../../utils/search/searchTypes';
import {
  getGroupHeaderMeta,
  getToneTileClasses,
  getTrailingActionTooltip,
  HighlightText,
  renderSearchEntityIcon,
  renderTrailingVerbIcon,
} from './SearchResultPrimitives';

export interface TopBarSearchDropdownHandle {
  moveSelection: (delta: number) => void;
  activateSelected: (preferTrailing?: boolean) => boolean;
  getActiveOptionId: () => string | undefined;
}

export interface TopBarSearchDropdownProps {
  isOpen: boolean;
  query: string;
  anchorRef: React.RefObject<HTMLElement | null>;
  listboxId?: string;
  onClose: () => void;
  onOpenVoucherModal?: () => void;
  onOpenMemberModal?: (memberId?: string) => void;
  onAfterSelect?: () => void;
  align?: 'start' | 'end';
}

const DROPDOWN_MAX_HEIGHT = 480;

const TopBarSearchDropdownBody = React.forwardRef<
  TopBarSearchDropdownHandle,
  Omit<TopBarSearchDropdownProps, 'isOpen'>
>(
  (
    {
      query,
      anchorRef,
      listboxId = 'topbar-search-listbox',
      onClose,
      onOpenVoucherModal,
      onOpenMemberModal,
      onAfterSelect,
      align = 'start',
    },
    ref
  ) => {
    const [revision, setRevision] = useState(0);
    const [activeIndex, setActiveIndex] = useState(0);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
    const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
      top: 64,
      left: 16,
      width: 440,
    });

    const deferredQuery = useDeferredValue(query);

    useEffect(() => {
      const bump = () => setRevision((r) => r + 1);
      const unsubStore = subscribeAtriumStore(bump);
      const unsubIndex = subscribeSearchIndexProgress(bump);
      const onStorageOrTasks = () => {
        bumpSearchStorageRevision();
        bump();
      };
      if (typeof window !== 'undefined') {
        window.addEventListener('storage', onStorageOrTasks);
        window.addEventListener('atrium:tasks-updated', onStorageOrTasks);
      }
      return () => {
        unsubStore();
        unsubIndex();
        if (typeof window !== 'undefined') {
          window.removeEventListener('storage', onStorageOrTasks);
          window.removeEventListener('atrium:tasks-updated', onStorageOrTasks);
        }
      };
    }, []);

    const appState = getGlobalState();
    const language: SupportedLanguage = appState.language || 'fr';
    const isRtl = language === 'ar';

    const results = useMemo(() => {
      void revision;
      return runEnterpriseSearch(getGlobalState(), deferredQuery, {
        maxPerGroup: { actions: 4, screens: 5, data: 8 },
      });
    }, [deferredQuery, revision]);

    const sections = useMemo(() => {
      const out: Array<{
        key: SearchGroupKey | 'recents';
        items: SearchMatch[];
      }> = [];
      if (results.recents.length > 0 && !deferredQuery.trim()) {
        out.push({ key: 'recents', items: results.recents });
      }
      if (results.actions.length > 0) {
        out.push({ key: 'actions', items: results.actions });
      }
      if (results.screens.length > 0) {
        out.push({ key: 'screens', items: results.screens });
      }
      if (results.data.length > 0) {
        out.push({ key: 'data', items: results.data });
      }
      return out;
    }, [results, deferredQuery]);

    const flatMatches = useMemo(() => {
      const list: Array<{ flatIdx: number; sectionKey: SearchGroupKey | 'recents'; match: SearchMatch }> = [];
      let idx = 0;
      for (const sec of sections) {
        for (const match of sec.items) {
          list.push({ flatIdx: idx++, sectionKey: sec.key, match });
        }
      }
      return list;
    }, [sections]);

    useEffect(() => {
      setActiveIndex(0);
    }, [deferredQuery, results.totalMatches]);

    useEffect(() => {
      const el = rowRefs.current[activeIndex];
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest' });
      }
    }, [activeIndex]);

    const updatePosition = useCallback(() => {
      if (typeof window === 'undefined') return;
      const anchor = anchorRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const panelW = Math.min(480, Math.max(280, vw - 24));
      if (!anchor) {
        setCoords({ top: 64, left: Math.max(12, vw - panelW - 16), width: panelW });
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const estimatedH = Math.min(
        DROPDOWN_MAX_HEIGHT,
        panelRef.current?.offsetHeight || 380
      );
      const placement =
        align === 'start'
          ? isRtl
            ? 'bottom-end'
            : 'bottom-start'
          : isRtl
          ? 'bottom-start'
          : 'bottom-end';
      const pos = computePosition(
        rect,
        panelW,
        estimatedH,
        placement,
        6,
        { width: vw, height: vh },
        12
      );
      setCoords({ top: pos.top, left: pos.left, width: panelW });
    }, [anchorRef, isRtl, align]);

    useLayoutEffect(() => {
      updatePosition();
    }, [updatePosition, flatMatches.length]);

    useEffect(() => {
      if (typeof window === 'undefined') return;
      const handleRelayout = () => updatePosition();
      window.addEventListener('resize', handleRelayout, { passive: true });
      window.addEventListener('scroll', handleRelayout, { passive: true, capture: true });
      return () => {
        window.removeEventListener('resize', handleRelayout);
        window.removeEventListener('scroll', handleRelayout, true);
      };
    }, [updatePosition]);

    const executionCallbacks = useMemo<SearchExecutionCallbacks>(
      () => ({
        onOpenVoucherModal,
        onOpenMemberModal,
        onClose: () => {
          onAfterSelect?.();
          onClose();
        },
      }),
      [onOpenVoucherModal, onOpenMemberModal, onAfterSelect, onClose]
    );

    const handleSelectPrimary = useCallback(
      (match: SearchMatch) => {
        void executeSearchNavigationAction(
          match.doc.primaryAction,
          match.doc,
          executionCallbacks
        );
      },
      [executionCallbacks]
    );

    const handleSelectTrailing = useCallback(
      (match: SearchMatch) => {
        const trailing = match.doc.trailingAction;
        if (!trailing) {
          handleSelectPrimary(match);
          return;
        }
        void executeSearchNavigationAction(trailing.action, match.doc, executionCallbacks);
      },
      [executionCallbacks, handleSelectPrimary]
    );

    useImperativeHandle(
      ref,
      () => ({
        moveSelection: (delta: number) => {
          if (flatMatches.length === 0) return;
          setActiveIndex((prev) => {
            const len = flatMatches.length;
            return (((prev + delta) % len) + len) % len;
          });
        },
        activateSelected: (preferTrailing = false) => {
          const entry = flatMatches[activeIndex];
          if (!entry) return false;
          if (preferTrailing && entry.match.doc.trailingAction) {
            handleSelectTrailing(entry.match);
          } else {
            handleSelectPrimary(entry.match);
          }
          return true;
        },
        getActiveOptionId: () => {
          const entry = flatMatches[activeIndex];
          return entry ? `${listboxId}-opt-${entry.flatIdx}` : undefined;
        },
      }),
      [flatMatches, activeIndex, handleSelectPrimary, handleSelectTrailing, listboxId]
    );

    const noResultsTitle =
      language === 'ar'
        ? 'لم يتم العثور على نتائج مطابقة'
        : language === 'fr'
        ? 'Aucun résultat correspondant'
        : 'No matching results';

    const noResultsHint =
      language === 'ar'
        ? 'جرّب البحث بالاسم، رقم الهاتف، الكود، أو كلمة مرادفة بالعربية/الفرنسية/الإنجليزية.'
        : language === 'fr'
        ? 'Essayez un nom, téléphone, code SKU, ou un mot-clé FR / EN / AR.'
        : 'Try searching by name, phone, code, or FR / EN / AR keywords.';

    if (typeof document === 'undefined') return null;

    let runningIdx = 0;

    return createPortal(
      <div
        ref={panelRef}
        id={listboxId}
        role="listbox"
        dir={isRtl ? 'rtl' : 'ltr'}
        data-atr-search-dropdown="true"
        data-sq="panel"
        aria-label={language === 'ar' ? 'نتائج البحث' : language === 'fr' ? 'Résultats de recherche' : 'Search results'}
        style={{
          position: 'fixed',
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          width: `${coords.width}px`,
          zIndex: 'var(--atr-z-popover, 10050)' as unknown as number,
          background: 'var(--atr-pop, var(--atr-card))',
          boxShadow: 'var(--atr-shadow-pop)',
          borderRadius: 'var(--r-table, 20px)',
          ['--sq-stroke' as string]: 'var(--sq-stroke-pop)',
        }}
        className="flex flex-col max-h-[min(72dvh,480px)] overflow-hidden text-[var(--ink)] border border-[var(--atr-line)]"
        onMouseDown={(e) => {
          // Keep focus inside TopBar Seek input while clicking rows/buttons inside dropdown
          e.preventDefault();
        }}
      >
        {/* Scrollable grouped list */}
        <div className="overflow-y-auto overscroll-contain p-[var(--s2,8px)] flex flex-col gap-[var(--s2,8px)]">
          {flatMatches.length === 0 ? (
            <div className="py-[var(--s7,32px)] px-[var(--s4,16px)] flex flex-col items-center justify-center text-center gap-[var(--s2,8px)]">
              <div
                data-sq="tile"
                data-sq-border="none"
                className="w-[36px] h-[36px] flex items-center justify-center bg-[var(--tile)] text-[var(--muted)]"
              >
                <Search size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="t-label font-semibold text-[var(--ink)]">
                {noResultsTitle}
              </div>
              <div className="t-cap text-[var(--muted)] max-w-[320px]">
                {noResultsHint}
              </div>
            </div>
          ) : (
            sections.map((section) => {
              const meta = getGroupHeaderMeta(section.key, language);
              return (
                <div key={section.key} className="flex flex-col gap-[2px]">
                  <div className="flex items-center justify-between px-[var(--s2,8px)] py-[var(--s1,4px)]">
                    <div className="flex items-center gap-[6px]">
                      <span className={`w-[6px] h-[6px] rounded-[2px] ${meta.dotClass}`} />
                      <span className={`t-small font-semibold uppercase tracking-wide ${meta.labelClass}`}>
                        {meta.label}
                      </span>
                    </div>
                    <span className={`t-cap px-[6px] py-[1px] rounded-[6px] tabular-nums ${meta.pillClass}`}>
                      {section.items.length}
                    </span>
                  </div>

                  {section.items.map((match) => {
                    const rowIndex = runningIdx++;
                    const isSelected = rowIndex === activeIndex;
                    const tooltip = getTrailingActionTooltip(match, language);

                    return (
                      <div
                        key={`${section.key}-${match.doc.id}`}
                        ref={(el) => {
                          rowRefs.current[rowIndex] = el;
                        }}
                        id={`${listboxId}-opt-${rowIndex}`}
                        role="option"
                        aria-selected={isSelected}
                        data-sq="row"
                        onMouseEnter={() => setActiveIndex(rowIndex)}
                        onClick={() => handleSelectPrimary(match)}
                        className={`group flex items-center justify-between gap-[var(--s2,8px)] px-[var(--s2,8px)] py-[7px] rounded-[var(--r-row,12px)] cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--atr-hl)] text-[var(--ink)]'
                            : 'hover:bg-[var(--hover)] text-[var(--muted)]'
                        }`}
                      >
                        <div className="flex items-center gap-[10px] min-w-0 flex-1">
                          <div
                            data-sq="tile"
                            data-sq-border="none"
                            className={`w-[30px] h-[30px] rounded-[8px] flex items-center justify-center shrink-0 transition-colors ${getToneTileClasses(
                              match.doc.tone,
                              isSelected
                            )}`}
                          >
                            {renderSearchEntityIcon(match.doc.icon, 15)}
                          </div>

                          <div className="min-w-0 flex-1 flex flex-col gap-[1px]">
                            <div className="flex items-center gap-[6px] min-w-0">
                              <span className="t-label font-medium text-[var(--ink)] truncate">
                                <HighlightText text={match.doc.title} ranges={match.titleHighlights} />
                              </span>
                              {match.doc.metaBadge && (
                                <span
                                  className={`shrink-0 text-[10px] font-medium px-[5px] py-[1px] rounded-[5px] tabular-nums ${
                                    match.doc.tone === 'amber'
                                      ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
                                      : match.doc.tone === 'blue'
                                      ? 'bg-[var(--info-bg)] text-[var(--info-fg)]'
                                      : match.doc.tone === 'brand'
                                      ? 'bg-[var(--atr-hl)] text-[var(--brand-text)]'
                                      : 'bg-[var(--chip)] text-[var(--muted)]'
                                  }`}
                                >
                                  {match.doc.metaBadge}
                                </span>
                              )}
                            </div>

                            {match.doc.subtitle && (
                              <span className="t-cap text-[var(--muted)] truncate">
                                <HighlightText
                                  text={match.doc.subtitle}
                                  ranges={match.subtitleHighlights}
                                />
                              </span>
                            )}
                          </div>
                        </div>

                        {match.doc.trailingAction && (
                          <button
                            type="button"
                            data-sq="tile"
                            data-no-liquid="true"
                            aria-label={tooltip}
                            title={tooltip}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectTrailing(match);
                            }}
                            className={`w-[28px] h-[28px] rounded-[8px] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[var(--card)] text-[var(--brand-text)] shadow-2xs'
                                : 'bg-transparent text-[var(--muted)] hover:bg-[var(--card)] hover:text-[var(--brand-text)]'
                            }`}
                          >
                            {renderTrailingVerbIcon(match.doc.trailingAction.verb, 14)}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {/* Footer with partial index indicator & keyboard hints */}
        <div className="px-[var(--s3,12px)] py-[var(--s2,8px)] border-t border-[var(--atr-divider)] bg-[var(--panel)] flex items-center justify-between gap-[var(--s2,8px)]">
          <div className="flex items-center gap-[8px] t-cap text-[var(--muted)] min-w-0">
            {results.isPartialIndex ? (
              <span className="truncate tabular-nums">
                {language === 'ar'
                  ? `فهرسة ${results.indexedCount.toLocaleString()} / ${results.totalSourceCount.toLocaleString()}...`
                  : language === 'fr'
                  ? `Indexation ${results.indexedCount.toLocaleString()} / ${results.totalSourceCount.toLocaleString()}...`
                  : `Indexing ${results.indexedCount.toLocaleString()} / ${results.totalSourceCount.toLocaleString()}...`}
              </span>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-[6px]">
                <kbd className="px-[5px] py-[1px] rounded-[5px] bg-[var(--card)] text-[var(--ink)] t-small tabular-nums">
                  ↵
                </kbd>
                <span>{language === 'ar' ? 'فتح' : language === 'fr' ? 'Ouvrir' : 'Open'}</span>
                <kbd className="px-[5px] py-[1px] rounded-[5px] bg-[var(--card)] text-[var(--ink)] t-small tabular-nums ms-1">
                  ⇧↵
                </kbd>
                <span>{language === 'ar' ? 'إجراء' : language === 'fr' ? 'Action' : 'Action'}</span>
              </span>
            )}
          </div>
        </div>
      </div>,
      document.body
    );
  }
);
TopBarSearchDropdownBody.displayName = 'TopBarSearchDropdownBody';

export const TopBarSearchDropdown = React.forwardRef<
  TopBarSearchDropdownHandle,
  TopBarSearchDropdownProps
>(({ isOpen, ...rest }, ref) => {
  if (!isOpen) return null;
  return <TopBarSearchDropdownBody ref={ref} {...rest} />;
});
TopBarSearchDropdown.displayName = 'TopBarSearchDropdown';

export default TopBarSearchDropdown;
