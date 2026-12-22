// Minimal types for web-push 4.0.0 (the package ships none); only what the app uses.
declare module "web-push" {
  export interface PushSubscriptionJSON { endpoint: string; keys: { p256dh: string; auth: string } }
  export interface SendResult { statusCode: number; body: string; headers: Record<string, string> }
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
  export function sendNotification(
    subscription: PushSubscriptionJSON,
    payload?: string | Buffer | null,
    options?: { vapidDetails?: { subject: string; publicKey: string; privateKey: string }; TTL?: number; urgency?: "very-low" | "low" | "normal" | "high"; timeout?: number },
  ): Promise<SendResult>;
  export class WebPushError extends Error { statusCode: number; body: string; endpoint: string }
}
