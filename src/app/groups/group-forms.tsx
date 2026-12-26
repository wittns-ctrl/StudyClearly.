"use client";

import { useActionState, useId, useState } from "react";
import { FormError } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clearAfterSubmit } from "@/lib/clear-form";
import { MAX_GROUP_NAME } from "@/lib/group";
import { MAX_NAME_LENGTH } from "@/lib/shared-text";
import { createGroupAction, joinGroupAction } from "./actions";

export function NewGroupForm() {
  const [state, submit] = useActionState(createGroupAction, {});
  const [group, setGroup] = useState("");
  const [name, setName] = useState("");
  const id = useId();
  return (
    <form action={submit} onSubmit={clearAfterSubmit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>Name of the group</Label>
        <Input
          id={id}
          name="group"
          value={group}
          onChange={(event) => setGroup(event.target.value)}
          maxLength={MAX_GROUP_NAME}
          placeholder="Biology exam"
          autoComplete="off"
          required
        />
      </div>
      <OwnName value={name} onChange={setName} />
      <WhatOthersSee />
      <FormError>{state.error}</FormError>
      <SubmitButton>Start the group</SubmitButton>
    </form>
  );
}

export function JoinForm({ code: given }: { code: string }) {
  const [state, submit] = useActionState(joinGroupAction, {});
  const [code, setCode] = useState(given);
  const [name, setName] = useState("");
  const id = useId();
  return (
    <form action={submit} onSubmit={clearAfterSubmit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>Code</Label>
        <Input
          id={id}
          name="code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          maxLength={20}
          placeholder="ABCD-2345"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          aria-describedby={`${id}-help`}
        />
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          Only join a group of people you know.
        </p>
      </div>
      <OwnName value={name} onChange={setName} />
      <WhatOthersSee />
      <FormError>{state.error}</FormError>
      <SubmitButton>Ask to join</SubmitButton>
    </form>
  );
}

function OwnName({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Your name in this group</Label>
      <Input
        id={id}
        name="name"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={MAX_NAME_LENGTH}
        autoComplete="off"
        required
        aria-describedby={`${id}-help`}
      />
      <p id={`${id}-help`} className="text-sm text-muted-foreground">
        A first name or a nickname that your friends know. Leave out your family name.
      </p>
    </div>
  );
}

function WhatOthersSee() {
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-4 text-sm">
      <h2 className="font-medium">What the others see</h2>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>This name, what you share here, and your cheers.</li>
        <li>Never your email address, chats, scores or other notes.</li>
        <li>You can leave at any time. What you shared goes with you.</li>
      </ul>
    </section>
  );
}
