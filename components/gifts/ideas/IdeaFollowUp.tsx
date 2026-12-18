import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Chip, Text, TextInput } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import type { IdeaFollowUpCopy } from "./idea-copy";
import { IDEA_ROW_FILL, IDEA_ROW_RADIUS } from "./idea-styles";

type IdeaFollowUpProps = {
  copy: IdeaFollowUpCopy;
  /** Called with the answer; never with an empty one. */
  onSend: (notes: string) => void;
  onSkip: () => void;
};

/** The optional question under a just-removed idea. Inline, because the
 * screen has no sheet to put it in. */
const IdeaFollowUp: React.FC<IdeaFollowUpProps> = ({
  copy,
  onSend,
  onSkip,
}) => {
  const [note, setNote] = useState("");
  const [chip, setChip] = useState<string | null>(null);
  const detail = note.trim();
  const notes = chip ? (detail ? `${chip} — ${detail}` : chip) : detail;

  return (
    <View style={styles.card}>
      <Text style={styles.prompt}>{copy.prompt}</Text>
      {copy.chips && (
        <View style={styles.chips}>
          {copy.chips.map((label) => (
            <Chip
              key={label}
              mode="outlined"
              compact
              selected={chip === label}
              onPress={() => setChip(chip === label ? null : label)}
            >
              {label}
            </Chip>
          ))}
        </View>
      )}
      <TextInput
        mode="outlined"
        dense
        multiline
        value={note}
        onChangeText={setNote}
        placeholder={copy.placeholder}
        placeholderTextColor={Colors.brand.lightTeal}
        outlineColor={Colors.brand.lightTeal}
        activeOutlineColor={Colors.brand.darkTeal}
        outlineStyle={styles.outline}
        style={styles.input}
        accessibilityLabel={copy.prompt}
      />
      <View style={styles.actions}>
        <Button
          mode="text"
          compact
          onPress={onSkip}
          textColor={Colors.brand.mediumTeal}
          labelStyle={styles.actionLabel}
        >
          Skip
        </Button>
        <Button
          mode="text"
          compact
          onPress={() => onSend(notes)}
          disabled={!notes}
          textColor={Colors.brand.darkTeal}
          labelStyle={styles.actionLabel}
        >
          Send
        </Button>
      </View>
    </View>
  );
};

export default IdeaFollowUp;

const styles = StyleSheet.create({
  card: {
    backgroundColor: IDEA_ROW_FILL,
    borderRadius: IDEA_ROW_RADIUS,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 6,
    gap: 10,
  },
  prompt: {
    ...Typography.momentBarTitle,
    color: Colors.brand.darkTeal,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  input: {
    ...Typography.momentBarMeta,
    backgroundColor: Colors.white,
  },
  outline: {
    borderRadius: 10,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 4,
  },
  actionLabel: {
    ...Typography.largeCta,
    marginVertical: 0,
  },
});
