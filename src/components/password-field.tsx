"use client";

import { CircleCheckIcon, CircleIcon, EyeIcon, EyeOffIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PASSWORD_RULES, passwordProblem } from "@/lib/password";
import { cn } from "@/lib/utils";

const never = () => () => {};

/**
 * Touch screens get a real password box, because a phone's keyboard could learn the words typed in
 * another box. So do old browsers that cannot hide the letters of another box.
 */
const needsPasswordBox = () =>
  matchMedia("(pointer: coarse)").matches || !CSS.supports("-webkit-text-security", "disc");

/**
 * A password box with a button to show what was typed and, for a new password, its rules.
 *
 * Learners share computers, for example at school. Browsers save and fill in every password box,
 * whatever the page asks, so on computers this is a text box with hidden letters instead.
 */
export function PasswordField({ label, isNew }: { label: string; isNew: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(false);
  const [password, setPassword] = useState("");
  const isPasswordBox = useSyncExternalStore(never, needsPasswordBox, () => false);

  // The form empties itself after each try. Hide the password again then, and on leaving the page.
  useEffect(() => {
    const form = input.current?.form;
    function clear() {
      setShown(false);
      setPassword("");
      input.current?.setCustomValidity("");
    }
    const hide = () => setShown(false);
    form?.addEventListener("reset", clear);
    return () => {
      form?.removeEventListener("reset", clear);
      hide();
    };
  }, []);

  function check(event: React.SyntheticEvent<HTMLInputElement>) {
    if (!isNew) return;
    const box = event.currentTarget;
    setPassword(box.value);
    // The browser shows this beside the box and does not send the form. Empty is "required".
    box.setCustomValidity(box.value ? (passwordProblem(box.value) ?? "") : "");
  }

  const Eye = shown ? EyeOffIcon : EyeIcon;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`${id}-password`}>{label}</Label>
      <div className="relative">
        <Input
          ref={input}
          id={`${id}-password`}
          name="password"
          type={isPasswordBox && !shown ? "password" : "text"}
          // Browsers ignore "off" for a password box, but do not fill in a "new" password.
          autoComplete={isPasswordBox ? "new-password" : "off"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby={isNew ? `${id}-rules` : undefined}
          onChange={check}
          // Catches a password typed before the page finished loading.
          onBlur={check}
          required
          className={cn("h-12 pr-13", !shown && "[-webkit-text-security:disc]")}
        />
        <button
          type="button"
          aria-label={shown ? "Hide password" : "Show password"}
          aria-controls={`${id}-password`}
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0.5 right-0.5 grid w-11 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60"
        >
          <Eye aria-hidden className="size-5" />
        </button>
      </div>
      {isNew && <Rules id={`${id}-rules`} password={password} />}
    </div>
  );
}

function Rules({ id, password }: { id: string; password: string }) {
  const met = PASSWORD_RULES.filter(({ test }) => test(password)).length;
  return (
    <>
      <ul id={id} aria-label="Password rules" className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1">
        {PASSWORD_RULES.map(({ label, test }) => {
          const done = test(password);
          const Icon = done ? CircleCheckIcon : CircleIcon;
          return (
            <li
              key={label}
              className={cn(
                "flex items-center gap-1.5 text-xs sm:text-sm",
                done ? "font-medium text-brand-text" : "text-muted-foreground",
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              {label}
              {done && <span className="sr-only">(done)</span>}
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">
        {password && `${met} of ${PASSWORD_RULES.length} password rules met`}
      </p>
    </>
  );
}
