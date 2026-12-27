import { MAX_IMAGE_BYTES, imageMimeTypes } from "@/lib/contracts";

// Bound the decoded allocation before asking the browser to create a bitmap.
const pixelBudget=50_000_000;
function fits(width:number,height:number) {
  if(width*height>pixelBudget)
    throw new RangeError("Crop this high-resolution photo before selecting it again.");
  return width>0 && height>0;
}

// Do not turn animated evidence into an apparently valid still during resizing.
function still(bytes: Uint8Array, type: string) {
  const view = new DataView(bytes.buffer);
  if (type === "image/webp") {
    if (view.getUint32(0)!==0x52494646 || view.getUint32(8)!==0x57454250 ||
        view.getUint32(4,true)!==bytes.length-8) return false;
    const chunk=view.getUint32(12);
    if (chunk===0x56503858) { // VP8X
      const edge=(i:number)=>1+bytes[i]+256*bytes[i+1]+65536*bytes[i+2];
      return !(bytes[20]&2) && fits(edge(24),edge(27));
    }
    if (chunk===0x5650384c) { // VP8L
      const packed=view.getUint32(21,true);
      return fits(1+(packed&16383),1+((packed>>>14)&16383));
    }
    return chunk===0x56503820 && fits(view.getUint16(26,true)&16383,view.getUint16(28,true)&16383);
  }
  if (type === "image/png") {
    if(view.getUint32(0)!==0x89504e47 || view.getUint32(12)!==0x49484452 ||
       !fits(view.getUint32(16),view.getUint32(20))) return false;
    for (let i=8; i+12<=bytes.length; i+=view.getUint32(i)+12) {
      const chunk = view.getUint32(i+4);
      if (chunk === 0x6163544c) return false; // acTL
      if (chunk === 0x49454e44) return i+12 === bytes.length;
    }
    return false;
  }
  let end = bytes.length;
  while (end && bytes.length-end < 4096 && [0,9,10,13,32].includes(bytes[end-1])) end--;
  if(bytes.length<12 || view.getUint16(0)!==0xffd8 || end<4 || view.getUint16(end-2)!==0xffd9) return false;
  for(let i=2;i+8<end;) {
    if(bytes[i++]!==255) return false;
    while(bytes[i]===255) i++;
    const marker=bytes[i++];
    const size=view.getUint16(i);
    if(size<2 || i+size>end || marker===0xda) return false;
    if(marker>=0xc0 && marker<=0xcf && ![0xc4,0xc8,0xcc].includes(marker))
      return size>=8 && fits(view.getUint16(i+5),view.getUint16(i+3));
    i+=size;
  }
  return false;
}

export async function prepareImage(file: File): Promise<File> {
  if (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) throw new Error("Export this HEIC photo as JPEG or choose Most Compatible in camera settings.");
  if (!imageMimeTypes.some(type => type === file.type))
    throw new Error("Only JPEG, PNG, or WebP images are supported.");
  if (file.size > 25*1024*1024) throw new Error("Choose a photo up to 25 MiB for processing.");
  let bitmap: ImageBitmap | undefined;
  try {
    if (file.size<12 || !still(new Uint8Array(await file.arrayBuffer()), file.type)) throw new Error();
    bitmap = await createImageBitmap(file, {imageOrientation:"from-image"});
    const {width,height} = bitmap;
    if(!fits(width,height)) throw new Error();
    if (file.size <= 800*1024 && Math.max(width,height)<=2400) return file;
    const canvas = document.createElement("canvas");
    let best:Blob|null=null;
    for (const edge of new Set([2400,1920,1600].map(n=>Math.min(n,Math.max(width,height))))) {
      const scale = Math.min(1,edge/Math.max(width,height));
      canvas.width = Math.max(1,Math.round(width*scale));
      canvas.height = Math.max(1,Math.round(height*scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "white";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for (const quality of [0.88,0.79,0.72]) {
        const encode = (type:string)=>new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,type,quality));
        let blob = await encode("image/webp");
        if(blob?.type!=="image/webp") blob = await encode("image/jpeg");
        if(!blob?.size || blob.size>MAX_IMAGE_BYTES || !["image/jpeg","image/webp"].includes(blob.type)) continue;
        if(!best) best=blob;
        if(blob.size<=800*1024) return new File([blob],"evidence",{type:blob.type});
      }
    }
    if(best) return new File([best],"evidence",{type:best.type});
  } catch (error) {
    if(error instanceof RangeError && error.message.startsWith("Crop this"))throw error;
    throw new Error("Cannot read this photo. Choose a complete, single-frame JPEG, PNG or WebP.");
  } finally {
    bitmap?.close();
  }
  throw new Error("Cannot preserve enough detail. Crop to the hazard or choose a smaller photo.");
}
