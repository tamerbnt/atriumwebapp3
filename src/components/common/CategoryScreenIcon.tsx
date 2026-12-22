import React from 'react';
import {
  Activity,
  Award,
  BarChart2,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Columns3,
  CreditCard,
  DoorOpen,
  Factory,
  FileCheck,
  FileText,
  Globe,
  GraduationCap,
  HardHat,
  History,
  Key,
  Landmark,
  Layers,
  LayoutDashboard,
  Lock,
  Package,
  Receipt,
  Scale,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
  Stethoscope,
  Truck,
  UserCheck,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface CategoryScreenIconProps {
  iconKey: string;
  screenId?: string;
  category?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

const ICON_KEY_MAP: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  history: History,
  tasks: ClipboardCheck,
  website: Globe,
  bi: BarChart2,
  staff: UserCheck,
  settings: Settings,
  users: Users,
  calendar: Calendar,
  shopping_bag: ShoppingBag,
  activity: Activity,
  credit_card: CreditCard,
  file_text: FileText,
  package: Package,
  kanban: Columns3,
  check: CheckCircle2,
  sparkles: Sparkles,
  layers: Layers,
  door: DoorOpen,
  graduation: GraduationCap,
  award: Award,
  clock: Clock,
  truck: Truck,
  building: Building2,
  stethoscope: Stethoscope,
  file_check: FileCheck,
  wrench: Wrench,
  car: Car,
  key: Key,
  receipt: Receipt,
  factory: Factory,
  clipboard: ClipboardList,
  shield: ShieldCheck,
  scale: Scale,
  lock: Lock,
  hardhat: HardHat,
  landmark: Landmark,
  sprout: Sprout,
};

export function resolveCategoryScreenIconComponent(iconKey: string): LucideIcon {
  return ICON_KEY_MAP[iconKey] || FileText;
}

export function renderCategoryScreenIcon({
  iconKey,
  size = 20,
  strokeWidth = 1.8,
  className,
}: CategoryScreenIconProps): React.ReactNode {
  const IconComponent = resolveCategoryScreenIconComponent(iconKey);
  return (
    <IconComponent
      size={size}
      strokeWidth={strokeWidth}
      color="currentColor"
      fill="none"
      aria-hidden="true"
      className={className}
    />
  );
}

export const CategoryScreenIcon: React.FC<CategoryScreenIconProps> = (props) => {
  return <>{renderCategoryScreenIcon(props)}</>;
};

export default CategoryScreenIcon;
