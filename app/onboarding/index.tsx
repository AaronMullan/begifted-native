import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button } from "react-native-paper";
import { useRouter } from "expo-router";
import type { Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import GradientBackground from "../../components/GradientBackground";
import OnboardingTopBar from "../../components/onboarding/OnboardingTopBar";
import OnboardingHello from "../../components/onboarding/OnboardingHello";
import OnboardingChat from "../../components/onboarding/OnboardingChat";
import OnboardingNextSteps from "../../components/onboarding/OnboardingNextSteps";
import OnboardingSaved from "../../components/onboarding/OnboardingSaved";
import { SafetyCrisisView } from "../../components/recipients/conversation/SafetyCrisisView";
import { PrimaryCta } from "../../components/PrimaryCta";
import { useAuth } from "../../hooks/use-auth";
import { useProfile } from "../../hooks/use-profile";
import {
  ABOUT_GIVER_MAX_CHARS,
  useOnboardingFlow,
} from "../../hooks/use-onboarding-flow";
import { offerPushIntro } from "../../hooks/use-push-notifications";
import { onboardingNextMoment } from "../../lib/onboarding-summary";
import { ONBOARDING_SKIP_LABEL } from "../../lib/onboarding-copy";
import { splitFullName } from "../../lib/name-parts";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";

/**
 * The opening conversation (Figma "02 · Opening", 7052:10464): Hello, the
 * name if none was saved at Create account, a little about you, then a
 * conversation about the first person that ends in saving them.
 */
export default function OnboardingScreen() {
  const { user } = useAuth();
  const profile = useProfile();

  // The greeting needs the saved name, and the flow takes it once.
  if (!user || profile.isPending) {
    return (
      <View style={styles.center}>
        <GradientBackground />
        <ActivityIndicator color={Colors.brand.darkTeal} />
      </View>
    );
  }

  const savedName =
    profile.data?.first_name?.trim() ||
    splitFullName(profile.data?.full_name ?? "").first;

  return <OnboardingConversation userId={user.id} savedFirstName={savedName} />;
}

const OnboardingConversation: React.FC<{
  userId: string;
  savedFirstName: string;
}> = ({ userId, savedFirstName }) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const flow = useOnboardingFlow(userId, savedFirstName);
  const [leaving, setLeaving] = useState(false);
  // Two taps in one frame both see leaving === false.
  const leavingRef = useRef(false);
  // The full name stays on the summary card; everything else addresses the
  // person by first name, as the design does ("Save Maya").
  const personName = (
    flow.extracted?.name?.trim() ||
    flow.personName ||
    ""
  ).split(/\s+/)[0];

  // The notifications explainer comes once, on the way out of onboarding,
  // whichever way the user leaves.
  async function leave(to: Href) {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    await offerPushIntro();
    router.replace(to);
  }

  if (flow.crisisMessage) {
    return (
      <View style={[styles.flex, { paddingTop: insets.top }]}>
        <GradientBackground />
        <SafetyCrisisView
          message={flow.crisisMessage}
          onClose={flow.closeCrisis}
        />
      </View>
    );
  }

  if (flow.phase === "hello") {
    return (
      <View style={styles.flex}>
        <GradientBackground />
        <OnboardingHello
          firstName={flow.giverName}
          onStart={flow.begin}
          topInset={insets.top}
          bottomInset={insets.bottom}
        />
      </View>
    );
  }

  const stage =
    flow.phase === "name" || flow.phase === "about"
      ? 1
      : flow.phase === "person"
        ? 2
        : 3;
  const stageLabel =
    flow.phase === "saved"
      ? "Saved"
      : stage === 1
        ? "Step 1 of 3 · You"
        : stage === 2
          ? personName
            ? `Step 2 of 3 · ${personName}`
            : "Step 2 of 3"
          : "Step 3 of 3 · Save";

  let body: React.ReactNode;
  if (flow.phase === "next" && flow.extracted) {
    body = (
      <OnboardingNextSteps
        name={personName}
        summary={flow.summaryLine}
        moment={onboardingNextMoment(flow.extracted)}
        isSaving={flow.isSaving}
        saveError={flow.saveError}
        onSave={flow.save}
        bottomInset={insets.bottom}
      />
    );
  } else if (flow.phase === "saved") {
    body = (
      <OnboardingSaved
        name={personName}
        summary={flow.summaryLine}
        leaving={leaving}
        onAddAnother={() => void leave("/contacts/add" as Href)}
        onGoHome={() => void leave("/dashboard" as Href)}
        bottomInset={insets.bottom}
      />
    );
  } else {
    const placeholder =
      flow.phase === "name"
        ? "Your first name"
        : flow.phase === "about"
          ? "Say as much or as little as you like"
          : flow.canConfirm
            ? "Anything to change?"
            : flow.hasPersonTurns
              ? "Message"
              : "Tell me about them…";
    const aboveInput =
      flow.phase === "about" ? (
        <Button
          mode="text"
          onPress={flow.skipAboutYou}
          textColor={Colors.brand.darkTeal}
          style={styles.skip}
          labelStyle={styles.skipLabel}
          compact
        >
          {ONBOARDING_SKIP_LABEL}
        </Button>
      ) : flow.canConfirm ? (
        <PrimaryCta label="Looks right" onPress={flow.confirm} fullWidth />
      ) : null;
    body = (
      <OnboardingChat
        messages={flow.messages}
        isLoading={flow.isLoading}
        placeholder={placeholder}
        onSend={(text) => void flow.sendMessage(text)}
        aboveInput={aboveInput}
        errorText={flow.canRetry ? flow.turnErrorText : undefined}
        onRetry={flow.retry}
        bottomInset={insets.bottom + 12}
        maxLength={flow.phase === "about" ? ABOUT_GIVER_MAX_CHARS : undefined}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <GradientBackground />
      <View style={[styles.flex, { paddingTop: insets.top }]}>
        <OnboardingTopBar stage={stage} label={stageLabel} />
        {body}
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  skip: {
    alignSelf: "flex-end",
    marginRight: -8,
  },
  skipLabel: {
    ...Typography.openingAccent,
    marginVertical: 4,
  },
});
