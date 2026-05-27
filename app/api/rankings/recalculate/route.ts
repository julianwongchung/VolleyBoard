import { handleRouteError, ok } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { recalculateRankings } from "@/lib/server/rankingService";

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    return ok({ rankings: await recalculateRankings() });
  } catch (error) {
    return handleRouteError(error);
  }
}
