import { handleRouteError, ok } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { restoreMatch } from "@/lib/server/matchService";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { actor } = await requireAdmin(request);
    return ok({ match: await restoreMatch(id, actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
