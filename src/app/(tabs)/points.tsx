// Points tab, laid out like Bilt's "Points | Credits | Status": points balance and perks, the move-out referral
// (paid by Bilt in points), and the yes/no property-manager rating.
import { router, useLocalSearchParams } from "expo-router";
import { Coins, Globe, KeyRound, ShoppingBasket, Smartphone, Star, TicketPercent, UserPlus } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import { Badge, BenefitCard, Button, Card, Carousel, Field, OutlinedCard, RowCard, Screen, SectionHeader, Segmented, Skeleton, SoftPill, SourceBadge, TopBar, type LucideIcon } from "@/components/ui";
import { HousingReferralCard } from "@/components/HousingReferralCard";
import { InviteCard } from "@/components/InviteCard";
import { ApiError, post, useApi } from "@/lib/api";
import { photos } from "@/lib/photos";
import type { BiltHome, Deals, Me } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

type Tab = "points" | "refer" | "rate";

export default function PointsTab() {
  const home = useApi<BiltHome>("/api/bilt/home");
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === "refer" || params.tab === "rate" ? params.tab : "points");
  // Shortcuts (Explore tiles, the account sheet) open a segment through ?tab=; follow it on every visit.
  useEffect(() => {
    if (params.tab === "points" || params.tab === "refer" || params.tab === "rate") setTab(params.tab);
  }, [params.tab]);
  return (
    <Screen>
      <TopBar points={home.data?.points} />
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "points", label: "Points", icon: Coins },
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
  const me = useApi<Me>("/api/me");
  const home = useApi<BiltHome>(me.data ? "/api/bilt/home" : null);
  const deals = useApi<Deals>("/api/deals?campus=nyu");
  const perks = (deals.data?.offers ?? []).filter((o) => PERK_ICON.some(([re]) => re.test(o.benefit_title))).slice(0, 4);
  if (!me.loading && !me.data) return <JoinFirst what="see your points and perks" />;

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

      <SectionHeader title="Card perks" subtitle="From Bilt's current offers" />
      <Carousel>
        {perks.length
          ? perks.map((o) => {
              const [, icon, photo] = PERK_ICON.find(([re]) => re.test(o.benefit_title))!;
              const link = o.default_link;
              return (
                <BenefitCard
                  key={o.benefit_title}
                  icon={icon}
                  title={o.benefit_title}
                  body={o.benefit_description}
                  photo={photo}
                  onPress={link ? () => void Linking.openURL(link) : undefined}
                />
              );
            })
          : [0, 1].map((i) => <Skeleton key={i} width={276} height={340} r={26} />)}
      </Carousel>

      <SectionHeader title="More for students" />
      <View style={{ gap: 10 }}>
        <RowCard icon={UserPlus} title="Refer classmates" detail="Invite classmates, or pass your place to a Bilt member" onPress={() => go("refer")} />
        <RowCard icon={TicketPercent} title="Campus partner deals" detail="2x or 3x points near campus" onPress={() => router.push("/deals")} />
        <RowCard icon={KeyRound} title="Report your rent" detail="Turn on-time rent into credit" onPress={() => router.push("/home")} />
        <RowCard icon={Star} title="Rate your property manager" detail="Two yes/no questions" onPress={() => go("rate")} />
      </View>
    </View>
  );
}

function Refer() {
  const me = useApi<Me>("/api/me");
  if (!me.loading && !me.data) return <JoinFirst what="refer friends" />;
  return (
    <View style={{ gap: space.xxl }}>
      <InviteCard />
      {me.data ? <HousingReferralCard me={me.data} onMemberChange={me.reload} /> : null}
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
