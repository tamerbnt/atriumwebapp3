import React, { useMemo, useState } from 'react';
import { Clock, CheckCircle2, Trash2, Plus, Users } from 'lucide-react';
import type { PMMilestone, PMProject, PMTimesheet, StaffMember } from '../../../types/index';
import { computeTeamUtilization } from '../../../utils/projectDepth';
import { formatMoney } from '../../../utils/rules';
import { useTranslation } from '../../../utils/useTranslation';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { ScreenPod } from '../../ui/kinetic';

interface ProjectTimesheetsPanelProps {
  accountId: string;
  branchId: string;
  projects: PMProject[];
  milestones: PMMilestone[];
  staff: StaffMember[];
  timesheets: PMTimesheet[];
  defaultStaffName?: string;
  defaultStaffId?: string;
  onRecordTimesheet: (
    input: Omit<PMTimesheet, 'id' | 'createdAt' | 'approvalStatus'>
  ) => void;
  onApproveTimesheet: (id: string) => void;
  onDeleteTimesheet: (id: string) => void;
  isViewOnly?: boolean;
}

export const ProjectTimesheetsPanel: React.FC<ProjectTimesheetsPanelProps> = ({
  accountId,
  branchId,
  projects,
  milestones,
  staff,
  timesheets,
  defaultStaffName = '',
  defaultStaffId = '',
  onRecordTimesheet,
  onApproveTimesheet,
  onDeleteTimesheet,
  isViewOnly = false,
}) => {
  const { t, language, isRtl } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const auditorLock = useIsReadOnlyAuditor();
  const readOnly = Boolean(isViewOnly || auditorLock);
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [milestoneId, setMilestoneId] = useState('');
  const [staffInputMode, setStaffInputMode] = useState<'staff' | 'external'>(() =>
    staff.length > 0 ? 'staff' : 'external'
  );
  const [staffMemberId, setStaffMemberId] = useState(staff[0]?.id || defaultStaffId || '');
  const [customStaffName, setCustomStaffName] = useState(
    staff[0]?.fullName || defaultStaffName || ''
  );
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [hoursWorked, setHoursWorked] = useState('4');
  const [capacityHours, setCapacityHours] = useState('8');
  const [hourlyCostDzd, setHourlyCostDzd] = useState('');
  const [hourlyBillDzd, setHourlyBillDzd] = useState('');
  const [billable, setBillable] = useState(true);
  const [taskSummary, setTaskSummary] = useState('');

  const effectiveProject = useMemo(
    () => projects.find((p) => p.id === projectId) || projects[0],
    [projects, projectId]
  );

  const projectMilestones = useMemo(
    () => milestones.filter((m) => m.projectId === (effectiveProject?.id || '')),
    [milestones, effectiveProject]
  );

  const utilization = useMemo(
    () => computeTeamUtilization(timesheets, 40),
    [timesheets]
  );

  const handleStaffSelect = (id: string) => {
    setStaffMemberId(id);
    const found = staff.find((s) => s.id === id);
    if (found) setCustomStaffName(found.fullName);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !effectiveProject) return;
    const hrs = Number(hoursWorked);
    if (!Number.isFinite(hrs) || hrs <= 0 || !taskSummary.trim()) return;

    const chosenStaff = staffInputMode === 'staff' ? staff.find((s) => s.id === staffMemberId) : undefined;
    const resolvedName = (chosenStaff?.fullName || customStaffName || defaultStaffName || 'Collaborateur').trim();

    onRecordTimesheet({
      tenantId: accountId || effectiveProject.tenantId,
      facilityId: branchId || effectiveProject.facilityId,
      projectId: effectiveProject.id,
      projectTitle: effectiveProject.title,
      milestoneId: milestoneId || undefined,
      staffMemberId: chosenStaff?.id || undefined,
      staffName: resolvedName,
      workDate: workDate || new Date().toISOString().slice(0, 10),
      hoursWorked: hrs,
      capacityHours: Math.max(1, Number(capacityHours || 8)),
      billable,
      hourlyCostDzd: Math.max(0, Number(hourlyCostDzd || 0)),
      hourlyBillDzd: Math.max(0, Number(hourlyBillDzd || 0)),
      taskSummary: taskSummary.trim(),
    });
    setTaskSummary('');
  };

  return (
    <ScreenPod>
      <div className="space-y-6" dir={isRtl ? 'rtl' : 'ltr'} data-testid="project-timesheets-panel">
        {/* Team Utilization KPI Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sq-elev-card">
            <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)]">
              <span className="t-cap text-[var(--muted)] block">
                {t('pm_depth_ts_logged_hours')}
              </span>
              <span className="t-dialog font-semibold text-[var(--ink)] tabular-nums">
                {utilization.totalLoggedHours} h
              </span>
            </div>
          </div>
          <div className="sq-elev-card">
            <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)]">
              <span className="t-cap text-[var(--muted)] block">
                {t('pm_depth_ts_utilization_rate')}
              </span>
              <span className="t-dialog font-semibold text-[var(--brand-text)] tabular-nums">
                {utilization.overallUtilizationPct}%
              </span>
            </div>
          </div>
          <div className="sq-elev-card">
            <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)]">
              <span className="t-cap text-[var(--muted)] block">
                {t('pm_depth_ts_billable_ratio')}
              </span>
              <span className="t-dialog font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {utilization.overallBillabilityPct}% ({utilization.totalBillableHours} h)
              </span>
            </div>
          </div>
          <div className="sq-elev-card">
            <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--card)]">
              <span className="t-cap text-[var(--muted)] block">
                {t('pm_depth_ts_labor_cost')}
              </span>
              <span className="t-dialog font-semibold text-[var(--ink)] tabular-nums">
                {formatMoney(utilization.totalLaborCostDzd, businessCurrency)}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Log Time Form */}
          <div className="sq-elev-card">
            <form
              id="pm-timesheet-form"
              onSubmit={handleSubmit}
              data-sq="card"
              data-sq-border="none"
              className="p-5 bg-[var(--card)] space-y-4 scroll-mt-24"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Clock size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3 className="t-label font-semibold text-[var(--ink)]">
                  {t('pm_depth_ts_log_title')}
                </h3>
              </div>

              <LabelSelect
                field="TsProject"
                label={t('pm_depth_project_label')}
                value={effectiveProject?.id || ''}
                onChange={setProjectId}
                options={projects.map((p) => ({ value: p.id, label: p.title }))}
                height={40}
                corner={10}
              />

              {projectMilestones.length > 0 && (
                <LabelSelect
                  field="TsMilestone"
                  label={t('pm_depth_milestone_optional')}
                  value={milestoneId}
                  onChange={setMilestoneId}
                  options={[
                    { value: '', label: isAr ? 'بدون مرحلة' : isEn ? 'General' : 'Général projet' },
                    ...projectMilestones.map((m) => ({ value: m.id, label: m.title })),
                  ]}
                  height={40}
                  corner={10}
                />
              )}

              {staff.length > 0 && staffInputMode === 'staff' ? (
                <LabelSelect
                  field="TsStaff"
                  label={t('pm_depth_ts_staff_member')}
                  value={staffMemberId}
                  onChange={handleStaffSelect}
                  options={staff.map((s) => ({ value: s.id, label: s.fullName }))}
                  createLabel={isAr ? 'متعاون خارجي / اسم يدوي' : isEn ? 'External / Custom name' : 'Collaborateur externe / Saisie libre'}
                  onCreateNew={(typed) => {
                    setStaffInputMode('external');
                    setStaffMemberId('');
                    setCustomStaffName(typed);
                  }}
                  height={40}
                  corner={10}
                />
              ) : (
                <div className="space-y-1">
                  <LabelInput
                    field="TsStaffName"
                    label={t('pm_depth_ts_staff_member')}
                    value={customStaffName}
                    onChange={setCustomStaffName}
                    required
                    height={40}
                    corner={10}
                  />
                  {staff.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setStaffInputMode('staff');
                        setStaffMemberId(staff[0]?.id || '');
                        setCustomStaffName(staff[0]?.fullName || '');
                      }}
                      className="t-small font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
                    >
                      {isAr ? '← اختيار من الفريق' : isEn ? '← Select team member' : '← Choisir dans l’équipe'}
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <LabelInput
                  field="TsDate"
                  label={t('pm_depth_ts_date')}
                  type="date"
                  value={workDate}
                  onChange={setWorkDate}
                  height={40}
                  corner={10}
                />
                <LabelInput
                  field="TsHours"
                  label={t('pm_depth_ts_hours')}
                  type="number"
                  value={hoursWorked}
                  onChange={setHoursWorked}
                  required
                  height={40}
                  corner={10}
                />
                <LabelInput
                  field="TsCostRate"
                  label={t('pm_depth_ts_cost_rate')}
                  type="number"
                  value={hourlyCostDzd}
                  onChange={setHourlyCostDzd}
                  height={40}
                  corner={10}
                />
                <LabelInput
                  field="TsBillRate"
                  label={t('pm_depth_ts_bill_rate')}
                  type="number"
                  value={hourlyBillDzd}
                  onChange={setHourlyBillDzd}
                  height={40}
                  corner={10}
                />
              </div>

              <LabelInput
                field="TsCapacity"
                label={t('pm_depth_ts_daily_capacity')}
                type="number"
                value={capacityHours}
                onChange={setCapacityHours}
                height={40}
                corner={10}
              />

              <LabelInput
                field="TsTask"
                label={t('pm_depth_ts_task_summary')}
                value={taskSummary}
                onChange={setTaskSummary}
                required
                placeholder={
                  isAr
                    ? 'تصميم الهوية البصرية / تطوير الواجهة...'
                    : isEn
                    ? 'Sprint delivery, client workshop...'
                    : 'Maquette UI, atelier client, coordination...'
                }
                height={40}
                corner={10}
              />

              <div
                data-sq="ctl"
                data-sq-border="none"
                className="p-3 bg-[var(--pod)] flex items-center justify-between"
              >
                <span className="t-cap font-semibold text-[var(--ink)]">
                  {t('pm_depth_ts_billable_toggle')}
                </span>
                <LiveSwitch
                  checked={billable}
                  onCheckedChange={setBillable}
                  aria-label={t('pm_depth_ts_billable_toggle')}
                />
              </div>

              <AtriumButton
                type="submit"
                variant="primary"
                size="md"
                className="w-full justify-center"
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                disabled={readOnly || !effectiveProject || !taskSummary.trim()}
              >
                {t('pm_depth_ts_submit')}
              </AtriumButton>
            </form>
          </div>

          {/* Utilization Leaderboard & Recent Logs */}
          <div className="lg:col-span-2 space-y-5">
            <div className="sq-elev-card">
              <div
                data-sq="card"
                data-sq-border="none"
                className="p-5 bg-[var(--card)] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Users size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <h3 className="t-label font-semibold text-[var(--ink)]">
                      {t('pm_depth_ts_utilization_board')}
                    </h3>
                  </div>
                  <span className="t-cap text-[var(--muted)] tabular-nums">
                    {utilization.rows.length} {isAr ? 'أعضاء' : isEn ? 'members' : 'membres'}
                  </span>
                </div>

                {utilization.rows.length === 0 ? (
                  <EmptyState
                    variant="compact"
                    tone="neutral"
                    icon={<Clock size={20} strokeWidth={1.8} aria-hidden="true" />}
                    title={t('pm_depth_ts_empty_title')}
                    description={t('pm_depth_ts_empty_desc')}
                  />
                ) : (
                  <div className="space-y-3">
                    {utilization.rows.map((row) => (
                      <div key={row.staffId} className="space-y-1.5 t-cap">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink)]">
                            {row.staffName}
                          </span>
                          <span className="tabular-nums text-[var(--muted)]">
                            {row.loggedHours}h / {row.capacityHours}h ·{' '}
                            <strong className="text-[var(--brand-text)]">
                              {row.utilizationPct}%
                            </strong>{' '}
                            ({row.billabilityPct}% {isAr ? 'قابلة للفوترة' : isEn ? 'billable' : 'facturable'})
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--chip)] overflow-hidden">
                          <div
                            className={`h-full ${
                              row.utilizationPct >= 85
                                ? 'bg-emerald-600'
                                : row.utilizationPct >= 50
                                ? 'bg-blue-600'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.min(100, row.utilizationPct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="sq-elev-card">
              <div
                data-sq="card"
                data-sq-border="none"
                className="p-5 bg-[var(--card)] space-y-3"
              >
                <h3 className="t-label font-semibold text-[var(--ink)]">
                  {t('pm_depth_ts_entries_title')} ({timesheets.length})
                </h3>
                {timesheets.length === 0 ? (
                  <p className="t-cap text-[var(--muted)] py-4 text-center">
                    {t('pm_depth_ts_empty_desc')}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--atr-divider)]">
                    {timesheets.slice(0, 20).map((ts) => (
                      <div
                        key={ts.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="t-small font-semibold text-[var(--ink)]">
                              {ts.staffName}
                            </span>
                            <span className="t-cap text-[var(--muted)] tabular-nums">
                              {ts.workDate} · {ts.hoursWorked}h
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-[var(--r-check,6px)] text-[11px] font-semibold ${
                                ts.billable
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-[var(--chip)] text-[var(--muted)]'
                              }`}
                            >
                              {ts.billable
                                ? isAr
                                  ? 'قابل للفوترة'
                                  : isEn
                                  ? 'Billable'
                                  : 'Facturable'
                                : isAr
                                ? 'داخلي'
                                : isEn
                                ? 'Internal'
                                : 'Interne'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-[var(--r-check,6px)] text-[11px] font-semibold ${
                                ts.approvalStatus === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {ts.approvalStatus === 'approved'
                                ? isAr
                                  ? 'معتمد'
                                  : isEn
                                  ? 'Approved'
                                  : 'Validé'
                                : isAr
                                ? 'مُرسل'
                                : isEn
                                ? 'Submitted'
                                : 'Soumis'}
                            </span>
                          </div>
                          <p className="t-cap text-[var(--muted)] truncate">
                            {ts.projectTitle} — {ts.taskSummary}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="t-small tabular-nums font-semibold text-[var(--ink)]">
                            {formatMoney(Math.round(ts.hoursWorked * ts.hourlyCostDzd), businessCurrency)}
                          </span>
                          {!readOnly && ts.approvalStatus !== 'approved' && (
                            <button
                              type="button"
                              aria-label={`Approve timesheet ${ts.staffName}`}
                              onClick={() => onApproveTimesheet(ts.id)}
                              data-sq="ctl-sm"
                              className="px-2.5 py-1 t-cap font-semibold text-white bg-emerald-600 hover:bg-emerald-500 cursor-pointer flex items-center gap-1"
                            >
                              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                              {isAr ? 'اعتماد' : isEn ? 'Approve' : 'Valider'}
                            </button>
                          )}
                          {!readOnly && (
                            <button
                              type="button"
                              aria-label={`Delete timesheet ${ts.taskSummary}`}
                              onClick={() => onDeleteTimesheet(ts.id)}
                              data-sq="ctl-sm"
                              className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ScreenPod>
  );
};
