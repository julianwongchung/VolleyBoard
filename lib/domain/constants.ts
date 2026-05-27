import type {
  BracketPlacementMethod,
  BracketType,
  CompetitionMode,
  MatchStatus,
  ScoringFormat,
  TeamStatus,
  TournamentStatus,
  UserRole
} from "./types";

export const competitionModes = [
  "best_of_3",
  "single_set",
  "double_elimination"
] as const satisfies readonly CompetitionMode[];

export const scoringFormats = [
  "best_of_3",
  "single_set"
] as const satisfies readonly ScoringFormat[];

export const matchStatuses = [
  "upcoming",
  "live",
  "completed",
  "archived"
] as const satisfies readonly MatchStatus[];

export const teamStatuses = [
  "active",
  "archived"
] as const satisfies readonly TeamStatus[];

export const tournamentStatuses = [
  "draft",
  "active",
  "completed",
  "archived"
] as const satisfies readonly TournamentStatus[];

export const bracketTypes = [
  "winner",
  "loser",
  "grand_final",
  "reset_final"
] as const satisfies readonly BracketType[];

export const bracketPlacementMethods = [
  "seeded",
  "random",
  "order_added"
] as const satisfies readonly BracketPlacementMethod[];

export const userRoles = ["admin", "guest"] as const satisfies readonly UserRole[];

export const normalCompetitionModes = ["best_of_3", "single_set"] as const;
