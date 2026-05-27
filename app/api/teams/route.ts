import { created, handleRouteError, ok, readJson } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { createTeam, listTeams } from "@/lib/server/teamService";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const includeArchived = url.searchParams.get("includeArchived") === "true";
    const search = url.searchParams.get("search");
    return ok({ teams: await listTeams(includeArchived, search) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { actor } = await requireAdmin(request);
    return created({ team: await createTeam(await readJson(request), actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
