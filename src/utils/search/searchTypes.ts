import type { BusinessCategory, TaskLinkType } from '../../types/index';

export type SearchGroupKey = 'actions' | 'screens' | 'data';

export type SearchTone = 'brand' | 'blue' | 'emerald' | 'amber' | 'neutral';

export type QuickActionVerb =
  | 'inspect'
  | 'edit'
  | 'sell'
  | 'new_task'
  | 'complete_task'
  | 'print'
  | 'run';

export type SearchIconKey =
  | 'home'
  | 'dashboard'
  | 'users'
  | 'user'
  | 'calendar'
  | 'shopping_bag'
  | 'package'
  | 'credit_card'
  | 'file_text'
  | 'history'
  | 'settings'
  | 'staff'
  | 'tasks'
  | 'website'
  | 'bi'
  | 'truck'
  | 'car'
  | 'building'
  | 'factory'
  | 'scale'
  | 'tractor'
  | 'stethoscope'
  | 'graduation_cap'
  | 'briefcase'
  | 'kanban'
  | 'sparkles'
  | 'theme'
  | 'globe'
  | 'layers'
  | 'focus'
  | 'layout'
  | 'plus'
  | 'play'
  | 'check'
  | 'printer'
  | 'activity'
  | 'zap';

export type SearchNavigationAction =
  | {
      type: 'navigate';
      screen: string;
      entityId?: string;
      focusMode?: 'client' | 'entity' | 'member';
      tokenType?: string;
      websiteTab?: string | null;
    }
  | { type: 'open_voucher' }
  | { type: 'open_member_modal'; memberId?: string }
  | {
      type: 'open_quick_task';
      linkType?: TaskLinkType;
      linkId?: string;
      linkLabel?: string;
      presetTitle?: string;
      editTaskId?: string;
    }
  | { type: 'pos_quick_add'; productId: string; productName: string }
  | { type: 'toggle_task_done'; taskId: string; businessId: string }
  | { type: 'print_doc'; screen: string; entityId: string }
  | {
      type: 'ui_action';
      command:
        | 'toggle_theme'
        | 'cycle_density'
        | 'cycle_motion'
        | 'toggle_focus'
        | 'open_fast_switch'
        | 'open_onboarding'
        | 'set_lang_fr'
        | 'set_lang_en'
        | 'set_lang_ar';
    };

export interface SearchTrailingAction {
  verb: QuickActionVerb;
  labelEn: string;
  labelFr: string;
  labelAr: string;
  action: SearchNavigationAction;
}

export interface SearchDocument {
  id: string;
  group: SearchGroupKey;
  kind: string;
  category: BusinessCategory;
  title: string;
  subtitle?: string;
  metaBadge?: string;
  tone: SearchTone;
  icon: SearchIconKey;
  priorityWeight: number;
  updatedAtMs?: number;
  identifiers: string[];
  keywords: string[];
  primaryAction: SearchNavigationAction;
  trailingAction?: SearchTrailingAction;
}

export interface IndexedSearchDocument {
  doc: SearchDocument;
  titleNorm: string;
  subtitleNorm: string;
  identifierComps: string[];
  tokens: Set<string>;
  allTextNorm: string;
}

export interface SearchMatch {
  doc: SearchDocument;
  score: number;
  matchedTerms: string[];
  titleHighlights: Array<[number, number]>;
  subtitleHighlights: Array<[number, number]>;
}

export interface GroupedSearchResults {
  query: string;
  totalMatches: number;
  isPartialIndex: boolean;
  indexedCount: number;
  totalSourceCount: number;
  actions: SearchMatch[];
  screens: SearchMatch[];
  data: SearchMatch[];
  recents: SearchMatch[];
}

export interface RecentSearchEntry {
  id: string;
  docId: string;
  title: string;
  subtitle?: string;
  group: SearchGroupKey;
  kind: string;
  tone: SearchTone;
  icon: SearchIconKey;
  timestamp: number;
}
