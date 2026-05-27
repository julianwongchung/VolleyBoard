import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/db";
import { historyRecords, matches, matchSets, teams } from "@/lib/db/schema";
import { ApiError } from "@/lib/api/errors";
import { matchSchema, matchUpdateSchema, scoreCorrectionSchema, scoreSchema } from "@/lib/domain/validation";
import type { MatchSetInput } from "@/lib/domain/types";
import {
  finalScoreSummary,
  getSetWinner,
  summarizeMatchWinner,
  validateSetScore
} from "@/lib/domain/scoringRules";
import { recalculateRankings } from "./rankingService";
import { writeAuditLog, type AuditActor } from "./auditLog";

export async function listMatches(includeArchived = false, status?: string | null, mode?: string | null) {
  const filters = [
    isNull(matches.deletedAt),
    includeArchived ? undefined : ne(matches.status, "archived"),
    status ? eq(matches.status, status as never) : undefined,
    mode ? eq(matches.competitionMode, mode as never) : undefined
  ].filter(Boolean);

  const rows = await db
    .select()
    .from(matches)
    .where(and(...filters))
    .orderBy(desc(matches.scheduledDateTime), desc(matches.createdAt));

  const withSets = await Promise.all(
    rows.map(async (match) => ({
      ...match,
      sets: await db.select().from(matchSets).where(eq(matchSets.matchId, match.id))
    }))
  );

  return withSets;
}

export async function createMatch(body: unknown, actor: AuditActor) {
  const input = matchSchema.parse(body);
  const [teamA] = await db.select().from(teams).where(eq(teams.id, input.teamAId)).limit(1);
  const [teamB] = await db.select().from(teams).where(eq(teams.id, input.teamBId)).limit(1);

  if (!teamA || !teamB || teamA.deletedAt || teamB.deletedAt) {
    throw new ApiError("Both teams must exist.", 422);
  }

  if (teamA.status === "archived" || teamB.status === "archived") {
    throw new ApiError("Archived teams cannot be selected for new matches.", 422);
  }

  const [match] = await db
    .insert(matches)
    .values({
      ...input,
      scheduledDateTime: input.scheduledDateTime ? new Date(input.scheduledDateTime) : null,
      teamANameSnapshot: teamA.name,
      teamBNameSnapshot: teamB.name,
      currentSet: 1,
      status: "upcoming"
    })
    .returning();

  await db.insert(matchSets).values({
    matchId: match.id,
    setNumber: 1
  });

  await writeAuditLog(actor, {
    actionType: "create_match",
    entityType: "match",
    entityId: match.id,
    description: `Created ${match.teamANameSnapshot} vs ${match.teamBNameSnapshot}.`,
    afterValueJson: match
  });

  return getMatch(match.id);
}

export async function getMatch(id: string) {
  const [match] = await db.select().from(matches).where(eq(matches.id, id)).limit(1);
  if (!match || match.deletedAt) throw new ApiError("Match not found.", 404);

  const sets = await db
    .select()
    .from(matchSets)
    .where(eq(matchSets.matchId, id))
    .orderBy(matchSets.setNumber);

  return { ...match, sets };
}

export async function updateMatch(id: string, body: unknown, actor: AuditActor) {
  const input = matchUpdateSchema.parse(body);
  const [before] = await db.select().from(matches).where(eq(matches.id, id)).limit(1);
  if (!before || before.deletedAt) throw new ApiError("Match not found.", 404);
  if (before.status === "archived") throw new ApiError("Restore the match before editing it.", 409);

  if (before.status !== "upcoming") {
    delete input.teamAId;
    delete input.teamBId;
    delete input.competitionMode;
    delete input.scoringFormat;
    delete input.tournamentId;
  }

  const patch = {
    ...input,
    scheduledDateTime: input.scheduledDateTime ? new Date(input.scheduledDateTime) : undefined,
    updatedAt: new Date()
  };

  const [match] = await db.update(matches).set(patch).where(eq(matches.id, id)).returning();

  await writeAuditLog(actor, {
    actionType: "edit_match",
    entityType: "match",
    entityId: id,
    description: "Edited match metadata.",
    beforeValueJson: before,
    afterValueJson: match
  });

  return getMatch(id);
}

export async function updateScore(id: string, body: unknown, actor: AuditActor) {
  const input = scoreSchema.parse(body);
  const match = await getMatch(id);
  if (match.status === "archived" || match.status === "completed") {
    throw new ApiError("Scores can only be updated for upcoming or live matches.", 409);
  }

  const validation = validateSetScore(
    match.scoringFormat,
    input.setNumber,
    input.teamAScore,
    input.teamBScore
  );
  if (validation) throw new ApiError(validation, 422);

  const winnerTeamId = getSetWinner(
    match.scoringFormat,
    input.setNumber,
    input.teamAScore,
    input.teamBScore,
    match.teamAId,
    match.teamBId
  );

  const [existing] = await db
    .select()
    .from(matchSets)
    .where(and(eq(matchSets.matchId, id), eq(matchSets.setNumber, input.setNumber)))
    .limit(1);

  if (existing) {
    await db
      .update(matchSets)
      .set({
        teamAScore: input.teamAScore,
        teamBScore: input.teamBScore,
        winnerTeamId,
        isCompleted: Boolean(winnerTeamId),
        updatedAt: new Date()
      })
      .where(eq(matchSets.id, existing.id));
  } else {
    await db.insert(matchSets).values({
      matchId: id,
      setNumber: input.setNumber,
      teamAScore: input.teamAScore,
      teamBScore: input.teamBScore,
      winnerTeamId,
      isCompleted: Boolean(winnerTeamId)
    });
  }

  await db
    .update(matches)
    .set({ status: "live", currentSet: input.setNumber, updatedAt: new Date() })
    .where(eq(matches.id, id));

  await writeAuditLog(actor, {
    actionType: "update_score",
    entityType: "match",
    entityId: id,
    description: "Updated live match score.",
    afterValueJson: input
  });

  return getMatch(id);
}

export async function endSet(id: string, actor: AuditActor) {
  const match = await getMatch(id);
  const current = match.sets.find((set) => set.setNumber === match.currentSet);
  if (!current) throw new ApiError("Current set was not found.", 404);

  const winnerTeamId = getSetWinner(
    match.scoringFormat,
    current.setNumber,
    current.teamAScore,
    current.teamBScore,
    match.teamAId,
    match.teamBId
  );
  if (!winnerTeamId) throw new ApiError("Set score does not satisfy volleyball winning rules.", 422);

  await db
    .update(matchSets)
    .set({ winnerTeamId, isCompleted: true, updatedAt: new Date() })
    .where(eq(matchSets.id, current.id));

  const winner = summarizeMatchWinner(match.scoringFormat, match.sets, match.teamAId, match.teamBId);

  if (winner) {
    return endMatch(id, actor);
  }

  const nextSet = match.currentSet + 1;
  const [existingNext] = await db
    .select()
    .from(matchSets)
    .where(and(eq(matchSets.matchId, id), eq(matchSets.setNumber, nextSet)))
    .limit(1);

  if (!existingNext) {
    await db.insert(matchSets).values({ matchId: id, setNumber: nextSet });
  }

  await db
    .update(matches)
    .set({ currentSet: nextSet, status: "live", updatedAt: new Date() })
    .where(eq(matches.id, id));

  await writeAuditLog(actor, {
    actionType: "end_set",
    entityType: "match",
    entityId: id,
    description: `Ended set ${current.setNumber}.`
  });

  return getMatch(id);
}

export async function endMatch(id: string, actor: AuditActor) {
  const match = await getMatch(id);
  if (match.status === "archived") throw new ApiError("Archived matches cannot be completed.", 409);

  const setInputs = match.sets.map((set) => ({
    setNumber: set.setNumber,
    teamAScore: set.teamAScore,
    teamBScore: set.teamBScore
  }));
  const winner = summarizeMatchWinner(match.scoringFormat, setInputs, match.teamAId, match.teamBId);
  if (!winner) throw new ApiError("Match winning condition has not been reached.", 422);

  const completedAt = new Date();
  const [updated] = await db
    .update(matches)
    .set({
      status: "completed",
      winnerTeamId: winner.winnerTeamId,
      loserTeamId: winner.loserTeamId,
      completedAt,
      updatedAt: completedAt
    })
    .where(eq(matches.id, id))
    .returning();

  await upsertMatchHistory(updated, setInputs, completedAt);

  if (updated.competitionMode !== "double_elimination") {
    await recalculateRankings(updated.competitionMode);
  }

  await writeAuditLog(actor, {
    actionType: "end_match",
    entityType: "match",
    entityId: id,
    description: "Completed match.",
    afterValueJson: updated
  });

  return getMatch(id);
}

export async function correctScore(id: string, body: unknown, actor: AuditActor) {
  const input = scoreCorrectionSchema.parse(body);
  const match = await getMatch(id);

  if (match.status !== "completed" || match.archivedAt) {
    throw new ApiError("Only completed, non-archived matches can be corrected.", 409);
  }

  const sets: MatchSetInput[] = input.sets ?? [
    {
      setNumber: input.setNumber!,
      teamAScore: input.teamAScore!,
      teamBScore: input.teamBScore!
    }
  ];

  if (match.scoringFormat === "single_set" && sets.some((set) => set.setNumber !== 1)) {
    throw new ApiError("Single-set corrections can only update set 1.", 422);
  }

  for (const set of sets) {
    const error = validateSetScore(match.scoringFormat, set.setNumber, set.teamAScore, set.teamBScore);
    if (error) throw new ApiError(error, 422);
  }

  const merged = new Map<number, MatchSetInput>();
  for (const set of match.sets) {
    merged.set(set.setNumber, {
      setNumber: set.setNumber,
      teamAScore: set.teamAScore,
      teamBScore: set.teamBScore
    });
  }
  for (const set of sets) merged.set(set.setNumber, set);

  const winner = summarizeMatchWinner(match.scoringFormat, [...merged.values()], match.teamAId, match.teamBId);
  if (!winner) throw new ApiError("Corrected scores do not produce a valid match winner.", 422);

  for (const set of sets) {
    const setWinner = getSetWinner(
      match.scoringFormat,
      set.setNumber,
      set.teamAScore,
      set.teamBScore,
      match.teamAId,
      match.teamBId
    );

    await db
      .update(matchSets)
      .set({
        teamAScore: set.teamAScore,
        teamBScore: set.teamBScore,
        winnerTeamId: setWinner,
        isCompleted: Boolean(setWinner),
        updatedAt: new Date()
      })
      .where(and(eq(matchSets.matchId, id), eq(matchSets.setNumber, set.setNumber)));
  }

  const [updated] = await db
    .update(matches)
    .set({
      winnerTeamId: winner.winnerTeamId,
      loserTeamId: winner.loserTeamId,
      updatedAt: new Date()
    })
    .where(eq(matches.id, id))
    .returning();

  await upsertMatchHistory(updated, [...merged.values()], updated.completedAt ?? new Date());

  if (updated.competitionMode !== "double_elimination") {
    await recalculateRankings(updated.competitionMode);
  }

  await writeAuditLog(actor, {
    actionType: "correct_score",
    entityType: "match",
    entityId: id,
    description: input.correctionReason ?? "Corrected completed score.",
    beforeValueJson: match.sets,
    afterValueJson: sets
  });

  return getMatch(id);
}

export async function archiveMatch(id: string, actor: AuditActor) {
  const [before] = await db.select().from(matches).where(eq(matches.id, id)).limit(1);
  if (!before || before.deletedAt) throw new ApiError("Match not found.", 404);
  if (before.status === "archived") return before;

  const [match] = await db
    .update(matches)
    .set({
      status: "archived",
      previousStatusBeforeArchive: before.status,
      archivedAt: new Date(),
      updatedAt: new Date()
    })
    .where(eq(matches.id, id))
    .returning();

  await db
    .update(historyRecords)
    .set({ status: "archived", archivedAt: new Date(), updatedAt: new Date() })
    .where(eq(historyRecords.matchId, id));

  if (before.competitionMode !== "double_elimination") await recalculateRankings(before.competitionMode);

  await writeAuditLog(actor, {
    actionType: "archive_match",
    entityType: "match",
    entityId: id,
    description: "Archived match.",
    beforeValueJson: before,
    afterValueJson: match
  });

  return getMatch(id);
}

export async function restoreMatch(id: string, actor: AuditActor) {
  const [before] = await db.select().from(matches).where(eq(matches.id, id)).limit(1);
  if (!before || before.deletedAt) throw new ApiError("Match not found.", 404);
  if (before.status !== "archived") return before;

  const restoredStatus = before.previousStatusBeforeArchive ?? "upcoming";
  const [match] = await db
    .update(matches)
    .set({
      status: restoredStatus,
      previousStatusBeforeArchive: null,
      archivedAt: null,
      updatedAt: new Date()
    })
    .where(eq(matches.id, id))
    .returning();

  await db
    .update(historyRecords)
    .set({ status: "active", archivedAt: null, updatedAt: new Date() })
    .where(eq(historyRecords.matchId, id));

  if (match.competitionMode !== "double_elimination") await recalculateRankings(match.competitionMode);

  await writeAuditLog(actor, {
    actionType: "restore_match",
    entityType: "match",
    entityId: id,
    description: "Restored match.",
    beforeValueJson: before,
    afterValueJson: match
  });

  return getMatch(id);
}

async function upsertMatchHistory(
  match: typeof matches.$inferSelect,
  sets: MatchSetInput[],
  completedAt: Date
) {
  const title = `${match.teamANameSnapshot} vs ${match.teamBNameSnapshot}`;
  const summary = finalScoreSummary(match.scoringFormat, sets);
  const [existing] = await db
    .select()
    .from(historyRecords)
    .where(eq(historyRecords.matchId, match.id))
    .limit(1);

  const values = {
    recordType: "match" as const,
    matchId: match.id,
    title,
    finalScoreSummary: summary,
    winnerTeamId: match.winnerTeamId,
    loserTeamId: match.loserTeamId,
    competitionMode: match.competitionMode,
    status: "active" as const,
    completedAt,
    updatedAt: new Date()
  };

  if (existing) {
    await db.update(historyRecords).set(values).where(eq(historyRecords.id, existing.id));
  } else {
    await db.insert(historyRecords).values(values);
  }
}
