// Home tab, laid out like Bilt's "My home | Find a home": "My rent" (rent reporting, credit, payments) and
// "Rental Passport" (objective rent facts the student owns, shares per application and can dispute).
import { router, useLocalSearchParams } from "expo-router";
import { Check, Clock, ExternalLink, Flag, House, KeyRound, Link2, Receipt, ShieldCheck, Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, Platform, Share, StyleSheet, Text, View } from "react-native";
import { Badge, Button, Card, ErrorNote, FeatureBox, Field, OutlinedCard, Row, Screen, SectionHeader, Segmented, Skeleton, SoftPill, SourceBadge, TopBar } from "@/components/ui";
import { ApiError, del, post, useApi } from "@/lib/api";
import type { BiltHome, Me, Source } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

interface Payments {
  source: Source;
  data: { payments: { id: number; date: string; amount: string; status: string; paid_via: string }[] };
}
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

type Tab = "rent" | "passport" | "find";

export default function HomeTab() {
  const home = useApi<BiltHome>("/api/bilt/home");
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === "passport" || params.tab === "find" ? params.tab : "rent");
  // Shortcuts (Explore tiles, the account sheet) open a segment through ?tab=; follow it on every visit.
  useEffect(() => {
    if (params.tab === "passport" || params.tab === "rent" || params.tab === "find") setTab(params.tab);
  }, [params.tab]);
  return (
    <Screen>
      <TopBar points={home.data?.points} />
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "rent", label: "My rent" },
          { value: "passport", label: "Passport" },
          { value: "find", label: "Find a home" },
        ]}
      />
      {tab === "rent" ? <MyRent onPassport={() => setTab("passport")} /> : tab === "passport" ? <Passport /> : <FindHome onTab={setTab} />}
    </Screen>
  );
}

function MyRent({ onPassport }: { onPassport: () => void }) {
  const home = useApi<BiltHome>("/api/bilt/home");
  const payments = useApi<Payments>("/api/bilt/payments");
  const me = useApi<Me>("/api/me");
  const reporting = me.data?.consents.some((c) => c.type === "rent_reporting");
  const [optIn, setOptIn] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const on = optIn ?? reporting ?? false;
  const months = home.data?.onTimeRentMonths;

  async function setReporting(v: boolean) {
    if (!me.data) return router.push("/onboarding");
    setBusy(true);
    try {
      await post("/api/consents", { type: "rent_reporting", accepted: v });
      setOptIn(v);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <Text style={[type.address, { marginBottom: space.page }]}>Rent and credit</Text>

      <OutlinedCard style={{ gap: space.lg }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <House size={20} color={colors.text} strokeWidth={1.8} />
          <Text style={type.cardTitle}>Rent Reporting</Text>
          {on ? <Badge label="On" /> : null}
        </View>
        <Text style={[type.dim, { fontSize: 16, lineHeight: 22 }]}>Your on-time rent on Bilt becomes credit history. Opt in, and see exactly what's reported each month. In this prototype nothing is sent to a credit bureau.</Text>
        <FeatureBox
          items={[
            { icon: KeyRound, text: months == null ? "On-time months from your Bilt rent history" : `${months} on-time rent months on Bilt so far` },
            { icon: ShieldCheck, text: "Only on-time or late, by month. Nothing else." },
            { icon: Flag, text: "Something wrong? Dispute any month." },
          ]}
        />
        {on ? (
          <Button size="sm" label="Turn off reporting" variant="secondary" onPress={() => setReporting(false)} loading={busy} />
        ) : (
          <Button size="sm" label={me.data ? "Report my rent" : "Join to report your rent"} onPress={() => setReporting(true)} loading={busy} />
        )}
        <View style={{ height: 1, backgroundColor: colors.stroke }} />
        <Row first icon={Flag} title="Reported months and disputes" onPress={onPassport} />
      </OutlinedCard>

      <SectionHeader title="Payment history" subtitle="Rent is paid in the Bilt app." action={<SourceBadge source={payments.data?.source} />} />
      <Card style={{ paddingVertical: 4 }}>
        {payments.loading && !payments.data
          ? [0, 1, 2].map((i) => <Skeleton key={i} height={40} style={{ marginVertical: 10 }} />)
          : !(payments.data?.data.payments ?? []).length
            ? <Row first icon={Receipt} title="No rent payments yet" detail="Pay rent in the Bilt app and each payment shows here." />
            : (payments.data?.data.payments ?? []).map((p, i) => (
              <Row
                key={p.id}
                first={i === 0}
                icon={p.status === "Completed" ? Receipt : Clock}
                title={p.amount}
                detail={`${p.date.split(" at ")[0]} · ${p.paid_via}`}
                right={<Badge label={p.status === "Completed" ? "On time" : p.status} tone={p.status === "Completed" ? "green" : "gold"} />}
              />
            ))}
      </Card>
    </View>
  );
}

const KIND: Record<PassportItem["kind"], string> = {
  on_time_rent: "Rent paid on time",
  lease_completed: "Lease completed",
  move_out_inspection: "Move-out inspection passed",
};

function monthLabel(p: string) {
  const [y, m] = p.split("-").map(Number);
  return y && m ? new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : p;
}

const SITE = "https://bilt-campus.netlify.app";
const shareUrl = (t: string) => `${Platform.OS === "web" ? window.location.origin : SITE}/shared/${t}`;

/** Phones: the share sheet. Web: the browser's share menu, or copy the link. Closing the menu isn't an error. */
async function shareLink(url: string) {
  if (Platform.OS !== "web") return void (await Share.share({ message: url }));
  if (typeof navigator.share === "function") {
    await navigator.share({ title: "My Rental Passport", url }).catch(() => {});
    return;
  }
  await navigator.clipboard.writeText(url);
}

function Passport() {
  const me = useApi<Me>("/api/me");
  const passport = useApi<PassportData>(me.data ? "/api/passport" : null);
  const [recipient, setRecipient] = useState("");
  const [disputing, setDisputing] = useState<string>();
  const [note, setNote] = useState("");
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
      <View style={{ gap: space.lg }}>
        <Text style={type.headline}>Rental Passport</Text>
        <Text style={type.dim}>Your on-time rent, lease and move-out record. You own it, and share it only when you apply for a place.</Text>
        <Button label="Join Bilt Campus" onPress={() => router.push("/onboarding")} />
      </View>
    );
  }

  const items = passport.data?.items ?? [];
  const onTime = items.filter((i) => i.kind === "on_time_rent" && i.passed).length;

  return (
    <View>
      <Text style={[type.address, { marginBottom: space.page }]}>Rental Passport</Text>
      <OutlinedCard style={{ gap: space.lg }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.lg }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" }}>
            <Text style={[type.title, { color: colors.onPrimary }]}>{passport.data ? onTime : "–"}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={type.cardTitle}>On-time rent months</Text>
            <Text style={type.small}>Facts only. Never citizenship, visa status or country.</Text>
          </View>
        </View>
        <FeatureBox
          items={[
            { icon: ShieldCheck, text: "You see every item before anyone else does" },
            { icon: Link2, text: "Share one link per application; revoke it any time" },
            { icon: Flag, text: "Dispute anything that's wrong" },
          ]}
        />
      </OutlinedCard>

      <SectionHeader title="Your record" action={<SourceBadge source={passport.data?.source} />} />
      {passport.error ? <ErrorNote message="Couldn't load your passport." onRetry={passport.reload} /> : null}
      <Card style={{ paddingVertical: 4 }}>
        {passport.loading && !passport.data
          ? [0, 1, 2].map((i) => <Skeleton key={i} height={40} style={{ marginVertical: 10 }} />)
          : !items.length
            ? <Row first icon={Check} title="No rent months yet" detail="Each on-time rent payment through Bilt is added here." />
            : items.map((i, idx) => (
              <View key={i.id}>
                <Row
                  first={idx === 0}
                  icon={i.disputed_at ? Flag : Check}
                  title={KIND[i.kind]}
                  detail={`${i.kind === "lease_completed" ? i.period : monthLabel(i.period)} · ${i.disputed_at ? "Disputed, under review" : i.source === "sample" ? "Sample item" : "From the demo Bilt account"}`}
                  right={i.disputed_at ? <Badge label="Disputed" tone="gold" /> : <SoftPill label="Dispute" onPress={() => setDisputing(disputing === i.id ? undefined : i.id)} />}
                />
                {disputing === i.id ? (
                  <View style={{ gap: space.sm, paddingBottom: space.lg }}>
                    <Field value={note} onChangeText={setNote} placeholder="What's wrong with this item?" maxLength={500} />
                    <Button
                      label="Send dispute"
                      variant="secondary"
                      disabled={!note.trim()}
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

      <SectionHeader title="Share with a landlord" subtitle="One link per application. It expires in 14 days." />
      <View style={{ gap: space.md }}>
        <Field value={recipient} onChangeText={setRecipient} placeholder="Who is it for? e.g. Hudson Lofts leasing" maxLength={80} />
        <Button
          label="Create share link"
          disabled={!recipient.trim()}
          onPress={() =>
            act(async () => {
              const s = await post<{ token: string }>("/api/passport/shares", { recipient });
              setRecipient("");
              await passport.reload();
              // The link exists now; if the share menu or clipboard is blocked, it's still listed below to copy.
              await shareLink(shareUrl(s.token)).catch(() => {});
            }, "Link created. It's listed below.")
          }
        />
        {(passport.data?.shares ?? []).length ? (
          <Card style={{ paddingVertical: 4 }}>
            {passport.data!.shares.map((s, i) => (
              <View key={s.id} style={[{ paddingVertical: space.md, gap: space.sm }, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                <Text style={type.label}>{s.recipient}</Text>
                <Text selectable style={type.small} numberOfLines={1}>
                  {shareUrl(s.token)}
                </Text>
                <Text style={type.small}>Expires {new Date(s.expires_at).toLocaleDateString()}</Text>
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <SoftPill
                    label="Share"
                    icon={Link2}
                    onPress={() => shareLink(shareUrl(s.token)).then(() => setMsg(undefined), () => setMsg("Couldn't open sharing here. Select the link above and copy it."))}
                  />
                  <SoftPill label="Revoke" icon={Trash2} onPress={() => act(async () => (await del(`/api/passport/shares/${s.id}`), passport.reload()), "Link revoked.")} />
                </View>
              </View>
            ))}
          </Card>
        ) : null}
        {msg ? <Text style={type.dim}>{msg}</Text> : null}
      </View>
    </View>
  );
}

// Bilt's own rentals search (bilt.com > Home > Find a home > Rent). Bilt Campus has no listings of its own, so it sends
// the student there and gets them ready to apply.
const BILT_FIND_A_HOME = "https://www.bilt.com/find-a-home?type=rent";

function FindHome({ onTab }: { onTab: (t: Tab) => void }) {
  const me = useApi<Me>("/api/me");
  const school = me.data?.student.school_name;
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: space.sm }}>
        <Text style={type.headline}>{school ? `Find a home near ${school}` : "Find a home near campus"}</Text>
        <Text style={type.dim}>Search rentals on Bilt, talk to the properties there and sign your lease. Bilt offers points when you move in through it.</Text>
      </View>
      <Button label="Search rentals on Bilt" trailing={ExternalLink} onPress={() => void Linking.openURL(BILT_FIND_A_HOME)} />
      <SectionHeader title="Before you apply" subtitle="What landlords ask a new student for" />
      <OutlinedCard style={{ paddingVertical: 4 }}>
        <Row first icon={ShieldCheck} title="Share your Rental Passport" detail="Your verified ID and rent history in one link" onPress={() => onTab("passport")} />
        <Row icon={KeyRound} title="Report your rent" detail="On-time rent builds the credit landlords check" onPress={() => onTab("rent")} />
      </OutlinedCard>
    </View>
  );
}
