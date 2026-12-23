import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Button, Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Updates from "expo-updates";
import { usePathname, useRouter } from "expo-router";
import { useAppConfig } from "../hooks/use-app-config";
import { useInvitesAnnouncement } from "../hooks/use-invites-announcement";
import { usePushIntroVisible } from "../lib/push-intro-visibility";
import type { WhatsNewSection } from "../lib/api";
import { Colors } from "../lib/colors";
import { isPreHomeRoute } from "../lib/pre-home-route";
import { useRenderCrashed } from "../lib/render-crash";
import { Typography } from "../lib/typography";

// Chip fill pixel-sampled from the What's New mock (no palette token binds to
// it, same situation as Colors.brand.destructiveRed).
const CHIP_BACKGROUND = "#E5E8E5";

// Clearance kept between the card and the safe-area edges when it hits its
// height bound.
const CARD_VERTICAL_MARGIN = 24;

// Caps scaling on the header and the CTA label: the header would otherwise
// fill the card at accessibility sizes, and the label is clipped by the
// button's fixed content height.
const FIXED_TEXT_MAX_FONT_SCALE = 1.4;

// Longer than an RN Modal's fade, so a modal that closed as the hold lifted
// is fully gone before the card presents.
const HOLD_RELEASE_SETTLE_MS = 600;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Manual parse: `new Date("YYYY-MM-DD")` is UTC midnight, which renders as the
// previous day in US timezones.
function formatChipDate(iso: string | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso?.trim() ?? "");
  if (!match) return null;
  const month = MONTH_NAMES[Number(match[2]) - 1];
  return month ? `${month} ${Number(match[3])}` : null;
}

// Shown when app_config.whats_new is missing or empty, so the card never
// renders without content.
const FALLBACK_SECTIONS: WhatsNewSection[] = [
  {
    title: "Improvements and fixes",
    body: "The latest BeGifted improvements are downloaded and ready — it only takes a moment.",
  },
];

const INVITES_SECTIONS: WhatsNewSection[] = [
  {
    title: "Give the gift of BeGifted to five of your people.",
    body: "Share the love. Give someone the gift of their very own personal gifting concierge. You can now invite up to five friends to BeGifted.\n\nYou’ll find your invitations anytime in Settings → Invite Friends.",
  },
];

type Props = {
  /** False while the launch splash still covers the app. */
  splashDone: boolean;
};

/**
 * Downloads a published OTA update as soon as the app is opened or
 * foregrounded, then offers a one-tap restart via the "What's New" card
 * (design: image_1024 mock, 2026-07-28). Without this, expo-updates' default
 * flow needs two full force-quits before an update runs — beta testers rarely
 * do that, so published fixes sat unapplied indefinitely.
 */
const OtaUpdateGate: React.FC<Props> = ({ splashDone }) => {
  const [cardVisible, setCardVisible] = useState(false);
  // Once an update is offered, the announcement waits for the next launch:
  // swapping it into the open card would put it under a "later" tap meant for
  // the update, and the card keeps rendering through its fade-out.
  const [updateOffered, setUpdateOffered] = useState(false);
  const router = useRouter();
  const { data: appConfig, refetch: refetchAppConfig } = useAppConfig();
  // Two RN Modals on screen at once is not a state to rely on, so the
  // announcement also waits out the push-notifications explainer.
  const pushIntroVisible = usePushIntroVisible();
  // A fresh install downloads any published update during its first minutes,
  // which are spent in signup and the opening conversation. The card and its
  // restart wait until the person is inside the app; the downloaded update
  // runs on the next cold start either way. A render crash lifts the hold:
  // the restart is then the only way to the fix without a force-quit.
  const pathname = usePathname();
  const renderCrashed = useRenderCrashed();
  const updateHeld =
    !renderCrashed && (isPreHomeRoute(pathname) || pushIntroVisible);
  // The opening ends by closing the explainer and replacing the route in the
  // same tick. iOS drops a modal presented while another is still fading out,
  // and nothing would present the card again, so it waits out that fade.
  const [holdSettled, setHoldSettled] = useState(false);
  useEffect(() => {
    if (updateHeld) return;
    const timer = setTimeout(
      () => setHoldSettled(true),
      HOLD_RELEASE_SETTLE_MS
    );
    return () => {
      clearTimeout(timer);
      setHoldSettled(false);
    };
  }, [updateHeld]);
  const announcement = useInvitesAnnouncement(
    updateOffered || !splashDone || pushIntroVisible
  );
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Refs, not state: the AppState listener would otherwise close over stale
  // values and re-check (or re-prompt) after the update is already fetched.
  const checking = useRef(false);
  const settled = useRef(false);

  useEffect(() => {
    const check = async () => {
      // checkForUpdateAsync throws in dev clients and Expo Go.
      if (!Updates.isEnabled) return;
      if (checking.current || settled.current) return;
      checking.current = true;
      try {
        const { isAvailable } = await Updates.checkForUpdateAsync();
        if (isAvailable) {
          await Updates.fetchUpdateAsync();
          settled.current = true;
          setUpdateOffered(true);
          setCardVisible(true);
        }
      } catch {
        // Network flake or update-server outage — retry on next foreground.
      } finally {
        checking.current = false;
      }
    };

    check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      check();
      // The invites switch flips without an OTA; a warm return has to re-read
      // it or the announcement waits for the next cold start.
      void refetchAppConfig();
    });
    return () => subscription.remove();
  }, [refetchAppConfig]);

  // Backdrop tap is "later", and it's safe to honor quietly: the update is
  // already downloaded and will run on the next cold start even without the
  // restart.
  const dismiss = () => {
    if (updateOffered) setCardVisible(false);
    else announcement.markSeen();
  };

  const restart = () => {
    Updates.reloadAsync().catch(() => setCardVisible(false));
  };

  const openInvites = () => {
    announcement.markSeen();
    router.push("/settings/invite");
  };

  const whatsNew = appConfig?.whats_new;
  const showingUpdate = updateOffered;
  const sections = !showingUpdate
    ? INVITES_SECTIONS
    : whatsNew?.sections?.length
      ? whatsNew.sections
      : FALLBACK_SECTIONS;
  const chipDate = showingUpdate ? formatChipDate(whatsNew?.date) : null;

  // An absolute bound rather than a percentage: a percentage maxHeight depends
  // on the modal's parent having a definite height at measure time, and when
  // it doesn't the cap silently vanishes and the card grows past the screen.
  const cardMaxHeight =
    windowHeight - insets.top - insets.bottom - CARD_VERTICAL_MARGIN * 2;

  return (
    <Modal
      visible={(cardVisible && holdSettled) || announcement.visible}
      transparent
      animationType="fade"
      onRequestClose={dismiss}
    >
      <View style={styles.scrim}>
        {/* A sibling behind the card, never its ancestor: a Pressable above
            the ScrollView claims the touch at start, so slow drags are eaten
            as presses and only fast flicks scroll. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={dismiss}
          accessibilityLabel="Dismiss What's New"
        />
        <View style={[styles.card, { maxHeight: cardMaxHeight }]}>
          {/* Everything above the CTA scrolls, so no fixed header can crowd
              out the list; the CTA stays pinned and always reachable. */}
          <ScrollView style={styles.scroll}>
            <Text
              style={styles.title}
              maxFontSizeMultiplier={FIXED_TEXT_MAX_FONT_SCALE}
            >
              What&apos;s New
            </Text>
            {chipDate && (
              <View style={styles.chip}>
                <Text
                  style={styles.chipLabel}
                  maxFontSizeMultiplier={FIXED_TEXT_MAX_FONT_SCALE}
                >
                  {chipDate}
                </Text>
              </View>
            )}
            <View style={styles.sections}>
              {sections.map((section) => (
                <View key={section.title} style={styles.section}>
                  <Text style={styles.sectionTitle}>{section.title}</Text>
                  <Text style={styles.sectionBody}>{section.body}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
          <Button
            mode="contained"
            buttonColor={Colors.brand.darkTeal}
            textColor={Colors.white}
            onPress={showingUpdate ? restart : openInvites}
            accessibilityLabel={
              showingUpdate ? "Restart to apply the update" : "Invite a friend"
            }
            style={styles.cta}
            contentStyle={styles.ctaContent}
            labelStyle={styles.ctaLabel}
            maxFontSizeMultiplier={FIXED_TEXT_MAX_FONT_SCALE}
          >
            {showingUpdate ? "Let's Go" : "Invite a friend"}
          </Button>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  card: {
    backgroundColor: Colors.brand.beigeLight,
    borderRadius: 36,
    paddingVertical: 36,
    paddingHorizontal: 28,
  },
  title: {
    ...Typography.h1,
    color: Colors.brand.darkTeal,
    textAlign: "center",
  },
  chip: {
    alignSelf: "center",
    backgroundColor: CHIP_BACKGROUND,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: 12,
  },
  chipLabel: {
    ...Typography.tagLabel,
    color: Colors.brand.mediumTeal,
  },
  // RN defaults flexShrink to 0; without it the content overflows the bounded
  // card instead of scrolling.
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  sections: {
    gap: 20,
    marginTop: 28,
  },
  section: {},
  sectionTitle: {
    ...Typography.subhead,
    color: Colors.brand.darkTeal,
    marginBottom: 4,
  },
  sectionBody: {
    ...Typography.copyblock,
    color: Colors.brand.mediumTeal,
  },
  cta: {
    alignSelf: "center",
    marginTop: 32,
    minWidth: 160,
    borderRadius: 24,
  },
  ctaContent: {
    height: 46,
  },
  ctaLabel: {
    ...Typography.largeCta,
  },
});

export default OtaUpdateGate;
