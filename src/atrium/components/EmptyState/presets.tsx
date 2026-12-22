import React from 'react';
import {
  CalendarCheck2,
  ChevronDown,
  Filter,
  History,
  LockKeyhole,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Upload,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import type { EmptyStateProps } from './EmptyState';

export type EmptyStateLocale = 'fr' | 'en' | 'ar';

export type EmptyStateCopyKey =
  | 'empty_none_title'
  | 'empty_none_description'
  | 'empty_none_primary'
  | 'empty_none_secondary'
  | 'empty_none_hint'
  | 'empty_search_title'
  | 'empty_search_description'
  | 'empty_search_primary'
  | 'empty_search_secondary'
  | 'empty_tab_renewals_title'
  | 'empty_tab_renewals_description'
  | 'empty_tab_renewals_secondary'
  | 'empty_tab_renewals_hint'
  | 'empty_tab_generic_title'
  | 'empty_tab_generic_description'
  | 'empty_tab_generic_secondary'
  | 'empty_tab_generic_hint'
  | 'empty_filters_title'
  | 'empty_filters_description'
  | 'empty_filters_primary'
  | 'empty_filters_hint'
  | 'empty_error_title'
  | 'empty_error_description'
  | 'empty_error_primary'
  | 'empty_error_secondary'
  | 'empty_error_hint'
  | 'empty_error_hint_no_sync'
  | 'empty_forbidden_title'
  | 'empty_forbidden_description'
  | 'empty_forbidden_primary'
  | 'empty_forbidden_secondary'
  | 'empty_compact_checkins_title'
  | 'empty_compact_checkins_description'
  | 'empty_compact_checkins_action'
  | 'empty_compact_invoices_title'
  | 'empty_compact_invoices_description'
  | 'empty_compact_invoices_action';

export const EMPTY_STATE_COPY: Record<EmptyStateLocale, Record<EmptyStateCopyKey, string>> = {
  fr: {
    empty_none_title: 'Aucun adhérent pour le moment',
    empty_none_description:
      'Ajoutez votre premier adhérent pour suivre ses abonnements, ses accès au portique et ses renouvellements.',
    empty_none_primary: 'Ajouter Adhérent',
    empty_none_secondary: 'Importer un fichier',
    empty_none_hint: 'Format accepté : .csv · ID, nom, téléphone, formule',

    empty_search_title: 'Aucun résultat pour « {query} »',
    empty_search_description:
      'Vérifiez l’orthographe, ou essayez un ID, un téléphone ou une adresse e-mail.',
    empty_search_primary: 'Effacer la recherche',
    empty_search_secondary: 'Ajouter « {query} »',

    empty_tab_renewals_title: 'Aucun renouvellement à prévoir',
    empty_tab_renewals_description:
      'Tous les abonnements actifs ont plus de 14 jours devant eux.',
    empty_tab_renewals_secondary: 'Voir tous les adhérents',
    empty_tab_renewals_hint: 'Prochaine échéance · {date} · {name} ({days}j)',

    empty_tab_generic_title: 'Aucun adhérent dans cet onglet',
    empty_tab_generic_description: 'Aucun adhérent sur {site} ne correspond à cet onglet.',
    empty_tab_generic_secondary: 'Voir tous les adhérents',
    empty_tab_generic_hint: '{total} adhérents sur {site}',

    empty_filters_title: 'Aucun adhérent ne correspond',
    empty_filters_description: 'Aucun adhérent sur {site} avec les filtres actuels.',
    empty_filters_primary: 'Réinitialiser les filtres',
    empty_filters_hint: '{total} adhérents sur {site} · {filters}',

    empty_error_title: 'Impossible de charger la liste',
    empty_error_description:
      'Le serveur ne répond pas. Vos adhérents ne sont pas perdus, rien n’a été modifié.',
    empty_error_primary: 'Réessayer',
    empty_error_secondary: 'Signaler le problème',
    empty_error_hint: 'Code {status} · dernière synchronisation {lastSync}',
    empty_error_hint_no_sync: 'Code {status}',

    empty_forbidden_title: 'Accès limité à ce site',
    empty_forbidden_description:
      'Votre compte n’a pas accès aux adhérents de {site}. Demandez l’accès à un administrateur.',
    empty_forbidden_primary: 'Demander l’accès',
    empty_forbidden_secondary: 'Changer de site',

    empty_compact_checkins_title: 'Aucun passage enregistré',
    empty_compact_checkins_description:
      'Les entrées au portique de {name} apparaîtront ici.',
    empty_compact_checkins_action: 'Enregistrer une présence',

    empty_compact_invoices_title: 'Aucune facture',
    empty_compact_invoices_description:
      'Les ventes et paiements de ce membre apparaîtront ici.',
    empty_compact_invoices_action: 'Nouvelle vente',
  },
  en: {
    empty_none_title: 'No members yet',
    empty_none_description:
      'Add your first member to track subscriptions, turnstile access, and renewals.',
    empty_none_primary: 'Add Member',
    empty_none_secondary: 'Import a file',
    empty_none_hint: 'Accepted format: .csv · ID, name, phone, plan',

    empty_search_title: 'No results for “{query}”',
    empty_search_description:
      'Check the spelling, or try an ID, phone number, or email address.',
    empty_search_primary: 'Clear search',
    empty_search_secondary: 'Add “{query}”',

    empty_tab_renewals_title: 'No upcoming renewals',
    empty_tab_renewals_description:
      'All active memberships have more than 14 days remaining.',
    empty_tab_renewals_secondary: 'View all members',
    empty_tab_renewals_hint: 'Next expiry · {date} · {name} ({days}d)',

    empty_tab_generic_title: 'No members in this tab',
    empty_tab_generic_description: 'No members at {site} match this view.',
    empty_tab_generic_secondary: 'View all members',
    empty_tab_generic_hint: '{total} members at {site}',

    empty_filters_title: 'No matching members',
    empty_filters_description: 'No members at {site} match the current filters.',
    empty_filters_primary: 'Reset filters',
    empty_filters_hint: '{total} members at {site} · {filters}',

    empty_error_title: 'Unable to load list',
    empty_error_description:
      'The server is not responding. Your members are safe and nothing was changed.',
    empty_error_primary: 'Retry',
    empty_error_secondary: 'Report issue',
    empty_error_hint: 'Code {status} · last sync {lastSync}',
    empty_error_hint_no_sync: 'Code {status}',

    empty_forbidden_title: 'Access restricted for this site',
    empty_forbidden_description:
      'Your account does not have access to members at {site}. Request access from an administrator.',
    empty_forbidden_primary: 'Request access',
    empty_forbidden_secondary: 'Switch site',

    empty_compact_checkins_title: 'No check-ins recorded',
    empty_compact_checkins_description: 'Turnstile entries for {name} will appear here.',
    empty_compact_checkins_action: 'Record check-in',

    empty_compact_invoices_title: 'No invoices',
    empty_compact_invoices_description: 'Sales and payments for this member will appear here.',
    empty_compact_invoices_action: 'New sale',
  },
  ar: {
    empty_none_title: 'لا يوجد مشتركون حتى الآن',
    empty_none_description:
      'أضف أول مشترك لمتابعة الاشتراكات والدخول عبر البوابة والتجديدات.',
    empty_none_primary: 'إضافة مشترك',
    empty_none_secondary: 'استيراد ملف',
    empty_none_hint: 'الصيغة المقبولة: .csv · المعرف، الاسم، الهاتف، الباقة',

    empty_search_title: 'لا توجد نتائج لـ «{query}»',
    empty_search_description: 'تحقق من الإملاء، أو جرب المعرف أو رقم الهاتف أو البريد الإلكتروني.',
    empty_search_primary: 'مسح البحث',
    empty_search_secondary: 'إضافة «{query}»',

    empty_tab_renewals_title: 'لا توجد تجديدات قادمة',
    empty_tab_renewals_description: 'جميع الاشتراكات النشطة يتبقى لها أكثر من 14 يوماً.',
    empty_tab_renewals_secondary: 'عرض كل المشتركين',
    empty_tab_renewals_hint: 'الاستحقاق القادم · {date} · {name} ({days} يوم)',

    empty_tab_generic_title: 'لا يوجد مشتركون في هذا التبويب',
    empty_tab_generic_description: 'لا يوجد مشتركون في {site} ضمن هذا العرض.',
    empty_tab_generic_secondary: 'عرض كل المشتركين',
    empty_tab_generic_hint: '{total} مشترك في {site}',

    empty_filters_title: 'لا يوجد مشتركون مطابقون',
    empty_filters_description: 'لا يوجد مشتركون في {site} وفق الفلاتر الحالية.',
    empty_filters_primary: 'إعادة ضبط الفلاتر',
    empty_filters_hint: '{total} مشترك في {site} · {filters}',

    empty_error_title: 'تعذر تحميل القائمة',
    empty_error_description:
      'الخادم لا يستجيب. بيانات المشتركين محفوظة ولم يتم تعديل أي شيء.',
    empty_error_primary: 'إعادة المحاولة',
    empty_error_secondary: 'الإبلاغ عن مشكلة',
    empty_error_hint: 'الرمز {status} · آخر مزامنة {lastSync}',
    empty_error_hint_no_sync: 'الرمز {status}',

    empty_forbidden_title: 'الوصول محدود لهذا الموقع',
    empty_forbidden_description:
      'حسابك لا يملك صلاحية الوصول إلى مشتركي {site}. اطلب الصلاحية من المسؤول.',
    empty_forbidden_primary: 'طلب الصلاحية',
    empty_forbidden_secondary: 'تغيير الموقع',

    empty_compact_checkins_title: 'لا توجد عمليات دخول مسجلة',
    empty_compact_checkins_description: 'ستظهر عمليات دخول {name} عبر البوابة هنا.',
    empty_compact_checkins_action: 'تسجيل حضور',

    empty_compact_invoices_title: 'لا توجد فواتير',
    empty_compact_invoices_description: 'ستظهر مبيعات ومدفوعات هذا المشترك هنا.',
    empty_compact_invoices_action: 'عملية بيع جديدة',
  },
};

export function interpolateCopy(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`
  );
}

function getCopy(
  key: EmptyStateCopyKey,
  locale: EmptyStateLocale = 'fr',
  vars?: Record<string, string | number>,
  translate?: (key: EmptyStateCopyKey, vars?: Record<string, string | number>) => string
): string {
  if (translate) return translate(key, vars);
  const deck = EMPTY_STATE_COPY[locale] ?? EMPTY_STATE_COPY.fr;
  return interpolateCopy(deck[key], vars);
}

export const EMPTY_STATE_ICONS = {
  UserPlus: () => <UserPlus size={20} strokeWidth={1.8} aria-hidden="true" />,
  MagnifyingGlass: () => <Search size={20} strokeWidth={1.8} aria-hidden="true" />,
  CalendarCheck: () => <CalendarCheck2 size={20} strokeWidth={1.8} aria-hidden="true" />,
  Funnel: () => <Filter size={20} strokeWidth={1.8} aria-hidden="true" />,
  WifiSlash: () => <WifiOff size={20} strokeWidth={1.8} aria-hidden="true" />,
  LockKey: () => <LockKeyhole size={20} strokeWidth={1.8} aria-hidden="true" />,
  ClockCounterClockwise: () => <History size={20} strokeWidth={1.8} aria-hidden="true" />,
  Receipt: () => <Receipt size={20} strokeWidth={1.8} aria-hidden="true" />,
  Plus: () => <Plus size={16} strokeWidth={2} aria-hidden="true" />,
  UploadSimple: () => <Upload size={16} strokeWidth={2} aria-hidden="true" />,
  X: () => <X size={16} strokeWidth={2} aria-hidden="true" />,
  ArrowClockwise: () => <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />,
  CaretDown: () => <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />,
};

export type EmptyStateHandlers = {
  retry?: () => void;
  clearSearch?: () => void;
  addMember?: (prefillName?: string) => void;
  importFile?: () => void;
  resetFilters?: () => void;
  showAll?: () => void;
  requestAccess?: () => void;
  changeSite?: () => void;
  report?: () => void;
};

export type EmptyStateContext = {
  error?: { status: number; lastSync?: string };
  forbidden?: { site: string };
  total: number;
  results: number;
  query?: string;
  tab?: string;
  filters?: string[];
  site: string;
  nextExpiry?: { date: string; name: string; days: number };
  handlers: EmptyStateHandlers;
  locale?: EmptyStateLocale;
  translate?: (key: EmptyStateCopyKey, vars?: Record<string, string | number>) => string;
};

/**
 * Resolves the canonical EmptyStateProps for a collection view.
 * Priority (first match wins):
 *   error -> forbidden -> total === 0 -> query with results === 0 -> tab/filters with results === 0.
 * Returns undefined when results > 0 (and no error/forbidden).
 */
export function resolveEmptyState(context: EmptyStateContext): EmptyStateProps | undefined {
  const {
    error,
    forbidden,
    total,
    results,
    query,
    tab,
    filters,
    site,
    nextExpiry,
    handlers,
    locale = 'fr',
    translate,
  } = context;

  // 1. Error state
  if (error) {
    return {
      variant: 'island',
      tone: 'error',
      icon: <EMPTY_STATE_ICONS.WifiSlash />,
      title: getCopy('empty_error_title', locale, undefined, translate),
      description: getCopy('empty_error_description', locale, undefined, translate),
      primaryAction: {
        label: getCopy('empty_error_primary', locale, undefined, translate),
        icon: <EMPTY_STATE_ICONS.ArrowClockwise />,
        onClick: handlers.retry,
      },
      secondaryAction: handlers.report
        ? {
            label: getCopy('empty_error_secondary', locale, undefined, translate),
            onClick: handlers.report,
          }
        : undefined,
      hint: error.lastSync
        ? getCopy('empty_error_hint', locale, { status: error.status, lastSync: error.lastSync }, translate)
        : getCopy('empty_error_hint_no_sync', locale, { status: error.status }, translate),
      autoFocusPrimary: true,
    };
  }

  // 2. Forbidden state
  if (forbidden) {
    return {
      variant: 'island',
      tone: 'warning',
      icon: <EMPTY_STATE_ICONS.LockKey />,
      title: getCopy('empty_forbidden_title', locale, undefined, translate),
      description: getCopy(
        'empty_forbidden_description',
        locale,
        { site: forbidden.site || site },
        translate
      ),
      primaryAction: {
        label: getCopy('empty_forbidden_primary', locale, undefined, translate),
        onClick: handlers.requestAccess,
      },
      secondaryAction: handlers.changeSite
        ? {
            label: getCopy('empty_forbidden_secondary', locale, undefined, translate),
            icon: <EMPTY_STATE_ICONS.CaretDown />,
            onClick: handlers.changeSite,
          }
        : undefined,
    };
  }

  // 3. No records at all (hero state)
  if (total === 0) {
    return {
      variant: 'island',
      tone: 'neutral',
      width: 500,
      icon: <EMPTY_STATE_ICONS.UserPlus />,
      title: getCopy('empty_none_title', locale, undefined, translate),
      description: getCopy('empty_none_description', locale, undefined, translate),
      primaryAction: {
        label: getCopy('empty_none_primary', locale, undefined, translate),
        icon: <EMPTY_STATE_ICONS.Plus />,
        onClick: () => handlers.addMember?.(),
      },
      secondaryAction: handlers.importFile
        ? {
            label: getCopy('empty_none_secondary', locale, undefined, translate),
            icon: <EMPTY_STATE_ICONS.UploadSimple />,
            onClick: handlers.importFile,
          }
        : undefined,
      hint: getCopy('empty_none_hint', locale, undefined, translate),
    };
  }

  // Return nothing when results > 0
  if (results > 0) {
    return undefined;
  }

  // 4. Search query with 0 results
  const trimmedQuery = (query ?? '').trim();
  if (trimmedQuery.length > 0) {
    return {
      variant: 'island',
      tone: 'neutral',
      icon: <EMPTY_STATE_ICONS.MagnifyingGlass />,
      title: getCopy('empty_search_title', locale, { query: trimmedQuery }, translate),
      description: getCopy('empty_search_description', locale, { query: trimmedQuery }, translate),
      primaryAction: {
        label: getCopy('empty_search_primary', locale, undefined, translate),
        icon: <EMPTY_STATE_ICONS.X />,
        onClick: handlers.clearSearch,
      },
      secondaryAction: handlers.addMember
        ? {
            label: getCopy('empty_search_secondary', locale, { query: trimmedQuery }, translate),
            icon: <EMPTY_STATE_ICONS.Plus />,
            onClick: () => handlers.addMember?.(trimmedQuery),
          }
        : undefined,
    };
  }

  // 5. Filters or tab with 0 results
  const hasFilters = Boolean(filters && filters.length > 0);
  if (hasFilters) {
    return {
      variant: 'island',
      tone: 'neutral',
      icon: <EMPTY_STATE_ICONS.Funnel />,
      title: getCopy('empty_filters_title', locale, undefined, translate),
      description: getCopy('empty_filters_description', locale, { site }, translate),
      primaryAction: {
        label: getCopy('empty_filters_primary', locale, undefined, translate),
        onClick: handlers.resetFilters,
      },
      hint: getCopy(
        'empty_filters_hint',
        locale,
        { total, site, filters: (filters ?? []).join(' · ') },
        translate
      ),
    };
  }

  if (tab === 'renewals') {
    return {
      variant: 'island',
      tone: 'positive',
      icon: <EMPTY_STATE_ICONS.CalendarCheck />,
      title: getCopy('empty_tab_renewals_title', locale, undefined, translate),
      description: getCopy('empty_tab_renewals_description', locale, undefined, translate),
      secondaryAction: {
        label: getCopy('empty_tab_renewals_secondary', locale, undefined, translate),
        onClick: handlers.showAll,
      },
      hint: nextExpiry
        ? getCopy(
            'empty_tab_renewals_hint',
            locale,
            { date: nextExpiry.date, name: nextExpiry.name, days: nextExpiry.days },
            translate
          )
        : undefined,
    };
  }

  if (tab) {
    return {
      variant: 'island',
      tone: 'neutral',
      icon: <EMPTY_STATE_ICONS.Funnel />,
      title: getCopy('empty_tab_generic_title', locale, undefined, translate),
      description: getCopy('empty_tab_generic_description', locale, { site }, translate),
      secondaryAction: {
        label: getCopy('empty_tab_generic_secondary', locale, undefined, translate),
        onClick: handlers.showAll,
      },
      hint: getCopy('empty_tab_generic_hint', locale, { total, site }, translate),
    };
  }

  // Fallback when results === 0 and total > 0 without explicit tab/filter metadata
  return {
    variant: 'island',
    tone: 'neutral',
    icon: <EMPTY_STATE_ICONS.Funnel />,
    title: getCopy('empty_filters_title', locale, undefined, translate),
    description: getCopy('empty_filters_description', locale, { site }, translate),
    primaryAction: {
      label: getCopy('empty_filters_primary', locale, undefined, translate),
      onClick: handlers.resetFilters ?? handlers.showAll,
    },
  };
}

export function resolveCompactCheckinsEmptyState(params: {
  name: string;
  onAction?: () => void;
  locale?: EmptyStateLocale;
  translate?: (key: EmptyStateCopyKey, vars?: Record<string, string | number>) => string;
}): EmptyStateProps {
  const { name, onAction, locale = 'fr', translate } = params;
  return {
    variant: 'compact',
    tone: 'neutral',
    icon: <EMPTY_STATE_ICONS.ClockCounterClockwise />,
    title: getCopy('empty_compact_checkins_title', locale, undefined, translate),
    description: getCopy('empty_compact_checkins_description', locale, { name }, translate),
    secondaryAction: onAction
      ? {
          label: getCopy('empty_compact_checkins_action', locale, undefined, translate),
          onClick: onAction,
        }
      : undefined,
  };
}

export function resolveCompactInvoicesEmptyState(params: {
  onAction?: () => void;
  locale?: EmptyStateLocale;
  translate?: (key: EmptyStateCopyKey, vars?: Record<string, string | number>) => string;
}): EmptyStateProps {
  const { onAction, locale = 'fr', translate } = params;
  return {
    variant: 'compact',
    tone: 'neutral',
    icon: <EMPTY_STATE_ICONS.Receipt />,
    title: getCopy('empty_compact_invoices_title', locale, undefined, translate),
    description: getCopy('empty_compact_invoices_description', locale, undefined, translate),
    secondaryAction: onAction
      ? {
          label: getCopy('empty_compact_invoices_action', locale, undefined, translate),
          icon: <EMPTY_STATE_ICONS.Plus />,
          onClick: onAction,
        }
      : undefined,
  };
}
