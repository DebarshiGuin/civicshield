import { MAX_IMAGE_BYTES, imageMimeTypes } from "@/lib/contracts";

// Do not turn animated evidence into an apparently valid still during resizing.
function still(bytes: Uint8Array, type: string) {
  const view = new DataView(bytes.buffer);
  if (type === "image/webp") {
    return view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250 &&
      view.getUint32(4,true) === bytes.length-8 &&
      !(view.getUint32(12) === 0x56503858 && (bytes[20] & 2));
  }
  if (type === "image/png") {
    for (let i=8; i+12<=bytes.length; i+=view.getUint32(i)+12) {
      const chunk = view.getUint32(i+4);
      if (chunk === 0x6163544c) return false; // acTL
      if (chunk === 0x49454e44) return i+12 === bytes.length;
    }
    return false;
  }
  let end = bytes.length;
  while (end && bytes.length-end < 4096 && [0,9,10,13,32].includes(bytes[end-1])) end--;
  return view.getUint16(0) === 0xffd8 && view.getUint16(end-2) === 0xffd9;
}

export async function prepareImage(file: File): Promise<File> {
  if (!imageMimeTypes.some(type => type === file.type))
    throw new Error("Only JPEG, PNG, or WebP images are supported.");
  if (file.size > 25*1024*1024) throw new Error("Choose a photo up to 25 MiB for processing.");
  let bitmap: ImageBitmap | undefined;
  try {
    if (!still(new Uint8Array(await file.arrayBuffer()), file.type)) throw new Error();
    bitmap = await createImageBitmap(file, {imageOrientation:"from-image"});
    const {width,height} = bitmap;
    if (file.size <= MAX_IMAGE_BYTES && width*height <= 24000000) return file;
    const canvas = document.createElement("canvas");
    for (const edge of [2400,1920,1440,1080]) {
      const scale = Math.min(1,edge/Math.max(width,height));
      canvas.width = Math.max(1,Math.round(width*scale));
      canvas.height = Math.max(1,Math.round(height*scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "white";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve,"image/jpeg",0.86));
      if (blob && blob.size && blob.size < MAX_IMAGE_BYTES && blob.type === "image/jpeg")
        return new File([blob],"evidence.jpg",{type:blob.type});
    }
  } catch {
    throw new Error("Cannot read this photo. Choose a complete, single-frame JPEG, PNG or WebP.");
  } finally {
    bitmap?.close();
  }
  throw new Error("Cannot reduce this image to 3 MiB. Choose a smaller photo.");
}
