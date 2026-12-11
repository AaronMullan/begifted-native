import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Button, Portal, Snackbar, Text } from "react-native-paper";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import GradientBackground from "../components/GradientBackground";
import BrandMark from "../components/BrandMark";
import BrandWordmark from "../components/BrandWordmark";
import { PrimaryCta } from "../components/PrimaryCta";
import LinkFallbackSnackbar from "../components/LinkFallbackSnackbar";
import DeleteAccountDialog from "../components/DeleteAccountDialog";
import { useAuth } from "../hooks/use-auth";
import { useOpenLinkWithFallback } from "../hooks/use-open-link-with-fallback";
import {
  AI_CONSENT_METHOD,
  recordLegalAcceptance,
} from "../lib/legal-acceptance";
import { setAiConsentPending } from "../lib/ai-consent-gate";
import { PRIVACY_POLICY_URL } from "../lib/legal";
import { supabase } from "../lib/supabase";
import { Colors } from "../lib/colors";
import { Typography } from "../lib/typography";
import { Spacing } from "../lib/spacing";

/**
 * Permission to send what the user shares to the AI provider, asked before
 * anything is sent (App Review 5.1.2(i)). app/index.tsx routes every signed-in
 * account here until a consent row exists; agreeing returns to "/", which
 * re-routes and follows any parked launch link or notification tap.
 */
export default function AiConsent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const { user } = useAuth();
  const { open, failedUrl, copyFailedLink, dismiss } =
    useOpenLinkWithFallback();

  async function agree() {
    setSaving(true);
    // Moving on without a stored record would ask again on the next launch,
    // so a failed save keeps the user here to retry.
    const recorded = await recordLegalAcceptance(AI_CONSENT_METHOD);
    if (recorded) {
      setAiConsentPending(false);
      router.replace("/");
      return;
    }
    setSaving(false);
    setSaveFailed(true);
  }

  async function signOut() {
    await supabase.auth.signOut({ scope: "local" });
    router.replace("/");
  }

  return (
    <View style={styles.flex}>
      <GradientBackground />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8 }]}
      >
        <View style={styles.brand}>
          <BrandMark size={29} />
          <BrandWordmark height={10.7} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title} accessibilityRole="header">
            Before we begin
          </Text>
          <Text style={styles.body}>
            BeGifted gets to know the people in your life so it can find gifts
            that feel right for them.
          </Text>
          <Text style={styles.body}>
            To do that, we send the details you choose to share—such as names,
            dates, interests, notes and gift budgets—to OpenAI, which helps us
            understand them and find gift ideas.
          </Text>
          <Text style={styles.body}>
            OpenAI does not use this information to train its models. You can
            update your information or delete your BeGifted account. You can
            learn more in our{" "}
            <Text
              style={styles.link}
              onPress={() => void open(PRIVACY_POLICY_URL)}
              accessibilityRole="link"
            >
              Privacy Policy
            </Text>
            .
          </Text>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 24 }]}>
        <PrimaryCta
          label="Agree & continue"
          onPress={() => void agree()}
          state={saving ? "loading" : "idle"}
          fullWidth
        />
        <Button
          mode="text"
          onPress={() => void signOut()}
          disabled={saving}
          textColor={Colors.brand.darkTeal}
        >
          Sign out
        </Button>
        <Button
          mode="text"
          onPress={() => setConfirmDeleteVisible(true)}
          disabled={saving}
          textColor={Colors.brand.destructiveRed}
        >
          Delete my account
        </Button>
      </View>

      <Portal>
        <Snackbar
          visible={saveFailed}
          onDismiss={() => setSaveFailed(false)}
          duration={4000}
        >
          That didn’t save. Try again.
        </Snackbar>
        <DeleteAccountDialog
          visible={confirmDeleteVisible}
          onDismiss={() => setConfirmDeleteVisible(false)}
          userId={user?.id}
        />
      </Portal>
      <LinkFallbackSnackbar
        visible={failedUrl !== null}
        message="We couldn't open this document. Try copying the link instead."
        onCopyLink={copyFailedLink}
        onDismiss={dismiss}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: Spacing.screenGutter,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  copy: {
    paddingTop: 48,
    gap: 16,
  },
  title: {
    ...Typography.openingTitle,
    color: Colors.brand.darkTeal,
  },
  body: {
    ...Typography.openingLead,
    color: Colors.brand.darkTeal,
  },
  link: {
    ...Typography.openingLead,
    color: Colors.brand.darkTeal,
    textDecorationLine: "underline",
  },
  footer: {
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 16,
    gap: 8,
  },
});
