import { useQuery } from "@tanstack/react-query";
import type { ImageSource } from "expo-image";
import { supabase } from "@/lib/supabase";
import { queryKeys } from "@/lib/query-keys";
import {
  parseStoredPhoto,
  signedPhotoSource,
  SIGNED_PHOTO_TTL_SECONDS,
} from "@/lib/storage-photo";
import type { PhotoBucket } from "@/lib/storage-photo";

// Refetch well before the URL expires so a screen opened late in the window
// still gets a URL with time left on it.
const SIGNED_URL_STALE_MS = (SIGNED_PHOTO_TTL_SECONDS - 15 * 60) * 1000;

/**
 * Resolves a stored photo value to something an expo-image can load. Returns
 * null while a signed URL is being fetched, or when there is no photo.
 */
export function usePhotoSource(
  value: string | null | undefined,
  bucket: PhotoBucket
): ImageSource | null {
  const stored = parseStoredPhoto(value, bucket);
  const path = stored?.kind === "storage" ? stored.path : null;

  const { data: signedUrl, isError } = useQuery({
    queryKey: queryKeys.signedPhoto(bucket, path ?? ""),
    enabled: path !== null,
    staleTime: SIGNED_URL_STALE_MS,
    // Must cover the persister's 24h maxAge, or the entry is collected before
    // it can be restored on the next launch.
    gcTime: 24 * 60 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(path as string, SIGNED_PHOTO_TTL_SECONDS);
      if (error) throw error;
      return data.signedUrl;
    },
  });

  if (!stored) return null;
  if (stored.kind === "remote") return { uri: stored.uri };
  if (signedUrl) return signedPhotoSource(bucket, stored.path, signedUrl);
  // A legacy public URL still loads while its bucket is public.
  if (isError && stored.publicUrl) return { uri: stored.publicUrl };
  return null;
}
