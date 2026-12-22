import React from 'react';
import { Briefcase } from 'lucide-react';
import { ColumnDefinition } from '../../ui/collection';
import { useStaffFoundation } from '../../common/staff/useStaffFoundation';
import { StandardStaffScreen } from '../../common/staff/StandardStaffScreen';
import { StaffMember } from '../../../types/index';
import { getRoleDefinition } from '../../../utils/roleCatalog';

const PM_ROLE_LABELS: Record<string, { fr: string; en: string; ar: string }> = {
  direction: {
    fr: 'Direction Générale',
    en: 'Executive Direction',
    ar: 'الإدارة العامة',
  },
  chef_projet: {
    fr: 'Chef de Projet',
    en: 'Project Manager',
    ar: 'مدير مشروع',
  },
  crea: {
    fr: 'Studio Créa / Design',
    en: 'Creative Studio',
    ar: 'الاستوديو الإبداعي',
  },
  superviseur: {
    fr: 'Superviseur Terrain',
    en: 'Field Supervisor',
    ar: 'مشرف ميداني',
  },
  account_director: {
    fr: 'Directeur Clientèle',
    en: 'Account Director',
    ar: 'مدير حسابات العملاء',
  },
  rh: {
    fr: 'RH & Vivier Talents',
    en: 'HR & Talent Pool',
    ar: 'الموارد البشرية',
  },
  compta: {
    fr: 'Comptabilité & Paie',
    en: 'Accounting & Payroll',
    ar: 'المحاسبة والرواتب',
  },
  cfo_auditor: {
    fr: 'DAF / Auditeur Financier',
    en: 'CFO / Financial Auditor',
    ar: 'المدير المالي / مدقق',
  },
  projectmanager: {
    fr: 'Chef de Projet',
    en: 'Project Manager',
    ar: 'مدير مشروع',
  },
  creative: {
    fr: 'Studio Créa / Design',
    en: 'Creative Studio',
    ar: 'الاستوديو الإبداعي',
  },
  designer: {
    fr: 'Studio Créa / Design',
    en: 'Creative Studio',
    ar: 'الاستوديو الإبداعي',
  },
  supervisor: {
    fr: 'Superviseur Terrain',
    en: 'Field Supervisor',
    ar: 'مشرف ميداني',
  },
  comptable: {
    fr: 'Comptabilité & Paie',
    en: 'Accounting & Payroll',
    ar: 'المحاسبة والرواتب',
  },
  owner: {
    fr: 'Direction Générale',
    en: 'Executive Direction',
    ar: 'الإدارة العامة',
  },
  manager: {
    fr: 'Directeur Opérationnel',
    en: 'Operations Director',
    ar: 'مدير العمليات',
  },
};

function getAgencyRoleLabel(
  role: string | undefined,
  lang: 'fr' | 'en' | 'ar'
): string {
  if (role) {
    const def = getRoleDefinition('project_milestone', role);
    if (def) return def.label[lang];
  }
  const key = (role || '').trim().toLowerCase();
  const entry = PM_ROLE_LABELS[key];
  if (entry) return entry[lang];
  return role || (lang === 'ar' ? 'عضو الوكالة' : lang === 'en' ? 'Agency Staff' : 'Membre Agence');
}

export const ProjectStaffView: React.FC = () => {
  const foundation = useStaffFoundation({ category: 'project_milestone' });
  const { isAr, isEn, language } = foundation;
  const lang: 'fr' | 'en' | 'ar' = isAr ? 'ar' : isEn ? 'en' : 'fr';

  const columns: ColumnDefinition<StaffMember>[] = [
    {
      id: 'fullName',
      header: isAr ? 'عضو فريق الوكالة' : isEn ? 'Agency Member' : 'Membre Équipe Agence',
      accessorKey: 'fullName',
      sortable: true,
      cell: (member) => (
        <div className="flex items-center gap-3">
          <div
            data-sq="ctl"
            className="w-9 h-9 bg-[var(--pri)]/10 text-[var(--brand-text)] font-semibold t-small flex items-center justify-center shrink-0"
          >
            {member.fullName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[var(--ink)] t-small truncate">
              {member.fullName}
            </div>
            <div className="t-cap text-[var(--muted)] truncate">
              {member.customJobTitle || getAgencyRoleLabel(member.role, lang)}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'role',
      header: isAr ? 'الدور في الوكالة' : isEn ? 'Agency Role' : 'Rôle Agence',
      accessorKey: 'role',
      sortable: true,
      cell: (member) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--r-ctl,8px)] bg-[var(--chip)] text-[var(--ink)] t-small font-medium">
          {getAgencyRoleLabel(member.role, lang)}
        </span>
      ),
    },
    {
      id: 'status',
      header: isAr ? 'الحالة والحضور' : isEn ? 'Status & Shift' : 'Statut & Présence',
      accessorKey: 'status',
      cell: (member) => {
        const isPresent =
          member.isClockedInToday ||
          member.attendanceLogs?.some(
            (l) => (l.timestamp || '').slice(0, 10) === new Date().toISOString().slice(0, 10) && l.type === 'in'
          );
        const badgeTone =
          member.status === 'active'
            ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
            : member.status === 'on_leave'
            ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
            : member.status === 'frozen'
            ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
            : 'bg-[var(--chip)] text-[var(--muted)]';
        const statusText =
          member.status === 'active'
            ? isPresent
              ? isAr
                ? `حاضر · ${member.lastClockInTime || '08:30'}`
                : isEn
                ? `Present · ${member.lastClockInTime || '08:30'}`
                : `Pointé · ${member.lastClockInTime || '08:30'}`
              : isAr
              ? 'نشط'
              : isEn
              ? 'Active'
              : 'En poste'
            : member.status === 'on_leave'
            ? isAr
              ? 'في عطلة'
              : isEn
              ? 'On Leave'
              : 'En congé'
            : member.status === 'frozen'
            ? isAr
              ? 'موقوف'
              : isEn
              ? 'Suspended'
              : 'Suspendu'
            : isAr
            ? 'منتهي'
            : isEn
            ? 'Archived'
            : 'Archivé';
        return (
          <span className={`inline-flex items-center px-2 py-0.5 rounded-[var(--r-ctl,8px)] t-small font-semibold tabular-nums ${badgeTone}`}>
            {statusText}
          </span>
        );
      },
    },
    {
      id: 'contractType',
      header: isAr ? 'العقد والبطاقة' : isEn ? 'Contract & Badge' : 'Contrat & Badge',
      accessorKey: 'contractType',
      cell: (member) => (
        <span className="t-cap text-[var(--atr-ink-2)] tabular-nums">
          {(member.contractType || 'CDI').toUpperCase()}
          {member.cardId ? ` · ${member.cardId}` : ''}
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
      category="project_milestone"
      columns={columns}
      headerTitle={isAr ? 'فريق الوكالة' : isEn ? 'Agency Team' : 'Équipe Agence'}
      headerIcon={<Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />}
      categoryTitle={
        isAr
          ? 'فريق الوكالة الدائم والأدوار (مديرو المشاريع، الإبداع، الإشراف)'
          : isEn
          ? 'Permanent Agency Team & Roles (PM, Creative, Supervisors)'
          : 'Équipe Agence & Rôles (Chefs de Projet, Créa, Superviseurs)'
      }
      newStaffButtonLabel={
        isAr ? 'إضافة عضو للفريق' : isEn ? 'Add Team Member' : 'Nouveau Membre Agence'
      }
    />
  );
};
