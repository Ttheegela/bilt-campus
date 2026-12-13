// Landing page for a friend's invite link: /join?ref=BC-XXXXXXXX. No inviter name is shown or looked up.
// The code rides along to onboarding, which records the join on the server.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { Button, Card, Screen } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Me } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

const POINTS = [
  { icon: "home-outline", text: "Rent you pay through Bilt builds your credit." },
  { icon: "card-outline", text: "A secured Bilt Blue card on day one. International students: passport and I-20, no SSN." },
  { icon: "pricetag-outline", text: "Students: deals at businesses near campus." },
] as const;

export default function Join() {
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const me = useApi<Me>("/api/me");
  const signedUp = !!me.data;

  return (
    <Screen>
      <Text style={type.small}>Bilt Campus</Text>
      <Text style={[type.hero, { marginTop: space.sm }]}>A friend invited you</Text>
      <Text style={[type.dim, { marginTop: 4 }]}>Join Bilt Campus to build credit from rent. Students and non-students welcome.</Text>

      <Card style={{ marginTop: space.lg, gap: space.md }}>
        {POINTS.map((p) => (
          <View key={p.icon} style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
            <Ionicons name={p.icon} size={20} color={colors.good} />
            <Text style={[type.body, { flex: 1 }]}>{p.text}</Text>
          </View>
        ))}
      </Card>

      <View style={{ marginTop: space.lg, gap: space.sm }}>
        {signedUp ? (
          <>
            <Text style={type.dim}>You already have Bilt Campus on this device.</Text>
            <Button label="Open Bilt Campus" onPress={() => router.replace("/")} />
          </>
        ) : (
          <Button
            label="Join Bilt Campus"
            icon="school"
            disabled={me.loading}
            onPress={() => router.push(ref ? { pathname: "/onboarding", params: { ref } } : "/onboarding")}
          />
        )}
      </View>
    </Screen>
  );
}
