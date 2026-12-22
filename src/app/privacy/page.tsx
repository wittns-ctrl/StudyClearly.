import type { Metadata } from "next";
import { LegalLinks } from "@/components/legal-links";
import { LegalSection as Section } from "@/components/legal-section";
import { PROVIDER } from "@/lib/ai/settings";

export const metadata: Metadata = { title: "Privacy" };

// Draft: the team must review this before launch.
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Privacy</h1>
      <div className="flex flex-col gap-6 rounded-3xl bg-card p-5 shadow-soft sm:p-8">
        <Section title="What we store when you have an account">
          <li>Your email address. Your password is stored only in a scrambled (hashed) form.</li>
          <li>
            If you continue with Google: the name, email address, profile picture link and account
            number that Google sends us. We use only the email address and account number, to log
            you in. We never see your Google password.
          </li>
          <li>Your education level and learning styles, if you choose to give them.</li>
          <li>Your chats, and how many questions you ask each day.</li>
          <li>
            Files you attach to a question (photos, PDFs and Word files). Each file is kept only
            until its answer is written, then deleted; files that are never used are deleted within
            an hour. The chat keeps only the file&apos;s name. Photos are made smaller in your
            browser before they are sent, which also removes details such as where they were taken.
          </li>
          <li>
            Whether you marked an answer as usable. The team sees only totals, never your chats.
          </li>
          <li>
            If you pay for a plan: the plan, when it ends, whether it renews, and each
            payment&apos;s amount, date and Dodo Payments reference number. We never see or store
            card numbers.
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
            questions for safety. We send it your question, the recent messages in that chat, and
            your level and learning styles, and any file you attach to that question. We do not send
            your email address. Do not put private details in your questions or files.
          </li>
          {PROVIDER === "gemini" && (
            <li>
              Google may use these questions and answers to improve its products, and people at
              Google may read them.
            </li>
          )}
          <li>
            Code you run in the code canvas runs only on your device, and is not sent to us. If you
            tap Explain my error, we send that code and its error message like a question, and save
            it in your chat when you have an account.
          </li>
          <li>
            Dodo Payments sells paid plans and takes the payment on its own secure page. We send it
            your email address, the plan you chose and your account&apos;s number with us. The card
            and billing details you enter there go only to Dodo Payments, which keeps its own
            payment records.
          </li>
          <li>
            If you continue with Google, Google knows that you logged in to Sage AI. We do not send
            it your chats that way.
          </li>
          <li>Supabase stores accounts and chats for us.</li>
          <li>We never sell your data.</li>
        </Section>
        <Section title="Deleting your data">
          <li>
            Open Settings and choose Delete my account. This removes your account, all your chats
            and your payment records, and cancels any plan renewal. You can also delete a single
            chat from My chats. Dodo Payments keeps the records of past payments that the law
            requires.
          </li>
        </Section>
      </div>
      <LegalLinks />
    </main>
  );
}
