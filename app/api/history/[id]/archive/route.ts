import { handleRouteError, ok } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { archiveHistory } from "@/lib/server/historyService";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { actor } = await requireAdmin(request);
    return ok({ historyRecord: await archiveHistory(id, actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
