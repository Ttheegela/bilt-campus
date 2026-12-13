// Landing page for a friend's invite link: /join?ref=BC-XXXXXXXX. No inviter name is shown or looked up.
// The code rides along to onboarding, which records the join on the server.
import { CreditCard, GraduationCap, KeyRound, TicketPercent } from "lucide-react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { Button, IconTile, OutlinedCard, Screen } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Me } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

const POINTS = [
  { icon: KeyRound, text: "Rent you pay through Bilt builds your credit." },
  { icon: CreditCard, text: "A secured Bilt Blue card on day one. International students: passport and I-20, no SSN." },
  { icon: TicketPercent, text: "Students: deals at businesses near campus." },
];

export default function Join() {
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const me = useApi<Me>("/api/me");
  const signedUp = !!me.data;

  return (
    <Screen>
      <Text style={type.small}>Bilt Campus</Text>
      <Text style={[type.display, { marginTop: space.sm }]}>A friend invited you</Text>
      <Text style={[type.dim, { marginTop: 4 }]}>Join Bilt Campus to build credit from rent. Students and non-students welcome.</Text>

      <OutlinedCard style={{ marginTop: space.xl, gap: space.lg }}>
        {POINTS.map((p) => (
          <View key={p.text} style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
            <IconTile icon={p.icon} color={colors.gold} />
            <Text style={[type.body, { flex: 1 }]}>{p.text}</Text>
          </View>
        ))}
      </OutlinedCard>

      <View style={{ marginTop: space.lg, gap: space.sm }}>
        {signedUp ? (
          <>
            <Text style={type.dim}>You already have Bilt Campus on this device.</Text>
            <Button label="Open Bilt Campus" onPress={() => router.replace("/")} />
          </>
        ) : (
          <Button
            label="Join Bilt Campus"
            icon={GraduationCap}
            disabled={me.loading}
            onPress={() => router.push(ref ? { pathname: "/onboarding", params: { ref } } : "/onboarding")}
          />
        )}
      </View>
    </Screen>
  );
}
