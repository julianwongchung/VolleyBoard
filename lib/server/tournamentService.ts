import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/db";
import {
  bracketMatches,
  historyRecords,
  matches,
  matchSets,
  teams,
  tournaments,
  tournamentTeams
} from "@/lib/db/schema";
import { ApiError } from "@/lib/api/errors";
import { tournamentSchema } from "@/lib/domain/validation";
import { writeAuditLog, type AuditActor } from "./auditLog";

export async function listTournaments(includeArchived = false) {
  const filters = [
    isNull(tournaments.deletedAt),
    includeArchived ? undefined : ne(tournaments.status, "archived")
  ].filter(Boolean);

  const rows = await db.select().from(tournaments).where(and(...filters)).orderBy(asc(tournaments.startDate));

  return Promise.all(
    rows.map(async (tournament) => ({
      ...tournament,
      teams: await db
        .select()
        .from(tournamentTeams)
        .where(eq(tournamentTeams.tournamentId, tournament.id))
        .orderBy(asc(tournamentTeams.bracketPosition))
    }))
  );
}

export async function createTournament(body: unknown, actor: AuditActor) {
  const input = tournamentSchema.parse(body);
  const uniqueTeamIds = new Set(input.teamIds);
  if (uniqueTeamIds.size !== input.teamIds.length) {
    throw new ApiError("Duplicate tournament teams are not allowed.", 422);
  }

  const activeTeams = await db.select().from(teams).where(and(eq(teams.status, "active"), isNull(teams.deletedAt)));
  const activeIds = new Set(activeTeams.map((team) => team.id));
  for (const teamId of input.teamIds) {
    if (!activeIds.has(teamId)) throw new ApiError("Tournament teams must be active teams.", 422);
  }

  const [tournament] = await db
    .insert(tournaments)
    .values({
      name: input.name,
      startDate: new Date(input.startDate),
      matchScoringFormat: input.matchScoringFormat,
      grandFinalScoringFormat: input.grandFinalScoringFormat,
      bracketResetEnabled: input.bracketResetEnabled,
      placementMethod: input.placementMethod,
      status: "draft"
    })
    .returning();

  await db.insert(tournamentTeams).values(
    input.teamIds.map((teamId, index) => ({
      tournamentId: tournament.id,
      teamId,
      bracketPosition: index + 1,
      seedNumber: input.placementMethod === "seeded" ? index + 1 : null
    }))
  );

  await writeAuditLog(actor, {
    actionType: "create_tournament",
    entityType: "tournament",
    entityId: tournament.id,
    description: `Created tournament ${tournament.name}.`,
    afterValueJson: tournament
  });

  return getTournament(tournament.id);
}

export async function getTournament(id: string) {
  const [tournament] = await db.select().from(tournaments).where(eq(tournaments.id, id)).limit(1);
  if (!tournament || tournament.deletedAt) throw new ApiError("Tournament not found.", 404);

  const participants = await db
    .select()
    .from(tournamentTeams)
    .where(eq(tournamentTeams.tournamentId, id))
    .orderBy(asc(tournamentTeams.bracketPosition));

  return { ...tournament, teams: participants };
}

export async function generateBracket(id: string, actor: AuditActor) {
  const tournament = await getTournament(id);
  if (tournament.status !== "draft") {
    throw new ApiError("Brackets can only be generated while a tournament is in draft.", 409);
  }

  const existing = await db.select().from(bracketMatches).where(eq(bracketMatches.tournamentId, id)).limit(1);
  if (existing.length > 0) throw new ApiError("Bracket has already been generated.", 409);

  const participants = tournament.teams;
  if (participants.length < 4) throw new ApiError("At least four teams are required.", 422);

  const teamRows = await db.select().from(teams).where(and(eq(teams.status, "active"), isNull(teams.deletedAt)));
  const teamNames = new Map(teamRows.map((team) => [team.id, team.name]));
  const pairCount = Math.floor(participants.length / 2);
  const generated = [];

  for (let index = 0; index < pairCount; index += 1) {
    const teamA = participants[index];
    const teamB = participants[participants.length - 1 - index];
    const [match] = await db
      .insert(matches)
      .values({
        teamAId: teamA.teamId,
        teamBId: teamB.teamId,
        teamANameSnapshot: teamNames.get(teamA.teamId) ?? "Team A",
        teamBNameSnapshot: teamNames.get(teamB.teamId) ?? "Team B",
        competitionMode: "double_elimination",
        scoringFormat: tournament.matchScoringFormat,
        tournamentId: id,
        status: "upcoming",
        bracketType: "winner",
        currentSet: 1
      })
      .returning();

    await db.insert(matchSets).values({ matchId: match.id, setNumber: 1 });

    const [bracket] = await db
      .insert(bracketMatches)
      .values({
        tournamentId: id,
        matchId: match.id,
        bracketType: "winner",
        roundNumber: 1,
        roundCode: "W1",
        bracketPosition: index + 1,
        teamAId: teamA.teamId,
        teamBId: teamB.teamId
      })
      .returning();

    generated.push(bracket);
  }

  await writeAuditLog(actor, {
    actionType: "generate_bracket",
    entityType: "tournament",
    entityId: id,
    description: "Generated opening winner bracket.",
    afterValueJson: generated
  });

  return getBracket(id);
}

export async function startTournament(id: string, actor: AuditActor) {
  const before = await getTournament(id);
  if (before.status !== "draft") throw new ApiError("Only draft tournaments can be started.", 409);
  const brackets = await db.select().from(bracketMatches).where(eq(bracketMatches.tournamentId, id)).limit(1);
  if (brackets.length === 0) throw new ApiError("Generate a bracket before starting the tournament.", 409);

  const [tournament] = await db
    .update(tournaments)
    .set({ status: "active", updatedAt: new Date() })
    .where(eq(tournaments.id, id))
    .returning();

  await writeAuditLog(actor, {
    actionType: "start_tournament",
    entityType: "tournament",
    entityId: id,
    description: "Started tournament.",
    beforeValueJson: before,
    afterValueJson: tournament
  });

  return getTournament(id);
}

export async function archiveTournament(id: string, actor: AuditActor) {
  const before = await getTournament(id);
  if (before.status === "archived") return before;

  const [tournament] = await db
    .update(tournaments)
    .set({
      status: "archived",
      previousStatusBeforeArchive: before.status,
      archivedAt: new Date(),
      updatedAt: new Date()
    })
    .where(eq(tournaments.id, id))
    .returning();

  await writeAuditLog(actor, {
    actionType: "archive_tournament",
    entityType: "tournament",
    entityId: id,
    description: "Archived tournament.",
    beforeValueJson: before,
    afterValueJson: tournament
  });

  return getTournament(id);
}

export async function restoreTournament(id: string, actor: AuditActor) {
  const before = await getTournament(id);
  if (before.status !== "archived") return before;

  const [tournament] = await db
    .update(tournaments)
    .set({
      status: before.previousStatusBeforeArchive ?? "draft",
      previousStatusBeforeArchive: null,
      archivedAt: null,
      updatedAt: new Date()
    })
    .where(eq(tournaments.id, id))
    .returning();

  await writeAuditLog(actor, {
    actionType: "restore_tournament",
    entityType: "tournament",
    entityId: id,
    description: "Restored tournament.",
    beforeValueJson: before,
    afterValueJson: tournament
  });

  return getTournament(id);
}

export async function completeTournament(id: string, actor: AuditActor) {
  const before = await getTournament(id);
  const champion = before.teams.find((team) => team.status === "champion");
  if (!champion) throw new ApiError("No champion has been decided yet.", 409);

  const completedAt = new Date();
  const [tournament] = await db
    .update(tournaments)
    .set({
      status: "completed",
      championTeamId: champion.teamId,
      completedAt,
      updatedAt: completedAt
    })
    .where(eq(tournaments.id, id))
    .returning();

  await db.insert(historyRecords).values({
    recordType: "tournament",
    tournamentId: id,
    title: tournament.name,
    winnerTeamId: champion.teamId,
    status: "active",
    completedAt
  });

  await writeAuditLog(actor, {
    actionType: "complete_tournament",
    entityType: "tournament",
    entityId: id,
    description: "Completed tournament.",
    beforeValueJson: before,
    afterValueJson: tournament
  });

  return getTournament(id);
}

export async function getBracket(tournamentId?: string) {
  const rows = tournamentId
    ? await db.select().from(bracketMatches).where(eq(bracketMatches.tournamentId, tournamentId))
    : await db.select().from(bracketMatches);

  return Promise.all(
    rows.map(async (bracket) => ({
      ...bracket,
      match: (await db.select().from(matches).where(eq(matches.id, bracket.matchId)).limit(1))[0],
      sets: await db.select().from(matchSets).where(eq(matchSets.matchId, bracket.matchId))
    }))
  );
}
