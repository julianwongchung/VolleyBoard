import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db/db";
import { users } from "@/lib/db/schema";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/api/errors";

export async function requireAdmin(request: Request) {
  const authHeader = request.headers.get("authorization");

  if (!authHeader?.startsWith("Bearer ")) {
    throw new ApiError("Admin authorization is required.", 401);
  }

  const token = authHeader.replace("Bearer ", "").trim();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    throw new ApiError("Invalid or expired admin session.", 401);
  }

  const [profile] = await db
    .select()
    .from(users)
    .where(eq(users.authUserId, data.user.id))
    .limit(1);

  if (!profile || profile.role !== "admin" || profile.status !== "active" || profile.deletedAt) {
    throw new ApiError("Admin permission is required.", 403);
  }

  const requestHeaders = await headers();

  return {
    profile,
    actor: {
      actorUserId: profile.id,
      actorEmailSnapshot: profile.email,
      ipAddress: requestHeaders.get("x-forwarded-for"),
      userAgent: requestHeaders.get("user-agent")
    }
  };
}
