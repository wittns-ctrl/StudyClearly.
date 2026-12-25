"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "@/components/chat/answer-parts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { LocalDate } from "@/components/local-date";
import { ReportDialog } from "@/components/report-dialog";
import { useChange } from "@/components/use-change";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MAX_MEMBERS, showCode } from "@/lib/group";
import type { GroupPerson } from "@/lib/groups";
import {
  answerRequestAction,
  blockMemberAction,
  closeGroupAction,
  leaveGroupAction,
  removeMemberAction,
  renewCodeAction,
  reportAction,
} from "../actions";

const CARD = "flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft";

/** People who want to join, for the owner. */
export function Requests({ people }: { people: GroupPerson[] }) {
  const { error, isBusy, run } = useChange();
  return (
    <section className={CARD}>
      <h2 className="text-lg font-semibold">Do you know them?</h2>
      <p className="text-sm text-muted-foreground">
        Let in only people you know. Ask them outside Sage if you are not sure.
      </p>
      <ul className="flex flex-col gap-3">
        {people.map(({ id, name }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium wrap-anywhere">{name}</span>
            <span className="flex gap-2">
              <Button
                size="lg"
                className="text-sm"
                disabled={isBusy}
                onClick={() => run(() => answerRequestAction(id, true))}
              >
                Let in<span className="sr-only"> {name}</span>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="text-sm"
                disabled={isBusy}
                onClick={() => run(() => answerRequestAction(id, false))}
              >
                No<span className="sr-only">, not {name}</span>
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <FormError>{error}</FormError>
    </section>
  );
}

export function Invite({
  groupId,
  code,
  until,
  siteUrl,
}: {
  groupId: string;
  code: string | null;
  until: string | null;
  siteUrl: string;
}) {
  const { error, isBusy, run } = useChange();
  return (
    <section className={CARD}>
      <h2 className="font-medium">Invite people you know</h2>
      {code && until ? (
        <>
          <p className="text-3xl font-semibold tracking-wider">{showCode(code)}</p>
          <p className="text-sm text-muted-foreground">
            It works until <LocalDate iso={until} />. You decide about each person who asks to join.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={`${siteUrl}/groups/join?code=${code}`} label="Copy the link" />
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="lg" className="px-3 text-sm" disabled={isBusy}>
                  New code
                </Button>
              }
              title="Make a new code?"
              description="The old code and its link stop working at once. People who are in the group stay."
            >
              <DialogClose
                render={<Button size="lg" />}
                onClick={() => run(() => renewCodeAction(groupId))}
              >
                Make a new code
              </DialogClose>
            </ConfirmDialog>
          </div>
        </>
      ) : (
        <>
          <p className="text-muted-foreground">The last code has ended.</p>
          <Button
            size="lg"
            className="self-start"
            disabled={isBusy}
            onClick={() => run(() => renewCodeAction(groupId))}
          >
            {isBusy ? "Please wait…" : "Make a new code"}
          </Button>
        </>
      )}
      <FormError>{error}</FormError>
    </section>
  );
}

export function People({
  people,
  isOwner,
  helpline,
}: {
  people: GroupPerson[];
  isOwner: boolean;
  helpline: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = people.find(({ id }) => id === openId);
  return (
    <section className={CARD}>
      <h2 className="font-medium">
        People ({people.length} of {MAX_MEMBERS})
      </h2>
      <ul className="flex flex-col">
        {people.map(({ id, name, isMe, isOwner: owns, isBlocked }) => (
          <li key={id} className="flex min-h-11 items-center justify-between gap-2">
            <span className="wrap-anywhere">
              {name}
              <span className="text-sm text-muted-foreground">
                {isMe && " (you)"}
                {owns && " · leads the group"}
                {isBlocked && " · blocked by you"}
              </span>
            </span>
            {!isMe && (
              <Button
                variant="ghost"
                size="lg"
                className="w-11 shrink-0 px-0"
                aria-label={`Options for ${name}`}
                aria-haspopup="dialog"
                onClick={() => setOpenId(id)}
              >
                <EllipsisVerticalIcon aria-hidden />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {open && (
        <PersonDialog
          key={open.id}
          person={open}
          canRemove={isOwner}
          helpline={helpline}
          onClose={() => setOpenId(null)}
        />
      )}
    </section>
  );
}

function PersonDialog({
  person: { id, name, isBlocked },
  canRemove,
  helpline,
  onClose,
}: {
  person: GroupPerson;
  canRemove: boolean;
  helpline: string;
  onClose: () => void;
}) {
  const [step, setStep] = useState<"menu" | "block" | "remove" | "report">("menu");
  const { error, isBusy, run } = useChange();
  if (step === "report") {
    return (
      <ReportDialog
        onSend={(reason, details) => reportAction({ memberId: id }, reason, details)}
        hidesItem={false}
        name={name}
        helpline={helpline}
        onClose={onClose}
      />
    );
  }
  const asks = {
    block: {
      title: `Block ${name}?`,
      text: "You no longer see what the other shares, and you cannot join new groups together. We do not tell them.",
      label: "Block",
      action: () => blockMemberAction(id, true),
    },
    remove: {
      title: `Take ${name} out of the group?`,
      text: "Everything they shared here goes, too, and they cannot join this group again.",
      label: "Take them out",
      action: () => removeMemberAction(id),
    },
  };
  const ask = step === "menu" ? null : asks[step];
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{ask?.title ?? name}</DialogTitle>
          <DialogDescription className={ask ? undefined : "sr-only"}>
            {ask?.text ?? `What do you want to do about ${name}?`}
          </DialogDescription>
        </DialogHeader>
        <FormError>{error}</FormError>
        <div className="flex flex-col gap-2">
          {ask ? (
            <>
              <Button
                variant="destructive"
                size="lg"
                disabled={isBusy}
                onClick={() => run(ask.action, onClose)}
              >
                {isBusy ? "Please wait…" : ask.label}
              </Button>
              <Button variant="outline" size="lg" onClick={() => setStep("menu")}>
                Go back
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="lg" onClick={() => setStep("report")}>
                Report
              </Button>
              {isBlocked ? (
                <Button
                  variant="outline"
                  size="lg"
                  disabled={isBusy}
                  onClick={() => run(() => blockMemberAction(id, false), onClose)}
                >
                  {isBusy ? "Please wait…" : "Unblock"}
                </Button>
              ) : (
                <Button variant="outline" size="lg" onClick={() => setStep("block")}>
                  Block
                </Button>
              )}
              {canRemove && (
                <Button variant="outline" size="lg" onClick={() => setStep("remove")}>
                  Take out of the group
                </Button>
              )}
              <DialogClose render={<Button variant="ghost" size="lg" />}>Cancel</DialogClose>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function LeaveGroup({
  groupId,
  label,
  isOwner = false,
  isWaiting = false,
}: {
  groupId: string;
  label: string;
  isOwner?: boolean;
  isWaiting?: boolean;
}) {
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col gap-2">
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <ConfirmDialog
          trigger={
            <Button variant="outline" size="lg" className="text-sm" disabled={isBusy}>
              {isBusy ? "Please wait…" : label}
            </Button>
          }
          title={isWaiting ? "Take back your request?" : "Leave this group?"}
          description={
            isWaiting
              ? "You can ask again with the same code."
              : `What you shared here is removed for everyone. Copies that others saved stay.${isOwner ? " Another member then leads the group." : ""}`
          }
        >
          <DialogClose
            render={<Button variant="destructive" size="lg" />}
            onClick={() => run(() => leaveGroupAction(groupId))}
          >
            {label}
          </DialogClose>
        </ConfirmDialog>
        {isOwner && (
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="lg" className="text-sm" disabled={isBusy}>
                Delete the group
              </Button>
            }
            title="Delete this group for everyone?"
            description="The group and everything shared in it will be gone for good. Copies that people saved stay."
          >
            <DialogClose
              render={<Button variant="destructive" size="lg" />}
              onClick={() => run(() => closeGroupAction(groupId))}
            >
              Delete for good
            </DialogClose>
          </ConfirmDialog>
        )}
      </div>
    </div>
  );
}
