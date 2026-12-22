import { redirect } from "next/navigation";
import { DodoError } from "@/lib/dodo";
import { syncSubscription } from "@/lib/payments";

/**
 * Dodo sends the learner here after paying, adding ?subscription_id=&status= to our own
 * ?plan=. Anyone can type this address, so it only chooses the message shown: the plan is
 * read from Dodo.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const subscriptionId = params.get("subscription_id") ?? "";
  if (!/^[\w-]{1,100}$/.test(subscriptionId)) redirect("/plans?payment=failed");

  let outcome: string;
  try {
    const { status, plan } = await syncSubscription(subscriptionId);
    if (status === "active" && plan === params.get("plan")) outcome = "success";
    else if (status === "failed" || params.get("status") === "failed") outcome = "failed";
    // A new plan can start a moment after the payment; the webhook reports it.
    else outcome = "pending";
  } catch (error) {
    console.error("Could not confirm a payment:", error instanceof Error ? error.message : error);
    const isUnknown = error instanceof DodoError && error.status >= 400 && error.status < 500;
    outcome = isUnknown ? "failed" : "pending";
  }
  redirect(`/plans?payment=${outcome}`);
}
