import type { Metadata } from "next";
import { PROVIDER } from "@/lib/ai/settings";

export const metadata: Metadata = { title: "Privacy" };

// Draft: the team must review this before launch.
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <Section title="What we store when you have an account">
        <li>Your email address. Your password is stored only in a scrambled (hashed) form.</li>
        <li>Your education level and learning styles, if you choose to give them.</li>
        <li>Your chats, and how many questions you ask each day.</li>
        <li>
          Files you attach to a question (photos, PDFs and Word files). Each file is kept only until
          its answer is written, then deleted; files that are never used are deleted within an hour.
          The chat keeps only the file&apos;s name. Photos are made smaller in your browser before
          they are sent, which also removes details such as where they were taken.
        </li>
        <li>
          Whether you marked an answer as usable. The team sees only totals, never your chats.
        </li>
        <li>
          If you pay for a plan: the plan, when it ends, whether it renews, and each payment&apos;s
          amount, date and Flutterwave reference number. We never see or store card numbers.
        </li>
      </Section>
      <Section title="What we store when you are a guest">
        <li>A random number in a cookie, used to count your 3 free questions.</li>
        <li>
          A scrambled code made from your network (IP) address, used to stop misuse. It cannot be
          read as an address, and we delete it after a day.
        </li>
        <li>Guest chats are not saved. Your level and style choices stay in your browser.</li>
      </Section>
      <Section title="Who else handles your questions">
        <li>
          {PROVIDER === "gemini" ? "Google Gemini" : "Mistral AI"} writes the answers and checks
          questions for safety. We send it your question, the recent messages in that chat, and your
          level and learning styles, and any file you attach to that question. We do not send your
          email address. Do not put private details in your questions or files.
        </li>
        {PROVIDER === "gemini" && (
          <li>
            Google may use these questions and answers to improve its products, and people at Google
            may read them.
          </li>
        )}
        <li>
          Code you run in the code canvas runs only on your device, and is not sent to us. If you
          tap Explain my error, we send that code and its error message like a question, and save it
          in your chat when you have an account.
        </li>
        <li>
          Flutterwave takes card payments for paid plans on its own secure page. We send it your
          email address and the plan you chose. Your card details go only to Flutterwave.
        </li>
        <li>Supabase stores accounts and chats for us.</li>
        <li>We never sell your data.</li>
      </Section>
      <Section title="Deleting your data">
        <li>
          Open Settings and choose Delete my account. This removes your account, all your chats and
          your payment records, and cancels any plan renewal. You can also delete a single chat from
          My chats.
        </li>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{title}</h2>
      <ul className="list-disc space-y-1 pl-6">{children}</ul>
    </section>
  );
}
