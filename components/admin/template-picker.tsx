"use client";

import { useState } from "react";
import Link from "next/link";
import { Label } from "@/components/ui/label";
import { selectClass } from "./select-class";

export type TemplateOption = { name: string; approved: boolean; status: string; previews: { lang: string; label: string; text: string }[] };

/**
 * WhatsApp campaign template: a choice among stored MARKETING templates. Only templates approved
 * in both languages can be picked; the others are listed disabled with their status. The server
 * checks the same rule again (saveCampaign).
 */
export function TemplatePicker({ id, options, defaultValue, labels }: {
  id: string;
  options: TemplateOption[];
  defaultValue?: string | null;
  labels: { label: string; none: string; hint: string; manage: string; manageHref: string; mapping: string };
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const picked = options.find((o) => o.name === value);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{labels.label}</Label>
      <select id={id} name="templateName" value={value} onChange={(e) => setValue(e.target.value)} className={selectClass} aria-describedby={`${id}-hint`}>
        <option value="">{labels.none}</option>
        {options.map((o) => (
          <option key={o.name} value={o.name} disabled={!o.approved}>{o.approved ? o.name : `${o.name} (${o.status})`}</option>
        ))}
      </select>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {labels.hint} <Link href={labels.manageHref} className="font-medium text-rose underline">{labels.manage}</Link>
      </p>
      {picked && (
        <div className="grid gap-2 rounded-lg border border-line bg-card p-3">
          {picked.previews.map((p) => (
            <div key={p.lang} lang={p.lang} className="grid gap-1">
              <span className="text-xs font-semibold text-muted-foreground">{p.label}</span>
              <p className="text-sm leading-relaxed">{p.text}</p>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">{labels.mapping}</p>
        </div>
      )}
    </div>
  );
}
