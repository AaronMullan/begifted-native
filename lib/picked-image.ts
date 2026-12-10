import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

export type PickedImagePayload = {
  base64: string;
  contentType: string;
};

// expo-file-system has no web implementation, so on web the picker's `blob:`
// URI is read through fetch + FileReader instead. The web picker does not
// transcode, so the file's own MIME type is sent rather than assuming JPEG;
// on native the picker re-encodes to JPEG.
export async function readPickedImage(
  uri: string
): Promise<PickedImagePayload> {
  if (Platform.OS !== "web") {
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return { base64, contentType: "image/jpeg" };
  }

  const blob = await (await fetch(uri)).blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () =>
      reject(reader.error ?? new Error("Failed to read image"));
    reader.readAsDataURL(blob);
  });
  return {
    base64: dataUrl.slice(dataUrl.indexOf(",") + 1),
    contentType: blob.type || "image/jpeg",
  };
}
