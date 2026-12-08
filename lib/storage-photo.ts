import type { ImageSource } from "expo-image";

export type PhotoBucket = "avatars" | "recipient-photos";

/**
 * Signed URLs outlive their query's staleTime, so a URL handed to an Image is
 * never already expired when it starts loading.
 */
export const SIGNED_PHOTO_TTL_SECONDS = 60 * 60;

const PUBLIC_OBJECT_MARKER = "/storage/v1/object/public/";

export type StoredPhoto =
  | { kind: "storage"; path: string; publicUrl?: string }
  | { kind: "remote"; uri: string };

/**
 * Reads a stored `photo_url` / `avatar_url`. Values are bucket-relative object
 * paths (`<user-id>/<timestamp>.<ext>`), but rows written before paths were
 * stored hold the bucket's full public URL, and some hold URLs we never
 * uploaded (an OAuth provider's avatar, a seeded placeholder) or a local
 * `file://` URI from contact import. Public URLs for `bucket` are reduced to
 * their path so they are signed like any other object.
 */
export function parseStoredPhoto(
  value: string | null | undefined,
  bucket: PhotoBucket
): StoredPhoto | null {
  if (!value) return null;

  const markerIndex = value.indexOf(`${PUBLIC_OBJECT_MARKER}${bucket}/`);
  if (markerIndex !== -1) {
    const rest = value.slice(
      markerIndex + PUBLIC_OBJECT_MARKER.length + bucket.length + 1
    );
    const encoded = rest.split(/[?#]/)[0];
    let path = encoded;
    try {
      path = decodeURIComponent(encoded);
    } catch {
      // A malformed escape must not throw during render; the raw path is the
      // best remaining guess.
    }
    return path ? { kind: "storage", path, publicUrl: value } : null;
  }

  if (value.includes("://")) return { kind: "remote", uri: value };
  return { kind: "storage", path: value };
}

/**
 * expo-image caches by URL unless given a cacheKey; keying on the object path
 * keeps a photo cached across the signed URL's rotations.
 */
export function signedPhotoSource(
  bucket: PhotoBucket,
  path: string,
  signedUrl: string
): ImageSource {
  return { uri: signedUrl, cacheKey: `${bucket}/${path}` };
}
