import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { Button, Text, TextInput } from "react-native-paper";
import { MaterialIcons } from "@expo/vector-icons";
import BrandMark from "../BrandMark";
import OnboardingSummaryCard from "./OnboardingSummaryCard";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { Spacing } from "../../lib/spacing";
import type { OnboardingMessage } from "../../hooks/use-onboarding-flow";

type OnboardingChatProps = {
  messages: OnboardingMessage[];
  isLoading: boolean;
  placeholder: string;
  onSend: (text: string) => void;
  /** Shown above the input, e.g. "Skip for now" or "Looks right". */
  aboveInput?: React.ReactNode;
  errorText?: string;
  onRetry?: () => void;
  bottomInset: number;
  maxLength?: number;
};

// Within this of the end, the user counts as reading the newest message.
const FOLLOW_THRESHOLD = 40;

const OnboardingChat: React.FC<OnboardingChatProps> = ({
  messages,
  isLoading,
  placeholder,
  onSend,
  aboveInput,
  errorText,
  onRetry,
  bottomInset,
  maxLength,
}) => {
  const [draft, setDraft] = useState("");
  // Paper's multiline input keeps the height of its longest text after being
  // cleared; remounting it after each send returns it to one line.
  const [sentCount, setSentCount] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const canSend = draft.trim().length > 0 && !isLoading;

  // False only while the user has scrolled back to reread, so a resize
  // doesn't pull them away from what they were reading.
  const followsLatest = useRef(true);

  function scrollToLatest() {
    scrollRef.current?.scrollToEnd({ animated: true });
  }

  function onNewContent() {
    followsLatest.current = true;
    scrollToLatest();
  }

  // The viewport resizes on its own when the keyboard or the footer does (the
  // input remounting after a send, "Looks right" arriving), and a scroll
  // measured against the old viewport stops short of the newest message.
  function onViewportResize() {
    if (followsLatest.current) scrollToLatest();
  }

  // Read only when a drag or its momentum ends: scroll events also fire
  // mid-resize, when the distance to the end says nothing about intent.
  function onUserScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const distanceFromEnd =
      contentSize.height - layoutMeasurement.height - contentOffset.y;
    followsLatest.current = distanceFromEnd <= FOLLOW_THRESHOLD;
  }

  function send() {
    if (!canSend) return;
    onSend(draft);
    setDraft("");
    setSentCount((count) => count + 1);
  }

  return (
    <View style={styles.flex}>
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={styles.chat}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onContentSizeChange={onNewContent}
        onLayout={onViewportResize}
        onScrollEndDrag={onUserScrollEnd}
        onMomentumScrollEnd={onUserScrollEnd}
      >
        {messages.map((message) =>
          message.role === "assistant" ? (
            <View key={message.id} style={styles.assistantRow}>
              <View style={styles.mark}>
                <BrandMark size={23} />
              </View>
              <View style={[styles.bubble, styles.assistantBubble]}>
                <Text style={styles.assistantText}>{message.text}</Text>
                {message.summary ? (
                  <OnboardingSummaryCard summary={message.summary} />
                ) : null}
              </View>
            </View>
          ) : (
            <View key={message.id} style={styles.userRow}>
              <View style={[styles.bubble, styles.userBubble]}>
                <Text style={styles.userText}>{message.text}</Text>
              </View>
            </View>
          )
        )}
        {isLoading ? (
          <View
            style={styles.assistantRow}
            accessible
            accessibilityLabel="BeGifted is typing"
          >
            <View style={styles.mark}>
              <BrandMark size={23} />
            </View>
            <View style={[styles.bubble, styles.assistantBubble, styles.dots]}>
              {[0.4, 0.65, 0.9].map((opacity) => (
                <View key={opacity} style={[styles.dot, { opacity }]} />
              ))}
            </View>
          </View>
        ) : null}
        {errorText && onRetry ? (
          <View style={styles.assistantRow}>
            <View style={styles.mark}>
              <BrandMark size={23} />
            </View>
            <View style={[styles.bubble, styles.assistantBubble]}>
              <Text style={styles.assistantText}>{errorText}</Text>
              <Button
                mode="text"
                onPress={onRetry}
                textColor={Colors.brand.darkTeal}
                style={styles.retry}
              >
                Try again
              </Button>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: bottomInset }]}>
        {aboveInput}
        <View style={styles.inputBar}>
          <TextInput
            key={sentCount}
            autoFocus={sentCount > 0}
            mode="flat"
            dense
            value={draft}
            onChangeText={setDraft}
            maxLength={maxLength}
            placeholder={placeholder}
            placeholderTextColor={Colors.brand.mediumTeal}
            multiline
            style={styles.input}
            contentStyle={styles.inputContent}
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            underlineStyle={styles.noUnderline}
            textColor={Colors.brand.darkTeal}
            accessibilityLabel={placeholder}
          />
          <Pressable
            onPress={send}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={[styles.send, !canSend && styles.sendDisabled]}
          >
            <MaterialIcons name="arrow-upward" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </View>
  );
};

export default OnboardingChat;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  chat: {
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 24,
    paddingBottom: 16,
    gap: 14,
  },
  assistantRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  mark: {
    width: 13,
    alignItems: "center",
  },
  userRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingLeft: 48,
  },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: 16,
    flexShrink: 1,
  },
  assistantBubble: {
    flex: 1,
    backgroundColor: "rgba(255, 255, 255, 0.6)",
    paddingVertical: 12,
    gap: 10,
  },
  userBubble: {
    backgroundColor: Colors.brand.darkTeal,
    paddingVertical: 10,
  },
  assistantText: {
    ...Typography.chatBubble,
    color: Colors.brand.darkTeal,
  },
  userText: {
    ...Typography.chatBubble,
    color: "#FFFFFF",
  },
  dots: {
    flex: 0,
    flexDirection: "row",
    gap: 5,
    paddingVertical: 14,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: Colors.brand.mediumTeal,
  },
  retry: {
    alignSelf: "flex-start",
    marginLeft: -12,
  },
  footer: {
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 8,
    gap: 12,
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    minHeight: 55,
    backgroundColor: "#FFFFFF",
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: "rgba(94, 136, 150, 0.5)",
    paddingVertical: 6,
    paddingRight: 6,
    // Paper's flat input insets its text by 14 on its own; with this the
    // text starts at the design's 18.
    paddingLeft: 4,
  },
  input: {
    flex: 1,
    backgroundColor: "transparent",
    maxHeight: 140,
  },
  noUnderline: {
    display: "none",
  },
  inputContent: {
    paddingHorizontal: 0,
    paddingTop: 10,
    paddingBottom: 10,
    minHeight: 40,
    ...Typography.chatInput,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.brand.darkTeal,
    alignItems: "center",
    justifyContent: "center",
  },
  sendDisabled: {
    opacity: 0.5,
  },
});
