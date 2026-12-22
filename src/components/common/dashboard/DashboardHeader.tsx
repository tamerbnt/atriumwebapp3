import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { showToast } from '../../../services/store';
import { useTranslation } from '../../../utils/useTranslation';
import { resolveScreenTitle } from '../../../utils/screenTitles';
import { ExportIconButton } from '../../ui/kinetic/ExportIconButton';

export interface DashboardHeaderProps {
  title?: string;
  subtitle?: string;
  categoryName?: string;
  onAddMember?: () => void;
  addMemberLabel?: string;
  onRefreshDemoData?: () => void;
  onResetDemoData?: () => void;
  onExportReport?: () => void;
  exportFileName?: string;
  extraActions?: React.ReactNode;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  title,
  onExportReport,
  extraActions,
}) => {
  const { language } = useTranslation();

  const displayTitle =
    title || resolveScreenTitle('membership_session', 'dashboard', language);

  const handleExport = async () => {
    if (onExportReport) {
      await Promise.resolve(onExportReport());
    }
    await new Promise((r) => setTimeout(r, 320));
    showToast({
      type: 'info',
      title:
        language === 'ar'
          ? 'تصدير التقرير'
          : language === 'fr'
          ? 'Export Rapport'
          : 'Report Export',
      message:
        language === 'ar'
          ? 'تم إنشاء التقرير'
          : language === 'fr'
          ? 'Rapport généré'
          : 'Report generated',
    });
  };

  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 min-w-0 max-w-full">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-4 min-w-0">
          <div
            data-sq="tile-lg"
            data-sq-border="solid"
            className="w-[var(--ph-tile,48px)] h-[var(--ph-tile,48px)] rounded-[var(--r-tile-lg,15px)] bg-[var(--tile)] flex items-center justify-center text-[var(--ink)] shrink-0"
          >
            <LayoutGrid size={20} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="t-page text-[var(--ink)] truncate">
              {displayTitle}
            </h1>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap min-w-0 max-w-full">
        {extraActions}
        <ExportIconButton
          id="dash-header-export-btn"
          data-guide-action="dashboard-export"
          size={40}
          language={language}
          onPress={handleExport}
          aria-label={language === 'ar' ? 'تصدير التقرير' : language === 'fr' ? 'Exporter le rapport' : 'Export report'}
          title={language === 'ar' ? 'تصدير التقرير' : language === 'fr' ? 'Exporter le rapport' : 'Export report'}
        />
      </div>
    </div>
  );
};
