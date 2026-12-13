// Wallet, laid out like the Bilt Wallet: card art, card name with a "View" chip, a balance-style card with the
// limit and its reasons (decided by code, Reg B), the path to unsecured, the card ladder, the member's real Bilt
// card summary, and "delete my data".
import { router } from "expo-router";
import { ArrowUpCircle, Check, CreditCard, FileLock2, Plus, ShieldCheck, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Alert, Platform, Text, View } from "react-native";
import { CardArt } from "@/components/CardArt";
import { Badge, Button, Card, CircleButton, PageHeader, Row, RowCard, Screen, SectionHeader, Skeleton, SourceBadge, TopBar } from "@/components/ui";
import { del, invalidate, useApi } from "@/lib/api";
import type { BiltHome, Me } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

interface CardStatus {
  card: { depositLabel: string; limitLabel: string; limit_cents: number; reasons: { reasons: string[]; nextStep: string } } | null;
  ladder: { stage: string; remaining: string[] };
}

const DOC_LABEL: Record<string, string> = { passport: "Passport", i20: "Form I-20", us_drivers_license: "Driver's license" };

export default function Wallet() {
  const me = useApi<Me>("/api/me");
  const status = useApi<CardStatus>(me.data ? "/api/card/status" : null);
  const home = useApi<BiltHome>("/api/bilt/home");
  const [deleting, setDeleting] = useState(false);
  const card = status.data?.card;
  const declined = me.data?.card?.status === "declined" ? me.data.card : null;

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
    const msg =
      "This deletes your Bilt Campus profile, Rental Passport and referrals. Records the law requires (the document check, card decisions and your deposit pledge) are detached and kept only for their legal period.";
    if (Platform.OS === "web") {
      if (window.confirm(msg)) await go();
    } else {
      Alert.alert("Delete my data?", msg, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: go },
      ]);
    }
  }

  const done = card ? 6 - (status.data?.ladder.remaining.length ? Number(status.data.ladder.remaining[0]?.match(/\d+/)?.[0] ?? 0) : 0) : 0;

  return (
    <Screen>
      <TopBar points={home.data?.points} />
      <PageHeader title="Wallet" chevron right={<CircleButton icon={Plus} label="Add a card" onPress={() => router.push("/onboarding")} />} />

      <CardArt label={card ? "Default" : ""} sublabel={card ? "SECURED" : "SECURED · NOT OPENED"} dim={!card} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.md, marginTop: space.lg }}>
        <Text style={type.label}>Secured Bilt Blue</Text>
        {card ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.surfaceHigh }}>
            <CreditCard size={14} color={colors.text} strokeWidth={2} />
            <Text style={[type.label, { fontSize: 14 }]}>View</Text>
          </View>
        ) : null}
      </View>

      {me.loading || (me.data && status.loading && !status.data) ? (
        <Skeleton height={220} r={22} style={{ marginTop: space.xl }} />
      ) : card ? (
        <Card style={{ marginTop: space.xl, gap: space.md }}>
          <Text style={type.cardTitle}>Credit limit</Text>
          <Text style={type.money}>{card.limitLabel}</Text>
          <Text style={[type.small, { color: colors.green }]}>Equal to your {card.depositLabel} deposit, held separately</Text>
          <View style={{ gap: 10, marginTop: space.sm }}>
            {card.reasons.reasons.map((r) => (
              <View key={r} style={{ flexDirection: "row", gap: space.sm }}>
                <Check size={18} color={colors.green} strokeWidth={2.2} />
                <Text style={[type.body, { flex: 1 }]}>{r}</Text>
              </View>
            ))}
          </View>
          <Text style={type.small}>Set by fixed rules you can read.</Text>
          <View style={{ height: 1, backgroundColor: colors.stroke, marginTop: space.sm }} />
          <Row first icon={ArrowUpCircle} title="Path to unsecured" detail={status.data?.ladder.remaining.join(" · ") || status.data?.ladder.stage} />
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceHigh, overflow: "hidden" }}>
            <View style={{ width: `${Math.min(100, Math.max(6, (done / 6) * 100))}%`, height: 6, backgroundColor: colors.green }} />
          </View>
        </Card>
      ) : (
        <Card style={{ marginTop: space.xl, gap: space.md }}>
          <Text style={type.cardTitle}>{declined ? "Not approved yet" : "Your card on day one"}</Text>
          {declined ? (
            declined.reasons.reasons.map((r) => (
              <Text key={r} style={type.body}>
                {r}
              </Text>
            ))
          ) : (
            <Text style={type.dim}>Your deposit becomes your limit. International students apply with a passport and I-20, no SSN.</Text>
          )}
          <Button label={declined ? "Try again" : me.data ? "Finish setting up" : "Open a secured Bilt Blue"} onPress={() => router.push("/onboarding")} />
        </Card>
      )}

      <SectionHeader title="Card ladder" subtitle="Everyone starts on Blue. Upgrades are your choice." />
      <View style={{ gap: 10 }}>
        <RowCard icon={CreditCard} title="Bilt Blue" detail="No annual fee" right={<Badge label={card ? "You're here" : "Start here"} />} />
        <RowCard icon={CreditCard} title="Bilt Obsidian" detail="$95 a year · if eligible, when you choose" iconColor={colors.textDim} />
        <RowCard icon={CreditCard} title="Bilt Palladium" detail="$495 a year · if eligible, when you choose" iconColor={colors.textDim} />
      </View>

      <SectionHeader title="Your Bilt card today" action={<SourceBadge source={home.data?.source} />} />
      <Card style={{ gap: space.sm }}>
        <Text style={type.cardTitle}>Current balance</Text>
        {home.data ? (
          <>
            <Text style={type.money}>{home.data.card.currentBalance}</Text>
            <Text style={[type.small, { color: colors.green }]}>
              {home.data.card.availableCredit} available of {home.data.card.creditLimit}
            </Text>
            <Text style={type.dim}>Payment due {home.data.card.paymentDueDate.split(" at ")[0]}. Pay in the Bilt app.</Text>
          </>
        ) : (
          <Skeleton height={60} />
        )}
      </Card>

      {me.data ? (
        <>
          <SectionHeader title="Your data" subtitle="What Bilt Campus keeps, and a way out" />
          <Card style={{ paddingVertical: 4 }}>
            {me.data.identityChecks.map((k, i) => (
              <Row
                key={k.docType + k.verifiedAt}
                first={i === 0}
                icon={FileLock2}
                title={`${DOC_LABEL[k.docType] ?? k.docType} ${k.number}`}
                detail="Number encrypted · no image kept"
                right={<Badge label={k.result === "verified" ? "Verified" : k.result} tone={k.result === "verified" ? "green" : "red"} />}
              />
            ))}
            <Row first={me.data.identityChecks.length === 0} icon={ShieldCheck} title="Consents" detail={me.data.consents.map((c) => c.type.replace(/_/g, " ")).join(", ") || "None"} />
          </Card>
          <View style={{ marginTop: space.lg }}>
            <Button label="Delete my data" variant="danger" icon={Trash2} onPress={deleteData} loading={deleting} />
          </View>
        </>
      ) : null}
    </Screen>
  );
}
