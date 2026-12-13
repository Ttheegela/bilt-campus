// Company admin dashboard: every Bilt Campus account, money moved in the app, the onboarding funnel, concierge
// token spend, and SAMPLE spending by school and category. Admins only (ADMIN_EMAILS); built for a laptop screen.
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, Button } from "@/components/ui";
import { ApiError, post, useApi } from "@/lib/api";
import { colors, radius, space, type } from "@/lib/theme";

interface Overview {
  totals: Record<string, number>;
  funnel: Record<string, number>;
  declineReasons: { reason: string; count: number }[];
  daily: { day: string; signups: number; questions: number; cost_microusd: number }[];
  bySchool: { school: string; students: number; cards_approved: number; paid_cents: number; questions: number; cost_microusd: number }[];
  accounts: {
    id: string; name: string; school: string | null; joined_at: string; login: string; demo: boolean; last_sign_in_at: string | null;
    card_status: string | null; limit_cents: number | null; deposit_cents: number | null; paid_cents: number; paid_orders: number;
    questions: number; tokens: number; cost_microusd: number;
  }[];
  schoolSpend: { school: string; category: string; spend_cents: number; transactions: number; per_student_cents: number }[];
  biltCard: { source: string; balance: string; availableCredit: string; creditLimit: string; paymentDueDate: string };
  generatedAt: string;
}

const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const usdMicro = (micro: number) => `$${(micro / 1e6).toFixed(micro < 1e6 ? 3 : 2)}`;
const num = (n: number) => n.toLocaleString("en-US");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space.xl, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
        <Text style={type.cardTitle}>{title}</Text>
        {note ? <Badge label={note} tone="dim" /> : null}
      </View>
      {children}
    </View>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 160, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.surface, gap: 2 }}>
      <Text style={type.small}>{label}</Text>
      <Text style={[type.title, { fontWeight: "600" }]}>{value}</Text>
      {sub ? <Text style={type.small}>{sub}</Text> : null}
    </View>
  );
}

/** A simple table that scrolls sideways on narrow screens. */
function Table({ head, rows, widths }: { head: string[]; rows: (string | ReactNode)[][]; widths: number[] }) {
  const cell = (c: string | ReactNode, i: number, bold?: boolean) => (
    <View key={i} style={{ width: widths[i], paddingVertical: 8, paddingRight: space.md }}>
      {typeof c === "string" ? <Text style={[bold ? type.small : type.body, { fontSize: bold ? 12 : 14 }]} numberOfLines={2}>{c}</Text> : c}
    </View>
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View>
        <View style={{ flexDirection: "row", borderBottomWidth: 1, borderColor: colors.border }}>{head.map((h, i) => cell(h, i, true))}</View>
        {rows.map((r, j) => (
          <View key={j} style={{ flexDirection: "row", borderBottomWidth: 1, borderColor: colors.hairline }}>{r.map((c, i) => cell(c, i))}</View>
        ))}
      </View>
    </ScrollView>
  );
}

function Bars({ data, value, label }: { data: Overview["daily"]; value: (d: Overview["daily"][number]) => number; label: (v: number) => string }) {
  const max = Math.max(1, ...data.map(value));
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, height: 120 }}>
      {data.map((d) => (
        <View key={d.day} style={{ flex: 1, alignItems: "center", gap: 4 }} accessibilityLabel={`${day(d.day)}: ${label(value(d))}`}>
          <View style={{ width: "100%", height: Math.max(2, (value(d) / max) * 90), borderRadius: 4, backgroundColor: value(d) ? colors.primary : colors.surfaceHigh }} />
          <Text style={[type.small, { fontSize: 10 }]}>{new Date(d.day).getUTCDate()}</Text>
        </View>
      ))}
    </View>
  );
}

export default function Admin() {
  const insets = useSafeAreaInsets();
  const o = useApi<Overview>("/api/admin/overview");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>();

  if (o.error) {
    const notAdmin = o.error instanceof ApiError && (o.error.status === 404 || o.error.status === 401);
    return (
      <View style={{ flex: 1, padding: space.page, paddingTop: insets.top + 48, gap: space.lg, maxWidth: 480, alignSelf: "center", width: "100%" }}>
        <Text style={type.headline}>{notAdmin ? "Admins only" : "Couldn't load the dashboard"}</Text>
        <Text style={type.dim}>{notAdmin ? "Sign in with an email on the admin list." : o.error.message}</Text>
        <Button label={notAdmin ? "Sign in" : "Try again"} onPress={() => (notAdmin ? router.push("/signin") : o.reload())} />
      </View>
    );
  }
  if (!o.data) return <Text style={[type.dim, { padding: space.page, paddingTop: insets.top + 48 }]}>Loading the dashboard…</Text>;
  const d = o.data;
  const t = d.totals;
  const f = d.funnel;

  async function loadDemo() {
    setBusy(true);
    try {
      const r = await post<{ students: number }>("/api/admin/demo-data", {}, 30_000);
      setNote(`Loaded ${r.students} demo students.`);
      await o.reload();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't load demo data.");
    } finally {
      setBusy(false);
    }
  }

  const funnelSteps: [string, number][] = [
    ["Joined", f.joined],
    ["Answered status question", f.status_answered],
    ["Documents verified", f.documents_verified],
    ["Deposit pledge accepted", f.pledged],
    ["Secured card approved", f.card_approved],
    ["Saved a login", f.saved_login],
    ["Used the concierge", f.used_concierge],
  ];
  const schools = [...new Set(d.schoolSpend.map((r) => r.school))];
  const categories = [...new Set(d.schoolSpend.map((r) => r.category))];
  const spend = (s: string, c: string) => d.schoolSpend.find((r) => r.school === s && r.category === c);
  const topFor = (s: string) => d.schoolSpend.filter((r) => r.school === s).sort((a, b) => b.per_student_cents - a.per_student_cents)[0]?.category;
  const funnelMax = Math.max(1, f.joined);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: space.page, paddingTop: insets.top + space.lg, paddingBottom: 64, gap: space.lg, maxWidth: 1180, width: "100%", alignSelf: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, flexWrap: "wrap" }}>
        <View style={{ flex: 1, minWidth: 260 }}>
          <Text style={type.headline}>Bilt Campus admin</Text>
          <Text style={type.small}>Updated {new Date(d.generatedAt).toLocaleTimeString("en-US")} · logins masked · no immigration status or documents shown</Text>
        </View>
        <Button size="sm" variant="secondary" label="Refresh" onPress={() => o.reload()} />
        <Button size="sm" variant="secondary" label="Load demo data" loading={busy} onPress={loadDemo} />
        <Button size="sm" variant="ghost" label="Sign out" onPress={() => void post("/api/auth/signout", {}).then(() => router.replace("/"))} />
      </View>
      {note ? <Text style={type.small}>{note}</Text> : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
        <Kpi label="Students" value={num(t.students)} sub={`${num(t.students_7d)} joined this week`} />
        <Kpi label="Saved logins" value={num(t.logins)} sub={`${num(t.phone_logins)} phone · ${num(t.email_logins)} email`} />
        <Kpi label="Paid in the app" value={usd(t.paid_cents)} sub={`${num(t.paid_orders)} Bilt Checkout orders · ${usd(t.pending_cents)} pending`} />
        <Kpi label="Deposits held" value={usd(t.deposits_cents)} sub={`${usd(t.limits_cents)} in secured limits`} />
        <Kpi label="Concierge questions" value={num(t.questions)} sub={`${num(t.input_tokens + t.output_tokens)} tokens`} />
        <Kpi label="Concierge spend" value={usdMicro(t.cost_microusd)} sub={t.questions ? `${usdMicro(t.cost_microusd / t.questions)} per question` : "Sonnet 5.5 list price"} />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.lg }}>
        <View style={{ flexGrow: 1, flexBasis: 420 }}>
          <Section title="Onboarding funnel">
            {funnelSteps.map(([label, value]) => (
              <View key={label} style={{ gap: 4 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={type.body}>{label}</Text>
                  <Text style={type.label}>{num(value)} · {Math.round((value / funnelMax) * 100)}%</Text>
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceHigh }}>
                  <View style={{ height: 8, borderRadius: 4, width: `${(value / funnelMax) * 100}%`, backgroundColor: colors.primary }} />
                </View>
              </View>
            ))}
            <Text style={type.small}>Growth: {num(f.joined_by_invite)} joined through a classmate's invite · {num(f.housing_referrals)} housing referrals · {num(f.ratings)} manager ratings</Text>
          </Section>
        </View>
        <View style={{ flexGrow: 1, flexBasis: 420, gap: space.lg }}>
          <Section title="Sign-ups, last 14 days">
            <Bars data={d.daily} value={(x) => x.signups} label={(v) => `${v} sign-ups`} />
          </Section>
          <Section title="Concierge spend, last 14 days">
            <Bars data={d.daily} value={(x) => x.cost_microusd} label={usdMicro} />
          </Section>
        </View>
      </View>

      <Section title="Spending by school and category" note="Sample data">
        <Text style={type.small}>Average monthly spend per active student, Oct to Dec 2026. Bold is each school's top category. In production this comes from Bilt card transactions.</Text>
        <Table
          head={["School", ...categories]}
          widths={[200, ...categories.map(() => 110)]}
          rows={schools.map((s) => [
            s,
            ...categories.map((c) => {
              const r = spend(s, c);
              const top = topFor(s) === c;
              return <Text key={c} style={[type.body, { fontSize: 14, fontWeight: top ? "700" : "400" }]}>{r ? usd(r.per_student_cents) : "–"}</Text>;
            }),
          ])}
        />
      </Section>

      <Section title="By school (Bilt Campus students)">
        <Table
          head={["School", "Students", "Cards approved", "Paid in app", "Concierge questions", "Concierge spend"]}
          widths={[240, 90, 120, 110, 150, 130]}
          rows={d.bySchool.map((r) => [r.school, num(r.students), num(r.cards_approved), usd(r.paid_cents), num(r.questions), usdMicro(r.cost_microusd)])}
        />
      </Section>

      <Section title="Accounts" note={`${d.accounts.length} newest`}>
        <Table
          head={["Name", "School", "Joined", "Login", "Card", "Limit", "Paid in app", "Questions", "Tokens", "Concierge spend"]}
          widths={[120, 220, 80, 150, 90, 80, 100, 90, 90, 120]}
          rows={d.accounts.map((a) => [
            <View key="n" style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
              <Text style={[type.body, { fontSize: 14 }]}>{a.name}</Text>
              {a.demo ? <Badge label="demo" tone="dim" /> : null}
            </View>,
            a.school ?? "–",
            day(a.joined_at),
            a.login,
            a.card_status ?? "–",
            a.limit_cents != null ? usd(a.limit_cents) : "–",
            `${usd(a.paid_cents)}${a.paid_orders ? ` (${a.paid_orders})` : ""}`,
            num(a.questions),
            num(a.tokens),
            usdMicro(a.cost_microusd),
          ])}
        />
      </Section>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.lg }}>
        <View style={{ flexGrow: 1, flexBasis: 420 }}>
          <Section title="Why cards were declined">
            {d.declineReasons.length ? (
              d.declineReasons.map((r) => (
                <Text key={r.reason} style={type.body}>
                  {num(r.count)} × {r.reason}
                </Text>
              ))
            ) : (
              <Text style={type.dim}>No declines yet.</Text>
            )}
          </Section>
        </View>
        <View style={{ flexGrow: 1, flexBasis: 420 }}>
          <Section title="Bilt card spend" note={d.biltCard.source === "live" ? "Live demo account" : "Recorded demo account"}>
            <Text style={type.small}>Every student shares one demo Bilt account in this prototype, so this is that account's card.</Text>
            <Text style={type.body}>Balance {d.biltCard.balance} · available {d.biltCard.availableCredit} of {d.biltCard.creditLimit}</Text>
            <Text style={type.small}>Payment due {d.biltCard.paymentDueDate}</Text>
          </Section>
        </View>
      </View>
    </ScrollView>
  );
}
