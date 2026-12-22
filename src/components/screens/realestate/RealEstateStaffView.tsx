import React from 'react';
import { ColumnDefinition } from '../../ui/collection';
import { useStaffFoundation } from '../../common/staff/useStaffFoundation';
import { StandardStaffScreen } from '../../common/staff/StandardStaffScreen';
import { StaffMember } from '../../../types/index';
import { Building, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { RealEstateAgentCommissionsPanel } from './RealEstateAgentCommissionsPanel';

export const RealEstateStaffView: React.FC = () => {
  const foundation = useStaffFoundation({ category: 'real_estate' });
  const { isAr, isEn, language, facilityStaff, staffPayrollRuns } = foundation;

  const columns: ColumnDefinition<StaffMember>[] = [
    {
      id: 'fullName',
      header: isAr ? 'الوكيل العقاري / المفاوض' : isEn ? 'Agent / Negotiator' : 'Agent & Négociateur Immobilier',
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
            <div className="t-cap text-[var(--muted)] truncate flex items-center gap-2">
              <span>{member.role}</span>
              {member.carteProfessionnelleNumber && (
                <>
                  <span>·</span>
                  <span className="tabular-nums text-[var(--brand-text)]">{member.carteProfessionnelleNumber}</span>
                </>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      header: isAr ? 'حالة التواجد' : isEn ? 'Agency Presence' : 'Statut Agence',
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
                    ? 'في الميدان / الوكالة'
                    : isEn
                    ? 'Field / Agency'
                    : 'En Agence / Visite'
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
      id: 'carteProfessionnelleNumber',
      header: isAr ? 'البطاقة المهنية (مرسوم 09-18)' : isEn ? 'Professional Card No.' : 'Carte Pro (Décret 09-18)',
      accessorKey: 'carteProfessionnelleNumber',
      cell: (member) => (
        <span className="t-cap tabular-nums text-[var(--atr-ink-2)]">
          {member.carteProfessionnelleNumber || (isAr ? 'قيد الاعتماد' : 'En instruction')}
        </span>
      ),
    },
    {
      id: 'canSignMandates',
      header: isAr ? 'صلاحية توقيع العقود' : isEn ? 'Mandate Signing' : 'Signature Mandats',
      accessorKey: 'canSignMandates',
      cell: (member) => (
        <div className="flex items-center gap-2">
          {member.canSignMandates ? (
            <span className="inline-flex items-center gap-1 t-small font-semibold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{isAr ? 'مفوض رسمي' : 'Habilité Mandats'}</span>
            </span>
          ) : (
            <span className="t-cap text-[var(--muted)]">
              {isAr ? 'غير مفوض' : 'Collaborateur'}
            </span>
          )}
        </div>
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
    <div className="space-y-6">
      <StandardStaffScreen
        foundation={foundation}
        category="real_estate"
        columns={columns}
        categoryTitle={isAr ? 'فريق الوكالة العقارية' : isEn ? 'Real Estate Agents & Staff' : 'Agents & Négociateurs Immo'}
        newStaffButtonLabel={isAr ? 'إضافة وكيل عقاري' : isEn ? 'Add Agent' : 'Nouvel Agent Immobilier'}
      />
      {foundation.isOwnerViewer && (
        <RealEstateAgentCommissionsPanel
          staffList={facilityStaff}
          payrollRuns={staffPayrollRuns}
          language={language}
        />
      )}
    </div>
  );
};
