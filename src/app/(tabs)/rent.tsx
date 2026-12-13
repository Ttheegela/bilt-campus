import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { Card, ErrorNote, Row, Screen, SectionHeader, Skeleton, SourceBadge } from "@/components/ui";
import { HousingReferralCard } from "@/components/HousingReferralCard";
import { post, useApi } from "@/lib/api";
import type { BiltHome, Me, Source } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

interface Payments {
  source: Source;
  data: { payments: { id: number; date: string; amount: string; status: string; paid_via: string }[] };
}

export default function Rent() {
  const home = useApi<BiltHome>("/api/bilt/home");
  const payments = useApi<Payments>("/api/bilt/payments");
  const me = useApi<Me>("/api/me");
  const reporting = me.data?.consents.some((c) => c.type === "rent_reporting");
  const [optIn, setOptIn] = useState<boolean>();
  const on = optIn ?? reporting ?? false;

  async function toggle(v: boolean) {
    setOptIn(v);
    try {
      await post("/api/consents", { type: "rent_reporting", accepted: v });
    } catch {
      setOptIn(!v);
    }
  }

  return (
    <Screen>
      <Text style={type.hero}>Rent and credit</Text>
      <Text style={[type.dim, { marginTop: 4 }]}>On-time rent paid through Bilt is a fact you own. Report it to build credit.</Text>

      <SectionHeader title="Credit" right={<SourceBadge source={home.data?.source} />} />
      {home.error ? (
        <ErrorNote message="Couldn't load your credit data." onRetry={home.reload} />
      ) : (
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.sm }}>
            {home.data ? <Text style={[type.hero, { fontSize: 44 }]}>{home.data.creditScore.credit_score}</Text> : <Skeleton height={44} width={90} />}
            <Text style={[type.heading, { color: colors.good }]}>{home.data?.creditScore.score_rating}</Text>
          </View>
          <Text style={type.dim}>
            {home.data ? `${home.data.onTimeRentMonths} on-time rent months on Bilt. Each one counts toward your secured card graduating to unsecured.` : " "}
          </Text>
        </Card>
      )}

      <SectionHeader title="Report my rent" subtitle="Opt in. You see exactly what is reported each month." />
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Ionicons name="shield-checkmark" size={22} color={colors.text} />
          <Text style={[type.body, { flex: 1 }]}>Report on-time rent to credit bureaus</Text>
          <Switch value={on} onValueChange={toggle} disabled={!me.data} trackColor={{ true: colors.good, false: colors.cardHigh }} />
        </View>
        <Text style={type.small}>
          {me.data
            ? "Only on-time or late, by month. Something wrong? Tap a month to dispute it (FCRA)."
            : "Join as a student first to opt in."}
        </Text>
        {me.data ? <Row icon="flag-outline" title="See each reported month, or say it's wrong" onPress={() => router.push("/passport")} /> : null}
      </Card>

      {me.data ? (
        <>
          <SectionHeader title="Moving out? Refer a Bilt member" subtitle="Pass your place to a friend who's on Bilt. You both earn Bilt points; paid by Bilt, not your landlord." />
          <HousingReferralCard me={me.data} onMemberChange={me.reload} />
        </>
      ) : null}

      <SectionHeader title="Rent payments" subtitle="Read from Bilt. Rent itself is paid in the Bilt app." right={<SourceBadge source={payments.data?.source} />} />
      <Card>
        {payments.loading && !payments.data
          ? [0, 1, 2].map((i) => <Skeleton key={i} height={44} style={{ marginVertical: 6 }} />)
          : (payments.data?.data.payments ?? []).map((p) => (
              <Row
                key={p.id}
                icon={p.status === "Completed" ? "checkmark-circle" : "alert-circle"}
                title={`${p.amount} · ${p.status}`}
                detail={`${p.date.split(" at ")[0]} · ${p.paid_via}`}
              />
            ))}
      </Card>
    </Screen>
  );
}
