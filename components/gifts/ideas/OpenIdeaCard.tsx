import { useRef, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import { logGiftImageOutcome } from "../../../lib/gift-image-telemetry";
import type { GiftFeedbackAction } from "../../../lib/api/gifts";
import type { GiftSuggestion } from "../../../types/recipient";
import { priceState } from "../price-state";
import IdeaMoreMenu from "./IdeaMoreMenu";
import type { MenuAnchor } from "./IdeaMoreMenu";
import IdeaTag from "./IdeaTag";
import ViewAtStoreLink from "./ViewAtStoreLink";
import { replacementTag } from "./idea-copy";
import { formatPrice, toSecureImageUrl } from "./idea-styles";

type OpenIdeaCardProps = {
  suggestion: GiftSuggestion;
  occasionId?: string | null;
  /** "Maya's birthday", for the note under a chosen gift. */
  occasionName: string;
  onFeedback: (action: GiftFeedbackAction) => void;
  onUndoChoice: () => void;
  /** A feedback write for this idea is in flight. */
  busy?: boolean;
};

// Anything smaller is a tracking pixel or a favicon, not a product picture.
const MIN_IMAGE_SIZE = 64;

/** The open idea: its picture, price, full reason and the feedback actions. */
const OpenIdeaCard: React.FC<OpenIdeaCardProps> = ({
  suggestion,
  occasionId = null,
  occasionName,
  onFeedback,
  onUndoChoice,
  busy = false,
}) => {
  // Keyed by url so a card reused for another idea starts its image over.
  const [hiddenImageUrl, setHiddenImageUrl] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const moreRef = useRef<View>(null);

  const imageUrl =
    suggestion.image_url && suggestion.image_url !== hiddenImageUrl
      ? suggestion.image_url
      : null;
  const shownPrice = priceState(suggestion);
  const tag = suggestion.kept
    ? ({ label: "In the mix", tone: "kept" } as const)
    : suggestion.replaces_action
      ? ({
          label: replacementTag(suggestion.replaces_action),
          tone: "fresh",
        } as const)
      : null;

  const openMenu = () => {
    moreRef.current?.measureInWindow((x, y, width) =>
      setMenuAnchor({ x, y, width })
    );
  };

  const handleSelect = (action: GiftFeedbackAction) => {
    setMenuAnchor(null);
    onFeedback(action);
  };

  return (
    <View style={styles.card}>
      {imageUrl && (
        <Image
          source={{ uri: toSecureImageUrl(imageUrl) }}
          style={styles.image}
          resizeMode="cover"
          onLoad={(e) => {
            const { width, height } = e.nativeEvent?.source ?? {};
            // Only reject on a confident measurement.
            const tooSmall =
              width > 0 &&
              height > 0 &&
              (width < MIN_IMAGE_SIZE || height < MIN_IMAGE_SIZE);
            if (tooSmall) setHiddenImageUrl(imageUrl);
            logGiftImageOutcome({
              suggestion,
              outcome: tooSmall ? "too_small" : "loaded",
              width,
              height,
            });
          }}
          onError={(e) => {
            setHiddenImageUrl(imageUrl);
            logGiftImageOutcome({
              suggestion,
              outcome: "load_error",
              error: e.nativeEvent?.error
                ? String(e.nativeEvent.error)
                : "unknown error",
            });
          }}
        />
      )}

      <View style={styles.titleBlock}>
        {tag && <IdeaTag label={tag.label} tone={tag.tone} />}
        <Text style={styles.title}>{suggestion.title}</Text>
        <View style={styles.priceRow}>
          {shownPrice !== "hidden" && suggestion.price ? (
            <Text style={styles.price}>{formatPrice(suggestion.price)}</Text>
          ) : null}
          <ViewAtStoreLink suggestion={suggestion} occasionId={occasionId} />
        </View>
        {shownPrice === "may_have_changed" && (
          <Text style={styles.priceNote}>Price may have changed</Text>
        )}
      </View>

      {suggestion.description ? (
        <View style={styles.why}>
          <Text style={styles.whyHeading}>WHY THIS FITS</Text>
          <Text style={styles.whyBody}>{suggestion.description}</Text>
        </View>
      ) : null}

      {suggestion.chosen ? (
        <View style={styles.chosen}>
          <View style={styles.chosenHead}>
            <Text style={styles.chosenLabel}>YOU CHOSE THIS ✓</Text>
            <Button
              mode="text"
              compact
              onPress={onUndoChoice}
              disabled={busy}
              textColor={Colors.brand.gold}
              style={styles.undo}
              labelStyle={styles.undoLabel}
              accessibilityLabel={`Undo choosing ${suggestion.title}`}
            >
              Undo
            </Button>
          </View>
          <Text style={styles.chosenBody}>
            Reminders and new idea sets for {occasionName} stop here.
          </Text>
          <Text style={styles.chosenNote}>
            I can’t see store orders, so I won’t assume this was ordered.
          </Text>
        </View>
      ) : (
        <View style={styles.actions}>
          <Button
            mode="contained"
            onPress={() => onFeedback("keep_in_mix")}
            disabled={busy || suggestion.kept}
            buttonColor={Colors.brand.darkTeal}
            textColor={Colors.white}
            style={styles.action}
            contentStyle={styles.actionContent}
            labelStyle={styles.actionLabel}
          >
            Keep in the mix
          </Button>
          <Button
            mode="outlined"
            onPress={() => onFeedback("chose")}
            disabled={busy}
            textColor={Colors.brand.darkTeal}
            style={[styles.action, styles.outlined]}
            contentStyle={styles.actionContent}
            labelStyle={styles.actionLabel}
          >
            I chose this
          </Button>
          <View ref={moreRef} collapsable={false} style={styles.more}>
            <Button
              mode={menuAnchor ? "contained" : "outlined"}
              onPress={openMenu}
              disabled={busy}
              buttonColor={menuAnchor ? Colors.brand.darkTeal : undefined}
              textColor={menuAnchor ? Colors.white : Colors.brand.darkTeal}
              style={[styles.action, !menuAnchor && styles.outlined]}
              contentStyle={styles.actionContent}
              labelStyle={styles.moreLabel}
              accessibilityLabel="More feedback options"
            >
              More
            </Button>
          </View>
        </View>
      )}

      <IdeaMoreMenu
        anchor={menuAnchor}
        onSelect={handleSelect}
        onDismiss={() => setMenuAnchor(null)}
      />
    </View>
  );
};

export default OpenIdeaCard;

// Figma "idea · open" (in 7148:16079): 362pt card, radius 16, 16pt padding,
// 330x180 picture, three 41pt pill actions 8pt apart filling the row.
const ACTION_HEIGHT = 41;

const styles = StyleSheet.create({
  card: {
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 16,
    padding: 16,
    paddingBottom: 18,
    gap: 14,
  },
  image: {
    width: "100%",
    height: 180,
    borderRadius: 12,
    backgroundColor: Colors.brand.beigeMid,
  },
  titleBlock: {
    gap: 6,
  },
  title: {
    ...Typography.h2,
    color: Colors.brand.darkTeal,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 24,
  },
  price: {
    ...Typography.leadStatus,
    color: Colors.brand.gold,
  },
  priceNote: {
    ...Typography.caption,
    color: Colors.brand.mediumTeal,
  },
  why: {
    gap: 6,
  },
  whyHeading: {
    ...Typography.messageLabel,
    color: Colors.brand.mediumTeal,
  },
  whyBody: {
    ...Typography.momentBarMeta,
    lineHeight: 20,
    color: Colors.brand.darkTeal,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  action: {
    borderRadius: ACTION_HEIGHT / 2,
    // Paper's 64pt floor is wider than the frame's More.
    minWidth: 0,
  },
  outlined: {
    borderColor: Colors.brand.lightTeal,
    borderWidth: 1.5,
  },
  actionContent: {
    height: ACTION_HEIGHT,
  },
  actionLabel: {
    ...Typography.momentBarTitle,
    marginVertical: 0,
    marginHorizontal: 13,
  },
  // More takes what the two named actions leave, so the row ends on the
  // card's content edge at any width.
  more: {
    flex: 1,
  },
  moreLabel: {
    ...Typography.momentBarTitle,
    marginVertical: 0,
    marginHorizontal: 8,
  },
  chosen: {
    backgroundColor: "rgba(26,68,83,0.06)",
    borderRadius: 10,
    padding: 14,
    gap: 6,
    marginTop: 4,
  },
  chosenHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chosenLabel: {
    ...Typography.messageLabel,
    letterSpacing: 0,
    color: Colors.brand.darkTeal,
  },
  undo: {
    marginVertical: -8,
    marginRight: -8,
  },
  undoLabel: {
    ...Typography.largeCta,
    marginVertical: 0,
  },
  chosenBody: {
    ...Typography.momentBarMeta,
    color: Colors.brand.darkTeal,
  },
  chosenNote: {
    ...Typography.leadStatusDetail,
    color: Colors.brand.mediumTeal,
  },
});
