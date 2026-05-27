import { eq } from "drizzle-orm";
import { db } from "@/lib/db/db";
import { teams } from "@/lib/db/schema";
import { ApiError } from "@/lib/api/errors";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog, type AuditActor } from "./auditLog";

const bucketName = "team-logos";

export async function uploadTeamLogo(formData: FormData, actor: AuditActor) {
  const teamId = String(formData.get("teamId") ?? "");
  const file = formData.get("file");

  if (!teamId) throw new ApiError("teamId is required.", 422);
  if (!(file instanceof File)) throw new ApiError("A logo file is required.", 422);

  const [team] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
  if (!team || team.deletedAt) throw new ApiError("Team not found.", 404);
  if (team.status === "archived") throw new ApiError("Restore the team before uploading a logo.", 409);

  const supabase = createSupabaseAdminClient();
  const extension = file.name.split(".").pop() ?? "png";
  const key = `${teamId}/${Date.now()}.${extension}`;
  const { error } = await supabase.storage.from(bucketName).upload(key, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type
  });

  if (error) throw new ApiError(error.message, 502);

  const { data } = supabase.storage.from(bucketName).getPublicUrl(key);
  const [updated] = await db
    .update(teams)
    .set({
      logoUrl: data.publicUrl,
      logoKey: key,
      logoMime: file.type,
      logoSize: file.size,
      logoUpdatedAt: new Date(),
      updatedAt: new Date()
    })
    .where(eq(teams.id, teamId))
    .returning();

  await writeAuditLog(actor, {
    actionType: "upload_team_logo",
    entityType: "team",
    entityId: teamId,
    description: `Uploaded logo for ${team.name}.`,
    beforeValueJson: team,
    afterValueJson: updated
  });

  return updated;
}

export async function removeTeamLogo(body: unknown, actor: AuditActor) {
  const teamId = typeof body === "object" && body && "teamId" in body ? String(body.teamId) : "";
  if (!teamId) throw new ApiError("teamId is required.", 422);

  const [team] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
  if (!team || team.deletedAt) throw new ApiError("Team not found.", 404);

  if (team.logoKey) {
    const supabase = createSupabaseAdminClient();
    const { error } = await supabase.storage.from(bucketName).remove([team.logoKey]);
    if (error) throw new ApiError(error.message, 502);
  }

  const [updated] = await db
    .update(teams)
    .set({
      logoUrl: null,
      logoKey: null,
      logoMime: null,
      logoSize: null,
      logoUpdatedAt: null,
      updatedAt: new Date()
    })
    .where(eq(teams.id, teamId))
    .returning();

  await writeAuditLog(actor, {
    actionType: "remove_team_logo",
    entityType: "team",
    entityId: teamId,
    description: `Removed logo for ${team.name}.`,
    beforeValueJson: team,
    afterValueJson: updated
  });

  return updated;
}
