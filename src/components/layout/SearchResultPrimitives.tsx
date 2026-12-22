import React from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart2,
  Briefcase,
  Building2,
  Calendar,
  Car,
  Check,
  CheckSquare,
  CreditCard,
  Eye,
  Factory,
  FileText,
  Focus,
  Globe,
  GraduationCap,
  History,
  Home,
  Kanban,
  Layers,
  Layout,
  LayoutDashboard,
  Package,
  Pencil,
  Play,
  Plus,
  Printer,
  Scale,
  Settings,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Sun,
  Tractor,
  Truck,
  User,
  Users,
  Zap,
} from 'lucide-react';
import type { SupportedLanguage } from '../../types/index';
import type {
  QuickActionVerb,
  SearchGroupKey,
  SearchIconKey,
  SearchMatch,
  SearchTone,
} from '../../utils/search/searchTypes';

export const HighlightText: React.FC<{
  text: string;
  ranges?: Array<[number, number]>;
}> = React.memo(({ text, ranges }) => {
  if (!ranges || ranges.length === 0) {
    return <>{text}</>;
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;

  for (let i = 0; i < ranges.length; i++) {
    const [start, end] = ranges[i];
    if (start > cursor) {
      parts.push(<React.Fragment key={`t-${cursor}`}>{text.slice(cursor, start)}</React.Fragment>);
    }
    if (end > start) {
      parts.push(
        <mark
          key={`m-${start}-${end}`}
          className="bg-[color-mix(in_srgb,var(--brand-fill)_18%,transparent)] text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] rounded-[3px] px-[1.5px] font-semibold"
        >
          {text.slice(start, end)}
        </mark>
      );
    }
    cursor = Math.max(cursor, end);
  }

  if (cursor < text.length) {
    parts.push(<React.Fragment key={`tail-${cursor}`}>{text.slice(cursor)}</React.Fragment>);
  }

  return <>{parts}</>;
});
HighlightText.displayName = 'HighlightText';

export function renderSearchEntityIcon(icon: SearchIconKey, size = 20): React.ReactNode {
  const props = { size, strokeWidth: 1.8, 'aria-hidden': true as const };
  switch (icon) {
    case 'home':
      return <Home {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'dashboard':
      return <LayoutDashboard {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'users':
      return <Users {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'user':
      return <User {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'calendar':
      return <Calendar {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'shopping_bag':
      return <ShoppingBag {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'package':
      return <Package {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'credit_card':
      return <CreditCard {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'file_text':
      return <FileText {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'history':
      return <History {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'settings':
      return <Settings {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'staff':
      return <Users {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'tasks':
      return <CheckSquare {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'website':
      return <Globe {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'bi':
      return <BarChart2 {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'truck':
      return <Truck {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'car':
      return <Car {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'building':
      return <Building2 {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'factory':
      return <Factory {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'scale':
      return <Scale {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'tractor':
      return <Tractor {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'stethoscope':
      return <Stethoscope {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'graduation_cap':
      return <GraduationCap {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'briefcase':
      return <Briefcase {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'kanban':
      return <Kanban {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'theme':
      return <Sun {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'globe':
      return <Globe {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'layers':
      return <Layers {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'focus':
      return <Focus {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'layout':
      return <Layout {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'plus':
      return <Plus {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'play':
      return <Play {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'check':
      return <Check {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'printer':
      return <Printer {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    case 'zap':
      return <Zap {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
    default:
      return <Activity {...props} size={20} strokeWidth={1.8} aria-hidden="true" />;
  }
}

export function renderTrailingVerbIcon(verb: QuickActionVerb, size = 16): React.ReactNode {
  const props = { size, strokeWidth: 2, 'aria-hidden': true as const };
  switch (verb) {
    case 'inspect':
      return <Eye {...props} />;
    case 'edit':
      return <Pencil {...props} />;
    case 'sell':
      return <ShoppingBag {...props} />;
    case 'new_task':
      return <CheckSquare {...props} />;
    case 'complete_task':
      return <Check {...props} />;
    case 'print':
      return <Printer {...props} />;
    case 'run':
    default:
      return <ArrowUpRight {...props} />;
  }
}

export function getToneTileClasses(tone: SearchTone, isSelected: boolean): string {
  if (isSelected) {
    switch (tone) {
      case 'blue':
        return 'bg-[var(--info-fg)] text-[var(--info-bg)]';
      case 'emerald':
        return 'bg-[var(--ok-fg)] text-[var(--ok-bg)]';
      case 'amber':
        return 'bg-[var(--warn-fg)] text-[var(--warn-bg)]';
      case 'brand':
        return 'bg-[var(--pri)] text-[var(--on-pri)]';
      case 'neutral':
      default:
        return 'bg-[var(--ink)] text-[var(--card)]';
    }
  }

  switch (tone) {
    case 'brand':
      return 'bg-[var(--atr-hl)] text-[var(--brand-text)]';
    case 'blue':
      return 'bg-[var(--info-bg)] text-[var(--info-fg)]';
    case 'emerald':
      return 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
    case 'amber':
      return 'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
    case 'neutral':
    default:
      return 'bg-[var(--tile)] text-[var(--muted)]';
  }
}

export function getGroupHeaderMeta(
  group: SearchGroupKey | 'recents',
  language: SupportedLanguage
): {
  label: string;
  dotClass: string;
  labelClass: string;
  pillClass: string;
} {
  if (group === 'recents') {
    return {
      label: language === 'ar' ? 'عمليات البحث الأخيرة' : language === 'fr' ? 'Récents' : 'Recent',
      dotClass: 'bg-[var(--muted)]',
      labelClass: 'text-[var(--muted)]',
      pillClass: 'bg-[var(--chip)] text-[var(--muted)]',
    };
  }
  if (group === 'actions') {
    return {
      label:
        language === 'ar'
          ? 'إجراءات سريعة'
          : language === 'fr'
          ? 'Actions rapides'
          : 'Quick Actions',
      dotClass: 'bg-[var(--pri)]',
      labelClass: 'text-[var(--brand-text)]',
      pillClass: 'bg-[var(--atr-hl)] text-[var(--brand-text)]',
    };
  }
  if (group === 'screens') {
    return {
      label: language === 'ar' ? 'الشاشات' : language === 'fr' ? 'Écrans' : 'Screens',
      dotClass: 'bg-[var(--info-fg)]',
      labelClass: 'text-[var(--info-fg)]',
      pillClass: 'bg-[var(--info-bg)] text-[var(--info-fg)]',
    };
  }
  return {
    label:
      language === 'ar'
        ? 'بيانات النشاط'
        : language === 'fr'
        ? 'Données du secteur'
        : 'Category Data',
    dotClass: 'bg-[var(--ok-fg)]',
    labelClass: 'text-[var(--ok-fg)]',
    pillClass: 'bg-[var(--ok-bg)] text-[var(--ok-fg)]',
  };
}

export function getTrailingActionTooltip(
  match: SearchMatch,
  language: SupportedLanguage
): string {
  const ta = match.doc.trailingAction;
  if (!ta) return '';
  if (language === 'ar') return ta.labelAr;
  if (language === 'fr') return ta.labelFr;
  return ta.labelEn;
}
