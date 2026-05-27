import { created, handleRouteError, ok, readJson } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { createTournament, listTournaments } from "@/lib/server/tournamentService";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    return ok({ tournaments: await listTournaments(url.searchParams.get("includeArchived") === "true") });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { actor } = await requireAdmin(request);
    return created({ tournament: await createTournament(await readJson(request), actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
