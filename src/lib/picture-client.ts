import type { StudyFailure } from "@/lib/quiz-client";

// AI pictures: what the browser and /api/picture send each other.

/** A picture under an answer. */
export type AnswerPicture = {
  id: string;
  /** What it shows, for people who cannot see it. */
  about: string;
};

export const MAX_WISH_LENGTH = 300;
/** Shown with every picture. The file itself says it, too. */
export const PICTURE_NOTE = "Made with AI. It may not be accurate.";

export type PictureRequest = {
  /** The answer that it is for. */
  messageId: number;
  /** What it should show. Empty lets Sage choose. */
  wish: string;
};
/** How many the learner can still make today. */
export type PicturesLeft = { left: number; limit: number };

export const pictureUrl = (id: string) => `/api/picture/${id}`;

const LOST = "The connection was lost. Check it and try again.";

async function send<T>(options?: RequestInit): Promise<T | StudyFailure> {
  try {
    return await (await fetch("/api/picture", options)).json();
  } catch {
    return { code: "failed", error: LOST };
  }
}

export const requestPicture = (request: PictureRequest) =>
  send<{ picture: AnswerPicture }>({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

export const requestPicturesLeft = () => send<PicturesLeft>({ cache: "no-store" });
