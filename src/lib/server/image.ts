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
    if (info.format==="png") {
      const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      for(let i=8;i+12<=bytes.length;i+=view.getUint32(i)+12)
        if(view.getUint32(i+4)===0x6163544c)return null;
    }
    if ("image/" + info.format !== mime || (info.pages ?? 1) > 1) return null;
    const result=await input.autoOrient().resize({width:2400,height:2400,fit:"inside",withoutEnlargement:true}).toBuffer();
    return result.length<=MAX_IMAGE_BYTES ? result : null;
  } catch { return null; }
}

// Paint opaque pixels before the final encode. Never send a source or overlay.
export async function derivative(bytes: Uint8Array, masks: import("@/lib/contracts").Redactions) {
  const {data,info:{width,height}}=await sharp(bytes,{limitInputPixels:24000000,failOn:"warning"})
    .autoOrient().flatten({background:"#fff"}).toColourspace("srgb")
    .resize({width:1440,height:1440,fit:"inside",withoutEnlargement:true})
    .raw().toBuffer({resolveWithObject:true});
  for(const m of masks){
    const left=Math.floor(width*m.x/1000), right=Math.ceil(width*(m.x+m.width)/1000);
    const bottom=Math.ceil(height*(m.y+m.height)/1000);
    for(let y=Math.floor(height*m.y/1000);y<bottom;y++)
      data.fill(0,(y*width+left)*3,(y*width+right)*3);
  }
  return sharp(data,{raw:{width,height,channels:3}}).webp({quality:80}).toBuffer();
}
