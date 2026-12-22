import { requestPendingPrintDoc } from '../printEngine';
import {
  ActiveScreen,
  atriumActions,
  cycleMotionTierAction,
  getGlobalState,
  openFastSwitchAction,
  openOnboardingAction,
  openQuickTaskModalAction,
  openWebsiteInboxAction,
  selectMemberAction,
  setDensityAction,
  setLanguageAction,
  setScreenAction,
  setThemeAction,
  showToastAction,
  toggleFocusModeAction,
} from '../../services/store';
import { tasksService } from '../../lib/supabase/services/tasksService';
import { bumpSearchStorageRevision, recordRecentSearchSelection } from './enterpriseSearchEngine';
import type { SearchDocument, SearchNavigationAction } from './searchTypes';

let pendingTransitionFocusTimer: number | null = null;

function dispatchEntityFocusEvent(
  focusMode: 'client' | 'entity' | 'member' | undefined,
  entityId: string,
  tokenType?: string
): void {
  if (typeof window === 'undefined' || !entityId) return;
  if (focusMode === 'member') {
    selectMemberAction(entityId);
  }
  if (focusMode === 'client' || focusMode === 'member') {
    window.dispatchEvent(
      new CustomEvent('atrium:focus-client-id', {
        detail: { clientId: entityId, entityId },
      })
    );
  } else {
    window.dispatchEvent(
      new CustomEvent('atrium:focus-entity', {
        detail: {
          entityId,
          tokenType: tokenType || 'entity',
          raw: entityId,
        },
      })
    );
  }
}

function dispatchNavigationWithFocus(
  targetScreen: string,
  entityId?: string,
  focusMode?: 'client' | 'entity' | 'member',
  tokenType?: string,
  websiteTab?: string | null
): void {
  const state = getGlobalState();
  const isSameScreen = state.activeScreen === targetScreen;

  if (pendingTransitionFocusTimer !== null) {
    window.clearTimeout(pendingTransitionFocusTimer);
    pendingTransitionFocusTimer = null;
  }

  if (targetScreen === 'website' && websiteTab) {
    openWebsiteInboxAction(websiteTab);
  } else if (!isSameScreen) {
    setScreenAction(targetScreen as ActiveScreen);
  }

  if (entityId) {
    if (isSameScreen) {
      // Same screen is already mounted: dispatch synchronously without flicker or redundant delay
      dispatchEntityFocusEvent(focusMode, entityId, tokenType);
    } else {
      // Cross-screen transition: dispatch immediately (if pre-mounted) + once after AppShell settledRouteKey mounts (~220ms)
      dispatchEntityFocusEvent(focusMode, entityId, tokenType);
      if (typeof window !== 'undefined') {
        pendingTransitionFocusTimer = window.setTimeout(() => {
          pendingTransitionFocusTimer = null;
          dispatchEntityFocusEvent(focusMode, entityId, tokenType);
        }, 240);
      }
    }
  }
}

export interface SearchExecutionCallbacks {
  onOpenVoucherModal?: () => void;
  onOpenMemberModal?: (memberId?: string) => void;
  onClose?: () => void;
}

export async function executeSearchNavigationAction(
  action: SearchNavigationAction,
  doc: SearchDocument,
  callbacks?: SearchExecutionCallbacks
): Promise<void> {
  const state = getGlobalState();
  const businessId = state.currentBusinessId || '';
  if (businessId) {
    recordRecentSearchSelection(businessId, doc);
  }

  switch (action.type) {
    case 'navigate': {
      dispatchNavigationWithFocus(
        action.screen,
        action.entityId,
        action.focusMode,
        action.tokenType,
        action.websiteTab
      );
      callbacks?.onClose?.();
      break;
    }

    case 'open_voucher': {
      callbacks?.onClose?.();
      callbacks?.onOpenVoucherModal?.();
      break;
    }

    case 'open_member_modal': {
      callbacks?.onClose?.();
      if (action.memberId) {
        selectMemberAction(action.memberId);
      }
      if (callbacks?.onOpenMemberModal) {
        callbacks.onOpenMemberModal(action.memberId);
      } else {
        dispatchNavigationWithFocus('members', action.memberId, 'member', 'client');
      }
      break;
    }

    case 'open_quick_task': {
      callbacks?.onClose?.();
      openQuickTaskModalAction({
        linkType: action.linkType,
        linkId: action.linkId,
        linkLabel: action.linkLabel,
        presetTitle: action.presetTitle,
        editTaskId: action.editTaskId,
      });
      break;
    }

    case 'pos_quick_add': {
      const wasShop = state.activeScreen === 'shop';
      if (!wasShop) {
        setScreenAction('shop');
      }
      const dispatchPosAdd = () => {
        if (typeof window === 'undefined') return;
        window.dispatchEvent(
          new CustomEvent('atrium:pos-quick-add', {
            detail: { productId: action.productId, productName: action.productName },
          })
        );
      };
      if (wasShop) {
        dispatchPosAdd();
      } else if (typeof window !== 'undefined') {
        if (pendingTransitionFocusTimer !== null) window.clearTimeout(pendingTransitionFocusTimer);
        pendingTransitionFocusTimer = window.setTimeout(() => {
          pendingTransitionFocusTimer = null;
          dispatchPosAdd();
        }, 250);
      }
      callbacks?.onClose?.();
      break;
    }

    case 'toggle_task_done': {
      try {
        tasksService.updateTask({
          taskId: action.taskId,
          status: 'done',
          actorStaffId: state.currentUser?.id,
        });
        bumpSearchStorageRevision();
        const lang = state.language || 'fr';
        showToastAction({
          type: 'success',
          title: lang === 'ar' ? 'تم إكمال المهمة' : lang === 'en' ? 'Task Completed' : 'Tâche terminée',
          message: doc.title,
        });
      } catch {
        // Fallback: open task screen
        dispatchNavigationWithFocus('tasks', action.taskId, 'entity', 'task');
      }
      callbacks?.onClose?.();
      break;
    }

    case 'print_doc': {
      requestPendingPrintDoc({
        screen: action.screen,
        entityId: action.entityId,
        title: action.entityId,
      });
      dispatchNavigationWithFocus(action.screen, action.entityId, 'entity', 'inv');
      const lang = state.language || 'fr';
      showToastAction({
        type: 'info',
        title: lang === 'ar' ? 'معاينة الطباعة' : lang === 'en' ? 'Opening Document for Print' : 'Ouverture pour impression',
        message:
          lang === 'ar'
            ? 'تم فتح المستند في شاشته؛ اضغط طباعة عند الجاهزية.'
            : lang === 'en'
            ? 'Document opened on its screen — ready to print.'
            : 'Document ouvert sur sa fiche — prêt à imprimer.',
      });
      callbacks?.onClose?.();
      break;
    }

    case 'ui_action': {
      switch (action.command) {
        case 'toggle_theme':
          setThemeAction(state.theme === 'dark' ? 'light' : 'dark');
          break;
        case 'cycle_density':
          setDensityAction(
            state.density === 'compact'
              ? 'default'
              : state.density === 'default'
              ? 'comfortable'
              : 'compact'
          );
          break;
        case 'cycle_motion': {
          const nextTier = cycleMotionTierAction();
          const lang = state.language || 'fr';
          const tierLabel =
            nextTier === 'off'
              ? lang === 'ar'
                ? 'فوري (0ms)'
                : lang === 'fr'
                ? 'Instantané (0 ms)'
                : 'Instant (0ms)'
              : nextTier === 'lite'
              ? lang === 'ar'
                ? 'خفيف'
                : lang === 'fr'
                ? 'Léger'
                : 'Lite'
              : lang === 'ar'
              ? 'كامل'
              : lang === 'fr'
              ? 'Complet'
              : 'Full';
          showToastAction({
            type: 'info',
            title:
              lang === 'ar'
                ? 'وضع الحركة'
                : lang === 'fr'
                ? 'Mode d’animation'
                : 'Motion Mode',
            message: tierLabel,
          });
          break;
        }
        case 'toggle_focus':
          toggleFocusModeAction();
          break;
        case 'open_fast_switch':
          openFastSwitchAction();
          break;
        case 'open_onboarding':
          openOnboardingAction();
          break;
        case 'set_lang_fr':
          setLanguageAction('fr', false);
          break;
        case 'set_lang_en':
          setLanguageAction('en', false);
          break;
        case 'set_lang_ar':
          setLanguageAction('ar', false);
          break;
      }
      callbacks?.onClose?.();
      break;
    }
  }
}

export function resetSearchExecutionTimers(): void {
  if (pendingTransitionFocusTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingTransitionFocusTimer);
    pendingTransitionFocusTimer = null;
  }
  void atriumActions;
}
