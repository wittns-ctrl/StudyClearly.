import "server-only";
import { createTransport } from "nodemailer";

// Sage's own emails. Log-in emails are sent by Supabase. Any mail company works: SMTP_URL is
// smtps://user:password@host:465, and MAIL_FROM is the address that people see.

export type Mail = { to: string; subject: string; paragraphs: string[]; link: MailLink };
type MailLink = { label: string; url: string };

const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

const toHtml = ({ paragraphs, link }: Mail) => `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;background:#e9f0da;font-family:sans-serif;color:#14251c">
<div style="max-width:480px;margin:auto;padding:24px;background:#fff;border-radius:24px;font-size:16px;line-height:1.5">
<p style="margin:0 0 16px;font-size:20px;font-weight:bold">Sage</p>
${paragraphs.map((text) => `<p style="margin:0 0 16px">${escape(text)}</p>`).join("\n")}
<p style="margin:24px 0"><a href="${escape(link.url)}" style="display:inline-block;padding:12px 20px;background:#183d2b;color:#fff;border-radius:999px;text-decoration:none">${escape(link.label)}</a></p>
<p style="margin:0;font-size:14px">If the button does not work, open this address:<br>${escape(link.url)}</p>
</div></body></html>`;

/** False if it could not be sent. */
export async function sendMail(mail: Mail): Promise<boolean> {
  const { SMTP_URL, MAIL_FROM } = process.env;
  if (!SMTP_URL || !MAIL_FROM) {
    if (process.env.NODE_ENV === "development") {
      console.info(`No SMTP_URL, so this email was not sent. ${mail.subject}: ${mail.link.url}`);
      return true;
    }
    console.error("Could not send an email: SMTP_URL and MAIL_FROM are not set");
    return false;
  }
  try {
    const transport = createTransport({
      url: SMTP_URL,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    await transport.sendMail({
      from: MAIL_FROM,
      to: { name: "", address: mail.to },
      subject: mail.subject,
      text: [...mail.paragraphs, `${mail.link.label}: ${mail.link.url}`].join("\n\n"),
      html: toHtml(mail),
      // The text may come from a message, so it must not pull in files or addresses.
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    return true;
  } catch (error) {
    // Without the message, which can hold the address.
    const code = error instanceof Error && "code" in error ? error.code : "";
    console.error("Could not send an email:", code);
    return false;
  }
}
