import { handleRouteError, ok } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { generateBracket } from "@/lib/server/tournamentService";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { actor } = await requireAdmin(request);
    return ok({ bracket: await generateBracket(id, actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
