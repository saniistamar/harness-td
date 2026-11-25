// The program library: localStorage persistence, keyed by the program's
// `version` field. Programs whose version is stale (≠ PROGRAM_VERSION) are
// refused on load — the schema moved under them; silently loading one would
// push a refusal the user cannot read.

import { PROGRAM_VERSION } from '../editor/types';
import type { ProgramJson } from '../editor/types';

const LIB_KEY = 'htd-web.library.v1';

export interface Entry {
  name: string;
  savedAt: number;
  program: ProgramJson;
}

export interface LoadResult {
  entry?: Entry;
  /** True when the stored program's version no longer matches. */
  stale?: boolean;
}

/** The slice of Storage the library needs — injectable for tests. */
export interface KVStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class Library {
  private store: KVStore;

  constructor(store: KVStore = globalThis.localStorage) {
    this.store = store;
  }

  list(): Entry[] {
    const raw = this.store.getItem(LIB_KEY);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (e): e is Entry =>
          !!e &&
          typeof (e as Entry).name === 'string' &&
          !!(e as Entry).program &&
          typeof (e as Entry).program === 'object',
      );
    } catch {
      return [];
    }
  }

  save(name: string, program: ProgramJson): Entry {
    const entries = this.list().filter((e) => e.name !== name);
    const entry: Entry = { name, savedAt: Date.now(), program };
    entries.push(entry);
    this.store.setItem(LIB_KEY, JSON.stringify(entries));
    return entry;
  }

  remove(name: string): void {
    const entries = this.list().filter((e) => e.name !== name);
    this.store.setItem(LIB_KEY, JSON.stringify(entries));
  }

  /** Load by name; refuses stale versions instead of returning them. */
  load(name: string): LoadResult {
    const entry = this.list().find((e) => e.name === name);
    if (!entry) return {};
    if (entry.program.version !== PROGRAM_VERSION) return { stale: true };
    return { entry };
  }
}
