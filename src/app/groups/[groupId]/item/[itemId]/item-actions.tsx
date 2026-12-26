"use client";

import { FlagIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { ReportDialog } from "@/components/report-dialog";
import { useChange } from "@/components/use-change";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { CHEERS, findCheer } from "@/lib/group";
import type { GroupItem } from "@/lib/groups";
import { cheerAction, copyAction, removeItemAction, reportAction } from "../../../actions";

export function CopyItem({ id, kind }: { id: string; kind: "note" | "cards" }) {
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <FormError>{error}</FormError>
      <Button
        size="lg"
        className="self-start"
        disabled={isBusy}
        onClick={() => run(() => copyAction(id, kind))}
      >
        {isBusy ? "Saving…" : kind === "note" ? "Save to my notes" : "Add to my flashcards"}
      </Button>
    </div>
  );
}

/** The only words that members can send each other. */
export function Cheers({
  id,
  cheers,
  isMine,
}: {
  id: string;
  cheers: GroupItem["cheers"];
  isMine: boolean;
}) {
  const { error, isBusy, run } = useChange();
  const [own, setOwn] = useOptimistic(cheers.find((cheer) => cheer.isMine)?.cheer ?? null);
  const others = cheers.filter((cheer) => !cheer.isMine);
  if (isMine && others.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft">
      <h2 className="font-medium">Cheers</h2>
      {others.length > 0 && (
        <ul className="flex flex-col gap-1">
          {others.map(({ cheer, name }, index) => (
            <li key={index} className="wrap-anywhere">
              {name}: {findCheer(cheer)?.label}
            </li>
          ))}
        </ul>
      )}
      {!isMine && (
        <div role="group" aria-label="Your cheer" className="flex flex-wrap gap-2">
          {CHEERS.map((cheer) => {
            const next = own === cheer.id ? null : cheer.id;
            return (
              <Button
                key={cheer.id}
                variant={own === cheer.id ? "default" : "outline"}
                size="lg"
                className="text-sm"
                aria-pressed={own === cheer.id}
                disabled={isBusy}
                onClick={() =>
                  run(() => {
                    setOwn(next);
                    return cheerAction(id, next);
                  })
                }
              >
                {cheer.label}
              </Button>
            );
          })}
        </div>
      )}
      <FormError>{error}</FormError>
    </section>
  );
}

export function ItemOptions({
  id,
  groupId,
  title,
  canReport,
  canRemove,
  helpline,
}: {
  id: string;
  groupId: string;
  title: string;
  canReport: boolean;
  canRemove: boolean;
  helpline: string;
}) {
  const router = useRouter();
  const [isReporting, setIsReporting] = useState(false);
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col gap-2">
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        {canReport && (
          <Button
            variant="outline"
            size="lg"
            className="text-sm"
            aria-haspopup="dialog"
            onClick={() => setIsReporting(true)}
          >
            <FlagIcon aria-hidden />
            Report
          </Button>
        )}
        {canRemove && (
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="lg" className="text-sm" disabled={isBusy}>
                <Trash2Icon aria-hidden />
                {isBusy ? "Removing…" : "Remove"}
              </Button>
            }
            title="Remove this from the group?"
            description="Nobody in the group can see it any more. Copies that people saved stay."
          >
            <DialogClose
              render={<Button variant="destructive" size="lg" />}
              onClick={() => run(() => removeItemAction(groupId, id))}
            >
              Remove it
            </DialogClose>
          </ConfirmDialog>
        )}
      </div>
      {isReporting && (
        <ReportDialog
          onSend={(reason, details) => reportAction({ itemId: id }, reason, details)}
          hidesItem
          name={title}
          helpline={helpline}
          onClose={(isSent) => {
            setIsReporting(false);
            // The learner does not see it any more.
            if (isSent) router.replace(`/groups/${groupId}`);
          }}
        />
      )}
    </div>
  );
}
