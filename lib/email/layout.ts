import type { BusinessSettings } from "@/lib/db/types";
import type { Locale } from "@/lib/i18n/config";
import { absolute } from "@/lib/seo";

/**
 * One branded email layout in the image of the site (v4 "bonbon"): hand-written, table-based,
 * inline styles, 600px, works in Gmail / Outlook / Apple Mail, readable in dark mode, with a
 * plain-text version. Every value that comes from data is escaped. Footer facts come from
 * Settings only.
 */
export type EmailContent = {
  locale: Locale;
  /** Hidden preview line shown by inboxes next to the subject. */
  preheader?: string;
  title: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  /** Small summary box (order, amount, date…). */
  info?: { label: string; value: string }[];
  /** Marketing only: how to stop receiving offers. */
  unsubscribe?: string;
};

export type EmailFooter = Pick<BusinessSettings, "address" | "contactPhone" | "contactEmail"> & { brandName: string };

const C = { pink: "#BB2258", ink: "#2B1B3D", bg: "#FFF7FB", card: "#FFFFFF", shell: "#FFE3EF", footer: "#3B1F4A", lemon: "#FFD166", muted: "#6B5A78" };
const FONT_HEAD = "'Fredoka','Trebuchet MS',Arial,sans-serif";
const FONT_BODY = "'Nunito','Segoe UI',Arial,sans-serif";

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const safeUrl = (u: string) => (/^(https?:|mailto:|tel:)/i.test(u) ? escapeHtml(u) : "#");
/** Paragraph text keeps the author's line breaks. */
const para = (s: string) => escapeHtml(s).replace(/\r?\n/g, "<br>");

export function footerFrom(s: Pick<BusinessSettings, "address" | "contactPhone" | "contactEmail" | "brand">): EmailFooter {
  return { brandName: s.brand?.name || "Rosy Cake Design", address: s.address, contactPhone: s.contactPhone, contactEmail: s.contactEmail };
}

export function renderEmail(input: EmailContent, footer: EmailFooter): { html: string; text: string } {
  // A link that is not http(s) is dropped entirely (never rendered, not even as text).
  const c = input.button && safeUrl(input.button.url) === "#" ? { ...input, button: undefined } : input;
  const lang = c.locale === "fr" ? "fr-CA" : "en-CA";
  const site = absolute(`/${c.locale}`);
  const logo = absolute("/brand/logo-pdf.png");
  const footerLines = [footer.address, footer.contactPhone, footer.contactEmail].filter((x) => x && x.trim());
  const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${escapeHtml(c.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600&family=Nunito:wght@400;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${C.bg};color:${C.ink};">
${c.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(c.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td align="center" style="padding:8px 0 20px;">
<a href="${safeUrl(site)}" style="text-decoration:none;"><img src="${safeUrl(logo)}" width="120" height="120" alt="${escapeHtml(footer.brandName)}" style="display:block;border:0;width:120px;height:120px;border-radius:24px;background:${C.card};"></a>
</td></tr>
<tr><td style="background:${C.card};border-radius:24px;padding:0;border:1px solid ${C.shell};overflow:hidden;">
<div style="height:8px;background:${C.pink};border-radius:24px 24px 0 0;line-height:8px;font-size:0;">&nbsp;</div>
<div style="padding:28px 28px 32px;">
<h1 style="margin:0 0 16px;font-family:${FONT_HEAD};font-size:26px;line-height:1.25;color:${C.ink};font-weight:600;">${escapeHtml(c.title)}</h1>
${c.paragraphs.map((p) => `<p style="margin:0 0 14px;font-family:${FONT_BODY};font-size:16px;line-height:1.6;color:${C.ink};">${para(p)}</p>`).join("\n")}
${c.info?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px;background:${C.shell};border-radius:16px;">
${c.info.map((r) => `<tr><td style="padding:10px 16px;font-family:${FONT_BODY};font-size:14px;color:${C.muted};">${escapeHtml(r.label)}</td><td align="right" style="padding:10px 16px;font-family:${FONT_BODY};font-size:15px;font-weight:700;color:${C.ink};">${escapeHtml(r.value)}</td></tr>`).join("\n")}
</table>` : ""}
${c.button ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;"><tr><td style="border-radius:999px;background:${C.pink};">
<a href="${safeUrl(c.button.url)}" style="display:inline-block;padding:14px 28px;font-family:${FONT_BODY};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;">${escapeHtml(c.button.label)}</a>
</td></tr></table>
<p style="margin:8px 0 0;font-family:${FONT_BODY};font-size:12px;line-height:1.5;color:${C.muted};word-break:break-all;">${escapeHtml(c.button.url)}</p>` : ""}
</div>
</td></tr>
<tr><td style="padding:20px 24px;background:${C.footer};border-radius:24px;margin-top:16px;">
<p style="margin:0 0 6px;font-family:${FONT_HEAD};font-size:16px;color:${C.lemon};">${escapeHtml(footer.brandName)}</p>
${footerLines.map((l) => `<p style="margin:0;font-family:${FONT_BODY};font-size:13px;line-height:1.6;color:#F5E9F2;">${escapeHtml(l)}</p>`).join("\n")}
<p style="margin:8px 0 0;font-family:${FONT_BODY};font-size:13px;"><a href="${safeUrl(site)}" style="color:${C.lemon};">${escapeHtml(site.replace(/^https?:\/\//, "").replace(/\/(en|fr)$/, ""))}</a></p>
${c.unsubscribe ? `<p style="margin:12px 0 0;font-family:${FONT_BODY};font-size:12px;line-height:1.5;color:#E8D5E4;">${para(c.unsubscribe)}</p>` : ""}
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    c.title,
    "",
    ...c.paragraphs.flatMap((p) => [p, ""]),
    ...(c.info?.length ? [...c.info.map((r) => `${r.label}: ${r.value}`), ""] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.url}`, ""] : []),
    footer.brandName,
    ...footerLines,
    site.replace(/\/(en|fr)$/, ""),
    ...(c.unsubscribe ? ["", c.unsubscribe] : []),
  ].join("\n");
  return { html, text };
}
