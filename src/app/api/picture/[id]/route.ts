import { getUser } from "@/lib/account";
import { readPicture } from "@/lib/pictures";

/** One of the learner's own pictures. */
export async function GET(_request: Request, { params }: RouteContext<"/api/picture/[id]">) {
  const { id } = await params;
  const picture = (await getUser()) ? await readPicture(id) : null;
  if (!picture) return new Response(null, { status: 404 });
  return new Response(picture, {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      // Only in this browser, so that going back to a chat does not load it again.
      "Cache-Control": "private, max-age=3600",
    },
  });
}
