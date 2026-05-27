import { handleRouteError, ok } from "@/lib/api/http";
import { listRankings } from "@/lib/server/rankingService";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const mode = url.searchParams.get("mode");
    return ok({
      rankings: await listRankings(
        mode === "best_of_3" || mode === "single_set" ? mode : undefined,
        url.searchParams.get("includeArchived") === "true"
      )
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
