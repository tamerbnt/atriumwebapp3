import React from 'react';
import type { ActiveScreen } from '../../../services/store';
import { DashboardPod } from '../dashboard';
import { useTranslation } from '../../../utils/useTranslation';
import { getHomeStrings } from './homeLocalization';
import { useHomeAccess, useHomeSetupState } from './HomeShell';

export interface HomeOperationalRowProps {
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  rightControls?: React.ReactNode;
  footer?: React.ReactNode;
  displacedPriorityCard?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

function getCardSpanClass(index: number, total: number): string {
  if (total <= 1) return 'col-span-1 md:col-span-6';
  if (total === 2) return 'col-span-1 md:col-span-3';
  if (total === 3) {
    return index === 2
      ? 'col-span-1 md:col-span-6 lg:col-span-2'
      : 'col-span-1 md:col-span-3 lg:col-span-2';
  }
  if (total === 4) return 'col-span-1 md:col-span-3';
  if (total === 5) {
    if (index < 3) {
      return 'col-span-1 md:col-span-3 lg:col-span-2';
    }
    return index === 3
      ? 'col-span-1 md:col-span-3 lg:col-span-3'
      : 'col-span-1 md:col-span-6 lg:col-span-3';
  }
  if (total === 6) {
    return 'col-span-1 md:col-span-3 lg:col-span-2';
  }

  // Balanced 1..7+ cards for both md (6-col: pairs + optional trailing full-width) and lg (6-col: 3-up or 2-up)
  const mdSpan =
    total % 2 === 1 && index === total - 1 ? 'md:col-span-6' : 'md:col-span-3';
  const rem = total % 3;
  const lgTwoUpStart = rem === 1 ? total - 4 : rem === 2 ? total - 2 : total;
  const lgSpan = index >= lgTwoUpStart ? 'lg:col-span-3' : 'lg:col-span-2';
  return `col-span-1 ${mdSpan} ${lgSpan}`;
}

export const HomeOperationalRow: React.FC<HomeOperationalRowProps> = ({
  title,
  icon,
  badge,
  rightControls,
  footer,
  displacedPriorityCard,
  children,
  className = '',
}) => {
  const { language } = useTranslation();
  const strings = getHomeStrings(language);
  const { canAccessScreen } = useHomeAccess();
  const { isHeroSetupActive } = useHomeSetupState();

  const baseChildren = React.Children.toArray(children);
  const combinedChildren =
    isHeroSetupActive && displacedPriorityCard
      ? [displacedPriorityCard, ...baseChildren]
      : baseChildren;

  const validChildren = combinedChildren
    .filter(Boolean)
    .filter((child) => {
      if (
        React.isValidElement<{
          config?: { targetScreen?: ActiveScreen };
          targetScreen?: ActiveScreen;
        }>(child)
      ) {
        const target = child.props?.config?.targetScreen || child.props?.targetScreen;
        if (target && !canAccessScreen(target)) {
          return false;
        }
      }
      return true;
    });
  const total = validChildren.length;

  if (total === 0) {
    return null;
  }

  return (
    <DashboardPod
      title={title || strings.operationalModulesTitle}
      icon={icon}
      badge={badge}
      rightControls={rightControls}
      className={`!bg-[var(--pod)] ${className}`}
    >
      <div
        data-testid="home-row-operations"
        className="grid grid-cols-1 md:grid-cols-6 gap-[var(--card-gap,12px)] auto-rows-fr items-stretch min-w-0"
      >
        {validChildren.map((child, idx) => {
          const spanClass = getCardSpanClass(idx, total);
          if (React.isValidElement<{ className?: string }>(child)) {
            return React.cloneElement(child, {
              key: child.key || `op-card-${idx}`,
              className: `${child.props.className || ''} ${spanClass}`.trim(),
            });
          }
          return (
            <div key={`op-wrap-${idx}`} className={spanClass}>
              {child}
            </div>
          );
        })}
      </div>
      {footer ? <div className="pt-[var(--s1,4px)]">{footer}</div> : null}
    </DashboardPod>
  );
};

