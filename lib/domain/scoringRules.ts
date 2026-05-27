import type { MatchSetInput, ScoringFormat } from "./types";

export function setTarget(scoringFormat: ScoringFormat, setNumber: number) {
  if (scoringFormat === "best_of_3" && setNumber === 3) {
    return 15;
  }

  return 25;
}

export function getSetWinner(
  scoringFormat: ScoringFormat,
  setNumber: number,
  teamAScore: number,
  teamBScore: number,
  teamAId: string,
  teamBId: string
) {
  const target = setTarget(scoringFormat, setNumber);
  const high = Math.max(teamAScore, teamBScore);
  const difference = Math.abs(teamAScore - teamBScore);

  if (high < target || difference < 2 || teamAScore === teamBScore) {
    return null;
  }

  return teamAScore > teamBScore ? teamAId : teamBId;
}

export function validateSetScore(
  scoringFormat: ScoringFormat,
  setNumber: number,
  teamAScore: number,
  teamBScore: number
) {
  if (!Number.isInteger(teamAScore) || !Number.isInteger(teamBScore)) {
    return "Scores must be whole numbers.";
  }

  if (teamAScore < 0 || teamBScore < 0) {
    return "Scores cannot be negative.";
  }

  if (scoringFormat === "single_set" && setNumber !== 1) {
    return "Single-set matches can only have set 1.";
  }

  if (scoringFormat === "best_of_3" && (setNumber < 1 || setNumber > 3)) {
    return "Best-of-3 matches can only have sets 1 through 3.";
  }

  return null;
}

export function summarizeMatchWinner(
  scoringFormat: ScoringFormat,
  sets: MatchSetInput[],
  teamAId: string,
  teamBId: string
) {
  let teamASetWins = 0;
  let teamBSetWins = 0;

  for (const set of sets) {
    const winner = getSetWinner(
      scoringFormat,
      set.setNumber,
      set.teamAScore,
      set.teamBScore,
      teamAId,
      teamBId
    );

    if (winner === teamAId) teamASetWins += 1;
    if (winner === teamBId) teamBSetWins += 1;
  }

  if (scoringFormat === "single_set") {
    if (teamASetWins === 1) return { winnerTeamId: teamAId, loserTeamId: teamBId };
    if (teamBSetWins === 1) return { winnerTeamId: teamBId, loserTeamId: teamAId };
    return null;
  }

  if (teamASetWins >= 2) return { winnerTeamId: teamAId, loserTeamId: teamBId };
  if (teamBSetWins >= 2) return { winnerTeamId: teamBId, loserTeamId: teamAId };

  return null;
}

export function finalScoreSummary(scoringFormat: ScoringFormat, sets: MatchSetInput[]) {
  if (scoringFormat === "single_set") {
    const set = sets.find((item) => item.setNumber === 1);
    return set ? `${set.teamAScore}-${set.teamBScore}` : "0-0";
  }

  let teamAWins = 0;
  let teamBWins = 0;

  for (const set of sets) {
    if (set.teamAScore > set.teamBScore) teamAWins += 1;
    if (set.teamBScore > set.teamAScore) teamBWins += 1;
  }

  return `${teamAWins}-${teamBWins}`;
}
