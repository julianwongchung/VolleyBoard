import { handleRouteError, ok } from "@/lib/api/http";
import { listHistory } from "@/lib/server/historyService";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    return ok({ history: await listHistory(url.searchParams.get("includeArchived") === "true") });
  } catch (error) {
    return handleRouteError(error);
  }
}
