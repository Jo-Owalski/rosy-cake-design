import { Resend } from "resend";

export interface EmailMessage {
  to: string;
  subject: string;
  body: string;
}
export interface EmailProvider {
  readonly name: "mock" | "resend";
  send(msg: EmailMessage): Promise<{ id: string }>;
}

/** Records to the outbox only; never sends. */
export function mockEmailProvider(record: (msg: EmailMessage) => Promise<string>): EmailProvider {
  return { name: "mock", send: async (msg) => ({ id: await record(msg) }) };
}

export function resendEmailProvider(apiKey: string, from: string): EmailProvider {
  const client = new Resend(apiKey);
  return {
    name: "resend",
    async send(msg) {
      const { data, error } = await client.emails.send({ from, to: msg.to, subject: msg.subject, text: msg.body });
      if (error || !data) throw new Error(error?.message ?? "Resend send failed");
      return { id: data.id };
    },
  };
}
