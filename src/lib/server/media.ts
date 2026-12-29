import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MAX_IMAGE_BYTES, Upload, type Identity } from "@/lib/contracts";
import { db, rpc } from "./db";
import { ApiError, bounded, diagnostic } from "./http";
import { sanitizeImage, derivative } from "./image";

const bucket = "civicshield-media";

// Link and retirement use the same database lock. Never remove metadata
// until Storage confirms deletion. Timed-out claims expire for safe replay.
export async function sweepMedia(subject: string | null, failed: string | null) {
  const rows = z.array(z.object({ id: z.uuid(), object_key: z.string() })).max(100).parse(
    await rpc("civic_retire", { subject_id: subject, failed_id: failed })
  );
  if (!rows.length) return 0;
  const { error } = await db().storage.from(bucket).remove(rows.map(row => row.object_key));
  if (error) throw error;
  const count = await rpc("civic_finish_retirement", { claims: rows.map(row => row.id) });
  if (count !== rows.length) throw new ApiError("UNAVAILABLE", "Cleanup incomplete");
  return count;
}

// An opportunistic sweep must never change the result of the primary request.
export async function cleanup(subject: string | null, failed: string | null) {
  try {
    await sweepMedia(subject, failed);
  } catch (error) {
    diagnostic("mediaCleanup",error);
  }
}

export async function upload(req: Request, user: Identity) {
  if (user.role !== "staff" && user.role !== "citizen") throw new ApiError("FORBIDDEN", "Role cannot upload");
  const type = req.headers.get("content-type") ?? "";
  const invalid = new ApiError("BAD_REQUEST", "Expected multipart purpose, ticket_id and one image");
  if (!/^multipart\/form-data\s*;/i.test(type)) throw invalid;
  const bytes = await bounded(req, MAX_IMAGE_BYTES + 65536);
  const form = await new Response(bytes, { headers: { "Content-Type": type } })
    .formData().catch(() => { throw invalid; });
  const target = form.get("ticket_id");
  const file = form.get("file");
  const parsed = Upload.safeParse({ purpose: form.get("purpose"), ticket_id: target === "" ? null : target });
  if ([...form].length !== 3 || !form.has("ticket_id") || !(file instanceof File) || !parsed.success) throw invalid;
  const { purpose, ticket_id } = parsed.data;
  if ((purpose === "report") !== (user.role === "citizen")) throw new ApiError("FORBIDDEN", "Wrong upload purpose");
  if (file.size > MAX_IMAGE_BYTES) throw new ApiError("TOO_LARGE", "Maximum photo size is 2 MiB");
  const data = await sanitizeImage(new Uint8Array(await file.arrayBuffer()),file.type);
  if (!data) throw new ApiError("UNSUPPORTED_MEDIA", "Expected one valid JPEG, PNG or WebP image up to 24 megapixels");

  if (data.length > MAX_IMAGE_BYTES) throw new ApiError("TOO_LARGE","Processed photo exceeds 2 MiB");
  await cleanup(user.id, null);
  const id = randomUUID();
  const path = z.string().parse(await rpc("civic_reserve", {
    subject_id: user.id, media_id: id, usage_type: purpose, target: ticket_id,
    mime: file.type, bytes_count: data.length,
  }));
  try {
    const result = await db().storage.from(bucket).upload(path, data, { upsert: false, contentType: file.type });
    if (result.error) throw result.error;
  } catch {
    await cleanup(user.id, id);
    throw new ApiError("UNAVAILABLE", "Photo upload failed");
  }
  return { id };
}

export async function signedLink(user: Identity, id: string) {
  const path = z.string().parse(await rpc("civic_media_key", { subject_id: user.id, media_id: id }));
  const expires_at = new Date(Date.now() + 60000).toISOString();
  const { data, error } = await db().storage.from(bucket).createSignedUrl(path, 60);
  if (error) throw new ApiError("UNAVAILABLE", "Cannot issue media link");
  return { url: data.signedUrl, expires_at };
}

export async function renderPhoto(path:string,masks:import("@/lib/contracts").Redactions,signal:AbortSignal) {
  signal.throwIfAborted();
  const result=await db(signal).storage.from(bucket).download(path);
  if (!result.data || result.data.size>3145728) throw new ApiError("UNAVAILABLE","Evidence unavailable");
  signal.throwIfAborted();
  const photo=await derivative(new Uint8Array(await result.data.arrayBuffer()),masks);
  signal.throwIfAborted();
  if(photo.length>MAX_IMAGE_BYTES) throw new ApiError("TOO_LARGE","Withhold this photograph");
  return new Response(new Uint8Array(photo),{headers:{"Content-Type":"image/webp",
    "Cache-Control":"private, no-store, max-age=0","Cross-Origin-Resource-Policy":"same-origin"}});
}
