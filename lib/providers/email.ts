import { Resend } from "resend";

export interface EmailMessage {
  to: string;
  subject: string;
  /** Plain text (always sent). */
  body: string;
  /** Branded HTML version (lib/email/layout.ts), when available. */
  html?: string;
}
export interface EmailProvider {
  readonly name: "mock" | "resend";
  send(msg: EmailMessage): Promise<{ id: string }>;
}

/** Records to the outbox only; never sends. */
export function mockEmailProvider(record: (msg: EmailMessage) => Promise<string>): EmailProvider {
  return { name: "mock", send: async (msg) => ({ id: await record(msg) }) };
}

/**
 * Sender as shown in the inbox. A bare address ("hello@rosycake.com") would display as "hello":
 * it gets the business name in front ("Rosy Cake Design <hello@rosycake.com>").
 */
export function formatSender(from: string, name = "Rosy Cake Design"): string {
  const f = from.trim();
  if (/<[^>]+>/.test(f)) return f;
  const safeName = name.replace(/["<>\r\n]/g, "").trim() || "Rosy Cake Design";
  return `${/[,.;:()]/.test(safeName) ? `"${safeName}"` : safeName} <${f}>`;
}

export function resendEmailProvider(apiKey: string, from: string): EmailProvider {
  const client = new Resend(apiKey);
  return {
    name: "resend",
    async send(msg) {
      const { data, error } = await client.emails.send({ from, to: msg.to, subject: msg.subject, text: msg.body, ...(msg.html ? { html: msg.html } : {}) });
      if (error || !data) throw new Error(error?.message ?? "Resend send failed");
      return { id: data.id };
    },
  };
}
