import "server-only";
import { LIMITS } from "@/lib/ai/settings";
import { call, callRepeatable } from "@/lib/answers";
import { isUuid } from "@/lib/chats";
import type { PicturesLeft } from "@/lib/picture-client";
import { PLANS, type PlanId } from "@/lib/plans";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Counting, keeping and deleting AI pictures. The rules are in 20270107090000_pictures.sql.

const BUCKET = "pictures";
/** The storage service lists and removes this many at once. */
const BATCH = 100;

type Begun =
  | { status: "ok"; id: string; path: string }
  | { status: "busy" | "limit" | "tries" | "full" | "none" };

export const beginPicture = (userId: string, plan: PlanId, messageId: number) =>
  call<Begun>("begin_picture", {
    p_user_id: userId,
    p_message_id: messageId,
    p_picture_limit: PLANS[plan].picturesPerDay,
    p_try_limit: LIMITS.pictureTriesPerDay,
    p_site_limit: LIMITS.picturesInTotal,
  });

/** The learner got no picture because of us, and gets it back. The site's limit counts the cost. */
export const cancelPicture = (id: string, wasPaid: boolean) =>
  callRepeatable("cancel_picture", { p_picture_id: id, p_was_paid: wasPaid });

/** A picture was made and paid for, but must not be shown. It stays counted. */
export const dropPicture = (id: string) => callRepeatable("drop_picture", { p_picture_id: id });

/** Keeps a finished picture. False if its chat was deleted meanwhile. */
export async function savePicture(
  { id, path }: { id: string; path: string },
  about: string,
  jpeg: Buffer,
): Promise<boolean> {
  const files = createAdminClient().storage.from(BUCKET);
  const { error } = await files.upload(path, jpeg, { contentType: "image/jpeg", upsert: true });
  if (error) throw new Error("Could not store the picture", { cause: error });
  if (await call<boolean>("save_picture", { p_picture_id: id, p_about: about })) return true;
  await files.remove([path]);
  return false;
}

export async function picturesLeft(userId: string, plan: PlanId): Promise<PicturesLeft> {
  const limit = PLANS[plan].picturesPerDay;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_usage")
    .select("pictures")
    .eq("user_id", userId)
    .eq("day", new Date().toISOString().slice(0, 10))
    .maybeSingle();
  if (error) throw new Error("Could not read the pictures left", { cause: error });
  return { left: Math.max(limit - (data?.pictures ?? 0), 0), limit };
}

/** The learner's own picture, or null. Row level security hides those of others. */
export async function readPicture(id: string): Promise<Blob | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data: own } = await supabase.from("pictures").select("id").eq("id", id).maybeSingle();
  if (!own) return null;
  const admin = createAdminClient();
  const { data: row } = await admin.from("pictures").select("path").eq("id", id).maybeSingle();
  if (!row) return null;
  const { data, error } = await admin.storage.from(BUCKET).download(row.path);
  if (error) console.error("Could not read a picture:", error.message);
  return data;
}

/** Deletes one of the learner's own pictures. It stays counted for today. */
export async function deletePicture(id: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("pictures").delete().eq("id", id).select("id").single();
  if (error) console.error("Could not delete the picture:", error.message);
  return !error;
}

/**
 * Removes the files of deleted pictures. If the storage service fails, the paths stay in the
 * list for the next time.
 */
export async function emptyPictureTrash(): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("picture_trash").select("path").limit(BATCH);
  if (error) return console.error("Could not list deleted pictures:", error.message);
  const paths = data.map(({ path }) => path);
  if (paths.length === 0) return;
  const removed = await admin.storage.from(BUCKET).remove(paths);
  if (removed.error) return console.error("Could not delete pictures:", removed.error.message);
  await admin.from("picture_trash").delete().in("path", paths);
}

/** Deletes the files of all of a user's pictures. Run before the account is deleted. */
export async function deleteUserPictures(userId: string): Promise<void> {
  const files = createAdminClient().storage.from(BUCKET);
  for (;;) {
    const { data, error } = await files.list(userId, { limit: BATCH });
    if (error) throw new Error("Could not list pictures", { cause: error });
    if (data.length === 0) return;
    const removed = await files.remove(data.map(({ name }) => `${userId}/${name}`));
    if (removed.error) throw new Error("Could not delete pictures", { cause: removed.error });
  }
}
