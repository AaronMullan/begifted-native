import { Image, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { PrimaryCta } from "../PrimaryCta";
import BrandMark from "../BrandMark";
import BrandWordmark from "../BrandWordmark";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { Spacing } from "../../lib/spacing";

const PHOTO = require("../../assets/images/onboarding-hello.jpg");

type OnboardingHelloProps = {
  firstName: string;
  onStart: () => void;
  topInset: number;
  bottomInset: number;
};

// Figma "Step 1 · Hello" (7148:10715): full-bleed photo with the brand over
// it, the greeting, and one CTA. No progress bar on this step.
const OnboardingHello: React.FC<OnboardingHelloProps> = ({
  firstName,
  onStart,
  topInset,
  bottomInset,
}) => {
  const greeting = firstName
    ? `Hi ${firstName}. I’m BeGifted.`
    : "Hi. I’m BeGifted.";

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scroll}
        bounces={false}
      >
        <View style={styles.photoWrap}>
          <Image
            source={PHOTO}
            style={styles.photo}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
          <View style={[styles.brand, { top: topInset + 8 }]}>
            <BrandMark size={29} />
            <BrandWordmark height={10.7} />
          </View>
        </View>
        <View style={styles.welcome}>
          <Text style={styles.headline} accessibilityRole="header">
            {greeting}
          </Text>
          <Text style={styles.body}>
            I remember the people you love and the moments that matter, and I
            have the right gift ready before you have to think about it.
          </Text>
          <Text style={styles.noForms}>No forms.</Text>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: bottomInset + 24 }]}>
        <PrimaryCta label="Let’s start" onPress={onStart} fullWidth />
      </View>
    </View>
  );
};

export default OnboardingHello;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
  },
  photoWrap: {
    // The frame's photo is 402×420 on a 402pt-wide screen.
    aspectRatio: 402 / 420,
    width: "100%",
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  brand: {
    position: "absolute",
    left: Spacing.screenGutter,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  welcome: {
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 30,
    gap: 12,
  },
  headline: {
    ...Typography.openingGreeting,
    color: Colors.brand.darkTeal,
  },
  body: {
    ...Typography.openingLead,
    color: Colors.brand.darkTeal,
  },
  noForms: {
    ...Typography.openingAccent,
    color: Colors.brand.gold,
  },
  footer: {
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 16,
  },
});
