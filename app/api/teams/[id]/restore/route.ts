import { handleRouteError, ok } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { restoreTeam } from "@/lib/server/teamService";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { actor } = await requireAdmin(request);
    return ok({ team: await restoreTeam(id, actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
