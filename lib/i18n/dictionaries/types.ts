import type { DictionaryShape } from "./en";

/** Same keys as en.ts, any string values (arrays keep their element shape). */
type Widen<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? Widen<U>[]
    : T extends object
      ? { [K in keyof T]: Widen<T[K]> }
      : T;

export type Dictionary = Widen<DictionaryShape>;

import type { AdminDictionaryShape } from "./admin-en";
export type AdminDictionary = Widen<AdminDictionaryShape>;
