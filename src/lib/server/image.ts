import sharp from "sharp";
import { MAX_IMAGE_BYTES } from "@/lib/contracts";

// Header, container and end markers. No client filename or extension is used.
export function imageType(data: Uint8Array) {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (!b.length || b.length > MAX_IMAGE_BYTES) return null;
  if (b.length >= 33 && b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
    && b.readUInt32BE(8) === 13 && b.toString("latin1", 12, 16) === "IHDR"
    && b.readUInt32BE(16) && b.readUInt32BE(20)
    && b.subarray(-12).equals(Buffer.from("0000000049454e44ae426082", "hex"))) return "image/png";
  // Some cameras append alignment padding. Do not permit arbitrary payloads.
  let end = b.length;
  while (end && b.length-end < 4096 && [0,9,10,13,32].includes(b[end-1])) end--;
  if (end >= 20 && b[0] === 255 && b[1] === 216 && b[2] === 255
    && b.includes(Buffer.from([255, 218])) && b.readUInt16BE(end - 2) === 0xffd9) return "image/jpeg";
  if (b.length >= 24 && b.toString("latin1", 0, 4) === "RIFF" && b.readUInt32LE(4) === b.length - 8
    && b.toString("latin1", 8, 12) === "WEBP" && ["VP8 ", "VP8L", "VP8X"].includes(b.toString("latin1", 12, 16))
    && b.readUInt32LE(16) <= b.length - 20) return "image/webp";
  return null;
}

// Re-encode a single bounded frame. Sharp drops EXIF (including GPS), XMP and other metadata.
export async function sanitizeImage(bytes: Uint8Array, mime: string) {
  if (imageType(bytes) !== mime) return null;
  try {
    const input = sharp(bytes, {limitInputPixels: 24000000, failOn:"warning"});
    const info = await input.metadata();
    if ("image/" + info.format !== mime || (info.pages ?? 1) > 1) return null;
    return await input.autoOrient().toBuffer();
  } catch { return null; }
}
