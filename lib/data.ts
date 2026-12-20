import "server-only";
import { connection } from "next/server";
import { getStore } from "@/lib/db";
import type { DbState } from "@/lib/db/types";

/** Per-request read of the store (opts the route into dynamic rendering). */
export async function readState<T>(fn: (s: Readonly<DbState>) => T): Promise<T> {
  await connection();
  return getStore().read(fn);
}

const HEX = /^#[0-9a-fA-F]{6}$/;
export function brandCss(colors: DbState["settings"]["brand"]["colors"]): string {
  const map: Record<string, string> = { rose: "--rose", roseDeep: "--rose-deep", shell: "--shell", ink: "--ink", bone: "--bone", sage: "--sage", chocolate: "--chocolate", brass: "--brass" };
  const decls = Object.entries(colors)
    .filter(([k, v]) => map[k] && HEX.test(v))
    .map(([k, v]) => `${map[k]}:${v}`)
    .join(";");
  return `:root{${decls}}`;
}
