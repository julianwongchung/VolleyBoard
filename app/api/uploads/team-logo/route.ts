import { handleRouteError, ok, readJson } from "@/lib/api/http";
import { requireAdmin } from "@/lib/server/authGuard";
import { removeTeamLogo, uploadTeamLogo } from "@/lib/server/uploadService";

export async function POST(request: Request) {
  try {
    const { actor } = await requireAdmin(request);
    return ok({ team: await uploadTeamLogo(await request.formData(), actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { actor } = await requireAdmin(request);
    return ok({ team: await removeTeamLogo(await readJson(request), actor) });
  } catch (error) {
    return handleRouteError(error);
  }
}
