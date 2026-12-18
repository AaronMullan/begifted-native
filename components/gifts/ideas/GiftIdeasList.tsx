import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type {
  GiftFeedbackAction,
  GiftSuggestionsData,
  RemovedGiftSuggestion,
} from "../../../lib/api/gifts";
import { backfillScopeKey } from "../../../lib/api/gifts";
import type { Occasion } from "../../../lib/api/occasions";
import type { GiftSuggestion } from "../../../types/recipient";
import {
  useRetryBackfillNow,
  useRetryStalledBackfill,
  useSubmitGiftFeedback,
  useUndoGiftFeedback,
} from "../../../hooks/use-submit-gift-feedback";
import { showSnackbar } from "../../GlobalSnackbar";
import { StateCopy } from "../../../lib/state-copy";
import { partitionSuggestions } from "../partition";
import CompactIdeaRow from "./CompactIdeaRow";
import FindingIdeaRow from "./FindingIdeaRow";
import IdeaFollowUp from "./IdeaFollowUp";
import OpenIdeaCard from "./OpenIdeaCard";
import RemovedIdeaRow from "./RemovedIdeaRow";
import { FOLLOW_UPS, occasionPhrase } from "./idea-copy";

type GiftIdeasListProps = {
  recipientId: string;
  data: GiftSuggestionsData;
  /** Recipient first name; empty when it hasn't loaded. */
  recipientName: string;
  /** The recipient's occasions, to name the one a chosen gift is for. */
  occasions: Occasion[];
  /** When set, only this occasion's ideas show and feedback is filed to it. */
  occasionId?: string | null;
  /** Called when an idea is opened, so the host can bring it into view. */
  onOpenIdea?: () => void;
};

/** Oldest first, so a replacement lands at the end of the list, in the place
 * its "Finding another idea" row was holding. */
const byArrival = (a: GiftSuggestion, b: GiftSuggestion) =>
  a.generated_at.localeCompare(b.generated_at);

/**
 * The ideas in play for one list: the open idea first, the rest as compact
 * rows in their own order, then each just-removed idea with the row holding
 * its place. Renders nothing when the list has neither; the host shows the
 * empty states.
 */
const GiftIdeasList: React.FC<GiftIdeasListProps> = ({
  recipientId,
  data,
  recipientName,
  occasions,
  occasionId = null,
  onOpenIdea,
}) => {
  // `undefined`: the default idea is open. `null`: none is, after the open
  // one was removed. A string: the idea the giver opened.
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  // The removed idea whose optional question is showing.
  const [followUpId, setFollowUpId] = useState<string | null>(null);
  const submit = useSubmitGiftFeedback();
  const undo = useUndoGiftFeedback();

  const { active, pendingSlots, pendingStalled } = partitionSuggestions(
    data.suggestions,
    occasionId,
    data.scopes[backfillScopeKey(recipientId, occasionId)]
  );
  useRetryStalledBackfill(
    recipientId,
    occasionId,
    pendingSlots > 0 && pendingStalled
  );
  const { retry, coolingDown } = useRetryBackfillNow(recipientId, occasionId);

  const ideas = [...active].sort(byArrival);
  const chosen = ideas.find((s) => s.chosen);
  const open =
    openId === null
      ? null
      : (ideas.find((s) => s.id === openId) ?? chosen ?? ideas[0] ?? null);
  const rest = ideas.filter((s) => s.id !== open?.id);

  // Each empty slot belongs to one of the latest removals in this list.
  const removedHere = data.removed
    .filter((s) => !occasionId || s.occasion_id === occasionId)
    .sort((a, b) => b.removed_at.localeCompare(a.removed_at));
  const waiting: RemovedGiftSuggestion[] = removedHere
    .slice(0, pendingSlots)
    .reverse();
  const unpairedSlots = pendingSlots - waiting.length;
  // A replacement can land within seconds. The removed idea stays until its
  // question is answered or skipped, so a note being typed is not lost.
  const answering = removedHere.find(
    (s) => s.id === followUpId && !waiting.some((w) => w.id === s.id)
  );
  const removed = answering ? [answering, ...waiting] : waiting;

  const feedbackOccasion = (s: GiftSuggestion) =>
    occasionId ?? s.occasion_id ?? null;

  const handleFeedback = (s: GiftSuggestion, action: GiftFeedbackAction) => {
    const removes = action !== "keep_in_mix" && action !== "chose";
    if (removes) {
      setOpenId(null);
      setFollowUpId(FOLLOW_UPS[action] ? s.id : null);
    }
    submit.mutate(
      {
        recipientId,
        giftSuggestionId: s.id,
        occasionId: feedbackOccasion(s),
        action,
      },
      {
        onError: () => {
          showSnackbar(StateCopy.saveFailed("that"));
          if (removes) {
            setOpenId(s.id);
            setFollowUpId(null);
          }
        },
      }
    );
  };

  const handleFollowUp = (s: RemovedGiftSuggestion, notes: string) => {
    setFollowUpId(null);
    // Its own action, so the note reads as free text and not as a second
    // removal.
    submit.mutate(
      {
        recipientId,
        giftSuggestionId: s.id,
        occasionId: feedbackOccasion(s),
        action: "gift_feedback",
        notes,
      },
      { onError: () => showSnackbar(StateCopy.saveFailed("your note")) }
    );
  };

  const handleUndoRemoval = (s: RemovedGiftSuggestion) => {
    setFollowUpId(null);
    setOpenId(s.id);
    undo.mutate({ kind: "removal", suggestion: s });
  };

  if (ideas.length === 0 && pendingSlots === 0) return null;

  const finding = (key: string) => (
    <FindingIdeaRow
      key={key}
      recipientName={recipientName}
      failed={pendingStalled}
      onRetry={retry}
      retryDisabled={coolingDown}
    />
  );

  return (
    <View style={styles.list}>
      {open && (
        <OpenIdeaCard
          key={open.id}
          suggestion={open}
          occasionId={occasionId}
          occasionName={occasionPhrase(
            occasions.find((o) => o.id === feedbackOccasion(open)),
            recipientName
          )}
          onFeedback={(action) => handleFeedback(open, action)}
          onUndoChoice={() =>
            undo.mutate({
              kind: "choice",
              suggestion: open,
              occasionId: feedbackOccasion(open),
            })
          }
          busy={submit.isPending || undo.isPending}
        />
      )}
      {rest.map((s) => (
        <CompactIdeaRow
          key={s.id}
          suggestion={s}
          steppedBack={!!chosen}
          onPress={() => {
            setOpenId(s.id);
            onOpenIdea?.();
          }}
        />
      ))}
      {removed.map((s) => {
        const followUp =
          followUpId === s.id ? FOLLOW_UPS[s.removed_action] : undefined;
        return (
          <View key={s.id} style={styles.list}>
            <RemovedIdeaRow
              suggestion={s}
              onUndo={() => handleUndoRemoval(s)}
              undoDisabled={undo.isPending || s === answering}
            />
            {followUp && (
              <IdeaFollowUp
                copy={followUp}
                onSend={(notes) => handleFollowUp(s, notes)}
                onSkip={() => setFollowUpId(null)}
              />
            )}
            {s !== answering && finding(`finding-${s.id}`)}
          </View>
        );
      })}
      {Array.from({ length: unpairedSlots }, (_, i) => finding(`finding-${i}`))}
    </View>
  );
};

export default GiftIdeasList;

const styles = StyleSheet.create({
  list: {
    gap: 12,
  },
});
