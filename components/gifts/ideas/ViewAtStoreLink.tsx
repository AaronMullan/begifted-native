import { useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { Button, Dialog, Portal, Text } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import { useLogOutboundClick } from "../../../hooks/use-log-outbound-click";
import { useCheckGiftStock } from "../../../hooks/use-check-gift-stock";
import { useOpenLinkWithFallback } from "../../../hooks/use-open-link-with-fallback";
import { showSnackbar } from "../../GlobalSnackbar";
import LinkFallbackSnackbar from "../../LinkFallbackSnackbar";
import type { GiftUnavailableVerdict } from "../../../lib/api";
import type { GiftSuggestion } from "../../../types/recipient";

type ViewAtStoreLinkProps = {
  suggestion: GiftSuggestion;
  occasionId?: string | null;
};

// "uncommongoods.com", so the dialog can say where the gift sold out.
const storeName = (link: string | null | undefined) => {
  try {
    return link ? new URL(link).hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
};

/**
 * "View at store ›". Re-reads the product page before opening it, and asks
 * before swapping out an idea that has sold out: a card that vanishes mid-tap
 * reads as the app deleting it.
 */
const ViewAtStoreLink: React.FC<ViewAtStoreLinkProps> = ({
  suggestion,
  occasionId = null,
}) => {
  const { open, failedUrl, copyFailedLink, dismiss } =
    useOpenLinkWithFallback();
  const logClick = useLogOutboundClick();
  const giftStock = useCheckGiftStock();
  const [checking, setChecking] = useState(false);
  const [unavailable, setUnavailable] = useState<GiftUnavailableVerdict | null>(
    null
  );
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  if (!suggestion.link) return null;
  const link = suggestion.link;

  const openProduct = async () => {
    logClick.mutate({
      recipientId: suggestion.recipient_id,
      giftSuggestionId: suggestion.id,
      occasionId: occasionId ?? suggestion.occasion_id ?? null,
      productUrl: link,
    });
    await open(link);
  };

  const handlePress = async () => {
    if (checking) return;
    setChecking(true);
    const verdict = await giftStock.check(suggestion);
    setChecking(false);
    if (!verdict) {
      await openProduct();
      return;
    }
    // The card can close during the check, taking its dialog with it. Then
    // there is no one to ask, so swap and say why.
    if (!mounted.current) {
      giftStock.retire(suggestion, occasionId);
      showSnackbar("That one has sold out. We're finding another.");
      return;
    }
    setUnavailable(verdict);
  };

  const store = storeName(link);

  return (
    <>
      <Button
        mode="text"
        compact
        textColor={Colors.brand.gold}
        onPress={handlePress}
        loading={checking}
        disabled={checking}
        style={styles.button}
        labelStyle={styles.label}
      >
        View at store ›
      </Button>

      <Portal>
        <Dialog
          visible={unavailable !== null}
          onDismiss={() => setUnavailable(null)}
          style={styles.dialog}
        >
          <Dialog.Title>
            {unavailable === "gone" ? "No longer listed" : "Sold out"}
          </Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              {unavailable === "gone"
                ? `${suggestion.title} is no longer on ${store ?? "the store's site"}.`
                : `${suggestion.title} has sold out at ${store ?? "the store"}.`}{" "}
              We can find another gift in its place.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            {unavailable === "sold_out" && (
              <Button
                onPress={() => {
                  setUnavailable(null);
                  openProduct();
                }}
              >
                Open anyway
              </Button>
            )}
            <Button
              onPress={() => {
                setUnavailable(null);
                giftStock.retire(suggestion, occasionId);
              }}
            >
              Find another
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <LinkFallbackSnackbar
        visible={failedUrl !== null}
        message="We couldn't open this product page. Try copying the link instead."
        onCopyLink={copyFailedLink}
        onDismiss={dismiss}
      />
    </>
  );
};

export default ViewAtStoreLink;

const styles = StyleSheet.create({
  dialog: {
    borderRadius: 16,
  },
  // Pinned right so a hidden price leaves the link where it always sits; the
  // negative margin sets the label flush with the card's content edge.
  button: {
    marginLeft: "auto",
    marginRight: -8,
  },
  label: {
    ...Typography.largeCta,
    marginVertical: 0,
  },
});
