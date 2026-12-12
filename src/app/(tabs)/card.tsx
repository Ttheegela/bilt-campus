import { router } from "expo-router";
import { Text } from "react-native";
import { Button, Card, Screen, SectionHeader } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Me } from "@/lib/types";
import { space, type } from "@/lib/theme";

export default function CardTab() {
  const me = useApi<Me>("/api/me");
  const card = me.data?.card;
  return (
    <Screen>
      <Text style={type.hero}>Secured Bilt Blue</Text>
      <SectionHeader title={card?.status === "approved" ? "Your card" : "Get a card on day one"} />
      <Card style={{ gap: space.md }}>
        {card?.status === "approved" ? (
          card.reasons.reasons.map((r) => (
            <Text key={r} style={type.body}>
              {r}
            </Text>
          ))
        ) : (
          <>
            <Text style={type.dim}>Your deposit sets your limit. Pay on time and Bilt's bank reviews you for an unsecured card.</Text>
            <Button label="Start" onPress={() => router.push("/onboarding")} />
          </>
        )}
      </Card>
    </Screen>
  );
}
