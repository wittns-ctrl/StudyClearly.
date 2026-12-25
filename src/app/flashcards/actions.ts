"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/account";
import { deleteCard, updateCard } from "@/lib/cards";
import { checkCard } from "@/lib/flashcards";

type Result = { error?: string };

export async function editCardAction(cardId: number, front: string, back: string): Promise<Result> {
  await requireUser();
  const checked = checkCard(front, back);
  if ("error" in checked) return checked;
  if (!Number.isSafeInteger(cardId) || !(await updateCard(cardId, checked))) {
    return { error: "Could not save the card. Please try again." };
  }
  refresh();
  return {};
}

export async function deleteCardAction(cardId: number): Promise<Result> {
  await requireUser();
  if (!Number.isSafeInteger(cardId) || !(await deleteCard(cardId))) {
    return { error: "Could not delete the card. Please try again." };
  }
  refresh();
  return {};
}
