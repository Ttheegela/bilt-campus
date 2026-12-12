// Secured Bilt Blue: the limit and its reasons (written by code), the path to unsecured, the opt-in upgrade ladder,
// the member's real Bilt card summary, and "delete my data".
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Text, View } from "react-native";
import { Button, Card, Row, Screen, SectionHeader, Skeleton, SourceBadge } from "@/components/ui";
import { del, invalidate, useApi } from "@/lib/api";
import type { BiltHome, Me } from "@/lib/types";
import { colors, radius, space, type } from "@/lib/theme";

interface CardStatus {
  card: { depositLabel: string; limitLabel: string; reasons: { reasons: string[]; nextStep: string } } | null;
  ladder: { stage: string; remaining: string[] };
}

// Annual fees from bilt.com/card (checked Dec 12, 2026).
const LADDER = [
  { name: "Bilt Blue", fee: "No annual fee", note: "Where every student starts. Secured first, then unsecured." },
  { name: "Bilt Obsidian", fee: "$95 a year", note: "Optional upgrade if eligible and you want the fee." },
  { name: "Bilt Palladium", fee: "$495 a year", note: "Optional upgrade if eligible and you want the fee." },
];

const DOC_LABEL: Record<string, string> = { passport: "Passport", i20: "Form I-20", us_drivers_license: "Driver's license" };

export default function CardTab() {
  const me = useApi<Me>("/api/me");
  const status = useApi<CardStatus>(me.data ? "/api/card/status" : null);
  const home = useApi<BiltHome>("/api/bilt/home");
  const [deleting, setDeleting] = useState(false);
  const card = status.data?.card;

  async function deleteData() {
    const go = async () => {
      setDeleting(true);
      try {
        await del("/api/me");
        invalidate();
        router.replace("/");
      } finally {
        setDeleting(false);
      }
    };
    const msg = "This deletes your Bilt Campus profile, consents, card application and Rental Passport. If a card was opened, the law requires keeping the document record for 5 years.";
    if (Platform.OS === "web") {
      if (window.confirm(msg)) await go();
    } else {
      Alert.alert("Delete my data?", msg, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: go },
      ]);
    }
  }

  return (
    <Screen>
      <Text style={type.hero}>Secured Bilt Blue</Text>

      <LinearGradient colors={["#2A2C33", "#121317"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ marginTop: space.lg, borderRadius: radius.xl, padding: space.xl, height: 200, justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={[type.heading, { letterSpacing: 2 }]}>BILT BLUE</Text>
          <Text style={type.small}>{card ? "Secured" : "Not opened"}</Text>
        </View>
        <View>
          <Text style={type.small}>Limit</Text>
          <Text style={[type.hero, { fontSize: 36 }]}>{card ? card.limitLabel : "—"}</Text>
          <Text style={type.small}>{card ? `${card.depositLabel} deposit, held separately` : "Your deposit sets your limit"}</Text>
        </View>
      </LinearGradient>

      {!me.loading && !me.data ? (
        <Card style={{ marginTop: space.lg, gap: space.md }}>
          <Text style={type.dim}>Open a secured card on day one with your passport and I-20, no SSN needed.</Text>
          <Button label="Join as a student" onPress={() => router.push("/onboarding")} />
        </Card>
      ) : null}

      {me.data && !card && !status.loading ? (
        <Card style={{ marginTop: space.lg, gap: space.md }}>
          <Text style={type.dim}>{me.data.card?.status === "declined" ? "Your last application wasn't approved yet. The reasons are below." : "You haven't opened your card yet."}</Text>
          {me.data.card?.status === "declined" ? me.data.card.reasons.reasons.map((r) => <Text key={r} style={type.body}>• {r}</Text>) : null}
          <Button label="Finish onboarding" onPress={() => router.push("/onboarding")} />
        </Card>
      ) : null}

      {card ? (
        <>
          <SectionHeader title="Why this limit" subtitle="Decided by fixed rules, not AI" />
          <Card style={{ gap: space.sm }}>
            {card.reasons.reasons.map((r) => (
              <View key={r} style={{ flexDirection: "row", gap: space.sm }}>
                <Ionicons name="checkmark" size={18} color={colors.good} />
                <Text style={[type.body, { flex: 1 }]}>{r}</Text>
              </View>
            ))}
          </Card>
          <SectionHeader title="Path to unsecured" subtitle={status.data?.ladder.stage} />
          <Card style={{ gap: space.sm }}>
            <Text style={type.dim}>{card.reasons.nextStep}</Text>
            {status.data?.ladder.remaining.map((r) => <Row key={r} icon="time-outline" title={r} />)}
          </Card>
        </>
      ) : null}

      <SectionHeader title="Card ladder" subtitle="Start on Blue. Upgrades are your choice." />
      <Card>
        {LADDER.map((l, i) => (
          <Row key={l.name} icon={i === 0 ? "card" : "arrow-up-circle-outline"} title={`${l.name} · ${l.fee}`} detail={l.note} />
        ))}
      </Card>

      <SectionHeader title="Your Bilt card today" subtitle="Read from Bilt" right={<SourceBadge source={home.data?.source} />} />
      <Card>
        {home.data ? (
          <>
            <Row icon="wallet-outline" title={`Balance ${home.data.card.currentBalance}`} detail={`Available ${home.data.card.availableCredit} of ${home.data.card.creditLimit}`} />
            <Row icon="calendar-outline" title="Payment due" detail={home.data.card.paymentDueDate.split(" at ")[0]} />
          </>
        ) : (
          <Skeleton height={60} />
        )}
      </Card>

      {me.data ? (
        <>
          <SectionHeader title="Your data" subtitle="What we keep, and a way out" />
          <Card style={{ gap: space.md }}>
            {me.data.identityChecks.map((k) => (
              <Row key={k.docType + k.verifiedAt} icon="document-lock-outline" title={`${DOC_LABEL[k.docType] ?? k.docType} ${k.number}`} detail={`${k.result} · number stored encrypted · no image kept`} />
            ))}
            <Text style={type.small}>Consents: {me.data.consents.map((c) => c.type.replace(/_/g, " ")).join(", ") || "none"}</Text>
            <Button label="Delete my data" variant="ghost" icon="trash-outline" onPress={deleteData} loading={deleting} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
