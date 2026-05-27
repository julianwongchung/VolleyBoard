import { handleRouteError, ok, readJson } from "@/lib/api/http";
import { getMatch, updateMatch } from "@/lib/server/matchService";
import { requireAdmin } from "@/lib/server/authGuard";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return ok({ match: await getMatch(id) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { actor } = await requireAdmin(request);
    return ok({ match: await updateMatch(id, await readJson(request), actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
