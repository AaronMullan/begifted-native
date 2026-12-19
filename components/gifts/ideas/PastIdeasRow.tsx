import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { MaterialIcons } from "@expo/vector-icons";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import { IDEA_ROW_FILL, IDEA_ROW_RADIUS, ideaMeta } from "./idea-styles";

type PastIdeasRowProps = {
  onPress: () => void;
};

/** The way into Past Gift Ideas, at the foot of the Gift Ideas list. */
const PastIdeasRow: React.FC<PastIdeasRowProps> = ({ onPress }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="link"
    accessibilityLabel="Past gift ideas"
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
  >
    <View style={styles.text}>
      <Text style={styles.title}>Past gift ideas</Text>
      <Text style={styles.meta}>From earlier birthdays and moments</Text>
    </View>
    <MaterialIcons
      name="chevron-right"
      size={18}
      color={Colors.brand.mediumTeal}
    />
  </Pressable>
);

export default PastIdeasRow;

// Figma "row · Past gift ideas" (in 7148:16493): the compact idea row's
// fill, radius and padding, with a 2pt gap between its two lines.
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: IDEA_ROW_FILL,
    borderRadius: IDEA_ROW_RADIUS,
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 10,
    paddingRight: 12,
  },
  pressed: {
    opacity: 0.7,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Typography.momentBarTitle,
    color: Colors.brand.darkTeal,
  },
  meta: {
    ...ideaMeta,
    color: Colors.brand.mediumTeal,
  },
});
