import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/info-page";
import { GROUPS_OPEN } from "@/lib/groups";
import { PROVIDER } from "@/lib/ai/settings";

export const metadata: Metadata = { title: "Privacy" };

const GEMINI = PROVIDER === "gemini";
const AI_COMPANY = GEMINI ? "Google Gemini" : "Mistral AI";

const SECTIONS: LegalSection[] = [
  {
    title: "What we store when you have an account",
    points: [
      {
        label: "Email and password",
        text: "Your email address. Your password is stored only in a scrambled (hashed) form. We also keep a scrambled code made from your email address, so that each inbox has only one account.",
      },
      {
        label: "If you continue with Google",
        text: "The name, email address, profile picture link and account number that Google sends us. We use only the email address and account number, to log you in. We never see your Google password.",
      },
      {
        label: "Level and learning styles",
        text: "Your education level and learning styles, if you choose to give them.",
      },
      { label: "Chats", text: "Your chats, and how many questions you ask each day." },
      {
        label: "Progress",
        text: "Your daily goal, how much you practised on each day, and the topics you earned a badge for.",
      },
      {
        label: "Exam plans",
        text: "The exams you plan: their name, subject, date and topics, your free time, and the tasks you finished. You can delete each plan, and all go with your account.",
      },
      {
        label: "Flashcards",
        text: "The cards you make or edit, their topics, and when and how you rated each one, to choose its next review. They stay when you delete the chat they came from. You can delete each card, and all go with your account.",
      },
      {
        label: "Notes",
        text: `The notes you write, the answers you save as notes, and your folders. Other learners cannot see them${GROUPS_OPEN ? ", unless you share a copy in a group" : ""}. They stay when you delete the chat they came from. You can delete each note, and all go with your account.`,
      },
      {
        label: "Essays",
        text: "The essays you write with the coach: the task, your ideas, your draft and the latest feedback. Other learners cannot see them. You can delete each essay, and all go with your account.",
      },
      {
        label: "Quizzes and mock exams",
        text: "The quizzes and mock exams you make, their topics, your answers and your scores. They stay when you delete the chat they came from, and are deleted with your account.",
      },
      ...(GROUPS_OPEN
        ? [
            {
              label: "Study groups",
              text: "The groups you are in, the name you typed for each, copies of what you share there, and your cheers. Only the people in that group see them. They never see your email address, chats or scores. What you shared goes when you remove it, leave the group or delete your account. Copies that others saved for themselves stay. A group that nobody uses for 12 months is deleted.",
            },
          ]
        : []),
      {
        label: "Classes",
        text: "If you join a teacher's class: the name you typed for it. Your teacher sees this name and, for each quiz they give, if you finished it, and your answers and score the first time. They never see your email address, chats or other results. When you leave, they do not see your results any more. A class that nobody uses for 12 months is deleted.",
      },
      {
        label: "If you teach",
        text: "Your name and school, which learners see, your classes, and the quizzes you give. Our safety team also sees your email address, to check who you are.",
      },
      {
        label: "Family",
        text: "If you give a parent a code and say yes: that you are connected, if they are your mother, father or someone else, and what they call you. They see the days you studied in the last four weeks, the names and levels of your topics, and your badges. They never see your questions, answers, scores, notes, essays or email address. You both can end it at any time, and it goes when one of you deletes the account.",
      },
      {
        label: "Reports",
        text: `If you report something, our safety team gets a copy of it, the name of the person who shared it, and what you wrote. We delete a report 90 days after it is finished, also when the account is gone before that.${GROUPS_OPEN ? " We also store who you blocked, which nobody else can see." : ""}`,
      },
      {
        label: "Files you attach",
        text: "Files you attach to a question, or make a quiz or flashcards from (photos, PDFs and Word files). Each file is kept only until its answer, quiz or cards are written, then deleted. If you chose Hints first, it is kept until you see the answer. Files that are never used, or whose answer you never ask for, are deleted after about an hour. The chat keeps only the file's name. Photos are made smaller in your browser before they are sent, which also removes details such as where they were taken. Files you download from Sage are made when you ask for them, and we do not keep a copy.",
      },
      {
        label: "Your voice",
        text: "We never store recordings. If you tap the microphone, your recording is turned into text and then dropped. We keep only how many recordings you make each day. The words are saved only if you send them as a question.",
      },
      {
        label: "Pictures you make",
        text: "The AI pictures you ask for, and one sentence that says what each one shows. We do not keep what you typed to describe it. You can delete each picture, and all go with their chat or your account.",
      },
      {
        label: "Your feedback",
        text: "Whether you marked an answer as usable. The team sees only totals, never your chats.",
      },
      {
        label: "Your log-in",
        text: "Cookies in your browser keep you logged in, and note when you were last active. They end when you close the browser, or after about half an hour without activity. If you tick Keep me logged in, they stay until you log out.",
      },
      {
        label: "Sidebar and colours",
        text: "If you shrink the sidebar, a cookie in your browser remembers it. If you choose a colour theme, it is kept in your browser too, and not sent to us.",
      },
      {
        label: "If you pay for a plan",
        text: "The plan, when it ends, whether it renews, and each payment's amount, date and Dodo Payments reference number. We never see or store card numbers.",
      },
    ],
  },
  {
    title: "What we store when you are a guest",
    points: [
      {
        label: "A cookie",
        text: "A random number in a cookie, used to count your 3 free questions.",
      },
      {
        label: "A network code",
        text: "A scrambled code made from your network (IP) address, used to stop misuse. It cannot be read as an address, and we delete it after a day.",
      },
      {
        label: "Chats and choices",
        text: "Guest chats and quizzes are not saved. Your level and style choices stay in your browser.",
      },
    ],
  },
  {
    title: "Who else handles your data",
    points: [
      {
        label: `${AI_COMPANY}, for answers`,
        text: `${AI_COMPANY} writes the answers and checks questions for safety. We send it your question, the recent messages in that chat, and your level and learning styles, and any file you attach. If you make a picture, we send the answer it is for and what you want it to show. If you make a quiz or flashcards from a note, we send that note. If you ask the essay coach for help, we send the task, your ideas or your draft. If you use a class or a study group, we send the names you type and what you share there, to check that they are safe. If you ask by voice, we send your recording. We do not send your email address. Do not put private details in your questions or files.`,
      },
      ...(GEMINI
        ? [
            {
              label: "How Google may use them",
              text: "Google may use these questions and answers to improve its products, and people at Google may read them.",
            },
          ]
        : []),
      {
        label: "The code canvas",
        text: "Code you run in the code canvas runs only on your device, and is not sent to us. If you tap Explain my error, we send that code and its error message like a question, and save it in your chat when you have an account.",
      },
      {
        label: "Dodo Payments, for paid plans",
        text: "Dodo Payments sells paid plans and takes the payment on its own secure page. We send it your email address, the plan you chose and your account's number with us. The card and billing details you enter there go only to Dodo Payments, which keeps its own payment records.",
      },
      {
        label: "Google, for logging in",
        text: "If you continue with Google, Google knows that you logged in to Sage. We do not send it your chats that way.",
      },
      { label: "Supabase, for storage", text: "Supabase stores accounts and chats for us." },
      { label: "No selling", text: "We never sell your data." },
    ],
  },
  {
    title: "Deleting your data",
    points: [
      {
        label: "Your whole account",
        text: "Open Settings and choose Delete my account. This removes your account, all your chats, pictures, quizzes, mock exams, results, flashcards, notes, essays, exam plans and progress, and your payment records, and cancels any plan renewal.",
      },
      { label: "One chat", text: "You can also delete a single chat from My chats." },
      {
        label: "What Dodo Payments keeps",
        text: "Dodo Payments keeps the records of past payments that the law requires.",
      },
    ],
  },
];

// Draft: the team must review this before launch.
export default function PrivacyPage() {
  return (
    <LegalPage
      path="/privacy"
      title="Privacy"
      description="What we store, who else handles it, and how to delete it."
      summary={[
        "We store your email address and your chats. We never see card numbers or sell your data.",
        GEMINI
          ? "Google Gemini writes the answers, and Google may use and read your questions. Keep private details out of them."
          : `${AI_COMPANY} writes the answers. Keep private details out of your questions.`,
        "You can delete your account and all your chats in Settings at any time.",
      ]}
      sections={SECTIONS}
    />
  );
}
