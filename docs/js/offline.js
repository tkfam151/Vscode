// Working without internet. School Wi-Fi drops: when it does, the workspace
// keeps going. Saves that can't reach the server wait in an "outbox" on this
// device and upload by themselves when the connection is back. The last copy
// of each workspace is also kept here, so it can open again while offline.
//
// Everything is in this browser's IndexedDB, for this workspace only.

const DB = 'classcode-offline';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('snapshots');
      req.result.createObjectStore('outbox');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => (db.close(), resolve(out instanceof IDBRequest ? out.result : out));
    t.onerror = () => (db.close(), reject(t.error));
  });
}

/** Did this fail because there's no connection (rather than a real error)? */
export const isNetworkError = (e) => !navigator.onLine || /can't reach the classcode server|failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(String(e?.message || e));

/** Keep the latest copy of a workspace: { user, info, files: [{ path, content }] }. */
export const saveSnapshot = (wsId, snap) => tx('snapshots', 'readwrite', (s) => s.put({ ...snap, at: Date.now() }, wsId)).catch(() => {});
export const loadSnapshot = (wsId) => tx('snapshots', 'readonly', (s) => s.get(wsId)).catch(() => null);
/** On sign-out: forget the saved copies (a shared computer). Changes still waiting to upload are kept. */
export const clearSnapshots = () => tx('snapshots', 'readwrite', (s) => s.clear()).catch(() => {});

/** The outbox for one workspace: { path: content | null (deleted) }. */
export const readOutbox = async (wsId) => (await tx('outbox', 'readonly', (s) => s.get(wsId)).catch(() => null)) || {};
async function writeOutbox(wsId, box) {
  await tx('outbox', 'readwrite', (s) => (Object.keys(box).length ? s.put(box, wsId) : s.delete(wsId)));
}

/**
 * Wraps a workspace's file store so saves that fail for lack of internet go
 * to the outbox instead. onState({ offline, waiting }) reports what's going on.
 */
export function offlineStore(wsId, store, onState, { before } = {}) {
  let box = null;
  let flushing = null;
  const load = async () => (box ||= await readOutbox(wsId));
  const report = (offline, error = null) => onState?.({ offline, waiting: Object.keys(box || {}).length, error });

  const queue = async (path, content) => {
    await load();
    box[path] = content;
    await writeOutbox(wsId, box);
    report(true);
  };

  const flush = () =>
    (flushing ||= (async () => {
      await load();
      if (!Object.keys(box).length) return;
      try {
        await before?.();
      } catch (e) {
        return report(isNetworkError(e), isNetworkError(e) ? null : e.message);
      }
      for (const [path, content] of Object.entries(box)) {
        try {
          if (content === null) await store.remove(path);
          else await store.save(path, content);
        } catch (e) {
          // nothing is ever thrown away: it stays here until it uploads
          return report(isNetworkError(e), isNetworkError(e) ? null : `${path}: ${e.message}`);
        }
        delete box[path];
        await writeOutbox(wsId, box);
      }
      report(false);
    })().finally(() => (flushing = null)));

  const wrap = (fn) => async (path, content) => {
    await load();
    // keep the order: while older changes wait, newer ones wait behind them
    if (path in box || (Object.keys(box).length && !navigator.onLine)) return queue(path, content);
    try {
      await fn(path, content);
      if (Object.keys(box).length) flush();
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      await queue(path, content);
    }
  };

  const removeWrapped = wrap((path) => store.remove(path));

  addEventListener('online', () => flush());
  setInterval(() => Object.keys(box || {}).length && navigator.onLine && flush(), 20_000);

  return {
    list: store.list,
    save: wrap((path, content) => store.save(path, content)),
    remove: (path) => removeWrapped(path, null),
    flush,
    /** Changes still waiting, to lay over files loaded from the server. */
    pending: async () => ({ ...(await load()) }),
  };
}
