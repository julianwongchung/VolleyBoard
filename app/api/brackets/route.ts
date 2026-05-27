import { handleRouteError, ok } from "@/lib/api/http";
import { getBracket } from "@/lib/server/tournamentService";

export async function GET() {
  try {
    return ok({ bracket: await getBracket() });
  } catch (error) {
    return handleRouteError(error);
  }
}
