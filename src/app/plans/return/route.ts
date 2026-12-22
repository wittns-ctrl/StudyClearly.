import { redirect } from "next/navigation";
import { FlutterwaveError } from "@/lib/flutterwave";
import { confirmTransaction } from "@/lib/payments";

/**
 * Flutterwave sends the learner here after paying, with ?status=&tx_ref=&transaction_id=.
 * Anyone can type this address, so nothing in it is trusted: the payment is checked with
 * Flutterwave before the plan changes.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const transactionId = Number(params.get("transaction_id"));
  if (params.get("status") === "cancelled") redirect("/plans?payment=cancelled");
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
    redirect("/plans?payment=failed");
  }

  let outcome: string;
  try {
    const { status } = await confirmTransaction(transactionId);
    outcome = status === "paid" ? "success" : "failed";
  } catch (error) {
    console.error("Could not confirm a payment:", error instanceof Error ? error.message : error);
    // Flutterwave does not know this payment. Otherwise it could not be reached, and the
    // webhook will still record a real payment, so ask the learner to wait.
    const isUnknown =
      error instanceof FlutterwaveError && error.status >= 400 && error.status < 500;
    outcome = isUnknown ? "failed" : "pending";
  }
  redirect(`/plans?payment=${outcome}`);
}
