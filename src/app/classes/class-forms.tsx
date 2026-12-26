"use client";

import { useActionState, useId, useState } from "react";
import { FormError } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_CLASS_NAME, MAX_SCHOOL } from "@/lib/class";
import { clearAfterSubmit } from "@/lib/clear-form";
import { MAX_NAME_LENGTH } from "@/lib/shared-text";
import { askToTeachAction, createClassAction, joinClassAction } from "./actions";

export function AskToTeachForm({ name, school }: { name: string; school: string }) {
  const [state, submit] = useActionState(askToTeachAction, {});
  return (
    <form
      action={submit}
      // Later, it changes what is saved.
      onSubmit={name ? undefined : clearAfterSubmit}
      className="flex flex-col gap-5"
    >
      <Field
        name="name"
        label="Your name"
        start={name}
        maxLength={MAX_NAME_LENGTH}
        placeholder="Ms Uwase"
        help="Learners see it, so use the name they know."
      />
      <Field
        name="school"
        label="Your school"
        start={school}
        maxLength={MAX_SCHOOL}
        help="Learners see this, too."
      />
      <FormError>{state.error}</FormError>
      <SubmitButton>{name ? "Save the changes" : "Send my request"}</SubmitButton>
    </form>
  );
}

export function NewClassForm() {
  const [state, submit] = useActionState(createClassAction, {});
  return (
    <form action={submit} onSubmit={clearAfterSubmit} className="flex flex-col gap-5">
      <Field
        name="name"
        label="Name of the class"
        maxLength={MAX_CLASS_NAME}
        placeholder="Biology S2"
      />
      <FormError>{state.error}</FormError>
      <SubmitButton>Start the class</SubmitButton>
    </form>
  );
}

export function JoinClassForm({ code }: { code: string }) {
  const [state, submit] = useActionState(joinClassAction, {});
  return (
    <form action={submit} onSubmit={clearAfterSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="code" value={code} />
      <Field
        name="name"
        label="Your name in this class"
        maxLength={MAX_NAME_LENGTH}
        help="Use the name that your teacher knows. The other learners do not see it."
      />
      <section className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-4 text-sm">
        <h3 className="font-medium">What your teacher sees</h3>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>This name.</li>
          <li>
            For each quiz of the class: if you finished it, and your answers and score the first
            time.
          </li>
          <li>Never your email address, chats, notes, or anything else.</li>
          <li>You can leave at any time. Then your teacher does not see your results any more.</li>
        </ul>
      </section>
      <FormError>{state.error}</FormError>
      <SubmitButton>Join the class</SubmitButton>
    </form>
  );
}

function Field({
  name,
  label,
  help,
  start = "",
  ...props
}: {
  name: string;
  label: string;
  help?: string;
  start?: string;
  maxLength: number;
  placeholder?: string;
}) {
  const id = useId();
  const [value, setValue] = useState(start);
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        {...props}
        id={id}
        name={name}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        autoComplete="off"
        required
        aria-describedby={help && `${id}-help`}
      />
      {help && (
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  );
}
