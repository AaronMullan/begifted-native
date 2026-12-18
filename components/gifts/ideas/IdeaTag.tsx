import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";

type IdeaTagProps = {
  label: string;
  /** `kept`: the quiet "In the mix" tag. `fresh`: the gold tag on a new idea. */
  tone: "kept" | "fresh";
};

const IdeaTag: React.FC<IdeaTagProps> = ({ label, tone }) => (
  <View style={[styles.tag, tone === "fresh" ? styles.fresh : styles.kept]}>
    <Text
      style={[styles.label, tone === "fresh" && styles.freshLabel]}
      numberOfLines={1}
    >
      {label.toUpperCase()}
    </Text>
  </View>
);

export default IdeaTag;

const styles = StyleSheet.create({
  tag: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  kept: {
    backgroundColor: "rgba(94,136,150,0.2)",
  },
  fresh: {
    backgroundColor: "rgba(171,138,62,0.18)",
  },
  label: {
    ...Typography.messageLabel,
    letterSpacing: 0,
    color: Colors.brand.darkTeal,
  },
  freshLabel: {
    color: Colors.brand.gold,
  },
});
