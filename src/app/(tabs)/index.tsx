import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, Carousel, Chip, ErrorNote, Screen, SectionHeader, Skeleton, SourceBadge, TallCard } from "@/components/ui";
import { InviteCard } from "@/components/InviteCard";
import { imageUrl, liveAvailable, useApi, useLive } from "@/lib/api";
import type { BiltHome, Deals, Me } from "@/lib/types";
import { colors, radius, space, type } from "@/lib/theme";

const CAMPUS_LABEL = { nyu: "NYU", "rutgers-nb": "Rutgers" } as const;

function MapHeader({ points, campus, onCampus, rentDay }: { points?: number; campus: keyof typeof CAMPUS_LABEL; onCampus: () => void; rentDay?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.map, { paddingTop: insets.top + space.sm }]}>
      <Image source={require("@/assets/images/campus-map.svg")} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={styles.chips}>
        <Chip icon="star" label={points == null ? "…" : `${points.toLocaleString("en-US")} pts`} />
        <Chip icon="calendar" label={rentDay ? `Rent Day ${rentDay.replace(/^(\w{3})\w*/, "$1")}` : "Rent Day"} />
        <Chip icon="navigate" label={`Near ${CAMPUS_LABEL[campus]}`} onPress={onCampus} />
      </View>
      <View style={styles.youDot} />
    </View>
  );
}

export default function Home() {
  const me = useApi<Me>("/api/me");
  const home = useApi<BiltHome>("/api/bilt/home");
  const [campusOverride, setCampusOverride] = useState<"nyu" | "rutgers-nb">();
  const campus = campusOverride ?? me.data?.student.campus ?? "nyu";
  const deals = useApi<Deals>(`/api/deals?campus=${campus}`);
  const [live, setLive] = useLive();
  const signedUp = !!me.data;
  const rentDay = deals.data?.rentDay?.rent_day_date_display?.replace(/^\w+, /, "").replace(/, \d{4}$/, "");

  return (
    <Screen
      padded={false}
      header={<MapHeader points={home.data?.points} campus={campus} rentDay={rentDay} onCampus={() => setCampusOverride(campus === "nyu" ? "rutgers-nb" : "nyu")} />}
    >
      <View style={styles.sheet}>
        <View style={styles.handle} />

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={type.hero}>{signedUp ? `Hi, ${me.data!.student.display_name}` : "Bilt Campus"}</Text>
          {liveAvailable() ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={type.small}>Live</Text>
              <Switch value={live} onValueChange={setLive} trackColor={{ true: colors.good, false: colors.cardHigh }} />
            </View>
          ) : null}
        </View>
        <Text style={[type.dim, { marginTop: 4 }]}>Rent that builds credit, a card on day one, and deals near campus.</Text>

        {!signedUp && !me.loading ? (
          <Card onPress={() => router.push("/onboarding")} style={{ marginTop: space.lg, flexDirection: "row", alignItems: "center", gap: space.md }}>
            <View style={styles.startIcon}>
              <Ionicons name="school" size={22} color={colors.bg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.heading}>Join as a student</Text>
              <Text style={type.dim}>International students: passport and I-20, no SSN needed.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
          </Card>
        ) : null}
        {signedUp ? <InviteCard style={{ marginTop: space.lg }} /> : null}

        <SectionHeader title="Your rent is building credit" subtitle="From your Bilt rent history" right={<SourceBadge source={home.data?.source} />} />
        {home.error ? (
          <ErrorNote message="Couldn't load your Bilt data." onRetry={home.reload} />
        ) : (
          <Card onPress={() => router.push("/rent")} style={{ flexDirection: "row", gap: space.lg }}>
            <Stat label="On-time rent months" value={home.data ? String(home.data.onTimeRentMonths) : undefined} />
            <Stat label="Credit score" value={home.data ? String(home.data.creditScore.credit_score) : undefined} hint={home.data?.creditScore.score_rating} />
            <Stat label="Bilt Cash" value={home.data ? `$${(home.data.biltCashCents / 100).toFixed(2)}` : undefined} />
          </Card>
        )}

        <SectionHeader title="Campus deals" subtitle={`Partners near ${CAMPUS_LABEL[campus]}, paid through Whop`} />
        {deals.loading && !deals.data ? (
          <Carousel>
            {[0, 1].map((i) => (
              <Skeleton key={i} width={232} height={330} style={{ borderRadius: radius.xl }} />
            ))}
          </Carousel>
        ) : deals.error ? (
          <ErrorNote message="Couldn't load deals." onRetry={deals.reload} />
        ) : (
          <Carousel>
            {deals.data!.partners.map((p, i) => (
              <TallCard
                key={p.id}
                seed={i}
                icon={p.category === "laundry" ? "shirt" : p.category === "gym" ? "barbell" : p.category === "grocery" ? "basket" : p.category === "phone-repair" ? "phone-portrait" : "cafe"}
                title={p.name}
                body={`${p.deal.summary}. ${p.area}.`}
                badge="Sample partner"
                image={p.image ? imageUrl(p.image) : undefined}
                onPress={() => router.push("/deals")}
              />
            ))}
            {deals.data!.restaurants.slice(0, 4).map((r, i) => (
              <TallCard
                key={r.merchant_catalog_id}
                seed={i + 2}
                icon="restaurant"
                title={r.name}
                body={`${r.description ?? "Restaurant"}. ${r.address?.neighborhood ?? ""}`}
                badge={r.offers?.[0]?.total_value ?? r.offers?.[0]?.value ? `${r.offers?.[0]?.total_value ?? r.offers?.[0]?.value} points` : "On Bilt"}
                cta="Book"
                onPress={() => router.push({ pathname: "/restaurant/[id]", params: { id: r.merchant_catalog_id, name: r.name } })}
              />
            ))}
          </Carousel>
        )}

        <SectionHeader title="Card perks for students" subtitle="From Bilt's current offers" />
        <Carousel>
          {(deals.data?.offers ?? []).slice(0, 5).map((o, i) => (
            <TallCard key={o.benefit_title} seed={i + 1} icon={offerIcon(o.benefit_title)} title={o.benefit_title} body={o.benefit_description} />
          ))}
        </Carousel>
      </View>
    </Screen>
  );
}

function offerIcon(t: string): import("@/components/ui").IconName {
  if (/foreign/i.test(t)) return "globe";
  if (/instacart/i.test(t)) return "cart";
  if (/lyft|airport/i.test(t)) return "car";
  if (/phone|wireless/i.test(t)) return "phone-portrait";
  if (/peacock/i.test(t)) return "tv";
  return "gift";
}

function Stat({ label, value, hint }: { label: string; value?: string; hint?: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      {value ? <Text style={[type.title, { fontSize: 24 }]}>{value}</Text> : <Skeleton height={26} width={56} />}
      <Text style={type.small}>{label}</Text>
      {hint ? <Text style={[type.small, { color: colors.good }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 300, overflow: "hidden", backgroundColor: "#17181C" },
  chips: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.lg, flexWrap: "wrap" },
  youDot: {
    position: "absolute",
    left: "48%",
    top: 170,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.text,
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.25)",
  },
  sheet: {
    marginTop: -28,
    backgroundColor: colors.sheet,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    minHeight: 600,
  },
  handle: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: space.lg },
  startIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" },
});
