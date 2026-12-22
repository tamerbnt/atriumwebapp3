import React from 'react';
import { ColumnDefinition } from '../../ui/collection';
import { useStaffFoundation } from '../../common/staff/useStaffFoundation';
import { StandardStaffScreen } from '../../common/staff/StandardStaffScreen';
import { StaffMember } from '../../../types/index';
import { Wheat, ShieldCheck, CheckCircle2 } from 'lucide-react';

export const AgricultureStaffView: React.FC = () => {
  const foundation = useStaffFoundation({ category: 'agriculture_farming' });
  const { isAr, isEn, language } = foundation;

  const columns: ColumnDefinition<StaffMember>[] = [
    {
      id: 'fullName',
      header: isAr ? 'العامل / المشرف الفلاحي' : isEn ? 'Farm Hand / Supervisor' : 'Ouvrier & Équipe Agricole',
      accessorKey: 'fullName',
      sortable: true,
      cell: (member) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold t-small flex items-center justify-center shrink-0">
            {member.fullName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[var(--ink)] t-small truncate">
              {member.fullName}
            </div>
            <div className="t-cap text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span>{member.role}</span>
              {member.assignedParcelId && (
                <>
                  <span>·</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">{member.assignedParcelId}</span>
                </>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      header: isAr ? 'حالة التواجد بالحقل' : isEn ? 'Field Presence' : 'Pointage Exploitation',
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
                    ? 'في الحقل / المحلبة'
                    : isEn
                    ? 'In Field / Parlor'
                    : 'En Parcelle / Traite'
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
      id: 'assignedParcelId',
      header: isAr ? 'القطعة / الامتياز' : isEn ? 'Parcel Concession' : 'Parcelle / Concession',
      accessorKey: 'assignedParcelId',
      cell: (member) => (
        <span className="t-small font-medium text-[var(--ink)]">
          {member.assignedParcelId || (isAr ? 'عام' : 'Exploitation globale')}
        </span>
      ),
    },
    {
      id: 'milkingParlorStation',
      header: isAr ? 'محطة الحلب' : isEn ? 'Milking Station' : 'Poste Salle de Traite',
      accessorKey: 'milkingParlorStation',
      cell: (member) => (
        <span className="t-cap tabular-nums text-[var(--ink)]">
          {member.milkingParlorStation || '—'}
        </span>
      ),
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
      category="agriculture_farming"
      columns={columns}
      categoryTitle={isAr ? 'عمال المستثمرة وتربية المواشي' : isEn ? 'Agricultural Workers & Herd Staff' : 'Ouvriers Agricoles & Élevage'}
      newStaffButtonLabel={isAr ? 'إضافة عامل فلاحي' : isEn ? 'Add Farm Hand' : 'Nouvel Ouvrier Agricole'}
    />
  );
};
