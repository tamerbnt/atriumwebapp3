import React from 'react';
import { ColumnDefinition } from '../../ui/collection';
import { useStaffFoundation } from '../../common/staff/useStaffFoundation';
import { StandardStaffScreen } from '../../common/staff/StandardStaffScreen';
import { StaffMember } from '../../../types/index';
import { HardHat, ShieldCheck, Building2, CheckCircle2 } from 'lucide-react';

export const ContractorStaffView: React.FC = () => {
  const foundation = useStaffFoundation({ category: 'construction_contractor' });
  const { isAr, isEn, language } = foundation;

  const columns: ColumnDefinition<StaffMember>[] = [
    {
      id: 'fullName',
      header: isAr ? 'المشرف / العامل' : isEn ? 'Site Worker / Supervisor' : 'Ouvrier & Encadrement BTP',
      accessorKey: 'fullName',
      sortable: true,
      cell: (member) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 font-semibold t-small flex items-center justify-center shrink-0">
            {member.fullName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[var(--ink)] t-small truncate">
              {member.fullName}
            </div>
            <div className="t-cap text-[var(--atr-ink-2)] truncate flex items-center gap-2">
              <span>{member.role}</span>
              {member.assignedChantierId && (
                <>
                  <span>·</span>
                  <span className="text-amber-700 dark:text-amber-400 font-medium">{member.assignedChantierId}</span>
                </>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      header: isAr ? 'حالة التواجد بالورشة' : isEn ? 'Site Presence' : 'Pointage Chantier',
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
                    ? 'في الورشة (حاضر)'
                    : isEn
                    ? 'On Site (Present)'
                    : 'Sur Chantier'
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
      id: 'cacobatphCardNumber',
      header: isAr ? 'بطاقة كاكوباتف' : isEn ? 'CACOBATPH Card' : 'N° CACOBATPH',
      accessorKey: 'cacobatphCardNumber',
      cell: (member) => (
        <span className="t-cap tabular-nums text-[var(--ink)]">
          {member.cacobatphCardNumber || (isAr ? 'قيد التصريح' : 'Déclaration')}
        </span>
      ),
    },
    {
      id: 'assignedChantierId',
      header: isAr ? 'المشروع / الورشة' : isEn ? 'Assigned Site' : 'Chantier Affecté',
      accessorKey: 'assignedChantierId',
      cell: (member) => (
        <span className="t-small font-medium text-[var(--ink)]">
          {member.assignedChantierId || (isAr ? 'كل الورشات' : 'Multi-sites')}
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
      category="construction_contractor"
      columns={columns}
      categoryTitle={isAr ? 'عمال وإطارات الورشات BTP' : isEn ? 'Construction Crew & Foremen' : 'Encadrement & Compagnons BTP'}
      newStaffButtonLabel={isAr ? 'إضافة عامل / تقني BTP' : isEn ? 'Add Site Staff' : 'Nouveau Compagnon BTP'}
    />
  );
};
