"use client";

import {
  CalendarDays,
  History,
  ListFilter,
  LogIn,
  Medal,
  Plus,
  RefreshCw,
  Shield,
  Trophy,
  Users,
  Volleyball
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type View = "matches" | "teams" | "rankings" | "history";

type Team = {
  id: string;
  name: string;
  coachName?: string | null;
  playerList?: string[];
  logoUrl?: string | null;
  status: "active" | "archived";
};

type MatchSet = {
  id: string;
  setNumber: number;
  teamAScore: number;
  teamBScore: number;
  isCompleted: boolean;
};

type Match = {
  id: string;
  teamAId: string;
  teamBId: string;
  teamANameSnapshot: string;
  teamBNameSnapshot: string;
  competitionMode: "best_of_3" | "single_set" | "double_elimination";
  scoringFormat: "best_of_3" | "single_set";
  status: "upcoming" | "live" | "completed" | "archived";
  currentSet: number;
  venueOrCourt?: string | null;
  scheduledDateTime?: string | null;
  winnerTeamId?: string | null;
  sets: MatchSet[];
};

type Ranking = {
  id: string;
  teamName: string;
  competitionMode: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  pointsEarned: number;
  pointDifference: number;
  setDifference: number;
  rankPosition: number;
};

type HistoryRecord = {
  id: string;
  title: string;
  recordType: "match" | "tournament";
  finalScoreSummary?: string | null;
  competitionMode?: string | null;
  completedAt: string;
  status: "active" | "archived";
};

type Tournament = {
  id: string;
  name: string;
  status: "draft" | "active" | "completed" | "archived";
  matchScoringFormat: string;
  grandFinalScoringFormat: string;
  teams: Array<{ id: string; teamId: string; bracketPosition: number | null }>;
};

const navItems: Array<{ id: View; label: string; icon: typeof Volleyball }> = [
  { id: "matches", label: "Matches", icon: Volleyball },
  { id: "teams", label: "Teams", icon: Users },
  { id: "rankings", label: "Rankings", icon: Medal },
  { id: "history", label: "History", icon: History }
];

export function AppShell() {
  const [view, setView] = useState<View>("matches");
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [rankings, setRankings] = useState<Ranking[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [token, setToken] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [includeArchived, setIncludeArchived] = useState(false);

  const activeTeams = useMemo(() => teams.filter((team) => team.status === "active"), [teams]);

  const api = useCallback(async function api<T>(path: string, init?: RequestInit) {
    const response = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers
      }
    });
    const data = (await response.json()) as T & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Request failed.");
    return data;
  }, [token]);

  const refreshAll = useCallback(async function refreshAll() {
    setLoading(true);
    setNotice("");
    try {
      const query = includeArchived ? "?includeArchived=true" : "";
      const [teamData, matchData, rankingData, historyData, tournamentData] = await Promise.all([
        api<{ teams: Team[] }>(`/api/teams${query}`),
        api<{ matches: Match[] }>(`/api/matches${query}`),
        api<{ rankings: Ranking[] }>(`/api/rankings${query}`),
        api<{ history: HistoryRecord[] }>(`/api/history${query}`),
        api<{ tournaments: Tournament[] }>(`/api/tournaments${query}`)
      ]);
      setTeams(teamData.teams);
      setMatches(matchData.matches);
      setRankings(rankingData.rankings);
      setHistory(historyData.history);
      setTournaments(tournamentData.tournaments);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to load data.");
    } finally {
      setLoading(false);
    }
  }, [api, includeArchived]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  async function adminLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const supabase = createClient();
    if (!supabase) {
      setNotice("Add Supabase public environment variables before logging in.");
      return;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      setNotice(error?.message ?? "Login failed.");
      return;
    }
    setToken(data.session.access_token);
    setIsAdmin(true);
    setNotice("Admin session active.");
  }

  async function submitTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api("/api/teams", {
      method: "POST",
      body: JSON.stringify({
        name: String(form.get("name")),
        coachName: String(form.get("coachName") || ""),
        playerList: String(form.get("players") || "")
          .split("\n")
          .map((item) => item.trim())
          .filter(Boolean)
      })
    });
    event.currentTarget.reset();
    await refreshAll();
  }

  async function submitMatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const competitionMode = String(form.get("competitionMode"));
    await api("/api/matches", {
      method: "POST",
      body: JSON.stringify({
        teamAId: String(form.get("teamAId")),
        teamBId: String(form.get("teamBId")),
        competitionMode,
        scoringFormat: competitionMode === "single_set" ? "single_set" : "best_of_3",
        scheduledDateTime: form.get("scheduledDateTime")
          ? new Date(String(form.get("scheduledDateTime"))).toISOString()
          : null,
        venueOrCourt: String(form.get("venueOrCourt") || ""),
        displayNotes: String(form.get("displayNotes") || "")
      })
    });
    event.currentTarget.reset();
    await refreshAll();
  }

  async function submitTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const teamIds = String(form.get("teamIds") || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    await api("/api/tournaments", {
      method: "POST",
      body: JSON.stringify({
        name: String(form.get("name")),
        startDate: new Date(String(form.get("startDate"))).toISOString(),
        matchScoringFormat: String(form.get("matchScoringFormat")),
        grandFinalScoringFormat: String(form.get("grandFinalScoringFormat")),
        bracketResetEnabled: true,
        placementMethod: "order_added",
        teamIds
      })
    });
    event.currentTarget.reset();
    await refreshAll();
  }

  async function score(match: Match, deltaA: number, deltaB: number) {
    const current = match.sets.find((set) => set.setNumber === match.currentSet) ?? match.sets[0];
    await api(`/api/matches/${match.id}/score`, {
      method: "POST",
      body: JSON.stringify({
        setNumber: match.currentSet,
        teamAScore: Math.max(0, (current?.teamAScore ?? 0) + deltaA),
        teamBScore: Math.max(0, (current?.teamBScore ?? 0) + deltaB)
      })
    });
    await refreshAll();
  }

  async function action(path: string) {
    await api(path, { method: "POST" });
    await refreshAll();
  }

  return (
    <main className="min-h-screen bg-[#f7f7f2] text-slate-950">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col lg:flex-row">
        <aside className="hidden w-64 border-r border-slate-200 bg-white px-4 py-6 lg:block">
          <Brand />
          <nav className="mt-8 space-y-2">
            {navItems.map((item) => (
              <NavButton key={item.id} item={item} active={view === item.id} onClick={() => setView(item.id)} />
            ))}
          </nav>
          <AdminPanel isAdmin={isAdmin} onLogin={adminLogin} />
        </aside>

        <section className="flex-1 pb-24 lg:pb-0">
          <header className="sticky top-0 z-10 border-b border-slate-200 bg-[#f7f7f2]/95 px-4 py-4 backdrop-blur md:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Brand compact />
                <p className="mt-1 text-sm text-slate-600">
                  {isAdmin ? "Admin controls enabled" : "Guest view only"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={includeArchived}
                    onChange={(event) => setIncludeArchived(event.target.checked)}
                  />
                  Archived
                </label>
                <button className="focus-ring rounded-md bg-slate-950 p-2 text-white" onClick={() => void refreshAll()} title="Refresh">
                  <RefreshCw size={18} />
                </button>
              </div>
            </div>
            {notice ? <p className="mt-3 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900">{notice}</p> : null}
          </header>

          <div className="px-4 py-6 md:px-8">
            {loading ? <EmptyState title="Loading court data" /> : null}
            {!loading && view === "matches" ? (
              <MatchesView
                matches={matches}
                teams={activeTeams}
                tournaments={tournaments}
                isAdmin={isAdmin}
                onSubmitMatch={submitMatch}
                onSubmitTournament={submitTournament}
                onScore={score}
                onAction={action}
              />
            ) : null}
            {!loading && view === "teams" ? (
              <TeamsView teams={teams} isAdmin={isAdmin} onSubmitTeam={submitTeam} onAction={action} />
            ) : null}
            {!loading && view === "rankings" ? <RankingsView rankings={rankings} /> : null}
            {!loading && view === "history" ? <HistoryView history={history} isAdmin={isAdmin} onAction={action} /> : null}
          </div>
        </section>

        <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white lg:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`flex flex-col items-center gap-1 px-2 py-3 text-xs ${view === item.id ? "text-court" : "text-slate-500"}`}
              onClick={() => setView(item.id)}
            >
              <item.icon size={20} />
              {item.label}
            </button>
          ))}
        </nav>
      </div>
    </main>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-10 w-10 place-items-center rounded-md bg-court text-white">
        <Volleyball size={22} />
      </div>
      <div>
        <h1 className={`${compact ? "text-lg" : "text-xl"} font-bold leading-tight`}>VolleyBoard</h1>
        {!compact ? <p className="text-sm text-slate-500">Supabase scoreboard</p> : null}
      </div>
    </div>
  );
}

function NavButton({
  item,
  active,
  onClick
}: {
  item: (typeof navItems)[number];
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`focus-ring flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium ${
        active ? "bg-court text-white" : "text-slate-700 hover:bg-slate-100"
      }`}
    >
      <item.icon size={18} />
      {item.label}
    </button>
  );
}

function AdminPanel({ isAdmin, onLogin }: { isAdmin: boolean; onLogin: (event: FormEvent<HTMLFormElement>) => void }) {
  return (
    <div className="mt-8 rounded-md border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Shield size={16} />
        Admin
      </div>
      {isAdmin ? (
        <p className="mt-2 text-sm text-court">Signed in</p>
      ) : (
        <form className="mt-3 space-y-2" onSubmit={onLogin}>
          <input className="field" name="email" type="email" placeholder="Email" required />
          <input className="field" name="password" type="password" placeholder="Password" required />
          <button className="button-primary w-full" type="submit">
            <LogIn size={16} />
            Sign in
          </button>
        </form>
      )}
    </div>
  );
}

function MatchesView(props: {
  matches: Match[];
  teams: Team[];
  tournaments: Tournament[];
  isAdmin: boolean;
  onSubmitMatch: (event: FormEvent<HTMLFormElement>) => void;
  onSubmitTournament: (event: FormEvent<HTMLFormElement>) => void;
  onScore: (match: Match, deltaA: number, deltaB: number) => void;
  onAction: (path: string) => void;
}) {
  return (
    <div className="space-y-6">
      <SectionHeader icon={CalendarDays} title="Matches" action="Live scoring and upcoming fixtures" />
      {props.isAdmin ? <MatchForm teams={props.teams} onSubmit={props.onSubmitMatch} /> : null}
      <div className="grid gap-4 xl:grid-cols-2">
        {props.matches.length === 0 ? <EmptyState title="No matches" /> : null}
        {props.matches.map((match) => (
          <ScoreboardCard key={match.id} match={match} isAdmin={props.isAdmin} onScore={props.onScore} onAction={props.onAction} />
        ))}
      </div>
      <SectionHeader icon={Trophy} title="Tournaments" action="Inside Matches" />
      {props.isAdmin ? <TournamentForm teams={props.teams} onSubmit={props.onSubmitTournament} /> : null}
      <div className="grid gap-3 md:grid-cols-2">
        {props.tournaments.length === 0 ? <EmptyState title="No tournaments" /> : null}
        {props.tournaments.map((tournament) => (
          <div key={tournament.id} className="panel">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{tournament.name}</h3>
                <p className="text-sm text-slate-500">
                  {tournament.status} · {tournament.teams.length} teams
                </p>
              </div>
              <span className="badge">{tournament.matchScoringFormat}</span>
            </div>
            {props.isAdmin ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="button-secondary" onClick={() => void props.onAction(`/api/tournaments/${tournament.id}/generate-bracket`)}>
                  Generate
                </button>
                <button className="button-secondary" onClick={() => void props.onAction(`/api/tournaments/${tournament.id}/start`)}>
                  Start
                </button>
                <button className="button-secondary" onClick={() => void props.onAction(`/api/tournaments/${tournament.id}/archive`)}>
                  Archive
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function MatchForm({ teams, onSubmit }: { teams: Team[]; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return (
    <form className="panel grid gap-3 md:grid-cols-2 xl:grid-cols-6" onSubmit={onSubmit}>
      <select className="field" name="teamAId" required>
        <option value="">Team A</option>
        {teams.map((team) => (
          <option key={team.id} value={team.id}>{team.name}</option>
        ))}
      </select>
      <select className="field" name="teamBId" required>
        <option value="">Team B</option>
        {teams.map((team) => (
          <option key={team.id} value={team.id}>{team.name}</option>
        ))}
      </select>
      <select className="field" name="competitionMode">
        <option value="best_of_3">Best of 3</option>
        <option value="single_set">Single set</option>
      </select>
      <input className="field" name="scheduledDateTime" type="datetime-local" />
      <input className="field" name="venueOrCourt" placeholder="Court" />
      <button className="button-primary" type="submit">
        <Plus size={16} />
        Match
      </button>
    </form>
  );
}

function ScoreboardCard({
  match,
  isAdmin,
  onScore,
  onAction
}: {
  match: Match;
  isAdmin: boolean;
  onScore: (match: Match, deltaA: number, deltaB: number) => void;
  onAction: (path: string) => void;
}) {
  const current = match.sets.find((set) => set.setNumber === match.currentSet) ?? match.sets[0];
  return (
    <article className="panel">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-court">{match.status}</p>
          <h3 className="mt-1 text-lg font-bold">
            {match.teamANameSnapshot} vs {match.teamBNameSnapshot}
          </h3>
          <p className="text-sm text-slate-500">
            {match.competitionMode} · Set {match.currentSet} · {match.venueOrCourt || "Court TBD"}
          </p>
        </div>
        <span className="badge">{match.scoringFormat}</span>
      </div>
      <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <TeamScore name={match.teamANameSnapshot} score={current?.teamAScore ?? 0} />
        <span className="text-slate-400">:</span>
        <TeamScore name={match.teamBNameSnapshot} score={current?.teamBScore ?? 0} align="right" />
      </div>
      {isAdmin ? (
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-6">
          <button className="score-button" onClick={() => void onScore(match, 1, 0)}>A +1</button>
          <button className="score-button" onClick={() => void onScore(match, -1, 0)}>A -1</button>
          <button className="score-button" onClick={() => void onScore(match, 0, 1)}>B +1</button>
          <button className="score-button" onClick={() => void onScore(match, 0, -1)}>B -1</button>
          <button className="button-secondary" onClick={() => void onAction(`/api/matches/${match.id}/end-set`)}>End set</button>
          <button className="button-secondary" onClick={() => void onAction(`/api/matches/${match.id}/end-match`)}>End match</button>
        </div>
      ) : null}
    </article>
  );
}

function TeamScore({ name, score, align = "left" }: { name: string; score: number; align?: "left" | "right" }) {
  return (
    <div className={align === "right" ? "text-right" : ""}>
      <p className="text-sm font-medium text-slate-500">{name}</p>
      <p className="text-5xl font-black tabular-nums text-slate-950">{score}</p>
    </div>
  );
}

function TeamsView({
  teams,
  isAdmin,
  onSubmitTeam,
  onAction
}: {
  teams: Team[];
  isAdmin: boolean;
  onSubmitTeam: (event: FormEvent<HTMLFormElement>) => void;
  onAction: (path: string) => void;
}) {
  return (
    <div className="space-y-6">
      <SectionHeader icon={Users} title="Team Management" action="Roster and logo-ready records" />
      {isAdmin ? (
        <form className="panel grid gap-3 md:grid-cols-4" onSubmit={onSubmitTeam}>
          <input className="field" name="name" placeholder="Team name" required />
          <input className="field" name="coachName" placeholder="Coach" />
          <textarea className="field md:col-span-1" name="players" placeholder="One player per line" />
          <button className="button-primary" type="submit">
            <Plus size={16} />
            Team
          </button>
        </form>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {teams.length === 0 ? <EmptyState title="No teams" /> : null}
        {teams.map((team) => (
          <div className="panel" key={team.id}>
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-md bg-slate-100 font-bold text-court">
                {team.logoUrl ? "Logo" : team.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <h3 className="font-semibold">{team.name}</h3>
                <p className="text-sm text-slate-500">{team.coachName || "No coach"} · {team.status}</p>
              </div>
            </div>
            {team.playerList?.length ? <p className="mt-3 text-sm text-slate-600">{team.playerList.join(", ")}</p> : null}
            {isAdmin ? (
              <div className="mt-4 flex gap-2">
                <button className="button-secondary" onClick={() => void onAction(`/api/teams/${team.id}/archive`)}>Archive</button>
                <button className="button-secondary" onClick={() => void onAction(`/api/teams/${team.id}/restore`)}>Restore</button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function RankingsView({ rankings }: { rankings: Ranking[] }) {
  return (
    <div className="space-y-6">
      <SectionHeader icon={Medal} title="Rankings" action="Normal matches only" />
      {rankings.length === 0 ? <EmptyState title="No rankings yet" /> : null}
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-slate-100 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Team</th>
              <th className="px-4 py-3">Mode</th>
              <th className="px-4 py-3">Pts</th>
              <th className="px-4 py-3">W-L</th>
              <th className="px-4 py-3">Set diff</th>
              <th className="px-4 py-3">Point diff</th>
            </tr>
          </thead>
          <tbody>
            {rankings.map((row) => (
              <tr className="border-t border-slate-100" key={row.id}>
                <td className="px-4 py-3 font-bold">{row.rankPosition}</td>
                <td className="px-4 py-3">{row.teamName}</td>
                <td className="px-4 py-3">{row.competitionMode}</td>
                <td className="px-4 py-3">{row.pointsEarned}</td>
                <td className="px-4 py-3">{row.wins}-{row.losses}</td>
                <td className="px-4 py-3">{row.setDifference}</td>
                <td className="px-4 py-3">{row.pointDifference}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HistoryView({
  history,
  isAdmin,
  onAction
}: {
  history: HistoryRecord[];
  isAdmin: boolean;
  onAction: (path: string) => void;
}) {
  return (
    <div className="space-y-6">
      <SectionHeader icon={History} title="History" action="Completed matches and tournaments" />
      <div className="space-y-3">
        {history.length === 0 ? <EmptyState title="No history records" /> : null}
        {history.map((record) => (
          <div className="panel flex flex-wrap items-center justify-between gap-3" key={record.id}>
            <div>
              <p className="text-xs font-semibold uppercase text-court">{record.recordType}</p>
              <h3 className="font-semibold">{record.title}</h3>
              <p className="text-sm text-slate-500">
                {record.finalScoreSummary || "Result recorded"} · {new Date(record.completedAt).toLocaleDateString()}
              </p>
            </div>
            {isAdmin ? (
              <div className="flex gap-2">
                <button className="button-secondary" onClick={() => void onAction(`/api/history/${record.id}/archive`)}>Archive</button>
                <button className="button-secondary" onClick={() => void onAction(`/api/history/${record.id}/restore`)}>Restore</button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function TournamentForm({ teams, onSubmit }: { teams: Team[]; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return (
    <form className="panel grid gap-3 md:grid-cols-5" onSubmit={onSubmit}>
      <input className="field" name="name" placeholder="Tournament name" required />
      <input className="field" name="startDate" type="date" required />
      <select className="field" name="matchScoringFormat">
        <option value="best_of_3">Best of 3 matches</option>
        <option value="single_set">Single-set matches</option>
      </select>
      <select className="field" name="grandFinalScoringFormat">
        <option value="best_of_3">Best of 3 final</option>
        <option value="single_set">Single-set final</option>
      </select>
      <button className="button-primary" type="submit">
        <Trophy size={16} />
        Tournament
      </button>
      <textarea
        className="field md:col-span-5"
        name="teamIds"
        placeholder={`Team IDs, comma separated. Active teams: ${teams.map((team) => `${team.name}=${team.id}`).join(", ")}`}
      />
    </form>
  );
}

function SectionHeader({ icon: Icon, title, action }: { icon: typeof Volleyball; title: string; action: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-md bg-white text-court">
          <Icon size={20} />
        </div>
        <div>
          <h2 className="text-2xl font-bold">{title}</h2>
          <p className="text-sm text-slate-500">{action}</p>
        </div>
      </div>
      <ListFilter className="text-slate-400" size={20} />
    </div>
  );
}

function EmptyState({ title }: { title: string }) {
  return (
    <div className="panel flex min-h-32 items-center justify-center text-center text-slate-500">
      {title}
    </div>
  );
}
