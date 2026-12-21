/**
 * Field-level errors and kept values for admin forms. After a server action fails, runAdmin
 * redirects with ?error=…&field=…; the form that was submitted is shown again with what the
 * owner typed, and the message appears under the field concerned (aria-invalid, focused).
 */
const VALUES = "rcd:form-values";

type Saved = Record<string, string | string[] | boolean>;

/** Remember what was typed (never files or passwords) just before a form is submitted. */
export function rememberValues(form: HTMLFormElement) {
  const saved: Saved = {};
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name || el.type === "file" || el.type === "password" || el.type === "hidden" || el.type === "submit") continue;
    if (el.type === "checkbox") {
      const all = form.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${CSS.escape(el.name)}"]`);
      saved[el.name] = all.length > 1 ? Array.from(all).filter((c) => c.checked).map((c) => c.value) : el.checked;
    } else if (el.type === "radio") {
      if (el.checked) saved[el.name] = el.value;
    } else if (!(el.name in saved)) saved[el.name] = el.value;
    else saved[el.name] = ([] as string[]).concat(saved[el.name] as string | string[], el.value);
  }
  sessionStorage.setItem(VALUES, JSON.stringify(saved));
}

export function forgetValues() {
  sessionStorage.removeItem(VALUES);
}

/** Set a value so React-controlled fields also notice it. */
function setNative(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

/** Put back what was typed into the form inside root (once). */
export function restoreValues(root: ParentNode) {
  const raw = sessionStorage.getItem(VALUES);
  sessionStorage.removeItem(VALUES);
  if (!raw) return;
  const saved = JSON.parse(raw) as Saved;
  for (const [name, value] of Object.entries(saved)) {
    const els = root.querySelectorAll<HTMLInputElement>(`[name="${CSS.escape(name)}"]`);
    els.forEach((el, i) => {
      if (el.type === "checkbox") el.checked = Array.isArray(value) ? value.includes(el.value) : Boolean(value);
      else if (el.type === "radio") el.checked = el.value === value;
      else if (typeof value === "string" || Array.isArray(value)) setNative(el, Array.isArray(value) ? (value[i] ?? "") : value);
    });
  }
}

/** Show the message under the field, mark it invalid and focus it. Cleared when the owner edits it. */
export function markField(root: ParentNode, field: string, message: string) {
  const el = root.querySelector<HTMLElement>(`[name="${CSS.escape(field)}"]`);
  if (!el) return false;
  root.querySelectorAll("[data-field-error]").forEach((n) => n.remove());
  const id = `err-${field}`;
  const note = document.createElement("p");
  note.id = id;
  note.dataset.fieldError = "";
  note.setAttribute("role", "alert");
  note.className = "mt-1 text-xs font-medium text-destructive";
  note.textContent = message;
  el.setAttribute("aria-invalid", "true");
  el.setAttribute("aria-describedby", [el.getAttribute("aria-describedby"), id].filter(Boolean).join(" "));
  // Under the whole field (label + input + prefix): the highest wrapper that holds only this field.
  const controls = (n: Element) => new Set(Array.from(n.querySelectorAll("[name]")).map((x) => x.getAttribute("name"))).size;
  let box: Element = el;
  while (box.parentElement && box.parentElement.tagName !== "FORM" && box.parentElement.tagName !== "FIELDSET" && controls(box.parentElement) <= 1) box = box.parentElement;
  if (box === el) el.insertAdjacentElement("afterend", note);
  else box.appendChild(note);
  el.focus({ preventScroll: false });
  const clear = () => {
    el.removeAttribute("aria-invalid");
    note.remove();
    el.removeEventListener("input", clear);
  };
  el.addEventListener("input", clear);
  return true;
}
