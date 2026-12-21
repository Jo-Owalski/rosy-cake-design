import { randomUUID } from "node:crypto";
import type { DbState, AuditEvent } from "@/lib/db/types";

export class DomainError extends Error {
  /** field: the form field the message is about (shown under that field in the dashboard). */
  constructor(message: string, public readonly code = "invalid", public readonly field?: string) {
    super(message);
  }
}

export const newId = (prefix: string) => `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;

export function audit(s: DbState, actor: string, action: string, target: string, meta: AuditEvent["meta"] = {}) {
  s.audit.push({ id: newId("aud"), at: new Date().toISOString(), actor, action, target, meta });
}
