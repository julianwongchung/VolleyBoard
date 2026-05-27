import { db } from "@/lib/db/db";
import { auditLogs } from "@/lib/db/schema";

export type AuditActor = {
  actorUserId?: string | null;
  actorEmailSnapshot?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export async function writeAuditLog(
  actor: AuditActor | null,
  input: {
    actionType: string;
    entityType: string;
    entityId?: string | null;
    description: string;
    beforeValueJson?: unknown;
    afterValueJson?: unknown;
  }
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: actor?.actorUserId ?? null,
      actorEmailSnapshot: actor?.actorEmailSnapshot ?? null,
      ipAddress: actor?.ipAddress ?? null,
      userAgent: actor?.userAgent ?? null,
      actionType: input.actionType,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      description: input.description,
      beforeValueJson: input.beforeValueJson,
      afterValueJson: input.afterValueJson
    });
  } catch (error) {
    console.error("Audit log failed", error);
  }
}
