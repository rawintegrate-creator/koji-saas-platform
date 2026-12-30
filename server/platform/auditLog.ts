/**
 * KOJI Append-Only Audit Event Writer
 * Captures actor, tenant, branch, action, target, reason, and timestamp.
 */

export interface AuditEventInput {
  actorUserId: string;
  actorRole: string;
  tenantId?: string | null;
  branchId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditEventRecord extends AuditEventInput {
  id: string;
  createdAt: string;
}

const auditBuffer: AuditEventRecord[] = [];

export function recordAuditEvent(input: AuditEventInput): AuditEventRecord {
  const record: AuditEventRecord = {
    ...input,
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  auditBuffer.push(record);
  if (auditBuffer.length > 5000) {
    auditBuffer.shift();
  }
  return record;
}

export function listAuditEvents(filter?: { tenantId?: string; limit?: number }): AuditEventRecord[] {
  const list = filter?.tenantId
    ? auditBuffer.filter((e) => e.tenantId === filter.tenantId)
    : [...auditBuffer];
  const limit = filter?.limit ?? 100;
  return list.slice(-limit).reverse();
}
