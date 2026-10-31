import { sendEmail } from "./email.client";

// Account emails: invite, password reset, password changed, account locked.
// Plain and short; tenant branding comes in Phase 6. Links come from the tenant
// record (tenantUrl), never from the request

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function html(paragraphs: string[], link?: { href: string; label: string }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join("");
  const button = link
    ? `<p style="margin:24px 0"><a href="${escapeHtml(link.href)}" style="background:#111;color:#fff;padding:12px 20px;border-radius:4px;text-decoration:none;font-weight:600">${escapeHtml(link.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:560px;margin:0 auto;padding:24px">${body}${button}</body></html>`;
}

// Errors are logged, not thrown: the account change itself has already worked
async function send(to: string, subject: string, paragraphs: string[], link?: { href: string; label: string }) {
  try {
    await sendEmail({
      to,
      subject,
      text: [...paragraphs, ...(link ? [link.href] : [])].join("\n\n"),
      html: html(paragraphs, link),
    });
    return true;
  } catch (err) {
    console.error(`[auth-email] failed to email ${to}:`, err);
    return false;
  }
}

export function sendInvite(to: string, tenantName: string, link: string) {
  return send(
    to,
    `You're invited to ${tenantName} on Certiva`,
    [
      `You've been given an account for ${tenantName}.`,
      "Use the button below to choose your password. The link works once and expires in 72 hours.",
    ],
    { href: link, label: "Set your password" }
  );
}

export function sendPasswordReset(to: string, tenantName: string, link: string) {
  return send(
    to,
    `Reset your ${tenantName} password`,
    [
      "Someone asked to reset the password for this account.",
      "The link works once and expires in 30 minutes. If you didn't ask for it, ignore this email: your password stays the same.",
    ],
    { href: link, label: "Choose a new password" }
  );
}

export function sendPasswordChanged(to: string, tenantName: string, forgotLink: string) {
  return send(
    to,
    `Your ${tenantName} password was changed`,
    [
      "The password for this account was just changed, and every device was signed out.",
      "If this wasn't you, reset your password now and tell your administrator.",
    ],
    { href: forgotLink, label: "Reset password" }
  );
}

export function sendAccountLocked(to: string, tenantName: string, minutes: number, forgotLink: string) {
  return send(
    to,
    `Your ${tenantName} account is locked for ${minutes} minutes`,
    [
      `There were several failed sign-in attempts, so the account is locked for ${minutes} minutes.`,
      "If this wasn't you, reset your password once the lock ends.",
    ],
    { href: forgotLink, label: "Reset password" }
  );
}
