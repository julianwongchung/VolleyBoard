import { handleRouteError, ok } from "@/lib/api/http";
import { getBracket } from "@/lib/server/tournamentService";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return ok({ bracket: await getBracket(id) });
  } catch (error) {
    return handleRouteError(error);
  }
}
