import { created, handleRouteError, ok, readJson } from "@/lib/api/http";
import { createMatch, listMatches } from "@/lib/server/matchService";
import { requireAdmin } from "@/lib/server/authGuard";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    return ok({
      matches: await listMatches(
        url.searchParams.get("includeArchived") === "true",
        url.searchParams.get("status"),
        url.searchParams.get("mode")
      )
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { actor } = await requireAdmin(request);
    return created({ match: await createMatch(await readJson(request), actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
