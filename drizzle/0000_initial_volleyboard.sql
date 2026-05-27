create type competition_mode as enum ('best_of_3', 'single_set', 'double_elimination');
create type scoring_format as enum ('best_of_3', 'single_set');
create type match_status as enum ('upcoming', 'live', 'completed', 'archived');
create type team_status as enum ('active', 'archived');
create type user_role as enum ('admin', 'guest');
create type user_status as enum ('active', 'archived');
create type tournament_status as enum ('draft', 'active', 'completed', 'archived');
create type bracket_type as enum ('winner', 'loser', 'grand_final', 'reset_final');
create type bracket_placement_method as enum ('seeded', 'random', 'order_added');
create type tournament_team_status as enum ('active', 'eliminated', 'champion');
create type history_record_type as enum ('match', 'tournament');
create type history_record_status as enum ('active', 'archived');
create type slot_name as enum ('teamA', 'teamB');

create table users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique,
  email text not null,
  display_name text,
  role user_role not null default 'guest',
  status user_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  deleted_at timestamptz
);

create table teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  coach_name text,
  player_list jsonb not null default '[]'::jsonb,
  logo_url text,
  logo_key text,
  logo_mime text,
  logo_size integer,
  logo_updated_at timestamptz,
  status team_status not null default 'active',
  previous_status_before_archive team_status,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  deleted_at timestamptz
);

create unique index teams_active_name_idx on teams (lower(name)) where status = 'active' and deleted_at is null;

create table tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date timestamptz not null,
  match_scoring_format scoring_format not null,
  grand_final_scoring_format scoring_format not null,
  bracket_reset_enabled boolean not null default true,
  placement_method bracket_placement_method not null default 'order_added',
  status tournament_status not null default 'draft',
  previous_status_before_archive tournament_status,
  champion_team_id uuid references teams(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz
);

create table matches (
  id uuid primary key default gen_random_uuid(),
  team_a_id uuid not null references teams(id),
  team_b_id uuid not null references teams(id),
  team_a_name_snapshot text not null,
  team_b_name_snapshot text not null,
  competition_mode competition_mode not null,
  scoring_format scoring_format not null,
  tournament_id uuid references tournaments(id),
  scheduled_date_time timestamptz,
  venue_or_court text,
  display_notes text,
  status match_status not null default 'upcoming',
  previous_status_before_archive match_status,
  current_set integer not null default 1,
  winner_team_id uuid references teams(id),
  loser_team_id uuid references teams(id),
  bracket_type bracket_type,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz,
  constraint matches_different_teams check (team_a_id <> team_b_id),
  constraint matches_mode_scoring_check check (
    (competition_mode = 'best_of_3' and scoring_format = 'best_of_3' and tournament_id is null)
    or (competition_mode = 'single_set' and scoring_format = 'single_set' and tournament_id is null)
    or (competition_mode = 'double_elimination' and tournament_id is not null)
  )
);

create table match_sets (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches(id),
  set_number integer not null,
  team_a_score integer not null default 0,
  team_b_score integer not null default 0,
  winner_team_id uuid references teams(id),
  is_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint match_sets_non_negative_score check (team_a_score >= 0 and team_b_score >= 0),
  constraint match_sets_unique_set unique (match_id, set_number)
);

create table rankings (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id),
  competition_mode competition_mode not null,
  matches_played integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  sets_won integer not null default 0,
  sets_lost integer not null default 0,
  points_earned integer not null default 0,
  points_for integer not null default 0,
  points_against integer not null default 0,
  point_difference integer not null default 0,
  set_difference integer not null default 0,
  rank_position integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint rankings_normal_modes check (competition_mode in ('best_of_3', 'single_set')),
  constraint rankings_unique_team_mode unique (team_id, competition_mode)
);

create table tournament_teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id),
  team_id uuid not null references teams(id),
  seed_number integer,
  bracket_position integer,
  loss_count integer not null default 0,
  status tournament_team_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tournament_teams_unique_team unique (tournament_id, team_id)
);

create table bracket_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id),
  match_id uuid not null references matches(id),
  bracket_type bracket_type not null,
  round_number integer not null,
  round_code text not null,
  bracket_position integer not null,
  team_a_id uuid references teams(id),
  team_b_id uuid references teams(id),
  winner_team_id uuid references teams(id),
  loser_team_id uuid references teams(id),
  winner_advances_to_bracket_match_id uuid references bracket_matches(id),
  winner_advances_to_slot slot_name,
  loser_advances_to_bracket_match_id uuid references bracket_matches(id),
  loser_advances_to_slot slot_name,
  elimination_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table history_records (
  id uuid primary key default gen_random_uuid(),
  record_type history_record_type not null,
  match_id uuid references matches(id),
  tournament_id uuid references tournaments(id),
  title text not null,
  final_score_summary text,
  winner_team_id uuid references teams(id),
  loser_team_id uuid references teams(id),
  competition_mode competition_mode,
  status history_record_status not null default 'active',
  completed_at timestamptz not null,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint history_record_source_check check (
    (record_type = 'match' and match_id is not null and tournament_id is null)
    or (record_type = 'tournament' and tournament_id is not null and match_id is null)
  )
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references users(id),
  actor_email_snapshot text,
  action_type text not null,
  entity_type text not null,
  entity_id uuid,
  description text not null,
  before_value_json jsonb,
  after_value_json jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table users enable row level security;
alter table teams enable row level security;
alter table tournaments enable row level security;
alter table matches enable row level security;
alter table match_sets enable row level security;
alter table rankings enable row level security;
alter table tournament_teams enable row level security;
alter table bracket_matches enable row level security;
alter table history_records enable row level security;
alter table audit_logs enable row level security;

create policy "public read active teams" on teams for select using (deleted_at is null);
create policy "public read tournaments" on tournaments for select using (deleted_at is null);
create policy "public read matches" on matches for select using (deleted_at is null);
create policy "public read match sets" on match_sets for select using (true);
create policy "public read rankings" on rankings for select using (true);
create policy "public read tournament teams" on tournament_teams for select using (true);
create policy "public read bracket matches" on bracket_matches for select using (true);
create policy "public read history" on history_records for select using (deleted_at is null);
