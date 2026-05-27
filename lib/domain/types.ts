export type CompetitionMode = "best_of_3" | "single_set" | "double_elimination";
export type ScoringFormat = "best_of_3" | "single_set";
export type TournamentStatus = "draft" | "active" | "completed" | "archived";
export type MatchStatus = "upcoming" | "live" | "completed" | "archived";
export type TeamStatus = "active" | "archived";
export type HistoryRecordStatus = "active" | "archived";
export type TournamentTeamStatus = "active" | "eliminated" | "champion";
export type BracketType = "winner" | "loser" | "grand_final" | "reset_final";
export type BracketPlacementMethod = "seeded" | "random" | "order_added";
export type UserRole = "admin" | "guest";

export type SlotName = "teamA" | "teamB";

export type MatchSetInput = {
  setNumber: number;
  teamAScore: number;
  teamBScore: number;
};

export type RankingSummary = {
  teamId: string;
  competitionMode: Exclude<CompetitionMode, "double_elimination">;
  matchesPlayed: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  pointsEarned: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDifference: number;
  setDifference: number;
  rankPosition: number;
};
