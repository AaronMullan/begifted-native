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
      publicUrl: PUBLIC,
    });
    expect(parseStoredPhoto(`${PUBLIC}?t=1`, "recipient-photos")).toMatchObject(
      { kind: "storage", path: "u1/123.jpg" }
    );
  });

  it("does not throw on a malformed escape", () => {
    expect(
      parseStoredPhoto(PUBLIC.replace("123", "%E0%A4%A"), "recipient-photos")
    ).toMatchObject({ kind: "storage" });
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
