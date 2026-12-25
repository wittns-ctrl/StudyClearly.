"use server";

import { redirect, RedirectType } from "next/navigation";
import { requireUser } from "@/lib/account";
import { isUuid } from "@/lib/chats";
import { deleteEssay } from "@/lib/essays";

export async function deleteEssayAction(essayId: string): Promise<{ error?: string }> {
  await requireUser();
  if (!isUuid(essayId) || !(await deleteEssay(essayId))) {
    return { error: "Could not delete the essay. Please try again." };
  }
  redirect("/essays", RedirectType.replace);
}
