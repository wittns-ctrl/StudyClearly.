"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { idleStage, TELL_EVERY } from "@/lib/session";

/** The time of the last activity, shared by all open tabs. */
const ACTIVE = "sage-active";
const SIGNS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"];

export function IdleWatch() {
  const [stage, setStage] = useState<"active" | "ask" | "over">("active");
  const stay = useRef(() => {});

  useEffect(() => {
    let last = Date.now();
    let told = last;
    let isOver = false;

    function note() {
      last = Date.now();
      try {
        localStorage.setItem(ACTIVE, String(last));
      } catch {
        // Without storage, each tab counts for itself.
      }
      if (last - told < TELL_EVERY) return;
      told = last;
      fetch("/api/session", { method: "POST" }).catch(() => {});
    }

    function check() {
      if (isOver) return "over";
      try {
        last = Math.max(last, Number(localStorage.getItem(ACTIVE)) || 0);
      } catch {}
      const now = idleStage(Date.now() - last);
      setStage(now);
      if (now === "over") {
        isOver = true;
        logOut();
      }
      return now;
    }

    // Checks first, because the first sign after a computer wakes up may be somebody else's.
    function onSign() {
      if (Date.now() - last > 1000 && check() === "active") note();
    }

    stay.current = () => {
      if (check() !== "ask") return;
      note();
      check();
    };
    note();
    const timer = setInterval(check, 5000);
    const options = { capture: true, passive: true };
    for (const sign of SIGNS) addEventListener(sign, onSign, options);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      for (const sign of SIGNS) removeEventListener(sign, onSign, options);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  if (stage === "over") {
    // Covers the page at once, also when the internet is slow.
    return (
      <p
        role="status"
        className="fixed inset-0 z-100 grid place-items-center bg-background text-muted-foreground"
      >
        Logging out…
      </p>
    );
  }
  return (
    <Dialog open={stage === "ask"} onOpenChange={(open) => !open && stay.current()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Are you still there?</DialogTitle>
          <DialogDescription>
            Sage will log you out in one minute, so that nobody else can open your account here.
          </DialogDescription>
        </DialogHeader>
        <Button size="lg" onClick={() => stay.current()}>
          Stay logged in
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/** The page stays covered until this has worked, or the next person could still get in. */
async function logOut() {
  for (;;) {
    const reply = await fetch("/api/session", { method: "DELETE" }).catch(() => null);
    if (reply?.ok) break;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  // Loads a new page, so nothing of the account stays in this tab.
  location.replace("/login?notice=idle");
}
