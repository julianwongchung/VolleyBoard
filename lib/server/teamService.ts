import { and, eq, ilike, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/db";
import { teams } from "@/lib/db/schema";
import { ApiError } from "@/lib/api/errors";
import { teamSchema } from "@/lib/domain/validation";
import { recalculateRankings } from "./rankingService";
import { writeAuditLog, type AuditActor } from "./auditLog";

export async function listTeams(includeArchived = false, search?: string | null) {
  const filters = [
    isNull(teams.deletedAt),
    includeArchived ? undefined : ne(teams.status, "archived"),
    search ? ilike(teams.name, `%${search}%`) : undefined
  ].filter(Boolean);

  return db.select().from(teams).where(and(...filters)).orderBy(teams.name);
}

export async function createTeam(body: unknown, actor: AuditActor) {
  const input = teamSchema.parse(body);
  const [existing] = await db
    .select()
    .from(teams)
    .where(and(eq(teams.name, input.name), eq(teams.status, "active"), isNull(teams.deletedAt)))
    .limit(1);

  if (existing) {
    throw new ApiError("An active team with this name already exists.", 409);
  }

  const [team] = await db.insert(teams).values(input).returning();
  await writeAuditLog(actor, {
    actionType: "create_team",
    entityType: "team",
    entityId: team.id,
    description: `Created team ${team.name}.`,
    afterValueJson: team
  });

  return team;
}

export async function updateTeam(id: string, body: unknown, actor: AuditActor) {
  const input = teamSchema.partial().parse(body);
  const [before] = await db.select().from(teams).where(eq(teams.id, id)).limit(1);
  if (!before || before.deletedAt) throw new ApiError("Team not found.", 404);
  if (before.status === "archived") throw new ApiError("Restore the team before editing it.", 409);

  const [team] = await db
    .update(teams)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(teams.id, id))
    .returning();

  await writeAuditLog(actor, {
    actionType: "edit_team",
    entityType: "team",
    entityId: id,
    description: `Edited team ${team.name}.`,
    beforeValueJson: before,
    afterValueJson: team
  });

  return team;
}

export async function archiveTeam(id: string, actor: AuditActor) {
  const [before] = await db.select().from(teams).where(eq(teams.id, id)).limit(1);
  if (!before || before.deletedAt) throw new ApiError("Team not found.", 404);
  if (before.status === "archived") return before;

  const [team] = await db
    .update(teams)
    .set({
      status: "archived",
      previousStatusBeforeArchive: before.status,
      archivedAt: new Date(),
      updatedAt: new Date()
    })
    .where(eq(teams.id, id))
    .returning();

  await recalculateRankings();
  await writeAuditLog(actor, {
    actionType: "archive_team",
    entityType: "team",
    entityId: id,
    description: `Archived team ${team.name}.`,
    beforeValueJson: before,
    afterValueJson: team
  });

  return team;
}

export async function restoreTeam(id: string, actor: AuditActor) {
  const [before] = await db.select().from(teams).where(eq(teams.id, id)).limit(1);
  if (!before || before.deletedAt) throw new ApiError("Team not found.", 404);
  if (before.status !== "archived") return before;

  const [team] = await db
    .update(teams)
    .set({
      status: before.previousStatusBeforeArchive ?? "active",
      previousStatusBeforeArchive: null,
      archivedAt: null,
      updatedAt: new Date()
    })
    .where(eq(teams.id, id))
    .returning();

  await recalculateRankings();
  await writeAuditLog(actor, {
    actionType: "restore_team",
    entityType: "team",
    entityId: id,
    description: `Restored team ${team.name}.`,
    beforeValueJson: before,
    afterValueJson: team
  });

  return team;
}
