import { cookies } from "next/headers";
import { IdleWatch } from "@/components/idle-watch";
import { getUser } from "@/lib/account";
import { KEEP_COOKIE } from "@/lib/session";

/** Logs out learners who walk away, unless they chose "Keep me logged in". */
export async function IdleLogOut() {
  if (!(await getUser()) || (await cookies()).get(KEEP_COOKIE)?.value === "1") return null;
  return <IdleWatch />;
}
