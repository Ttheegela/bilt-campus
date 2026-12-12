// Rental Passport: objective rent facts the student owns, shares per application and can dispute.
// Plus Uber-style referral (move out, refer a friend) and a yes/no rating of the property manager.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Share, Text, TextInput, View } from "react-native";
import { Button, Card, Chip, ErrorNote, Row, Screen, SectionHeader, Skeleton, SourceBadge } from "@/components/ui";
import { ApiError, del, invalidate, post, useApi } from "@/lib/api";
import type { Me, Source } from "@/lib/types";
import { colors, radius, space, type } from "@/lib/theme";

interface PassportItem {
  id: string;
  kind: "on_time_rent" | "lease_completed" | "move_out_inspection";
  source: string;
  period: string;
  passed: boolean;
  disputed_at: string | null;
}
interface PassportData {
  items: PassportItem[];
  shares: { id: string; recipient: string; token: string; expires_at: string }[];
  source: Source;
}

const KIND = {
  on_time_rent: { icon: "calendar-outline", label: (p: string) => `Rent on time · ${monthLabel(p)}` },
  lease_completed: { icon: "document-text-outline", label: (p: string) => `Lease completed · ${p}` },
  move_out_inspection: { icon: "home-outline", label: (p: string) => `Move-out inspection passed · ${monthLabel(p)}` },
} as const;

function monthLabel(p: string) {
  const [y, m] = p.split("-").map(Number);
  return y && m ? new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : p;
}

const shareUrl = (t: string) => `${Platform.OS === "web" ? window.location.origin : "https://bilt-campus.netlify.app"}/shared/${t}`;

export default function Passport() {
  const me = useApi<Me>("/api/me");
  const passport = useApi<PassportData>(me.data ? "/api/passport" : null);
  const referrals = useApi<{ referrals: { code: string; property: string; status: string }[]; biltCardReferrals: { fulfilledCount: number; totalPointsEarned: number } }>(
    me.data ? "/api/referrals" : null,
  );
  const [recipient, setRecipient] = useState("");
  const [disputing, setDisputing] = useState<string>();
  const [note, setNote] = useState("");
  const [property, setProperty] = useState("");
  const [pm, setPm] = useState("");
  const [repairs, setRepairs] = useState<boolean>();
  const [deposit, setDeposit] = useState<boolean>();
  const [msg, setMsg] = useState<string>();

  async function act(fn: () => Promise<unknown>, done: string) {
    setMsg(undefined);
    try {
      await fn();
      setMsg(done);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Couldn't reach Bilt Campus.");
    }
  }

  if (!me.loading && !me.data) {
    return (
      <Screen>
        <Text style={type.hero}>Rental Passport</Text>
        <Card style={{ marginTop: space.lg, gap: space.md }}>
          <Text style={type.dim}>Your on-time rent, lease and move-out record, owned by you and shared only when you choose.</Text>
          <Button label="Join as a student" onPress={() => router.push("/onboarding")} />
        </Card>
      </Screen>
    );
  }

  const items = passport.data?.items ?? [];
  const onTime = items.filter((i) => i.kind === "on_time_rent" && i.passed).length;

  return (
    <Screen>
      <Text style={type.hero}>Rental Passport</Text>
      <Text style={[type.dim, { marginTop: 4 }]}>Facts only. You see every item, share it per application and can dispute any of it.</Text>

      <Card style={{ marginTop: space.lg, flexDirection: "row", alignItems: "center", gap: space.lg }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" }}>
          <Text style={[type.title, { color: colors.bg }]}>{passport.data ? onTime : "–"}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.heading}>On-time rent months</Text>
          <Text style={type.small}>Never shows citizenship, visa status or country.</Text>
        </View>
      </Card>

      <SectionHeader title="Your record" right={<SourceBadge source={passport.data?.source} />} />
      {passport.error ? <ErrorNote message="Couldn't load your passport." onRetry={passport.reload} /> : null}
      <Card>
        {passport.loading && !passport.data
          ? [0, 1, 2].map((i) => <Skeleton key={i} height={44} style={{ marginVertical: 6 }} />)
          : items.map((i) => (
              <View key={i.id}>
                <Row
                  icon={KIND[i.kind].icon}
                  title={KIND[i.kind].label(i.period)}
                  detail={i.disputed_at ? "Disputed: under review" : i.source === "sample" ? "Sample item (demo)" : "From your Bilt rent history"}
                  right={
                    i.disputed_at ? (
                      <Ionicons name="flag" size={18} color={colors.warn} />
                    ) : (
                      <Chip label="Dispute" onPress={() => setDisputing(disputing === i.id ? undefined : i.id)} />
                    )
                  }
                />
                {disputing === i.id ? (
                  <View style={{ gap: space.sm, paddingBottom: space.md }}>
                    <TextInput
                      value={note}
                      onChangeText={setNote}
                      placeholder="What's wrong with this item?"
                      placeholderTextColor={colors.textFaint}
                      style={inputStyle}
                      maxLength={500}
                    />
                    <Button
                      label="Send dispute"
                      variant="secondary"
                      onPress={() =>
                        act(async () => {
                          await post(`/api/passport/items/${i.id}/dispute`, { note });
                          setDisputing(undefined);
                          setNote("");
                          await passport.reload();
                        }, "Dispute sent. We'll check it with the source and show the outcome here.")
                      }
                    />
                  </View>
                ) : null}
              </View>
            ))}
      </Card>

      <SectionHeader title="Share with a landlord" subtitle="One link per application. Expires in 14 days." />
      <Card style={{ gap: space.md }}>
        <TextInput value={recipient} onChangeText={setRecipient} placeholder="Who is it for? e.g. Hudson Lofts leasing" placeholderTextColor={colors.textFaint} style={inputStyle} maxLength={80} />
        <Button
          label="Create share link"
          icon="share-outline"
          disabled={!recipient.trim()}
          onPress={() =>
            act(async () => {
              const s = await post<{ token: string }>("/api/passport/shares", { recipient });
              setRecipient("");
              await passport.reload();
              if (Platform.OS !== "web") await Share.share({ message: shareUrl(s.token) });
            }, "Link created.")
          }
        />
        {(passport.data?.shares ?? []).map((s) => (
          <Row
            key={s.id}
            icon="link-outline"
            title={s.recipient}
            detail={`Expires ${new Date(s.expires_at).toLocaleDateString()}`}
            right={<Chip label="Revoke" onPress={() => act(async () => (await del(`/api/passport/shares/${s.id}`), passport.reload()), "Link revoked.")} />}
          />
        ))}
      </Card>

      <SectionHeader title="Moving out? Refer a friend" subtitle="You both earn Bilt points when they sign. Paid by Bilt, not your landlord." />
      <Card style={{ gap: space.md }}>
        <TextInput value={property} onChangeText={setProperty} placeholder="Your building" placeholderTextColor={colors.textFaint} style={inputStyle} maxLength={80} />
        <Button
          label="Get my referral code"
          variant="secondary"
          disabled={!property.trim()}
          onPress={() =>
            act(async () => {
              await post("/api/referrals", { property });
              setProperty("");
              invalidate("/api/referrals");
              await referrals.reload();
            }, "Referral code ready.")
          }
        />
        {(referrals.data?.referrals ?? []).map((r) => (
          <Row key={r.code} icon="gift-outline" title={r.code} detail={`${r.property} · ${r.status}`} />
        ))}
        {referrals.data ? (
          <Text style={type.small}>
            Bilt card referrals that earned points (live from Bilt): {referrals.data.biltCardReferrals.fulfilledCount}
          </Text>
        ) : null}
      </Card>

      <SectionHeader title="Rate your property manager" subtitle="Two yes/no questions. No free text." />
      <Card style={{ gap: space.md }}>
        <TextInput value={pm} onChangeText={setPm} placeholder="Property manager" placeholderTextColor={colors.textFaint} style={inputStyle} maxLength={80} />
        <YesNo label="Repairs fixed within 7 days?" value={repairs} onChange={setRepairs} />
        <YesNo label="Deposit returned within 30 days?" value={deposit} onChange={setDeposit} />
        <Button
          label="Submit rating"
          variant="secondary"
          disabled={!pm.trim() || repairs === undefined || deposit === undefined}
          onPress={() =>
            act(async () => {
              await post("/api/ratings", { propertyManager: pm, repairsWithin7Days: repairs, depositReturnedWithin30Days: deposit });
              setPm("");
              setRepairs(undefined);
              setDeposit(undefined);
            }, "Thanks. Ratings are shown to other students as totals only.")
          }
        />
      </Card>

      {msg ? <Text style={[type.dim, { marginTop: space.md }]}>{msg}</Text> : null}
    </Screen>
  );
}

function YesNo({ label, value, onChange }: { label: string; value?: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      <Chip label="Yes" active={value === true} onPress={() => onChange(true)} />
      <Chip label="No" active={value === false} onPress={() => onChange(false)} />
    </View>
  );
}

const inputStyle = { minHeight: 48, borderRadius: radius.md, backgroundColor: colors.cardHigh, color: colors.text, paddingHorizontal: space.lg, fontSize: 16 } as const;

