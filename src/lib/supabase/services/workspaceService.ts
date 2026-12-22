import { getSupabaseClient, isUuid, toValidUuid } from '../client';
import { fetchAllPages } from '../pagination';
import { syncCoordinator, type MutateResult } from '../syncCoordinator';
import type {
  RegionalBranchAssignment,
  WmsStockTransfer,
  WorkspaceAlert,
  WorkspaceBranchSnapshot,
  WorkspaceBranchVisit,
  WorkspaceGoal,
} from '../../../types/index';

const WORKSPACE_SNAPSHOT_CACHE_KEY = 'atrium_workspace_snapshots_v1';

export function readCachedWorkspaceSnapshots(): Record<string, WorkspaceBranchSnapshot> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(WORKSPACE_SNAPSHOT_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeCachedWorkspaceSnapshot(snapshot: WorkspaceBranchSnapshot): void {
  if (typeof window === 'undefined' || !window.localStorage || !snapshot.branchId) return;
  try {
    const current = readCachedWorkspaceSnapshots();
    current[snapshot.branchId] = snapshot;
    window.localStorage.setItem(WORKSPACE_SNAPSHOT_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore quota limits cleanly
  }
}

export function removeCachedWorkspaceSnapshot(branchId: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !branchId) return;
  try {
    const current = readCachedWorkspaceSnapshots();
    if (branchId in current) {
      delete current[branchId];
      window.localStorage.setItem(WORKSPACE_SNAPSHOT_CACHE_KEY, JSON.stringify(current));
    }
  } catch {
    // Ignore cleanly
  }
}

export function mapWorkspaceGoalFromDb(row: any): WorkspaceGoal {
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id || undefined,
    branchId: row.branch_id || undefined,
    title: row.title || '',
    kpiCode: row.kpi_code || undefined,
    targetValue: Number(row.target_value ?? 0),
    currentValue: Number(row.current_value ?? 0),
    unitType: row.unit_type || 'centimes',
    periodLabel: row.period_label || '',
    ownerStaffId: row.owner_staff_id || undefined,
    status: row.status || 'on_track',
    lastCheckinNote: row.last_checkin_note || undefined,
    lastCheckinAt: row.last_checkin_at || undefined,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || undefined,
  };
}

export function mapWorkspaceAlertFromDb(row: any): WorkspaceAlert {
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id,
    branchId: row.branch_id,
    ruleCode: row.rule_code || '',
    severity: row.severity || 'warning',
    title: row.title || '',
    metricValue: row.metric_value || undefined,
    status: row.status || 'open',
    ownerStaffId: row.owner_staff_id || undefined,
    snoozedUntil: row.snoozed_until || undefined,
    resolutionNote: row.resolution_note || undefined,
    linkedTaskId: row.linked_task_id || undefined,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || undefined,
  };
}

export function mapWorkspaceBranchVisitFromDb(row: any): WorkspaceBranchVisit {
  return {
    id: row.id,
    accountId: row.account_id,
    businessId: row.business_id,
    branchId: row.branch_id,
    visitorStaffId: row.visitor_staff_id || undefined,
    visitorName: row.visitor_name || '',
    visitDate: row.visit_date,
    auditScore: row.audit_score != null ? Number(row.audit_score) : undefined,
    summary: row.summary || '',
    followUpAction: row.follow_up_action || undefined,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || undefined,
  };
}

export function mapRegionalBranchAssignmentFromDb(row: any): RegionalBranchAssignment {
  return {
    id: row.id,
    accountId: row.account_id,
    staffId: row.staff_id,
    businessId: row.business_id,
    branchId: row.branch_id,
    role: row.role || undefined,
    scopeLabel: row.scope_label || undefined,
    grantedByStaffId: row.granted_by_staff_id || undefined,
    version: row.version != null ? Number(row.version) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || undefined,
  };
}

export const workspaceService = {
  async fetchAccountWorkspaceBundle(accountId: string): Promise<{
    goals: WorkspaceGoal[];
    alerts: WorkspaceAlert[];
    visits: WorkspaceBranchVisit[];
    regionalAssignments: RegionalBranchAssignment[];
  }> {
    const client = getSupabaseClient();
    if (!client || !isUuid(accountId)) {
      return { goals: [], alerts: [], visits: [], regionalAssignments: [] };
    }

    const fetchByAccount = async (table: string) => {
      try {
        return await fetchAllPages<any>((from, to) =>
          (client as any)
            .from(table)
            .select('*')
            .eq('account_id', accountId)
            .is('deleted_at', null)
            .order('created_at', { ascending: false })
            .range(from, to)
        );
      } catch {
        return [];
      }
    };

    const [goalRows, alertRows, visitRows, assignRows] = await Promise.all([
      fetchByAccount('workspace_goals'),
      fetchByAccount('workspace_alerts'),
      fetchByAccount('workspace_branch_visits'),
      fetchByAccount('regional_branch_assignments'),
    ]);

    return {
      goals: goalRows.map(mapWorkspaceGoalFromDb),
      alerts: alertRows.map(mapWorkspaceAlertFromDb),
      visits: visitRows.map(mapWorkspaceBranchVisitFromDb),
      regionalAssignments: assignRows.map(mapRegionalBranchAssignmentFromDb),
    };
  },

  async upsertGoal(goal: WorkspaceGoal): Promise<MutateResult> {
    return await syncCoordinator.mutateOrQueueUpsert(
      'workspace_goals',
      {
        id: toValidUuid(goal.id),
        account_id: toValidUuid(goal.accountId),
        business_id: goal.businessId ? toValidUuid(goal.businessId) : null,
        branch_id: goal.branchId ? toValidUuid(goal.branchId) : null,
        title: goal.title,
        kpi_code: goal.kpiCode || null,
        target_value: goal.targetValue,
        current_value: goal.currentValue,
        unit_type: goal.unitType,
        period_label: goal.periodLabel,
        owner_staff_id: goal.ownerStaffId ? toValidUuid(goal.ownerStaffId) : null,
        status: goal.status,
        last_checkin_note: goal.lastCheckinNote || null,
        last_checkin_at: goal.lastCheckinAt || null,
        version: goal.version ?? 1,
        created_at: goal.createdAt,
        updated_at: goal.updatedAt,
        deleted_at: goal.deletedAt || null,
      },
      {
        onConflict: 'id',
        expectedVersion: goal.version ?? 1,
        entityType: 'workspace_goal',
        entityLabel: goal.title,
      }
    );
  },

  async upsertAlert(alert: WorkspaceAlert): Promise<MutateResult> {
    return await syncCoordinator.mutateOrQueueUpsert(
      'workspace_alerts',
      {
        id: toValidUuid(alert.id),
        account_id: toValidUuid(alert.accountId),
        business_id: toValidUuid(alert.businessId),
        branch_id: toValidUuid(alert.branchId),
        rule_code: alert.ruleCode,
        severity: alert.severity,
        title: alert.title,
        metric_value: alert.metricValue || null,
        status: alert.status,
        owner_staff_id: alert.ownerStaffId ? toValidUuid(alert.ownerStaffId) : null,
        snoozed_until: alert.snoozedUntil || null,
        resolution_note: alert.resolutionNote || null,
        linked_task_id: alert.linkedTaskId ? toValidUuid(alert.linkedTaskId) : null,
        version: alert.version ?? 1,
        created_at: alert.createdAt,
        updated_at: alert.updatedAt,
        deleted_at: alert.deletedAt || null,
      },
      {
        onConflict: 'id',
        expectedVersion: alert.version ?? 1,
        entityType: 'workspace_alert',
        entityLabel: alert.title,
      }
    );
  },

  async upsertBranchVisit(visit: WorkspaceBranchVisit): Promise<MutateResult> {
    return await syncCoordinator.mutateOrQueueUpsert(
      'workspace_branch_visits',
      {
        id: toValidUuid(visit.id),
        account_id: toValidUuid(visit.accountId),
        business_id: toValidUuid(visit.businessId),
        branch_id: toValidUuid(visit.branchId),
        visitor_staff_id: visit.visitorStaffId ? toValidUuid(visit.visitorStaffId) : null,
        visitor_name: visit.visitorName,
        visit_date: visit.visitDate,
        audit_score: visit.auditScore ?? null,
        summary: visit.summary,
        follow_up_action: visit.followUpAction || null,
        version: visit.version ?? 1,
        created_at: visit.createdAt,
        updated_at: visit.updatedAt,
        deleted_at: visit.deletedAt || null,
      },
      {
        onConflict: 'id',
        expectedVersion: visit.version ?? 1,
        entityType: 'workspace_branch_visit',
        entityLabel: visit.visitorName,
      }
    );
  },

  async upsertRegionalAssignment(assignment: RegionalBranchAssignment): Promise<MutateResult> {
    return await syncCoordinator.mutateOrQueueUpsert(
      'regional_branch_assignments',
      {
        id: toValidUuid(assignment.id),
        account_id: toValidUuid(assignment.accountId),
        staff_id: toValidUuid(assignment.staffId),
        business_id: toValidUuid(assignment.businessId),
        branch_id: toValidUuid(assignment.branchId),
        role: assignment.role || null,
        scope_label: assignment.scopeLabel || null,
        granted_by_staff_id: assignment.grantedByStaffId ? toValidUuid(assignment.grantedByStaffId) : null,
        version: assignment.version ?? 1,
        created_at: assignment.createdAt,
        updated_at: assignment.updatedAt,
        deleted_at: assignment.deletedAt || null,
      },
      {
        onConflict: 'id',
        expectedVersion: assignment.version ?? 1,
        entityType: 'regional_branch_assignment',
        entityLabel: assignment.scopeLabel || assignment.branchId,
      }
    );
  },

  async upsertInterBranchTransfer(transfer: WmsStockTransfer): Promise<MutateResult> {
    return await syncCoordinator.mutateOrQueueUpsert(
      'wms_stock_transfers',
      {
        id: toValidUuid(transfer.id),
        account_id: toValidUuid(transfer.accountId),
        business_id: toValidUuid(transfer.businessId),
        branch_id: toValidUuid(transfer.branchId),
        to_branch_id: transfer.toBranchId ? toValidUuid(transfer.toBranchId) : null,
        transfer_scope: transfer.transferScope || 'inter_branch',
        transfer_number: transfer.transferNumber,
        from_warehouse_id: transfer.fromWarehouseId ? toValidUuid(transfer.fromWarehouseId) : null,
        from_warehouse_name: transfer.fromWarehouseName || null,
        to_warehouse_id: transfer.toWarehouseId ? toValidUuid(transfer.toWarehouseId) : null,
        to_warehouse_name: transfer.toWarehouseName || null,
        status: transfer.status,
        dispatched_at: transfer.dispatchedAt || null,
        received_at: transfer.receivedAt || null,
        carrier_name: transfer.carrierName || null,
        items: transfer.items || [],
        notes: transfer.notes || null,
        version: transfer.version ?? 1,
        created_at: transfer.createdAt,
        updated_at: transfer.updatedAt,
      },
      {
        onConflict: 'id',
        expectedVersion: transfer.version ?? 1,
        entityType: 'wms_stock_transfer',
        entityLabel: transfer.transferNumber,
      }
    );
  },
};
