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
