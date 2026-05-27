import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/db";
import { matchSets, matches, rankings, teams } from "@/lib/db/schema";
import type { RankingSummary } from "@/lib/domain/types";
import { normalCompetitionModes } from "@/lib/domain/constants";

type NormalMode = RankingSummary["competitionMode"];

export async function recalculateRankings(mode?: NormalMode) {
  const modes = mode ? [mode] : [...normalCompetitionModes];
  const summaries: RankingSummary[] = [];

  for (const competitionMode of modes) {
    const activeTeams = await db
      .select()
      .from(teams)
      .where(and(eq(teams.status, "active"), isNull(teams.deletedAt)));

    const rows = await db
      .select()
      .from(matches)
      .where(
        and(
          eq(matches.status, "completed"),
          eq(matches.competitionMode, competitionMode),
          isNull(matches.deletedAt),
          isNull(matches.archivedAt)
        )
      );

    const byTeam = new Map<string, RankingSummary>();

    for (const team of activeTeams) {
      byTeam.set(team.id, {
        teamId: team.id,
        competitionMode,
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        setsWon: 0,
        setsLost: 0,
        pointsEarned: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        pointDifference: 0,
        setDifference: 0,
        rankPosition: 0
      });
    }

    for (const match of rows) {
      const teamA = byTeam.get(match.teamAId);
      const teamB = byTeam.get(match.teamBId);
      if (!teamA || !teamB || !match.winnerTeamId || !match.loserTeamId) continue;

      const sets = await db.select().from(matchSets).where(eq(matchSets.matchId, match.id));
      teamA.matchesPlayed += 1;
      teamB.matchesPlayed += 1;

      if (match.winnerTeamId === match.teamAId) {
        teamA.wins += 1;
        teamA.pointsEarned += 3;
        teamB.losses += 1;
      } else {
        teamB.wins += 1;
        teamB.pointsEarned += 3;
        teamA.losses += 1;
      }

      for (const set of sets) {
        teamA.pointsFor += set.teamAScore;
        teamA.pointsAgainst += set.teamBScore;
        teamB.pointsFor += set.teamBScore;
        teamB.pointsAgainst += set.teamAScore;

        if (set.winnerTeamId === match.teamAId) {
          teamA.setsWon += 1;
          teamB.setsLost += 1;
        }
        if (set.winnerTeamId === match.teamBId) {
          teamB.setsWon += 1;
          teamA.setsLost += 1;
        }
      }
    }

    const ranked = [...byTeam.values()]
      .map((item) => ({
        ...item,
        pointDifference: item.pointsFor - item.pointsAgainst,
        setDifference: item.setsWon - item.setsLost
      }))
      .sort((a, b) => {
        return (
          b.pointsEarned - a.pointsEarned ||
          b.wins - a.wins ||
          b.setDifference - a.setDifference ||
          b.pointDifference - a.pointDifference ||
          a.teamId.localeCompare(b.teamId)
        );
      })
      .map((item, index) => ({ ...item, rankPosition: index + 1 }));

    await db.delete(rankings).where(eq(rankings.competitionMode, competitionMode));

    if (ranked.length > 0) {
      await db.insert(rankings).values(ranked);
    }

    summaries.push(...ranked);
  }

  return summaries;
}

export async function listRankings(mode?: NormalMode, includeArchived = false) {
  const base = db
    .select({
      id: rankings.id,
      teamId: rankings.teamId,
      teamName: teams.name,
      competitionMode: rankings.competitionMode,
      matchesPlayed: rankings.matchesPlayed,
      wins: rankings.wins,
      losses: rankings.losses,
      setsWon: rankings.setsWon,
      setsLost: rankings.setsLost,
      pointsEarned: rankings.pointsEarned,
      pointsFor: rankings.pointsFor,
      pointsAgainst: rankings.pointsAgainst,
      pointDifference: rankings.pointDifference,
      setDifference: rankings.setDifference,
      rankPosition: rankings.rankPosition,
      updatedAt: rankings.updatedAt
    })
    .from(rankings)
    .innerJoin(teams, eq(rankings.teamId, teams.id));

  const filters = [
    isNull(teams.deletedAt),
    includeArchived ? undefined : ne(teams.status, "archived"),
    mode ? eq(rankings.competitionMode, mode) : undefined
  ].filter(Boolean);

  return base.where(and(...filters));
}
