import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Colors } from "../../../lib/colors";
import {
  IDEA_THUMB_RADIUS,
  IDEA_THUMB_SIZE,
  toSecureImageUrl,
} from "./idea-styles";

type IdeaThumbnailProps = {
  imageUrl?: string | null;
};

/** The 56pt picture on a compact or removed row. A missing or broken image
 * leaves a plain tile, so every row keeps the same text column. */
const IdeaThumbnail: React.FC<IdeaThumbnailProps> = ({ imageUrl }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <View style={styles.tile}>
      {imageUrl && failedUrl !== imageUrl ? (
        <Image
          source={{ uri: toSecureImageUrl(imageUrl) }}
          style={styles.image}
          resizeMode="cover"
          onError={() => setFailedUrl(imageUrl)}
        />
      ) : null}
    </View>
  );
};

export default IdeaThumbnail;

const styles = StyleSheet.create({
  tile: {
    width: IDEA_THUMB_SIZE,
    height: IDEA_THUMB_SIZE,
    borderRadius: IDEA_THUMB_RADIUS,
    backgroundColor: Colors.brand.beigeMid,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
});
