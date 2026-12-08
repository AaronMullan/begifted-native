import { parseStoredPhoto } from "../storage-photo";

const PUBLIC =
  "https://abc.supabase.co/storage/v1/object/public/recipient-photos/u1/123.jpg";

describe("parseStoredPhoto", () => {
  it("returns null for empty values", () => {
    expect(parseStoredPhoto(null, "recipient-photos")).toBeNull();
    expect(parseStoredPhoto("", "avatars")).toBeNull();
  });

  it("treats a bare value as an object path", () => {
    expect(parseStoredPhoto("u1/123.jpg", "avatars")).toEqual({
      kind: "storage",
      path: "u1/123.jpg",
    });
  });

  it("reduces this bucket's public URL to its path", () => {
    expect(parseStoredPhoto(PUBLIC, "recipient-photos")).toEqual({
      kind: "storage",
      path: "u1/123.jpg",
    });
    expect(parseStoredPhoto(`${PUBLIC}?t=1`, "recipient-photos")).toEqual({
      kind: "storage",
      path: "u1/123.jpg",
    });
  });

  it("passes through URLs it did not upload", () => {
    for (const uri of [
      "https://lh3.googleusercontent.com/a/xyz",
      "file:///var/mobile/contact-photo-1.jpg",
      PUBLIC.replace("recipient-photos", "other-bucket"),
    ]) {
      expect(parseStoredPhoto(uri, "recipient-photos")).toEqual({
        kind: "remote",
        uri,
      });
    }
  });
});
