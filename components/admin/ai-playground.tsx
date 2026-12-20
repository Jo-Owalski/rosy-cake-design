"use client";

// Chat UI pattern from vercel/ai-chatbot (Apache-2.0): useChat + streamed UI message parts,
// tool calls shown inline. Simplified for an owner-only test console.
import { useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { AdminDictionary } from "@/lib/i18n/dictionaries/types";

export function AiPlayground({ t }: { t: AdminDictionary["playground"] }) {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error, setMessages, stop } = useChat({ transport: new DefaultChatTransport({ api: "/api/admin/ai/chat" }) });
  const busy = status === "submitted" || status === "streaming";
  return (
    <div className="grid gap-3">
      <div className="grid max-h-96 min-h-40 gap-2 overflow-y-auto border border-line bg-ivory p-3" aria-live="polite">
        {messages.length === 0 && <p className="text-sm text-muted-foreground">{t.examples}</p>}
        {messages.map((m) => (
          <div key={m.id} className={cn("max-w-[85%] px-3 py-2 text-sm", m.role === "user" ? "justify-self-end bg-shell" : "justify-self-start bg-card")}>
            {m.parts.map((p, i) => {
              if (p.type === "text") return <p key={i} className="whitespace-pre-line">{p.text}</p>;
              if (p.type.startsWith("tool-")) return <p key={i} className="text-[11px] uppercase tracking-wide text-muted-foreground">{t.tool.replace("{name}", p.type.slice(5))}</p>;
              return null;
            })}
          </div>
        ))}
        {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim() || busy) return;
          sendMessage({ text: input.trim().slice(0, 1000) });
          setInput("");
        }}
      >
        <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.placeholder} aria-label={t.label} />
        {busy ? <Button type="button" variant="outline" onClick={() => stop()}>{t.stop}</Button> : <Button type="submit">{t.send}</Button>}
        <Button type="button" variant="ghost" onClick={() => setMessages([])}>{t.clear}</Button>
      </form>
      <p className="text-xs text-muted-foreground">{t.sandbox}</p>
    </div>
  );
}
