import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { loginDestination } from "@/lib/contracts/destination";
import { Category, ProfileInput, Redactions, Review, SubmissionCategory, MAX_IMAGE_BYTES } from "@/lib/contracts";
import { categoryGroups } from "@/lib/categories";
import { derivative } from "@/lib/server/image";
import { prepareImage } from "@/lib/ui/prepare-image";

it("preserves only destinations authorised for this role",()=>{
  expect(loginDestination("citizen","/")).toBe("/");
  expect(loginDestination("verifier","/")).toBe("/authority/verifier");
  expect(loginDestination("staff","/authority/admin")).toBe("/authority/staff");
  expect(loginDestination("citizen","/citizen/report")).toBe("/citizen/report");
  for(const path of ["/citizen/../admin","//example.org","/authority","/citizen/%2e%2e/admin"])
    expect(loginDestination("citizen",path)).toBe("/");
});
it("has one grouped entry per current category and reads legacy records",()=>{
  const keys=Object.values(categoryGroups).flat();
  expect(new Set(keys).size).toBe(18);
  expect(keys).toHaveLength(18);
  expect(keys).toEqual(SubmissionCategory.options);
  expect(SubmissionCategory.safeParse("other").success).toBe(false);
  expect(Category.parse("other")).toBe("other");
});
it("rejects identity, membership and role edits",()=>{
  const input={name:"Citizen",city:"bardhaman",appearance:"system"};
  expect(ProfileInput.parse(input)).toEqual(input);
  for(const field of ["role","id","email","department_id","auth_user_id","active"])
    expect(ProfileInput.safeParse({...input,[field]:"admin"}).success).toBe(false);
});
it("limits masks, requires reasons and forbids implicit publication",()=>{
  const body={request_id:randomUUID(),reason:"Verified",decision:"approve",publish_public:false};
  const publication={precision:"exact",summary:"Approved text",photo:null};
  expect(Review.safeParse({...body,publication}).success).toBe(false);
  expect(Review.safeParse({...body,correction:{category:"pole",reason:" "}}).success).toBe(false);
  expect(Redactions.safeParse([{x:999,y:0,width:2,height:100}]).success).toBe(false);
});
it("flattens masks into a fresh image and strips metadata",async()=>{
  const source=await sharp({create:{width:300,height:150,channels:3,background:"white"}})
    .withMetadata({orientation:6}).jpeg().toBuffer();
  const image=sharp(await derivative(source,[{x:0,y:0,width:500,height:1000}]));
  const info=await image.metadata();
  expect(info).toMatchObject({width:150,height:300,format:"webp"});
  for(const k of ["exif","xmp","iptc","icc","orientation"])expect(info).not.toHaveProperty(k);
  const raw=await image.raw().toBuffer();
  expect(raw[0]).toBeLessThan(5);
  expect(raw[140*3]).toBeGreaterThan(250);
});
it("rejects oversized originals and unsupported HEIC locally",async()=>{
  expect(MAX_IMAGE_BYTES).toBe(2097152);
  await expect(prepareImage(new File([new Uint8Array(25*1024*1024+1)],"photo.jpg",{type:"image/jpeg"}))).rejects.toThrow(/25 MiB/);
  await expect(prepareImage(new File([],"photo.heic",{type:"image/heic"}))).rejects.toThrow(/JPEG/);
});

it("refuses extreme claimed phone dimensions before allocating a browser bitmap", async()=>{
  const png=await sharp({create:{width:2,height:2,channels:3,background:"white"}}).png().toBuffer();
  png.writeUInt32BE(10000,16);
  png.writeUInt32BE(10000,20);
  await expect(prepareImage(new File([new Uint8Array(png)],"huge.png",{type:"image/png"}))).rejects.toThrow(/Crop/);
});

it("rejects animated input and removes uploaded location metadata before private storage",async()=>{
  const {sanitizeImage}=await import("@/lib/server/image");
  const photo=sharp({create:{width:80,height:40,channels:3,background:"white"}});
  const bytes=await photo.withMetadata({orientation:6})
    .withExifMerge({IFD0:{Make:"Test camera"},IFD3:{GPSLatitudeRef:"N"}}).jpeg().toBuffer();
  const source=await sharp(bytes).metadata();
  expect(source.exif).toBeDefined();
  const sanitized=await sanitizeImage(bytes,"image/jpeg");
  expect(sanitized).not.toBeNull();
  const info=await sharp(sanitized!).metadata();
  expect(info).toMatchObject({width:40,height:80});
  for(const field of ["exif","iptc","xmp","icc","orientation"])expect(info).not.toHaveProperty(field);
  const animation=await sharp(Buffer.concat([Buffer.alloc(16*8*3),Buffer.alloc(16*8*3,255)]),{raw:{width:16,height:16,channels:3,pageHeight:8}})
    .webp({delay:[100,100]}).toBuffer();
  expect((await sharp(animation).metadata()).pages).toBe(2);
  expect(await sanitizeImage(animation,"image/webp")).toBeNull();
});

it("restricts account destinations to their role and rejects path suffixes",()=>{
  expect(loginDestination("citizen","/citizen/preferences")).toBe("/citizen/preferences");
  expect(loginDestination("citizen","/authority/preferences")).toBe("/");
  expect(loginDestination("staff","/authority/preferences")).toBe("/authority/preferences");
  expect(loginDestination("staff","/citizen/preferences")).toBe("/authority/staff");
  expect(loginDestination("citizen","/citizen/preferences//example.org")).toBe("/");
});
