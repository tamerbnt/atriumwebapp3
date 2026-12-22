import React from 'react';
import { ColumnDefinition } from '../../ui/collection';
import { useStaffFoundation } from '../../common/staff/useStaffFoundation';
import { StandardStaffScreen } from '../../common/staff/StandardStaffScreen';
import { StaffMember } from '../../../types/index';
import { selectCurrentBusinessConfigFromState, useAtriumSelector } from '../../../services/store';
import { Scissors, Sparkles, Clock, CheckCircle2 } from 'lucide-react';

export const AppointmentStaffView: React.FC = () => {
  const foundation = useStaffFoundation({ category: 'appointment_service' });
  const { isAr, isEn, language } = foundation;
  const currentBusinessConfig = useAtriumSelector(selectCurrentBusinessConfigFromState);
  const defaultCommissionPercent = currentBusinessConfig?.categorySettings?.defaultCommissionPercent ?? 35;
  const defaultRetailCommissionPercent = currentBusinessConfig?.categorySettings?.defaultRetailCommissionPercent ?? 10;

  const columns: ColumnDefinition<StaffMember>[] = [
    {
      id: 'fullName',
      header: isAr ? 'مصفف الشعر / الممارس' : isEn ? 'Stylist / Specialist' : 'Coiffeur & Spécialiste',
      accessorKey: 'fullName',
      sortable: true,
      cell: (member) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-pink-500/15 text-pink-600 dark:text-pink-400 font-semibold t-small flex items-center justify-center shrink-0">
            {member.fullName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[var(--ink)] t-small truncate">
              {member.fullName}
            </div>
            <div className="t-cap text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span>{member.role}</span>
              {member.chairOrStudio && (
                <>
                  <span>·</span>
                  <span className="text-[var(--brand-text)] font-medium">{member.chairOrStudio}</span>
                </>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      header: isAr ? 'حالة التواجد' : isEn ? 'Chair Status' : 'Statut Présence',
      accessorKey: 'status',
      cell: (member) => {
        const isPresent =
          member.isClockedInToday ||
          member.attendanceLogs?.some(
            (l) => (l.timestamp || '').slice(0, 10) === new Date().toISOString().slice(0, 10) && l.type === 'in'
          );
        return (
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                member.status === 'active'
                  ? isPresent
                    ? 'bg-emerald-500 ring-4 ring-emerald-100 dark:ring-emerald-950'
                    : 'bg-emerald-500'
                  : member.status === 'on_leave'
                  ? 'bg-amber-500'
                  : member.status === 'frozen'
                  ? 'bg-rose-500'
                  : 'bg-neutral-400'
              }`}
            />
            <span className="t-small font-medium text-[var(--ink)]">
              {member.status === 'active'
                ? isPresent
                  ? isAr
                    ? 'بالصالون (متاح)'
                    : isEn
                    ? 'At Chair (Ready)'
                    : 'En Cabine / Fauteuil'
                  : isAr
                  ? 'نشط'
                  : isEn
                  ? 'Active'
                  : 'En Poste'
                : member.status === 'on_leave'
                ? isAr
                  ? 'عطلة'
                  : isEn
                  ? 'On Leave'
                  : 'En Congé'
                : member.status === 'frozen'
                ? isAr
                  ? 'موقوف'
                  : isEn
                  ? 'Suspended'
                  : 'Suspendu'
                : isAr
                ? 'منتهي'
                : isEn
                ? 'Terminated'
                : 'Fin de Contrat'}
            </span>
          </div>
        );
      },
    },
    {
      id: 'chairOrStudio',
      header: isAr ? 'الكرسي / المقصورة' : isEn ? 'Assigned Chair / Cabin' : 'Fauteuil / Cabine',
      accessorKey: 'chairOrStudio',
      cell: (member) => (
        <span className="t-small font-medium text-[var(--ink)]">
          {member.chairOrStudio || (isAr ? 'مشترك' : isEn ? 'Shared' : 'Partagé')}
        </span>
      ),
    },
    {
      id: 'serviceCommissionRate',
      header: isAr ? 'نسبة العمولة' : isEn ? 'Commissions %' : 'Commissions Soins / Boutique',
      accessorKey: 'serviceCommissionRate',
      cell: (member) => {
        const svcRate = member.serviceCommissionRate ?? defaultCommissionPercent;
        const retRate = member.retailCommissionRate ?? defaultRetailCommissionPercent;
        return (
          <div className="tabular-nums">
            <span className="t-small font-semibold text-[var(--brand-text)]">
              {isAr ? `خدمات ${svcRate}% · متجر ${retRate}%` : isEn ? `Services ${svcRate}% · Retail ${retRate}%` : `Soins ${svcRate}% · Boutique ${retRate}%`}
            </span>
          </div>
        );
      },
    },
    {
      id: 'phoneNumber',
      header: isAr ? 'الهاتف' : isEn ? 'Phone' : 'Téléphone',
      accessorKey: 'phoneNumber',
      cell: (member) => (
        <span className="t-cap text-[var(--atr-ink-2)] tabular-nums">
          {member.phoneNumber || '—'}
        </span>
      ),
    },
  ];

  return (
    <StandardStaffScreen
      foundation={foundation}
      category="appointment_service"
      columns={columns}
      categoryTitle={isAr ? 'فريق الصالون والتجميل' : isEn ? 'Salon Stylists & Staff' : 'Stylistes & Soins Salon'}
      newStaffButtonLabel={isAr ? 'إضافة مصفف / ممارس' : isEn ? 'Add Stylist' : 'Nouveau Styliste'}
    />
  );
};
