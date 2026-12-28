import { Id } from "@/lib/contracts";

// A tab can lose a response after the server commits. Keep only opaque UUIDs
// and scoped fingerprints, never the form, image, description or signed URL.
const storageKey = "civicshield.pending";
const lifetime = 60 * 60 * 1000;
type RecordRef = { key: string; id: string; expires: number };

function pending(): RecordRef[] {
  try {
    const entries = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
    return entries.filter((v: RecordRef) =>
      typeof v.key === "string" && Id.safeParse(v.id).success && v.expires > Date.now()
    );
  } catch { return []; }
}

function save(entries: RecordRef[]) {
  try {
    if (entries.length) sessionStorage.setItem(storageKey, JSON.stringify(entries.slice(-32)));
    else sessionStorage.removeItem(storageKey);
  } catch { /* Unavailable storage still allows in-memory retries. */ }
}

export function forgetAttempts() { save([]); }

async function digest(input: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
  return Array.from(hash, b => b.toString(16).padStart(2,"0")).join("");
}

export async function attemptKey(actor: string, path: string, input: unknown, file?: Blob) {
  try {
    const bytes = file ? await digest(await file.arrayBuffer()) : null;
    return await digest(new TextEncoder().encode(JSON.stringify([actor,path,input,bytes])).buffer);
  } catch { return null; }
}

export function lookupAttempt(key: string | null) {
  return pending().find(v => v.key === key)?.id;
}

export function rememberAttempt(key: string | null, id: string) {
  if (key) save([...pending().filter(v => v.key !== key), {key,id,expires:Date.now()+lifetime}]);
}

export function finishAttempt(id: string, photo?: unknown) {
  save(pending().filter(v => v.id !== id && v.id !== photo));
}
