import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { storeFor } from "@/lib/db/repos";
import type { DbState } from "@/lib/db/types";

/**
 * Per-request read of the business settings (opts the route into dynamic rendering). Only
 * settings and counters are loaded: other data comes from the repositories or storeFor().
 */
export async function readState<T>(fn: (s: Readonly<Pick<DbState, "settings">>) => T): Promise<T> {
  await connection();
  return (await settingsForRequest()).read(fn);
}

/** Layout, header and page all read the settings: one database read per request (React cache). */
const settingsForRequest = cache(() => storeFor({}));

const HEX = /^#[0-9a-fA-F]{6}$/;
export function brandCss(colors: DbState["settings"]["brand"]["colors"]): string {
  const map: Record<string, string> = { rose: "--rose", roseDeep: "--rose-deep", shell: "--shell", ink: "--ink", bone: "--bone", sage: "--sage", chocolate: "--chocolate", brass: "--brass" };
  const decls = Object.entries(colors)
    .filter(([k, v]) => map[k] && HEX.test(v))
    .map(([k, v]) => `${map[k]}:${v}`)
    .join(";");
  return `:root{${decls}}`;
}
