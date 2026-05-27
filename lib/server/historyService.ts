import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/db";
import { historyRecords } from "@/lib/db/schema";
import { ApiError } from "@/lib/api/errors";
import { writeAuditLog, type AuditActor } from "./auditLog";

export async function listHistory(includeArchived = false) {
  const filters = [
    isNull(historyRecords.deletedAt),
    includeArchived ? undefined : ne(historyRecords.status, "archived")
  ].filter(Boolean);

  return db
    .select()
    .from(historyRecords)
    .where(and(...filters))
    .orderBy(desc(historyRecords.completedAt));
}

export async function getHistoryRecord(id: string) {
  const [record] = await db.select().from(historyRecords).where(eq(historyRecords.id, id)).limit(1);
  if (!record || record.deletedAt) throw new ApiError("History record not found.", 404);
  return record;
}

export async function archiveHistory(id: string, actor: AuditActor) {
  const before = await getHistoryRecord(id);
  if (before.status === "archived") return before;

  const [record] = await db
    .update(historyRecords)
    .set({ status: "archived", archivedAt: new Date(), updatedAt: new Date() })
    .where(eq(historyRecords.id, id))
    .returning();

  await writeAuditLog(actor, {
    actionType: "archive_history",
    entityType: "history_record",
    entityId: id,
    description: "Archived history record.",
    beforeValueJson: before,
    afterValueJson: record
  });

  return record;
}

export async function restoreHistory(id: string, actor: AuditActor) {
  const before = await getHistoryRecord(id);
  if (before.status !== "archived") return before;

  const [record] = await db
    .update(historyRecords)
    .set({ status: "active", archivedAt: null, updatedAt: new Date() })
    .where(eq(historyRecords.id, id))
    .returning();

  await writeAuditLog(actor, {
    actionType: "restore_history",
    entityType: "history_record",
    entityId: id,
    description: "Restored history record.",
    beforeValueJson: before,
    afterValueJson: record
  });

  return record;
}
