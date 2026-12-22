import React, { useEffect } from 'react';
import { selectCurrentBusinessFromState, useAtriumSelector } from '../../../services/store';
import { normalizeBusinessCategory } from '../../../utils/staffRules';
import { SkeletonHomeView } from '../../ui/skeleton/StructuralSkeletons';
import type { HomeViewProps } from './CoreServiceHomeViews';

type HomeModuleLoader<T> = () => Promise<T>;

function createCachedLoader<T>(loader: HomeModuleLoader<T>): HomeModuleLoader<T> {
  let promise: Promise<T> | null = null;
  return () => {
    if (!promise) {
      promise = loader().catch((err) => {
        promise = null;
        throw err;
      });
    }
    return promise;
  };
}

const loadCoreServiceHomeViews = createCachedLoader(() => import('./CoreServiceHomeViews'));
const loadCoreBusinessHomeViews = createCachedLoader(() => import('./CoreBusinessHomeViews'));
const loadClinicalWorkshopHomeViews = createCachedLoader(() => import('./ClinicalWorkshopHomeViews'));
const loadFieldAdvisoryHomeViews = createCachedLoader(() => import('./FieldAdvisoryHomeViews'));

export function preloadCategoryHomeView(category = 'membership_session'): Promise<void> {
  const canonical = normalizeBusinessCategory(category);
  let loader: HomeModuleLoader<unknown>;
  switch (canonical) {
    case 'project_milestone':
    case 'rental_booking':
    case 'freelance_solo':
    case 'trading_commercial':
      loader = loadCoreBusinessHomeViews;
      break;
    case 'medical_clinic':
    case 'auto_garage':
    case 'real_estate':
    case 'manufacturing_production':
      loader = loadClinicalWorkshopHomeViews;
      break;
    case 'legal_accounting':
    case 'logistics_delivery':
    case 'construction_contractor':
    case 'agriculture_farming':
      loader = loadFieldAdvisoryHomeViews;
      break;
    case 'membership_session':
    case 'appointment_service':
    case 'pos_inventory':
    case 'education_cohort':
    default:
      loader = loadCoreServiceHomeViews;
      break;
  }
  return loader()
    .then(() => undefined)
    .catch(() => undefined);
}

const MembershipHomeView = React.lazy(() =>
  loadCoreServiceHomeViews().then((m) => ({ default: m.MembershipHomeView }))
);
const AppointmentHomeView = React.lazy(() =>
  loadCoreServiceHomeViews().then((m) => ({ default: m.AppointmentHomeView }))
);
const PosHomeView = React.lazy(() =>
  loadCoreServiceHomeViews().then((m) => ({ default: m.PosHomeView }))
);
const EducationHomeView = React.lazy(() =>
  loadCoreServiceHomeViews().then((m) => ({ default: m.EducationHomeView }))
);

const ProjectHomeView = React.lazy(() =>
  loadCoreBusinessHomeViews().then((m) => ({ default: m.ProjectHomeView }))
);
const VenueHomeView = React.lazy(() =>
  loadCoreBusinessHomeViews().then((m) => ({ default: m.VenueHomeView }))
);
const FreelanceHomeView = React.lazy(() =>
  loadCoreBusinessHomeViews().then((m) => ({ default: m.FreelanceHomeView }))
);
const TradingHomeView = React.lazy(() =>
  loadCoreBusinessHomeViews().then((m) => ({ default: m.TradingHomeView }))
);

const MedicalHomeView = React.lazy(() =>
  loadClinicalWorkshopHomeViews().then((m) => ({ default: m.MedicalHomeView }))
);
const AutoGarageHomeView = React.lazy(() =>
  loadClinicalWorkshopHomeViews().then((m) => ({ default: m.AutoGarageHomeView }))
);
const RealEstateHomeView = React.lazy(() =>
  loadClinicalWorkshopHomeViews().then((m) => ({ default: m.RealEstateHomeView }))
);
const ManufacturingHomeView = React.lazy(() =>
  loadClinicalWorkshopHomeViews().then((m) => ({ default: m.ManufacturingHomeView }))
);

const LegalHomeView = React.lazy(() =>
  loadFieldAdvisoryHomeViews().then((m) => ({ default: m.LegalHomeView }))
);
const LogisticsHomeView = React.lazy(() =>
  loadFieldAdvisoryHomeViews().then((m) => ({ default: m.LogisticsHomeView }))
);
const ContractorHomeView = React.lazy(() =>
  loadFieldAdvisoryHomeViews().then((m) => ({ default: m.ContractorHomeView }))
);
const AgricultureHomeView = React.lazy(() =>
  loadFieldAdvisoryHomeViews().then((m) => ({ default: m.AgricultureHomeView }))
);

const HomeSuspenseMountSignal: React.FC<{ onReady?: () => void }> = ({ onReady }) => {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  return null;
};

export interface CategoryHomeViewProps extends HomeViewProps {
  onHomeReady?: () => void;
}

export const CategoryHomeView: React.FC<CategoryHomeViewProps> = ({ onHomeReady, ...props }) => {
  const currentBusiness = useAtriumSelector(selectCurrentBusinessFromState);
  const category = normalizeBusinessCategory(currentBusiness?.category || 'membership_session');

  const renderHomeForCategory = () => {
    switch (category) {
      case 'membership_session':
        return <MembershipHomeView {...props} />;
      case 'appointment_service':
        return <AppointmentHomeView {...props} />;
      case 'pos_inventory':
        return <PosHomeView {...props} />;
      case 'education_cohort':
        return <EducationHomeView {...props} />;
      case 'project_milestone':
        return <ProjectHomeView {...props} />;
      case 'rental_booking':
        return <VenueHomeView {...props} />;
      case 'freelance_solo':
        return <FreelanceHomeView {...props} />;
      case 'trading_commercial':
        return <TradingHomeView {...props} />;
      case 'medical_clinic':
        return <MedicalHomeView {...props} />;
      case 'auto_garage':
        return <AutoGarageHomeView {...props} />;
      case 'real_estate':
        return <RealEstateHomeView {...props} />;
      case 'manufacturing_production':
        return <ManufacturingHomeView {...props} />;
      case 'legal_accounting':
        return <LegalHomeView {...props} />;
      case 'logistics_delivery':
        return <LogisticsHomeView {...props} />;
      case 'construction_contractor':
        return <ContractorHomeView {...props} />;
      case 'agriculture_farming':
        return <AgricultureHomeView {...props} />;
      default:
        return <MembershipHomeView {...props} />;
    }
  };

  return (
    <React.Suspense fallback={<SkeletonHomeView category={category} />}>
      {renderHomeForCategory()}
      {onHomeReady ? <HomeSuspenseMountSignal onReady={onHomeReady} /> : null}
    </React.Suspense>
  );
};
