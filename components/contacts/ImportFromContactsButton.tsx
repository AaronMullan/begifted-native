import { StyleSheet } from "react-native";
import { Button } from "react-native-paper";
import { Colors } from "../../lib/colors";
import { Radii, Typography } from "../../lib/typography";

type ImportFromContactsButtonProps = {
  onPress: () => void;
  disabled?: boolean;
};

// Figma "button · Import from contacts" (7042:6232): a 43pt hug-width pill
// with a 1.5pt darkTeal border at 35%, no fill, and an 11/18 inset around a
// largeCta label.
const ImportFromContactsButton: React.FC<ImportFromContactsButtonProps> = ({
  onPress,
  disabled = false,
}) => (
  <Button
    mode="outlined"
    onPress={onPress}
    disabled={disabled}
    textColor={Colors.brand.darkTeal}
    style={styles.button}
    labelStyle={styles.label}
  >
    Import from contacts
  </Button>
);

export default ImportFromContactsButton;

const styles = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: "rgba(26, 68, 83, 0.35)",
  },
  // Paper's own label margins (10/24) would make the pill 41pt tall and 12pt
  // wider than the frame.
  label: {
    ...Typography.largeCta,
    marginVertical: 11,
    marginHorizontal: 18,
  },
});
