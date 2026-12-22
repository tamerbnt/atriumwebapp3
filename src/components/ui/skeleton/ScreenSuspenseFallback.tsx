import React from 'react';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import {
  SkeletonHomeView,
  SkeletonDashboardGym,
  SkeletonDashboardSalon,
  SkeletonDashboardPos,
  SkeletonDashboardEducation,
  SkeletonDashboardMedical,
  SkeletonDashboardGarage,
  SkeletonDashboardRealEstate,
  SkeletonDashboardManufacturing,
  SkeletonDashboardLegal,
  SkeletonDashboardLogistics,
  SkeletonDashboardContractor,
  SkeletonDashboardAgriculture,
  SkeletonDashboardFreelance,
  SkeletonDashboardVenue,
  SkeletonDashboardTrading,
  SkeletonDashboardProject,
  SkeletonSchedulerView,
  SkeletonPosRegister,
  SkeletonCalendarTimeline,
  SkeletonKanbanPipeline,
  SkeletonFinanceAudit,
  SkeletonCollectionScreen,
  SkeletonAnalytics,
  SkeletonSettingsView,
} from './StructuralSkeletons';

interface ScreenSuspenseFallbackProps {
  category?: string;
  screen?: string;
}

export const ScreenSuspenseFallback: React.FC<ScreenSuspenseFallbackProps> = ({
  category = 'membership_session',
  screen = 'home',
}) => {
  const normalizedCategory = normalizeBusinessCategory(category);

  if (screen === 'home') {
    return <SkeletonHomeView category={normalizedCategory} />;
  }

  if (screen === 'settings' || screen === 'preferences') {
    return <SkeletonSettingsView />;
  }

  // 1. Category Dashboards
  if (screen === 'dashboard' || screen.endsWith('_dashboard')) {
    switch (normalizedCategory) {
      case 'appointment_service':
        return <SkeletonDashboardSalon />;
      case 'pos_inventory':
        return <SkeletonDashboardPos />;
      case 'education_cohort':
        return <SkeletonDashboardEducation />;
      case 'medical_clinic':
        return <SkeletonDashboardMedical />;
      case 'auto_garage':
        return <SkeletonDashboardGarage />;
      case 'real_estate':
        return <SkeletonDashboardRealEstate />;
      case 'manufacturing_production':
        return <SkeletonDashboardManufacturing />;
      case 'legal_accounting':
        return <SkeletonDashboardLegal />;
      case 'logistics_delivery':
        return <SkeletonDashboardLogistics />;
      case 'construction_contractor':
        return <SkeletonDashboardContractor />;
      case 'agriculture_farming':
        return <SkeletonDashboardAgriculture />;
      case 'freelance_solo':
        return <SkeletonDashboardFreelance />;
      case 'rental_booking':
        return <SkeletonDashboardVenue />;
      case 'trading_commercial':
        return <SkeletonDashboardTrading />;
      case 'project_milestone':
        return <SkeletonDashboardProject />;
      case 'membership_session':
      default:
        return <SkeletonDashboardGym />;
    }
  }

  // 2. Schedulers, Agendas, Timetables
  if (
    screen === 'scheduler' ||
    screen === 'schedule' ||
    screen === 'agenda' ||
    screen === 'timetable' ||
    screen.includes('timetable') ||
    screen.includes('schedule')
  ) {
    return <SkeletonSchedulerView />;
  }

  // 3. POS Cash Register & Membership Pro Shop
  if (
    screen === 'register' ||
    screen === 'pos_register' ||
    (screen === 'shop' &&
      (normalizedCategory === 'pos_inventory' || normalizedCategory === 'membership_session'))
  ) {
    return <SkeletonPosRegister />;
  }

  // 4. Calendar Timeline
  if (screen === 'timeline' || screen === 'venue_timeline') {
    return <SkeletonCalendarTimeline />;
  }

  // 5. Analytics & BI Views
  if (screen === 'analytics' || screen === 'bi_reports' || screen.endsWith('_reports')) {
    return <SkeletonAnalytics />;
  }

  // 6. Finance & Billing Audits
  if (
    screen.includes('finance') ||
    screen.includes('billing') ||
    screen.includes('trust') ||
    screen.includes('payroll') ||
    screen.includes('ccp') ||
    screen.includes('expenses')
  ) {
    return <SkeletonFinanceAudit />;
  }

  // 7. Kanban Pipelines & Admissions
  if (
    screen.includes('kanban') ||
    screen.includes('admissions') ||
    screen.includes('deliverables') ||
    screen.includes('pipeline') ||
    screen.includes('queue')
  ) {
    return <SkeletonKanbanPipeline />;
  }

  // 8. Default Collection Grid & Table Screen
  return <SkeletonCollectionScreen />;
};
