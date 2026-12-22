"use client";

import { useActionState } from "react";
import { FormError, Notice } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PLANS, type PaidPlanId } from "@/lib/plans";
import { cancelRenewal, choosePlan } from "./actions";

/** Opens Flutterwave's payment page for a plan. */
export function ChoosePlanButton({ plan, disabled }: { plan: PaidPlanId; disabled?: boolean }) {
  const [state, formAction] = useActionState(choosePlan, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="plan" value={plan} />
      <SubmitButton disabled={disabled}>Choose {PLANS[plan].label}</SubmitButton>
      <FormError>{state.error}</FormError>
    </form>
  );
}

/** Stops monthly renewal, after asking to confirm. */
export function CancelRenewalButton({ endsOn }: { endsOn: React.ReactNode }) {
  const [state, formAction] = useActionState(cancelRenewal, {});
  if (state.done) return <Notice>Renewal cancelled. Your plan stays until {endsOn}.</Notice>;
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="lg" className="self-start" />}>
        Cancel renewal
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel renewal?</DialogTitle>
          <DialogDescription>
            Your card will not be charged again. You keep your plan until {endsOn}, then move to
            Free.
          </DialogDescription>
        </DialogHeader>
        <form action={formAction} className="flex flex-col gap-2">
          <SubmitButton variant="destructive">Cancel renewal</SubmitButton>
          <DialogClose render={<Button variant="outline" size="lg" />}>Keep my plan</DialogClose>
          <FormError>{state.error}</FormError>
        </form>
      </DialogContent>
    </Dialog>
  );
}
