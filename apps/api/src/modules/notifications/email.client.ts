import { env, isProduction } from "../../config/env";

// Uses Resend's HTTPS API because many hosts block SMTP ports.
// Without RESEND_API_KEY (local development) the email is printed instead
export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  if (!env.RESEND_API_KEY) {
    if (isProduction) throw new Error("RESEND_API_KEY is not set");
    console.log(`[email] Not sent (no RESEND_API_KEY). To: ${params.to}\n  ${params.subject}\n  ${params.text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.SMTP_FROM,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend API error ${res.status}: ${await res.text()}`);
  }
}
