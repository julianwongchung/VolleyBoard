import { handleRouteError, ok } from "@/lib/api/http";
import { getHistoryRecord } from "@/lib/server/historyService";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return ok({ historyRecord: await getHistoryRecord(id) });
  } catch (error) {
    return handleRouteError(error);
  }
}
