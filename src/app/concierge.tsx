import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, Text } from "react-native";
import { Card, Screen } from "@/components/ui";
import { colors, TAP, type } from "@/lib/theme";

export default function Concierge() {
  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={{ width: TAP, height: TAP, justifyContent: "center" }} accessibilityLabel="Close">
        <Ionicons name="close" size={26} color={colors.text} />
      </Pressable>
      <Text style={type.hero}>Concierge</Text>
      <Card style={{ marginTop: 16 }}>
        <Text style={type.dim}>Ask about your rent, card or deals near campus. Coming in the next build.</Text>
      </Card>
    </Screen>
  );
}
