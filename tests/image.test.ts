import { expect, it } from "vitest";
import { imageType } from "@/lib/server/image";
import { MAX_IMAGE_BYTES } from "@/lib/contracts";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
it("recognizes PNG content and rejects truncation, empty and oversize bytes", () => {
  expect(imageType(png)).toBe("image/png");
  expect(imageType(png.subarray(0, 40))).toBeNull();
  expect(imageType(Buffer.alloc(0))).toBeNull();
  expect(imageType(Buffer.concat([png, Buffer.alloc(MAX_IMAGE_BYTES)]))).toBeNull();
});
it("rejects non-images and incomplete JPEG and WebP headers", () => {
  for (const bytes of [Buffer.from("<svg/>"), Buffer.from([255,216,255]), Buffer.from("RIFF1234WEBP")]) {
    expect(imageType(bytes)).toBeNull();
  }
});

it("recognizes a synthetic jpeg and rejects its truncated body", () => {
  const photo = Buffer.from("/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAwX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCZwFoL/9k=", "base64");
  expect(imageType(photo)).toBe("image/jpeg");
  expect(imageType(photo.subarray(0, -1))).toBeNull();
});

it("recognizes a synthetic webp and rejects its truncated body", () => {
  const photo = Buffer.from("UklGRjAAAABXRUJQVlA4ICQAAABwAQCdASoCAAIAAUAmJYgCdAF1AAD+/I2H+rvzt+p7zlygAAA=", "base64");
  expect(imageType(photo)).toBe("image/webp");
  expect(imageType(photo.subarray(0, -1))).toBeNull();
});
