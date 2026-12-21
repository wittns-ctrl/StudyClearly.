import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { isIPv6 } from "node:net";
import { cookies, headers } from "next/headers";
import { isUuid } from "@/lib/chats";

const GUEST_COOKIE = "guest_id";
const ONE_YEAR = 60 * 60 * 24 * 365;

/** The guest's random id, created on their first question. */
export async function getGuestId(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_COOKIE)?.value;
  if (isUuid(existing)) return existing;

  const id = randomUUID();
  cookieStore.set(GUEST_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ONE_YEAR,
    path: "/",
  });
  return id;
}

/** A keyed hash of the visitor's network. It changes daily, and the address is never stored. */
export async function getNetworkHash(): Promise<string> {
  const secret = process.env.GUEST_HASH_SECRET;
  if (!secret) throw new Error("GUEST_HASH_SECRET is not set");
  // The host must set this header itself, or visitors could invent an address.
  // Check this when choosing where to deploy.
  const address = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  return createHmac("sha256", secret).update(`${day} ${networkOf(address)}`).digest("hex");
}

/** One home or phone has a whole IPv6 /64 to itself, so count those as one network. */
function networkOf(address: string): string {
  const mapped = address.match(/^::ffff:([\d.]+)$/i);
  if (mapped) return mapped[1];
  if (!isIPv6(address)) return address;
  const [start, end] = address.toLowerCase().split("::");
  const groups = start ? start.split(":") : [];
  if (end !== undefined) {
    const tail = end ? end.split(":").length : 0;
    while (groups.length < 8 - tail) groups.push("0");
  }
  return groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(":");
}
