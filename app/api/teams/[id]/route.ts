import { handleRouteError, ok, readJson } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { updateTeam } from "@/lib/server/teamService";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { actor } = await requireAdmin(request);
    return ok({ team: await updateTeam(id, await readJson(request), actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
