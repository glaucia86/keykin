// The usage repository is intentionally separate from the companion collection.
// A missing opt-in marker does not even open IndexedDB. No file handles or daily
// figures are placed in storage events, localStorage or sessionStorage.
namespace UsageStore {
  const key = 'keykin.usage.v1';
  const bucket = 'usage';
  const row = 'history';
  type History = { revision: string; years: UsageSummary[] };
  let revision: string | null = null;

  function check(years: UsageSummary[]) {
    if (!Usage.validHistory(years)) throw Error('Invalid saved usage');
  }

  // The revision comparison and the annual replacement happen in one serial
  // readwrite transaction. An older tab cannot restore an erased generation.
  function transact(mode: IDBTransactionMode, update: (saved?: History) => History | undefined) {
    return new Promise<UsageSummary[]>((resolve, reject) => {
      const request = indexedDB.open(key, 1);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore(bucket);
      request.onerror = request.onblocked = () => {
        blocked = true;
        reject(Error('Usage storage unavailable'));
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked || !db.objectStoreNames.contains(bucket)) {
          db.close();
          reject(Error('Unexpected usage database'));
          return;
        }
        const tx = db.transaction(bucket, mode);
        db.close();
        const store = tx.objectStore(bucket);
        let next: History | undefined;
        let oldMarker: string | null = null;
        let fault: unknown;
        const read = store.get(row);
        read.onsuccess = () => {
          try {
            next = update(read.result);
            if (mode === 'readonly') return;
            oldMarker = localStorage.getItem(key);
            if (next) {
              store.put(next, row);
              // Set the hint during the transaction: if browser storage is
              // blocked or full, refuse the write. Other tabs queue their reads
              // behind this transaction and only observe committed records.
              localStorage.setItem(key, next.revision);
            } else {
              store.clear();
            }
          } catch (error) {
            fault = error;
            tx.abort();
          }
        };
        tx.onabort = () => {
          // A disk error may arrive after the marker write. Do not revert a
          // newer tab's marker if it has already committed another revision.
          try {
            if (mode === 'readwrite' && next && localStorage.getItem(key) === next.revision) {
              if (oldMarker) localStorage.setItem(key, oldMarker);
              else localStorage.removeItem(key);
            }
          } catch (error) {
            fault ??= error;
          }
          reject(fault ?? tx.error ?? Error('Usage storage transaction failed'));
        };
        tx.oncomplete = () => {
          revision = next?.revision ?? null;
          try {
            // Remove the opt-in marker only after the deletion has committed.
            if (mode === 'readwrite' && !next && localStorage.getItem(key) === oldMarker)
              localStorage.removeItem(key);
            resolve(next?.years ?? []);
          } catch (error) {
            reject(error);
          }
        };
      };
    });
  }

  function validate(saved?: History) {
    if (saved === undefined) return;
    if (typeof saved?.revision !== 'string' || !saved.revision || Object.keys(saved).length !== 2)
      throw Error('Invalid usage revision');
    check(saved.years);
  }

  export async function load(): Promise<UsageSummary[]> {
    if (!localStorage.getItem(key)) {
      revision = null;
      return [];
    }
    return transact('readonly', (saved) => {
      validate(saved);
      return saved;
    });
  }

  export async function save(summaries: UsageSummary[], confirmed = false): Promise<void> {
    const updates = structuredClone(summaries);
    check(updates);
    if (!updates.length) throw Error('Nothing to save');
    const expected = revision;
    await transact('readwrite', (saved) => {
      validate(saved);
      if ((saved?.revision ?? null) !== expected) throw Error('Usage changed in another tab');
      const byYear = new Map((saved?.years ?? []).map((s) => [s.year, s]));
      for (const next of updates) {
        if (!confirmed && Usage.needsConfirmation(byYear.get(next.year), next))
          throw Error('Confirm usage replacement');
        byYear.set(next.year, next);
      }
      const years = [...byYear.values()].sort((a, b) => a.year - b.year);
      check(years);
      return { revision: crypto.randomUUID(), years };
    });
  }

  export async function erase(): Promise<void> {
    if (!localStorage.getItem(key) && !revision) return;
    // Also allow removing damaged records that cannot pass the read validator.
    await transact('readwrite', () => undefined);
  }

  export function watch(callback: () => void): () => void {
    const changed = (event: StorageEvent) => {
      if (event.key === key || event.key === null) callback();
    };
    const resumed = (event: PageTransitionEvent) => {
      if (event.persisted) callback();
    };
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', resumed);
    return () => {
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', resumed);
    };
  }
}
