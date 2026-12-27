// Each Pages demo owns a separate IndexedDB database. A read/write transaction
// serializes edits made in different tabs without sending content off device.
const key = "portfolio-vaultora-v1";
export const changes =
  typeof BroadcastChannel === "function" && import.meta.env.MODE === "pages"
    ? new BroadcastChannel(key)
    : null;
let connection: Promise<IDBDatabase> | undefined;
function connect() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(key, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("workspace");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  }));
}
export async function transaction<T>(
  seed: () => T,
  update: (state: T) => unknown,
  write: boolean,
) {
  const db = await connect();
  return new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction("workspace", write ? "readwrite" : "readonly"),
      bucket = tx.objectStore("workspace"),
      get = bucket.get("state");
    let result: unknown;
    get.onsuccess = () => {
      try {
        const state: T = get.result ?? seed();
        result = update(state);
        if (write) bucket.put(state, "state");
      } catch (e) {
        reject(e);
        tx.abort();
      }
    };
    tx.oncomplete = () => {
      if (write) changes?.postMessage("sync");
      resolve(result);
    };
    tx.onabort = () =>
      reject(
        tx.error ?? Error("Unable to save. Check available browser storage."),
      );
  });
}
export async function reset() {
  const db = await connect();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("workspace", "readwrite");
    tx.objectStore("workspace").clear();
    tx.oncomplete = () => {
      changes?.postMessage("reset");
      resolve();
    };
    tx.onabort = () => reject(tx.error);
  });
}
export const me = {
  id: 1,
  name: "Alex Morgan",
  email: "alex@example.test",
  role: "Owner",
};
export const now = () => new Date().toISOString();
export function checkFile(file: File) {
  if (
    !file.size ||
    file.size > 16 * 1024 * 1024 ||
    ![
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
      "text/plain",
      "audio/mpeg",
      "audio/wav",
      "video/mp4",
    ].includes(file.type)
  )
    throw Error(
      "Choose a nonempty JPG, PNG, WebP, PDF, TXT, MP3, WAV or MP4 up to 16 MiB.",
    );
}
const urls = new Map<number, string>();
export function fileUrl(id: number, file: Blob) {
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(file));
  return urls.get(id)!;
}
