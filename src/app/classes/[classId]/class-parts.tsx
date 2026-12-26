"use client";

import { FlagIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "@/components/chat/answer-parts";
import { QuizButton } from "@/components/chat/quiz-button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { LocalDate } from "@/components/local-date";
import { ReportDialog } from "@/components/report-dialog";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { useChange } from "@/components/use-change";
import { MAX_LEARNERS } from "@/lib/class";
import type { LearnerClass, TeacherClass } from "@/lib/classes";
import { showCode } from "@/lib/group";
import {
  closeClassAction,
  leaveClassAction,
  removeLearnerAction,
  renewClassCodeAction,
  reportQuizAction,
} from "../actions";

const CARD = "flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft";

/** One quiz of the class, for a learner. */
export function QuizRow({
  quiz: { id, title, createdAt, result },
  helpline,
}: {
  quiz: LearnerClass["quizzes"][number];
  helpline: string;
}) {
  const router = useRouter();
  const [isReporting, setIsReporting] = useState(false);
  return (
    <li className="flex flex-col gap-2.5 py-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="font-medium wrap-anywhere">{title}</h3>
        <p className="text-sm text-muted-foreground">
          <LocalDate iso={createdAt} />
          {result && ` · First try: ${result.score} of ${result.total}`}
        </p>
      </div>
      <div className="flex items-center justify-between gap-2">
        <QuizButton
          source={{ classQuizId: id }}
          title={title}
          label={result ? "Practise again" : "Take the quiz"}
          variant={result ? "outline" : "default"}
          onFinished={() => router.refresh()}
        />
        <Button
          variant="ghost"
          size="lg"
          className="w-11 shrink-0 px-0"
          aria-label={`Report: ${title}`}
          aria-haspopup="dialog"
          onClick={() => setIsReporting(true)}
        >
          <FlagIcon aria-hidden />
        </Button>
      </div>
      {isReporting && (
        <ReportDialog
          onSend={(reason, details) => reportQuizAction(id, reason, details)}
          hidesItem
          name={title}
          helpline={helpline}
          onClose={(isSent) => {
            setIsReporting(false);
            if (isSent) router.refresh();
          }}
        />
      )}
    </li>
  );
}

export function LeaveClass({ classId }: { classId: string }) {
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col gap-2">
      <FormError>{error}</FormError>
      <ConfirmDialog
        trigger={
          <Button variant="outline" size="lg" className="self-start text-sm" disabled={isBusy}>
            {isBusy ? "Please wait…" : "Leave the class"}
          </Button>
        }
        title="Leave this class?"
        description="Your teacher does not see your results any more. Quizzes you took stay in your own progress."
      >
        <DialogClose
          render={<Button variant="destructive" size="lg" />}
          onClick={() => run(() => leaveClassAction(classId))}
        >
          Leave the class
        </DialogClose>
      </ConfirmDialog>
    </div>
  );
}

export function CloseClass({ classId }: { classId: string }) {
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col gap-2">
      <FormError>{error}</FormError>
      <ConfirmDialog
        trigger={
          <Button variant="outline" size="lg" className="self-start text-sm" disabled={isBusy}>
            {isBusy ? "Please wait…" : "Delete the class"}
          </Button>
        }
        title="Delete this class?"
        description="The class, its quizzes and all results will be gone for good for you. Learners keep the quizzes they took."
      >
        <DialogClose
          render={<Button variant="destructive" size="lg" />}
          onClick={() => run(() => closeClassAction(classId))}
        >
          Delete for good
        </DialogClose>
      </ConfirmDialog>
    </div>
  );
}

export function Learners({ learners }: { learners: TeacherClass["learners"] }) {
  const { error, isBusy, run } = useChange();
  return (
    <section className={CARD}>
      <h2 className="font-medium">
        Learners ({learners.length} of {MAX_LEARNERS})
      </h2>
      {learners.length === 0 && (
        <p className="text-muted-foreground">Nobody has joined yet. Give them the code.</p>
      )}
      <ul className="flex flex-col">
        {learners.map(({ id, name }) => (
          <li key={id} className="flex min-h-11 items-center justify-between gap-2">
            <span className="wrap-anywhere">{name}</span>
            <ConfirmDialog
              trigger={
                <Button
                  variant="ghost"
                  size="lg"
                  className="w-11 shrink-0 px-0"
                  disabled={isBusy}
                  aria-label={`Take ${name} out of the class`}
                >
                  <XIcon aria-hidden />
                </Button>
              }
              title={`Take ${name} out of the class?`}
              description="You do not see their results any more, and they cannot join this class again."
            >
              <DialogClose
                render={<Button variant="destructive" size="lg" />}
                onClick={() => run(() => removeLearnerAction(id))}
              >
                Take them out
              </DialogClose>
            </ConfirmDialog>
          </li>
        ))}
      </ul>
      <FormError>{error}</FormError>
    </section>
  );
}

export function Invite({
  classId,
  code,
  until,
  siteUrl,
}: {
  classId: string;
  code: string | null;
  until: string | null;
  siteUrl: string;
}) {
  const { error, isBusy, run } = useChange();
  return (
    <section className={CARD}>
      <h2 className="font-medium">Invite your learners</h2>
      {code && until ? (
        <>
          <p className="text-3xl font-semibold tracking-wider">{showCode(code)}</p>
          <p className="text-sm text-muted-foreground">
            Learners type it under Classes. It works until <LocalDate iso={until} />. Give it only
            to your own class.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={`${siteUrl}/classes/join?code=${code}`} label="Copy the link" />
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="lg" className="px-3 text-sm" disabled={isBusy}>
                  New code
                </Button>
              }
              title="Make a new code?"
              description="The old code and its link stop working at once. Learners who are in the class stay."
            >
              <DialogClose
                render={<Button size="lg" />}
                onClick={() => run(() => renewClassCodeAction(classId))}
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
            onClick={() => run(() => renewClassCodeAction(classId))}
          >
            {isBusy ? "Please wait…" : "Make a new code"}
          </Button>
        </>
      )}
      <FormError>{error}</FormError>
    </section>
  );
}
