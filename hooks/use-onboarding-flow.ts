import { useRef, useState } from "react";
import * as Haptics from "expo-haptics";
import * as Sentry from "@sentry/react-native";
import { useQueryClient } from "@tanstack/react-query";
import { invokeWithRetry } from "../lib/edge-retry";
import { isBackgroundCancelledFetch } from "../lib/sentry-helpers";
import { supabase } from "../lib/supabase";
import { upsertUserPreferences } from "../lib/api";
import { queryKeys } from "../lib/query-keys";
import { StateCopy } from "../lib/state-copy";
import { fillProfileNameIfMissing } from "../lib/signup-name";
import { onboardingSummaryLine } from "../lib/onboarding-summary";
import {
  ONBOARDING_ABOUT_YOU_QUESTION,
  ONBOARDING_SKIP_LABEL,
} from "../lib/onboarding-copy";
import {
  insertRecipientWithOccasions,
  sanitizeUnreviewedOccasions,
  startProfileSynthesis,
  withBirthdayOccasion,
} from "../lib/recipient-save";
import { showSnackbar } from "../components/GlobalSnackbar";
import {
  isCrisisSafetyKind,
  sanitizeExtractedBirthday,
  SAFETY_DECLINED_FALLBACK_MESSAGE,
} from "./use-conversation-flow";
import type { ExtractedData, SafetyKind } from "./use-conversation-flow";

export type OnboardingPhase =
  "hello" | "name" | "about" | "person" | "next" | "saved";

export type OnboardingMessage = {
  id: string;
  role: "user" | "assistant";
  /** What the user sees. */
  text: string;
  /** The "what I have so far" card shown under a summary turn. */
  summary?: string;
};

type ApiMessage = { role: "user" | "assistant"; content: string };

type ConversationReply = {
  reply?: string;
  shouldShowNextStepButton?: boolean;
  conversationContext?: { name?: string | null } | null;
  safety_declined?: boolean;
  safety_kind?: SafetyKind;
  message?: string;
};

type ExtractReply = ExtractedData & {
  extractedData?: ExtractedData;
  safety_declined?: boolean;
  safety_kind?: SafetyKind;
  message?: string;
};

// The server rejects a longer aboutGiver outright, which would fail every turn.
export const ABOUT_GIVER_MAX_CHARS = 2000;

export const NAME_QUESTION = "Lovely to meet you. What should I call you?";
const TURN_ERROR = "Sorry, I hit an error sending that.";

let nextId = 0;
function messageId(): string {
  nextId += 1;
  return `onboarding-${Date.now()}-${nextId}`;
}

function summaryHeading(name: string): string {
  return `Here’s what I have for ${name} so far. Tell me if anything’s off.`;
}

/**
 * Runs the opening conversation. The about-you answer is sent alongside every
 * turn as `aboutGiver`, never as a message, so the conversation sent to the
 * onboarding prompt holds only the exchange about the first person; the
 * name and about-you exchanges are shown in the chat but kept out of it.
 */
export function useOnboardingFlow(userId: string, savedFirstName: string) {
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<OnboardingPhase>("hello");
  const [giverName, setGiverName] = useState(savedFirstName);
  const [prefix, setPrefix] = useState<OnboardingMessage[]>([]);
  const [aboutGiver, setAboutGiver] = useState<string | null>(null);
  // Each entry pairs what the prompt sees with what the chat shows: a
  // summary turn is shown as the fixed heading plus the card, not the model's
  // own sentence, which can come back filtered out or empty.
  const [turns, setTurns] = useState<
    { api: ApiMessage; shown: OnboardingMessage }[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [failedTurn, setFailedTurn] = useState<"reply" | "extract" | null>(
    null
  );
  const [personName, setPersonName] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ExtractedData | null>(null);
  const [crisisMessage, setCrisisMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [savedRecipientId, setSavedRecipientId] = useState<string | null>(null);
  // Refs, not state: two taps in one frame both see the same render's state.
  const saving = useRef(false);
  const aboutAnswered = useRef(false);
  // Set once a reply comes back unrefused, which means the server screened
  // the about-you answer and let it through. Until then a refusal may be
  // about that answer, and the answer stays out of the giver profile.
  const aboutPassed = useRef(false);

  const messages: OnboardingMessage[] = [
    ...prefix,
    ...turns.map((turn) => turn.shown),
  ];
  const userTurnCount = turns.filter((t) => t.api.role === "user").length;
  // Only a summary that is still the latest turn can be confirmed: a
  // correction sent after it reopens the conversation.
  const latest = turns[turns.length - 1];
  const canConfirm =
    phase === "person" &&
    !isLoading &&
    extracted !== null &&
    latest?.shown.summary !== undefined;

  function begin() {
    if (giverName) {
      setPrefix([aboutQuestion()]);
      setPhase("about");
    } else {
      setPrefix([{ id: messageId(), role: "assistant", text: NAME_QUESTION }]);
      setPhase("name");
    }
  }

  function aboutQuestion(): OnboardingMessage {
    return {
      id: messageId(),
      role: "assistant",
      text: ONBOARDING_ABOUT_YOU_QUESTION,
    };
  }

  async function answerName(raw: string) {
    const first = raw.trim();
    if (!first) return;
    setGiverName(first);
    setPrefix((prev) => [
      ...prev,
      { id: messageId(), role: "user", text: first },
      aboutQuestion(),
    ]);
    setPhase("about");
    // The name only personalizes the greeting copy from here on, so a failed
    // write is reported rather than blocking the conversation.
    try {
      if (await fillProfileNameIfMissing(userId, { first, last: "" })) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.profile(userId),
        });
      }
    } catch (error) {
      Sentry.captureException(error, {
        tags: { flow: "onboarding", step: "save_name" },
      });
    }
  }

  async function answerAboutYou(raw: string | null) {
    if (aboutAnswered.current) return;
    aboutAnswered.current = true;
    aboutPassed.current = false;
    const answer = raw?.trim().slice(0, ABOUT_GIVER_MAX_CHARS) || null;
    setAboutGiver(answer);
    setPrefix((prev) => [
      ...prev,
      { id: messageId(), role: "user", text: answer ?? ONBOARDING_SKIP_LABEL },
    ]);
    setPhase("person");
    await runTurn([], answer);
  }

  // Same profile writes the about-you textarea made before the conversation
  // replaced it: the raw text, its extracted summary, then the synthesized
  // giver profile. None of it blocks the conversation.
  async function saveGiverProfile(description: string) {
    try {
      const { data } = await supabase.functions.invoke(
        "extract-user-preferences",
        { body: { text: description } }
      );
      await upsertUserPreferences(userId, {
        user_description: description,
        ...(data?.user_summary ? { user_summary: data.user_summary } : {}),
      });
      void supabase.functions
        .invoke("synthesize-giver-profile", { body: { userId } })
        .catch(() => {});
    } catch (error) {
      Sentry.captureException(error, {
        tags: { flow: "onboarding", step: "save_about_you" },
      });
    }
  }

  // Until a reply has come back, a refusal may be about the about-you
  // answer: ask that question again. Once it has passed, a refusal is about
  // the person: start them over from BeGifted's opening question.
  function stopForSafety(
    message: string,
    kind: SafetyKind,
    history: { api: ApiMessage; shown: OnboardingMessage }[],
    aboutYouRefused: boolean
  ) {
    setExtracted(null);
    setPersonName(null);
    setFailedTurn(null);
    if (aboutYouRefused) {
      setTurns([]);
      setAboutGiver(null);
      aboutAnswered.current = false;
      setPrefix((prev) => [...prev.slice(0, -1)]);
      setPhase("about");
    } else {
      setTurns(history[0]?.api.role === "assistant" ? history.slice(0, 1) : []);
    }
    if (isCrisisSafetyKind(kind)) {
      setCrisisMessage(message);
    } else {
      showSnackbar(message);
    }
  }

  async function runTurn(
    history: { api: ApiMessage; shown: OnboardingMessage }[],
    about: string | null
  ) {
    setTurns(history);
    setIsLoading(true);
    setFailedTurn(null);
    try {
      const { data, error } = await invokeWithRetry<ConversationReply>(
        "recipient-conversation",
        {
          body: {
            action: "conversation",
            conversationType: "onboarding",
            messages: history.map((turn) => turn.api),
            aboutGiver: about,
          },
        }
      );
      if (error) throw error;
      if (data?.safety_declined) {
        stopForSafety(
          data.message ?? data.reply ?? SAFETY_DECLINED_FALLBACK_MESSAGE,
          data.safety_kind ?? "generic",
          history,
          !aboutPassed.current
        );
        return;
      }
      if (!aboutPassed.current) {
        aboutPassed.current = true;
        if (about) void saveGiverProfile(about);
      }

      const reply = data?.reply?.trim() || "I understand. Tell me more.";
      const name = data?.conversationContext?.name?.trim() || null;
      if (name) setPersonName(name);
      const api: ApiMessage = { role: "assistant", content: reply };

      if (!data?.shouldShowNextStepButton) {
        setExtracted(null);
        setTurns([
          ...history,
          { api, shown: { id: messageId(), role: "assistant", text: reply } },
        ]);
        return;
      }

      const ready = [...history.map((turn) => turn.api), api];
      const fields = await extract(ready, history);
      if (fields === "stopped") return;
      if (fields === "failed") {
        // The reply landed but the card couldn't be built: keep the reply
        // out of the chat so Try again redoes the whole summary turn.
        setFailedTurn("reply");
        return;
      }
      if (fields === "incomplete") {
        // Extraction found no name or relationship, so retrying would only
        // repeat it. Show the reply as an ordinary turn and let the user say
        // more; the next ready turn builds the card.
        setExtracted(null);
        setTurns([
          ...history,
          { api, shown: { id: messageId(), role: "assistant", text: reply } },
        ]);
        return;
      }
      const summaryName = fields.name?.trim() || name || "them";
      setExtracted(fields);
      setPersonName(summaryName);
      setTurns([
        ...history,
        {
          api,
          shown: {
            id: messageId(),
            role: "assistant",
            text: summaryHeading(summaryName),
            summary: onboardingSummaryLine(fields),
          },
        },
      ]);
    } catch (error) {
      reportError(error, "conversation");
      setFailedTurn("reply");
    } finally {
      setIsLoading(false);
    }
  }

  async function extract(
    conversation: ApiMessage[],
    history: { api: ApiMessage; shown: OnboardingMessage }[]
  ): Promise<ExtractedData | "stopped" | "failed" | "incomplete"> {
    try {
      const { data, error } = await invokeWithRetry<ExtractReply>(
        "recipient-conversation",
        {
          body: {
            action: "extract",
            conversationType: "onboarding",
            messages: conversation,
          },
        }
      );
      if (error) throw error;
      if (data?.safety_declined) {
        // Extract doesn't send the about-you answer, so this is about the
        // person: never a reason to ask about the user again.
        stopForSafety(
          data.message ?? SAFETY_DECLINED_FALLBACK_MESSAGE,
          data.safety_kind ?? "generic",
          history,
          false
        );
        return "stopped";
      }
      const raw = data?.extractedData ?? data;
      if (!raw?.name || !raw.relationship_type) return "incomplete";
      return sanitizeExtractedBirthday(raw);
    } catch (error) {
      reportError(error, "extract");
      return "failed";
    }
  }

  function reportError(error: unknown, action: string) {
    console.error(`Onboarding ${action} failed:`, error);
    if (isBackgroundCancelledFetch(error)) return;
    Sentry.captureException(error, {
      tags: {
        flow: "onboarding",
        edge_function: "recipient-conversation",
        action,
        conversationType: "onboarding",
      },
    });
  }

  async function sendMessage(raw: string) {
    const text = raw.trim();
    if (!text || isLoading) return;
    if (phase === "name") return answerName(text);
    if (phase === "about") return answerAboutYou(text);
    if (phase !== "person") return;
    await runTurn(
      [
        ...turns,
        {
          api: { role: "user", content: text },
          shown: { id: messageId(), role: "user", text },
        },
      ],
      aboutGiver
    );
  }

  function retry() {
    if (isLoading || !failedTurn) return;
    void runTurn(turns, aboutGiver);
  }

  async function save() {
    if (!extracted || saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setSaveError(false);
    try {
      // A retry after the person was written only retries the flag, so a
      // failed flag write can't add the same person twice.
      let recipientId = savedRecipientId;
      let unsavedMoments = false;
      if (!recipientId) {
        const result = await insertRecipientWithOccasions(
          userId,
          {
            ...extracted,
            occasions: withBirthdayOccasion(
              sanitizeUnreviewedOccasions(extracted.occasions),
              extracted.birthday
            ),
          },
          null,
          "onboarding"
        );
        recipientId = result.recipientId;
        unsavedMoments = result.unsavedMoments;
        setSavedRecipientId(recipientId);
        void startProfileSynthesis(recipientId, extracted.name || "them");
      }
      await upsertUserPreferences(userId, { onboarding_completed: true });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.userPreferences(userId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.recipients(userId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.occasions(userId),
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (unsavedMoments) showSnackbar(StateCopy.saveFailed("their moments"));
      setPhase("saved");
    } catch (error) {
      console.error("Onboarding save failed:", error);
      Sentry.captureException(error, {
        tags: { flow: "onboarding", step: "save" },
      });
      setSaveError(true);
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return {
    phase,
    giverName,
    messages,
    isLoading,
    canRetry: failedTurn !== null && !isLoading,
    turnErrorText: TURN_ERROR,
    canConfirm,
    personName,
    extracted,
    summaryLine: extracted ? onboardingSummaryLine(extracted) : "",
    crisisMessage,
    isSaving,
    saveError,
    hasPersonTurns: userTurnCount > 0,
    begin,
    sendMessage,
    skipAboutYou: () => void answerAboutYou(null),
    retry,
    confirm: () => setPhase("next"),
    save,
    closeCrisis: () => setCrisisMessage(null),
  };
}
