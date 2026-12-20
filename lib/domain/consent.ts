export type Channel = "email" | "whatsapp";
export type Purpose = "transactional" | "marketing";

export interface ConsentEvent {
  contactId: string;
  channel: Channel;
  status: "granted" | "revoked";
  source: string;
  evidence: string;
  at: string;
}

/** Latest event per channel wins. Marketing requires explicit grant; suppression always blocks. */
export function canSend(
  events: ConsentEvent[],
  suppressed: Channel[],
  channel: Channel,
  purpose: Purpose,
): boolean {
  if (suppressed.includes(channel)) return false;
  if (purpose === "transactional") return true;
  const latest = events
    .filter((e) => e.channel === channel)
    .sort((a, b) => a.at.localeCompare(b.at))
    .at(-1);
  return latest?.status === "granted";
}

const STOP_WORDS = ["stop", "unsubscribe", "arret", "arrêt", "stopall", "cancel"];
export function isStopMessage(text: string): boolean {
  return STOP_WORDS.includes(text.trim().toLowerCase());
}
