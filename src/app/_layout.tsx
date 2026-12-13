import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/lib/theme";

/** Shown on the public Netlify copy: this is a hackathon prototype, not a Bilt product. */
function DemoBanner() {
  const insets = useSafeAreaInsets();
  if (process.env.EXPO_PUBLIC_DEMO_BANNER !== "1") return null;
  return (
    <View style={{ paddingTop: insets.top + 4, paddingBottom: 6, backgroundColor: "#FFF4CC", alignItems: "center" }} accessibilityRole="alert">
      <Text style={{ color: "#5C4600", fontSize: 12, fontWeight: "700" }}>eeg/hack prototype, not a Bilt product</Text>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style="dark" />
        <DemoBanner />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="concierge" options={{ presentation: "modal" }} />
          <Stack.Screen name="account" options={{ presentation: "modal" }} />
        </Stack>
      </View>
    </SafeAreaProvider>
  );
}
