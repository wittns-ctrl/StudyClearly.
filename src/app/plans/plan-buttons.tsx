"use client";

import { useActionState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { PLANS, type PaidPlanId } from "@/lib/plans";
import { cancelRenewal, choosePlan, resumeRenewal } from "./actions";

/** Opens Dodo's payment page for a plan. Dodo's page asks for the card, so this does not confirm. */
export function ChoosePlanButton({ plan, disabled }: { plan: PaidPlanId; disabled?: boolean }) {
  return <ChoosePlanForm plan={plan} label={`Choose ${PLANS[plan].label}`} disabled={disabled} />;
}

/** Moves from Plus to Pro, after asking to confirm. */
export function UpgradeToProButton({ disabled }: { disabled?: boolean }) {
  return (
    <ConfirmDialog
      trigger={
        <Button size="lg" disabled={disabled}>
          Choose Pro
        </Button>
      }
      title="Move from Plus to Pro?"
      description={`Pro is $${PLANS.pro.priceUsd} a month. It starts now, in place of Plus, and the time left on Plus is taken off the first payment.`}
      cancelLabel="Keep Plus"
    >
      <ChoosePlanForm plan="pro" label="Move to Pro" />
    </ConfirmDialog>
  );
}

function ChoosePlanForm({
  plan,
  label,
  disabled,
}: {
  plan: PaidPlanId;
  label: string;
  disabled?: boolean;
}) {
  const [state, formAction] = useActionState(choosePlan, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="plan" value={plan} />
      <SubmitButton disabled={disabled}>{label}</SubmitButton>
      <FormError>{state.error}</FormError>
    </form>
  );
}

/** Stops monthly renewal, after asking to confirm. */
export function CancelRenewalButton({ endsOn }: { endsOn: React.ReactNode }) {
  const [state, formAction] = useActionState(cancelRenewal, {});
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="lg" className="self-start">
          Cancel renewal
        </Button>
      }
      title="Cancel renewal?"
      description={
        <>
          Your card will not be charged again. You keep your plan until {endsOn}, then move to Free.
        </>
      }
      cancelLabel="Keep my plan"
    >
      <form action={formAction} className="flex flex-col gap-2">
        <SubmitButton variant="destructive">Cancel renewal</SubmitButton>
        <FormError>{state.error}</FormError>
      </form>
    </ConfirmDialog>
  );
}

/** Turns monthly renewal back on, after asking to confirm. */
export function ResumeRenewalButton({
  plan,
  endsOn,
}: {
  plan: PaidPlanId;
  endsOn: React.ReactNode;
}) {
  const [state, formAction] = useActionState(resumeRenewal, {});
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="lg" className="self-start">
          Turn renewal back on
        </Button>
      }
      title="Turn renewal back on?"
      description={
        <>
          Your card will be charged ${PLANS[plan].priceUsd} on {endsOn}, and then every month until
          you cancel.
        </>
      }
      cancelLabel="Leave it off"
    >
      <form action={formAction} className="flex flex-col gap-2">
        <SubmitButton>Turn renewal back on</SubmitButton>
        <FormError>{state.error}</FormError>
      </form>
    </ConfirmDialog>
  );
}
