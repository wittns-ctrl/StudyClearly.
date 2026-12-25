import type { Metadata } from "next";
import { Suspense } from "react";
import { LocalDate } from "@/components/local-date";
import { BandPage, LoadingCard } from "@/components/page-band";
import { findReason } from "@/lib/group";
import { listReports, requireSafetyTeam, type Report } from "@/lib/safety";
import { AskAgeAgain, SettleReport } from "./safety-forms";

export const metadata: Metadata = { title: "Safety", robots: { index: false } };

export default function SafetyPage() {
  return (
    <BandPage title="Safety">
      <Suspense fallback={<LoadingCard />}>
        <Safety />
      </Suspense>
    </BandPage>
  );
}

const CARD = "flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft";

async function Safety() {
  await requireSafetyTeam();
  const reports = await listReports();
  const open = reports.filter((report) => !report.closed_at);
  const closed = reports.filter((report) => report.closed_at);
  return (
    <>
      <section className={CARD}>
        <h2 className="text-lg font-semibold">Open reports</h2>
        {open.length === 0 ? (
          <p className="text-muted-foreground">There is nothing to look at now.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Read them within a day. If a child may be in danger, act the same day.
            </p>
            <Reports reports={open} />
          </>
        )}
      </section>
      {closed.length > 0 && (
        <details className="rounded-3xl bg-card px-5 shadow-soft">
          <summary className="flex min-h-14 cursor-pointer items-center font-medium">
            Finished reports ({closed.length})
          </summary>
          <div className="flex flex-col gap-3 pb-5">
            <p className="text-sm text-muted-foreground">They are deleted after 90 days.</p>
            <Reports reports={closed} />
          </div>
        </details>
      )}
      <section className={CARD}>
        <h2 className="text-lg font-semibold">Wrong age</h2>
        <p className="text-sm text-muted-foreground">
          Did someone choose the wrong age group? Sage can ask them again. Check first that it was a
          mistake.
        </p>
        <AskAgeAgain />
      </section>
    </>
  );
}

function Reports({ reports }: { reports: Report[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {reports.map((report) => (
        <li key={report.id} className="flex flex-col gap-2 rounded-2xl border p-4">
          <h3 className="font-medium">{findReason(report.reason)?.label}</h3>
          <p className="text-sm text-muted-foreground">
            About <span className="wrap-anywhere">{report.reported_name}</span>
            {report.group_name && (
              <>
                {" "}
                in the group <span className="wrap-anywhere">{report.group_name}</span>
              </>
            )}
            , <LocalDate iso={report.created_at} />
            {report.earlier > 0 &&
              `. Reported ${report.earlier} ${report.earlier === 1 ? "time" : "times"} before`}
          </p>
          {report.content ? (
            <blockquote
              tabIndex={0}
              aria-label="What was reported"
              className="max-h-80 overflow-y-auto border-l-2 border-brand pl-3 wrap-anywhere whitespace-pre-wrap"
            >
              {report.content}
            </blockquote>
          ) : (
            <p>The learner reported the person, not something they shared.</p>
          )}
          {report.details && <p className="wrap-anywhere">The learner wrote: {report.details}</p>}
          {report.closed_at ? (
            <p className="text-sm text-muted-foreground">
              {report.outcome === "item_removed" && "You removed it."}
              {report.outcome === "person_removed" && "You took the person out of the group."}
              {report.outcome === "fine" && "You found nothing wrong."}
            </p>
          ) : (
            <SettleReport
              id={report.id}
              name={report.reported_name}
              hasItem={report.has_item}
              hasPerson={report.has_person}
            />
          )}
        </li>
      ))}
    </ul>
  );
}
