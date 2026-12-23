import { Stack } from "expo-router";
import { StyleSheet, View } from "react-native";
import GradientBackground from "../../../components/GradientBackground";

export default function SettingsLayout() {
  return (
    <View style={styles.root}>
      <GradientBackground />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "none",
          contentStyle: { backgroundColor: "transparent" },
        }}
      >
        {/* Opened from Home, About You's back button returns to Home; the
            swipe would pop to the Settings list beneath instead. */}
        <Stack.Screen
          name="gifting"
          options={({ route }) => ({
            gestureEnabled:
              (route.params as { from?: string } | undefined)?.from !== "home",
          })}
        />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
