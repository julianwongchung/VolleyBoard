import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid
} from "drizzle-orm/pg-core";

export const competitionModeEnum = pgEnum("competition_mode", [
  "best_of_3",
  "single_set",
  "double_elimination"
]);
export const scoringFormatEnum = pgEnum("scoring_format", ["best_of_3", "single_set"]);
export const matchStatusEnum = pgEnum("match_status", [
  "upcoming",
  "live",
  "completed",
  "archived"
]);
export const teamStatusEnum = pgEnum("team_status", ["active", "archived"]);
export const userRoleEnum = pgEnum("user_role", ["admin", "guest"]);
export const userStatusEnum = pgEnum("user_status", ["active", "archived"]);
export const tournamentStatusEnum = pgEnum("tournament_status", [
  "draft",
  "active",
  "completed",
  "archived"
]);
export const bracketTypeEnum = pgEnum("bracket_type", [
  "winner",
  "loser",
  "grand_final",
  "reset_final"
]);
export const bracketPlacementMethodEnum = pgEnum("bracket_placement_method", [
  "seeded",
  "random",
  "order_added"
]);
export const tournamentTeamStatusEnum = pgEnum("tournament_team_status", [
  "active",
  "eliminated",
  "champion"
]);
export const historyRecordTypeEnum = pgEnum("history_record_type", ["match", "tournament"]);
export const historyRecordStatusEnum = pgEnum("history_record_status", [
  "active",
  "archived"
]);
export const slotEnum = pgEnum("slot_name", ["teamA", "teamB"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  authUserId: uuid("auth_user_id").notNull().unique(),
  email: text("email").notNull(),
  displayName: text("display_name"),
  role: userRoleEnum("role").notNull().default("guest"),
  status: userStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true })
});

export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  coachName: text("coach_name"),
  playerList: jsonb("player_list").$type<string[]>().notNull().default([]),
  logoUrl: text("logo_url"),
  logoKey: text("logo_key"),
  logoMime: text("logo_mime"),
  logoSize: integer("logo_size"),
  logoUpdatedAt: timestamp("logo_updated_at", { withTimezone: true }),
  status: teamStatusEnum("status").notNull().default("active"),
  previousStatusBeforeArchive: teamStatusEnum("previous_status_before_archive"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true })
});

export const tournaments = pgTable("tournaments", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  startDate: timestamp("start_date", { withTimezone: true }).notNull(),
  matchScoringFormat: scoringFormatEnum("match_scoring_format").notNull(),
  grandFinalScoringFormat: scoringFormatEnum("grand_final_scoring_format").notNull(),
  bracketResetEnabled: boolean("bracket_reset_enabled").notNull().default(true),
  placementMethod: bracketPlacementMethodEnum("placement_method").notNull().default("order_added"),
  status: tournamentStatusEnum("status").notNull().default("draft"),
  previousStatusBeforeArchive: tournamentStatusEnum("previous_status_before_archive"),
  championTeamId: uuid("champion_team_id").references(() => teams.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true })
});

export const matches = pgTable("matches", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamAId: uuid("team_a_id").notNull().references(() => teams.id),
  teamBId: uuid("team_b_id").notNull().references(() => teams.id),
  teamANameSnapshot: text("team_a_name_snapshot").notNull(),
  teamBNameSnapshot: text("team_b_name_snapshot").notNull(),
  competitionMode: competitionModeEnum("competition_mode").notNull(),
  scoringFormat: scoringFormatEnum("scoring_format").notNull(),
  tournamentId: uuid("tournament_id").references(() => tournaments.id),
  scheduledDateTime: timestamp("scheduled_date_time", { withTimezone: true }),
  venueOrCourt: text("venue_or_court"),
  displayNotes: text("display_notes"),
  status: matchStatusEnum("status").notNull().default("upcoming"),
  previousStatusBeforeArchive: matchStatusEnum("previous_status_before_archive"),
  currentSet: integer("current_set").notNull().default(1),
  winnerTeamId: uuid("winner_team_id").references(() => teams.id),
  loserTeamId: uuid("loser_team_id").references(() => teams.id),
  bracketType: bracketTypeEnum("bracket_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true })
});

export const matchSets = pgTable("match_sets", {
  id: uuid("id").primaryKey().defaultRandom(),
  matchId: uuid("match_id").notNull().references(() => matches.id),
  setNumber: integer("set_number").notNull(),
  teamAScore: integer("team_a_score").notNull().default(0),
  teamBScore: integer("team_b_score").notNull().default(0),
  winnerTeamId: uuid("winner_team_id").references(() => teams.id),
  isCompleted: boolean("is_completed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const rankings = pgTable("rankings", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id),
  competitionMode: competitionModeEnum("competition_mode").notNull(),
  matchesPlayed: integer("matches_played").notNull().default(0),
  wins: integer("wins").notNull().default(0),
  losses: integer("losses").notNull().default(0),
  setsWon: integer("sets_won").notNull().default(0),
  setsLost: integer("sets_lost").notNull().default(0),
  pointsEarned: integer("points_earned").notNull().default(0),
  pointsFor: integer("points_for").notNull().default(0),
  pointsAgainst: integer("points_against").notNull().default(0),
  pointDifference: integer("point_difference").notNull().default(0),
  setDifference: integer("set_difference").notNull().default(0),
  rankPosition: integer("rank_position").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const tournamentTeams = pgTable("tournament_teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  tournamentId: uuid("tournament_id").notNull().references(() => tournaments.id),
  teamId: uuid("team_id").notNull().references(() => teams.id),
  seedNumber: integer("seed_number"),
  bracketPosition: integer("bracket_position"),
  lossCount: integer("loss_count").notNull().default(0),
  status: tournamentTeamStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const bracketMatches = pgTable("bracket_matches", {
  id: uuid("id").primaryKey().defaultRandom(),
  tournamentId: uuid("tournament_id").notNull().references(() => tournaments.id),
  matchId: uuid("match_id").notNull().references(() => matches.id),
  bracketType: bracketTypeEnum("bracket_type").notNull(),
  roundNumber: integer("round_number").notNull(),
  roundCode: text("round_code").notNull(),
  bracketPosition: integer("bracket_position").notNull(),
  teamAId: uuid("team_a_id").references(() => teams.id),
  teamBId: uuid("team_b_id").references(() => teams.id),
  winnerTeamId: uuid("winner_team_id").references(() => teams.id),
  loserTeamId: uuid("loser_team_id").references(() => teams.id),
  winnerAdvancesToBracketMatchId: uuid("winner_advances_to_bracket_match_id"),
  winnerAdvancesToSlot: slotEnum("winner_advances_to_slot"),
  loserAdvancesToBracketMatchId: uuid("loser_advances_to_bracket_match_id"),
  loserAdvancesToSlot: slotEnum("loser_advances_to_slot"),
  eliminationStatus: text("elimination_status"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const historyRecords = pgTable("history_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  recordType: historyRecordTypeEnum("record_type").notNull(),
  matchId: uuid("match_id").references(() => matches.id),
  tournamentId: uuid("tournament_id").references(() => tournaments.id),
  title: text("title").notNull(),
  finalScoreSummary: text("final_score_summary"),
  winnerTeamId: uuid("winner_team_id").references(() => teams.id),
  loserTeamId: uuid("loser_team_id").references(() => teams.id),
  competitionMode: competitionModeEnum("competition_mode"),
  status: historyRecordStatusEnum("status").notNull().default("active"),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorUserId: uuid("actor_user_id").references(() => users.id),
  actorEmailSnapshot: text("actor_email_snapshot"),
  actionType: text("action_type").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id"),
  description: text("description").notNull(),
  beforeValueJson: jsonb("before_value_json"),
  afterValueJson: jsonb("after_value_json"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
