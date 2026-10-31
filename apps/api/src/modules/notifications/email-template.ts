import type { NotificationTier } from "./notification.service";

const COMPANY_NAME = "Ong Teng Chong Building Contractor PTE LTD";

const INK = "#2B2420";
const STEEL = "#4A5A63";
const MUTED = "#7C7267";
const LINE = "#E8DFD5";
const PAPER = "#FBF7F2";
const BRAND = "#F57E2A";
const CAUTION = "#FFAD0B";
const ALERT = "#B81E1E";

const FONT = "Barlow,'Helvetica Neue',Helvetica,Arial,sans-serif";

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// What the reminder is about
export interface ReminderItem {
  kind: "certification" | "inspection" | "work_pass" | "passport";
  // Certificate type, equipment name or pass type
  name: string;
  // Employee name, or null for company items
  holderName: string | null;
  expiryDate: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

interface TierPresentation {
  accent: string;
  bigLabel: string;
  bigSize: number;
  smallLabel: string;
  urgencyNote: string;
}

function presentationFor(tier: NotificationTier): TierPresentation {
  switch (tier) {
    case "30_day":
      return {
        accent: BRAND,
        bigLabel: "30",
        bigSize: 48,
        smallLabel: "DAYS UNTIL EXPIRY",
        urgencyNote: "before then",
      };
    case "14_day":
      return {
        accent: BRAND,
        bigLabel: "14",
        bigSize: 48,
        smallLabel: "DAYS UNTIL EXPIRY",
        urgencyNote: "before then",
      };
    case "7_day":
      return {
        accent: CAUTION,
        bigLabel: "7",
        bigSize: 48,
        smallLabel: "DAYS UNTIL EXPIRY — URGENT",
        urgencyNote: "before then",
      };
    case "expired":
      return {
        accent: ALERT,
        bigLabel: "EXPIRED",
        bigSize: 32,
        smallLabel: "IMMEDIATE ACTION REQUIRED",
        urgencyNote: "as soon as possible",
      };
  }
}

// e.g. "Alice Tan's OSHA 30 certification"
function phrase(item: ReminderItem): string {
  switch (item.kind) {
    case "certification":
      return `${item.holderName ? `${item.holderName}'s` : "The company's"} ${item.name} certification`;
    case "inspection":
      return `The ${item.name} inspection`;
    case "work_pass":
      return `${item.holderName}'s ${item.name}`;
    case "passport":
      return `${item.holderName}'s passport`;
  }
}

// Inspections are "due", everything else "expires"
function verbs(item: ReminderItem, tier: NotificationTier) {
  const isInspection = item.kind === "inspection";
  if (tier === "expired") {
    return isInspection
      ? { status: "is overdue", body: "was due on", rowLabel: "WAS DUE ON", bigLabel: "OVERDUE" }
      : { status: "has expired", body: "expired on", rowLabel: "EXPIRED ON", bigLabel: "EXPIRED" };
  }
  return isInspection
    ? { status: "is due", body: "is due on", rowLabel: "DUE ON", bigLabel: null }
    : { status: "expires", body: "expires on", rowLabel: "EXPIRES ON", bigLabel: null };
}

const ITEM_ROW_LABEL: Record<ReminderItem["kind"], string> = {
  certification: "CERTIFICATION",
  inspection: "EQUIPMENT / MACHINE",
  work_pass: "WORK PASS",
  passport: "PASSPORT",
};

export function subjectFor(tier: NotificationTier, item: ReminderItem): string {
  const what = phrase(item);
  const v = verbs(item, tier);
  switch (tier) {
    case "expired":
      return `Action required: ${what} ${v.status}`;
    case "7_day":
      return `Urgent: ${what} ${v.status} in 7 days`;
    default:
      return `${what} ${v.status} in ${tier.replace("_day", "")} days`;
  }
}

// appUrl: the tenant's own link (tenantUrl), never the request Host
export function textFor(tier: NotificationTier, item: ReminderItem, appUrl: string): string {
  const p = presentationFor(tier);
  const v = verbs(item, tier);
  return `${phrase(item)} ${v.body} ${formatDate(
    item.expiryDate
  )}. Please follow up on renewal ${p.urgencyNote}.\n\nView in OTCBC Certification Tracker: ${appUrl}`;
}

export function htmlFor(tier: NotificationTier, item: ReminderItem, appUrl: string): string {
  const p = presentationFor(tier);
  const v = verbs(item, tier);
  const bigLabel = v.bigLabel ?? p.bigLabel;
  const dateFormatted = formatDate(item.expiryDate);
  const what = escapeHtml(phrase(item));
  const name = escapeHtml(item.name);
  const holderRow = item.holderName
    ? `<tr>
         <td style="padding:14px 16px; border-bottom:1px solid ${LINE}; width:38%; font-family:${FONT}; font-size:11px; font-weight:700; letter-spacing:0.08em; color:${STEEL};">EMPLOYEE</td>
         <td style="padding:14px 16px; border-bottom:1px solid ${LINE}; font-family:${FONT}; font-size:14px; font-weight:600; color:${INK};">${escapeHtml(item.holderName)}</td>
       </tr>`
    : "";

  return `<!doctype html>
<html>
<body style="margin:0; padding:0; background:${PAPER};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px; width:100%; background:#FFFFFF; border:1px solid ${LINE}; border-radius:4px; overflow:hidden;">

          <tr>
            <td style="background:${p.accent}; padding:28px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-family:${FONT}; font-size:15px; font-weight:700; color:#FFFFFF; letter-spacing:0.02em;">
                    OTCBC Tracking System
                  </td>
                  <td align="right" style="font-family:${FONT}; font-size:10px; font-weight:600; color:rgba(255,255,255,0.85); letter-spacing:0.06em;">
                    ${COMPANY_NAME.toUpperCase()}
                  </td>
                </tr>
              </table>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px;">
                <tr>
                  <td style="font-family:${FONT}; font-size:${p.bigSize}px; font-weight:800; line-height:1; color:#FFFFFF;">
                    ${bigLabel}
                  </td>
                </tr>
                <tr>
                  <td style="font-family:${FONT}; font-size:12px; font-weight:700; letter-spacing:0.1em; color:rgba(255,255,255,0.9); padding-top:8px;">
                    ${p.smallLabel}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:32px;">
              <p style="font-family:${FONT}; font-size:16px; line-height:1.6; color:${INK}; margin:0 0 24px;">
                <strong>${what}</strong> ${v.body} <strong>${dateFormatted}</strong>. Please follow up on renewal ${p.urgencyNote}.
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE}; border-radius:4px;">
                ${holderRow}
                <tr>
                  <td style="padding:14px 16px; border-bottom:1px solid ${LINE}; font-family:${FONT}; font-size:11px; font-weight:700; letter-spacing:0.08em; color:${STEEL};">${ITEM_ROW_LABEL[item.kind]}</td>
                  <td style="padding:14px 16px; border-bottom:1px solid ${LINE}; font-family:${FONT}; font-size:14px; font-weight:600; color:${INK};">${name}</td>
                </tr>
                <tr>
                  <td style="padding:14px 16px; font-family:${FONT}; font-size:11px; font-weight:700; letter-spacing:0.08em; color:${STEEL};">${v.rowLabel}</td>
                  <td style="padding:14px 16px; font-family:${FONT}; font-size:14px; font-weight:700; color:${p.accent};">${dateFormatted}</td>
                </tr>
              </table>

              <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;">
                <tr>
                  <td style="border-radius:3px; background:${p.accent};">
                    <a href="${escapeHtml(appUrl)}" style="display:inline-block; padding:13px 28px; font-family:${FONT}; font-size:14px; font-weight:700; color:#FFFFFF; text-decoration:none; letter-spacing:0.02em;">
                      View in OTCBC Certification Tracker →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px; border-top:1px solid ${LINE}; background:${PAPER};">
              <p style="font-family:${FONT}; font-size:12px; line-height:1.6; color:${MUTED}; margin:0;">
                Automated reminder from OTCBC Tracking System on behalf of ${COMPANY_NAME}. Sign in to review or renew this record.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
