import "server-only";
import { cancelSubscriptions, planOf, verifyTransaction } from "@/lib/flutterwave";
import { findPayment, findUserByCustomer, recordPayment } from "@/lib/subscriptions";

export type Confirmation =
  /** The plan was extended, now or by an earlier call. */
  | { status: "paid"; userId: string }
  /** Flutterwave has not finished, or the card was declined. */
  | { status: "unpaid" }
  /** Not a payment for one of our plans, or the amount does not match. */
  | { status: "rejected" };

/**
 * Checks a transaction with Flutterwave and records it. Used for return links and webhooks,
 * whose own contents are never trusted: everything comes from Flutterwave's API.
 */
export async function confirmTransaction(transactionId: number): Promise<Confirmation> {
  const transaction = await verifyTransaction(transactionId);
  if (transaction.status !== "successful") return { status: "unpaid" };

  // A payment from a checkout we started.
  const payment = await findPayment(transaction.tx_ref);
  if (payment) {
    if (
      transaction.currency !== payment.currency ||
      Number(transaction.amount) < Number(payment.amount)
    ) {
      console.error("Payment does not match its checkout:", transaction.id);
      return { status: "rejected" };
    }
    // A renewal may carry the first payment's reference; it is saved under its own.
    const txRef = payment.status === "pending" ? transaction.tx_ref : `renewal-${transaction.id}`;
    await recordPayment(payment.user_id, payment.plan, txRef, transaction);
    // Moving up to Pro: stop the Plus renewal, or the card would pay for both.
    if (payment.plan === "pro") await cancelSubscriptions(transaction.customer.email, ["plus"]);
    return { status: "paid", userId: payment.user_id };
  }

  // A monthly renewal, tied to the account by Flutterwave's customer number.
  const userId = await findUserByCustomer(transaction.customer.id);
  const plan = planOf(transaction);
  if (!userId || !plan) {
    console.error("Payment is not for one of our plans:", transaction.id);
    return { status: "rejected" };
  }
  await recordPayment(userId, plan, `renewal-${transaction.id}`, transaction);
  return { status: "paid", userId };
}
