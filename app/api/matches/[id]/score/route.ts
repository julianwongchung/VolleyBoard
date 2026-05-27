import { handleRouteError, ok, readJson } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { updateScore } from "@/lib/server/matchService";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { actor } = await requireAdmin(request);
    return ok({ match: await updateScore(id, await readJson(request), actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
