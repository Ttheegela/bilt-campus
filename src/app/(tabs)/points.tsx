// Points tab, laid out like Bilt's "Points | Credits | Status": points balance and perks, the move-out referral
// (paid by Bilt in points), and the yes/no property-manager rating.
import { router, useLocalSearchParams } from "expo-router";
import { CalendarDays, Gift, Globe, KeyRound, ShoppingBasket, Smartphone, Sparkles, Star, TicketPercent, UserPlus, Users } from "lucide-react-native";
import { useState } from "react";
import { Text, View } from "react-native";
import { Badge, BenefitCard, Button, Card, Carousel, Field, OutlinedCard, Row, RowCard, Screen, SectionHeader, Segmented, Skeleton, SoftPill, SourceBadge, type LucideIcon } from "@/components/ui";
import { InviteCard } from "@/components/InviteCard";
import { ApiError, invalidate, post, useApi } from "@/lib/api";
import { photos } from "@/lib/photos";
import type { BiltHome, Deals, Me } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

type Tab = "points" | "refer" | "rate";

export default function PointsTab() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === "refer" || params.tab === "rate" ? params.tab : "points");
  return (
    <Screen>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "points", label: "Points", icon: Sparkles },
          { value: "refer", label: "Refer" },
          { value: "rate", label: "Rate" },
        ]}
      />
      {tab === "points" ? <PointsHome go={setTab} /> : tab === "refer" ? <Refer /> : <Rate />}
    </Screen>
  );
}

const PERK_ICON: [RegExp, LucideIcon, number][] = [
  [/foreign/i, Globe, photos.documents],
  [/instacart/i, ShoppingBasket, photos.cafe],
  [/phone|wireless/i, Smartphone, photos.apartment],
  [/lyft|airport/i, Globe, photos.campus],
];

function PointsHome({ go }: { go: (t: Tab) => void }) {
  const home = useApi<BiltHome>("/api/bilt/home");
  const deals = useApi<Deals>("/api/deals?campus=nyu");
  const perks = (deals.data?.offers ?? []).filter((o) => PERK_ICON.some(([re]) => re.test(o.benefit_title))).slice(0, 4);

  return (
    <View>
      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={type.small}>Available points</Text>
          <SourceBadge source={home.data?.source} />
        </View>
        {home.data ? <Text style={type.money}>{home.data.points.toLocaleString("en-US")}</Text> : <Skeleton height={44} width={140} />}
        <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
          {home.data ? <Badge label={home.data.tier} tone="gold" /> : null}
          {home.data ? <Text style={type.small}>Bilt Cash ${(home.data.biltCashCents / 100).toFixed(2)}</Text> : null}
        </View>
      </Card>

      <SectionHeader title="Card perks students use most" subtitle="From Bilt's current offers" />
      <Carousel>
        {perks.length
          ? perks.map((o) => {
              const [, icon, photo] = PERK_ICON.find(([re]) => re.test(o.benefit_title))!;
              return <BenefitCard key={o.benefit_title} icon={icon} title={o.benefit_title} body={o.benefit_description} photo={photo} />;
            })
          : [0, 1].map((i) => <Skeleton key={i} width={276} height={340} r={26} />)}
      </Carousel>

      <SectionHeader title="More ways to earn and redeem points" />
      <View style={{ gap: 10 }}>
        <RowCard icon={UserPlus} title="Refer a friend to your building" detail="You both earn points when they sign" onPress={() => go("refer")} />
        <RowCard icon={TicketPercent} title="Campus partner deals" detail="2x or 3x points near campus" onPress={() => router.push("/deals")} />
        <RowCard icon={KeyRound} title="Report your rent" detail="Turn on-time rent into credit" onPress={() => router.push("/home")} />
        <RowCard icon={Star} title="Rate your property manager" detail="Two yes/no questions" onPress={() => go("rate")} />
        <RowCard icon={CalendarDays} title="Rent Day" detail={deals.data?.rentDay?.rent_day_date_display ?? "The 1st of every month"} />
      </View>
    </View>
  );
}

function Refer() {
  const me = useApi<Me>("/api/me");
  const refs = useApi<{ referrals: { code: string; property: string; status: string }[]; biltCardReferrals: { fulfilledCount: number } }>(me.data ? "/api/referrals" : null);
  const [property, setProperty] = useState("");
  const [msg, setMsg] = useState<string>();

  if (!me.loading && !me.data) return <JoinFirst what="refer friends" />;
  return (
    <View>
      <OutlinedCard style={{ gap: space.lg }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Gift size={20} color={colors.text} strokeWidth={1.8} />
          <Text style={type.cardTitle}>Moving out? Refer a friend</Text>
        </View>
        <Text style={type.body}>Send a friend to your property manager. When they sign, you both earn Bilt points, paid by Bilt, never by your landlord.</Text>
        <Field value={property} onChangeText={setProperty} placeholder="Your building" maxLength={80} />
        <Button
          label="Get my referral code"
          disabled={!property.trim()}
          onPress={async () => {
            setMsg(undefined);
            try {
              await post("/api/referrals", { property });
              setProperty("");
              invalidate("/api/referrals");
              await refs.reload();
            } catch (e) {
              setMsg(e instanceof ApiError ? e.message : "Couldn't reach Bilt Campus.");
            }
          }}
        />
        {msg ? <Text style={[type.small, { color: colors.red }]}>{msg}</Text> : null}
      </OutlinedCard>

      {(refs.data?.referrals ?? []).length ? (
        <>
          <SectionHeader title="Your codes" />
          <Card style={{ paddingVertical: 4 }}>
            {refs.data!.referrals.map((r, i) => (
              <Row key={r.code} first={i === 0} icon={Gift} title={r.code} detail={r.property} right={<Badge label={r.status === "sent" ? "Sent" : r.status} tone="dim" />} />
            ))}
          </Card>
        </>
      ) : null}

      <InviteCard style={{ marginTop: space.xxl }} />
      {refs.data ? (
        <Text style={[type.small, { marginTop: space.lg }]}>
          <Users size={13} color={colors.textDim} /> Bilt card referrals that earned points (from Bilt): {refs.data.biltCardReferrals.fulfilledCount}
        </Text>
      ) : null}
    </View>
  );
}

function Rate() {
  const me = useApi<Me>("/api/me");
  const [pm, setPm] = useState("");
  const [repairs, setRepairs] = useState<boolean>();
  const [deposit, setDeposit] = useState<boolean>();
  const [msg, setMsg] = useState<string>();

  if (!me.loading && !me.data) return <JoinFirst what="rate your property manager" />;
  return (
    <OutlinedCard style={{ gap: space.lg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Star size={20} color={colors.text} strokeWidth={1.8} />
        <Text style={type.cardTitle}>Rate your property manager</Text>
      </View>
      <Text style={type.body}>Two yes/no questions. Other students see totals only, never who answered.</Text>
      <Field value={pm} onChangeText={setPm} placeholder="Property manager" maxLength={80} />
      <YesNo label="Repairs fixed within 7 days?" value={repairs} onChange={setRepairs} />
      <YesNo label="Deposit returned within 30 days?" value={deposit} onChange={setDeposit} />
      <Button
        label="Submit rating"
        disabled={!pm.trim() || repairs === undefined || deposit === undefined}
        onPress={async () => {
          setMsg(undefined);
          try {
            await post("/api/ratings", { propertyManager: pm, repairsWithin7Days: repairs, depositReturnedWithin30Days: deposit });
            setPm("");
            setRepairs(undefined);
            setDeposit(undefined);
            setMsg("Thanks. Your answers are counted.");
          } catch (e) {
            setMsg(e instanceof ApiError ? e.message : "Couldn't reach Bilt Campus.");
          }
        }}
      />
      {msg ? <Text style={type.dim}>{msg}</Text> : null}
    </OutlinedCard>
  );
}

function YesNo({ label, value, onChange }: { label: string; value?: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Text style={[type.label, { flex: 1 }]}>{label}</Text>
      <SoftPill label="Yes" active={value === true} onPress={() => onChange(true)} />
      <SoftPill label="No" active={value === false} onPress={() => onChange(false)} />
    </View>
  );
}

function JoinFirst({ what }: { what: string }) {
  return (
    <View style={{ gap: space.lg }}>
      <Text style={type.dim}>Join Bilt Campus to {what}.</Text>
      <Button label="Join Bilt Campus" onPress={() => router.push("/onboarding")} />
    </View>
  );
}
