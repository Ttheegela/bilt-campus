// Student onboarding, built from proven fintech flows (Neo, bunq, Affirm on Mobbin) in Bilt's visual language:
// one question per screen, a sticky primary button, a step overview, a document picker and a "checking" screen,
// a big deposit amount, an application summary, and a "card is ready" result. Every decision is the server's.
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowRight,
  BookUser,
  Check,
  ChevronLeft,
  CircleCheck,
  CreditCard,
  FileBadge,
  Globe,
  GraduationCap,
  IdCard,
  KeyRound,
  Lock,
  ScanLine,
  Search,
  ShieldCheck,
  TicketPercent,
  Users,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CardArt } from "@/components/CardArt";
import { Logo } from "@/components/Logo";
import { Badge, Button, Card, Checkbox, CircleButton, FeatureBox, Field, IconTile, OutlinedCard, Row, SoftPill } from "@/components/ui";
import { ApiError, get, invalidate, post, useApi } from "@/lib/api";
import { photos } from "@/lib/photos";
import type { CardDecision, Me } from "@/lib/types";
import { colors, radius, space, TAP, type } from "@/lib/theme";

type Status = "us_citizen" | "permanent_resident" | "student_visa" | "other";
const STATUS_OPTIONS: { value: Status; label: string; detail: string; icon: LucideIcon }[] = [
  { value: "student_visa", label: "Passport and I-20", detail: "On an F-1 student visa. J-1 (DS-2019) support is coming.", icon: Globe },
  { value: "us_citizen", label: "U.S. driver's license or passport", detail: "U.S. citizen", icon: IdCard },
  { value: "permanent_resident", label: "Green card", detail: "Permanent resident", icon: BookUser },
  { value: "other", label: "Something else", detail: "We'll show you what works.", icon: Users },
];

interface SampleSet {
  id: string;
  title: string;
  forStatus: string;
  documents: { docType: string; label: string; holder: string; documentNumber: string; expiresOn: string; school?: string }[];
}

type Step = "intro" | "overview" | "about" | "status" | "docs" | "scan" | "deposit" | "review" | "done";
const PROGRESS: Partial<Record<Step, number>> = { about: 1, status: 2, docs: 3, scan: 4, deposit: 5, review: 6 };
const STEP_LABEL: Partial<Record<Step, string>> = {
  about: "Step 1 of 3 · About you",
  status: "Step 1 of 3 · About you",
  docs: "Step 2 of 3 · Verify your identity",
  scan: "Step 2 of 3 · Verify your identity",
  deposit: "Step 3 of 3 · Set up your card",
  review: "Step 3 of 3 · Set up your card",
};
const DEPOSITS = [20000, 50000, 100000, 200000];
const usd = (c: number) => `$${(c / 100).toLocaleString("en-US")}`;

export default function Onboarding() {
  // Code from a friend's invite link (/join?ref=...), recorded by the server when the account is created.
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const me = useApi<Me>("/api/me");
  const [step, setStep] = useState<Step>("intro");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [invited, setInvited] = useState(false);

  const [name, setName] = useState("");
  const [school, setSchool] = useState<School>();
  const [schoolQuery, setSchoolQuery] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [status, setStatus] = useState<Status>();
  const [sets, setSets] = useState<SampleSet[]>();
  const [picked, setPicked] = useState<string>();
  const [verified, setVerified] = useState<{ label: string; number: string }[]>();
  const [deposit, setDeposit] = useState(50000);
  const [income, setIncome] = useState(false);
  const [cosigner, setCosigner] = useState(false);
  const [pledge, setPledge] = useState(false);
  // Already pledged on the server (e.g. after "Fix and try again"): show the box ticked.
  useEffect(() => {
    if (me.data?.consents.some((c) => c.type === "deposit_pledge")) setPledge(true);
  }, [me.data]);
  const [decision, setDecision] = useState<CardDecision>();

  // A returning student picks up where they left off instead of creating a second account.
  useEffect(() => {
    const m = me.data;
    if (!m || step !== "intro") return;
    if (m.card?.status === "approved") return;
    setName(m.student.display_name);
    if (m.student.school_name && m.student.school_lat != null && m.student.school_lon != null)
      setSchool({ name: m.student.school_name, city: "", state: "", lat: m.student.school_lat, lon: m.student.school_lon });
    if (!m.student.status) setStep("status");
    else if (!m.identityChecks.some((k) => k.result === "verified")) {
      setStatus(m.student.status);
      void get<SampleSet[]>("/api/onboarding/sample-documents").then(setSets);
      setStep("docs");
    } else setStep("deposit");
  }, [me.data, step]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reach Bilt Campus. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      const res = await post<{ invite: string | null }>("/api/onboarding/start", {
        displayName: name,
        // Bilt Campus is for students, and finishing this flow opens their Bilt account (they apply for Bilt Blue).
        student: true,
        school: school && { name: school.name, lat: school.lat, lon: school.lon },
        biltMember: true,
        acceptPrivacyNotice: privacy,
        ref,
      });
      setInvited(res.invite === "joined");
      invalidate("/api/me");
      setStep("status");
    });

  const saveStatus = () =>
    run(async () => {
      await post("/api/onboarding/status", { status });
      const all = await get<SampleSet[]>("/api/onboarding/sample-documents");
      setSets(all);
      const usable = all.filter((x) => (status === "student_visa" ? x.forStatus === "student_visa" : x.forStatus !== "student_visa"));
      if (usable.length === 1) setPicked(usable[0].id);
      setStep("docs");
    });

  const verify = () =>
    run(async () => {
      setStep("scan");
      setVerified(undefined);
      const [r] = await Promise.all([
        post<{ verified: boolean; documents: { label: string; number: string }[] }>("/api/onboarding/documents", { sampleSet: picked }),
        new Promise((res) => setTimeout(res, 1400)), // long enough to read what's being checked
      ]);
      if (!r.verified) {
        setStep("docs");
        throw new ApiError(400, "That document is expired. Choose another.");
      }
      setVerified(r.documents);
    });

  const apply = () =>
    run(async () => {
      await post("/api/consents", { type: "deposit_pledge", accepted: pledge });
      const d = await post<CardDecision>("/api/card/apply", { depositCents: deposit, hasIndependentIncome: income, hasCosigner21: cosigner });
      setDecision(d);
      invalidate("/api/me");
      invalidate("/api/card");
      setStep("done");
    });

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const back: Partial<Record<Step, Step>> = { overview: "intro", about: "overview", status: "about", docs: "status", deposit: "docs", review: "deposit" };
  const usableSets = (sets ?? []).filter((s) => (status === "student_visa" ? s.forStatus === "student_visa" : s.forStatus !== "student_visa"));
  const set = usableSets.find((s) => s.id === picked);

  if (step === "intro") {
    return (
      <Intro
        onStart={() => setStep(me.data ? "status" : "overview")}
        onClose={close}
        invitedBy={!!ref}
      />
    );
  }

  if (step === "done" && decision) {
    return <Result decision={decision} invited={invited} onFix={() => setStep("deposit")} onDone={close} />;
  }

  const footer: Record<string, ReactNode> = {
    overview: <Button label="Continue" trailing={ArrowRight} onPress={() => setStep("about")} disabled={!privacy} />,
    about: <Button label="Continue" trailing={ArrowRight} onPress={start} loading={busy} disabled={!name.trim() || !school} />,
    status: <Button label="Continue" trailing={ArrowRight} onPress={saveStatus} loading={busy} disabled={!status} />,
    docs: <Button label="Check documents" icon={ScanLine} onPress={verify} loading={busy} disabled={!picked} />,
    scan: verified ? <Button label="Continue" trailing={ArrowRight} onPress={() => setStep("deposit")} /> : null,
    deposit: <Button label="Review application" trailing={ArrowRight} onPress={() => setStep("review")} disabled={!income && !cosigner} />,
    review: <Button label="Open my card" icon={Lock} onPress={apply} loading={busy} disabled={!pledge} />,
  };

  return (
    <Shell
      progress={PROGRESS[step]}
      stepLabel={STEP_LABEL[step]}
      onBack={back[step] && !(step === "status" && me.data) ? () => setStep(back[step]!) : undefined}
      onClose={close}
      footer={footer[step]}
      error={error}
    >
      {step === "overview" && (
        <View style={{ gap: space.xl }}>
          <CardArt label="" width={240} />
          <Text style={[type.display, { textAlign: "center" }]}>Bilt Blue for students</Text>
          <OutlinedCard style={{ gap: space.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <ShieldCheck size={18} color={colors.text} />
              <Text style={type.cardTitle}>Privacy notice</Text>
            </View>
            <Text style={type.dim}>
              We keep only what the law and your card need: first name, school, status, the type and number of the document we check (encrypted),
              your consents and your card. Never document images or your nationality. Delete your data any time.
            </Text>
            <Checkbox checked={privacy} onToggle={() => setPrivacy(!privacy)} label="I've read the privacy notice" />
          </OutlinedCard>
          <Text style={[type.small, { textAlign: "center" }]}>Takes about 2 minutes</Text>
        </View>
      )}

      {step === "about" && (
        <View style={{ gap: space.xl }}>
          <Title title="What's your first name?" subtitle="This is how Bilt Campus greets you." />
          <Field value={name} onChangeText={setName} placeholder="First name" autoComplete="given-name" autoFocus maxLength={40} />
          <SchoolSearch query={schoolQuery} onQuery={setSchoolQuery} selected={school} onSelect={setSchool} onClear={() => setSchool(undefined)} />
          {ref ? <Badge label="Joining with a classmate's invite" /> : null}
        </View>
      )}

      {step === "status" && (
        <View style={{ gap: space.lg }}>
          <Title title="Which documents will you use?" subtitle="This decides how we check your identity. It never affects your limit." />
          {STATUS_OPTIONS.map((o) => {
            const on = status === o.value;
            return (
              <Pressable key={o.value} onPress={() => setStatus(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.option, on && styles.optionOn]}>
                <IconTile icon={o.icon} size={44} round />
                <View style={{ flex: 1 }}>
                  <Text style={type.label}>{o.label}</Text>
                  <Text style={[type.small, { marginTop: 2 }]}>{o.detail}</Text>
                </View>
                <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
              </Pressable>
            );
          })}
        </View>
      )}

      {step === "docs" && (
        <View style={{ gap: space.lg }}>
          <Title title={status === "student_visa" ? "Your passport and I-20" : "Your ID"} subtitle="Demo: choose a sample document. Nothing is uploaded." />
          <Row first icon={Globe} title="Documents" detail="ICAO specimen samples for the demo" right={<Badge label="Sample" tone="gold" />} />
          {usableSets.map((s) => {
            const on = picked === s.id;
            return (
              <Pressable key={s.id} onPress={() => setPicked(s.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.option, { alignItems: "flex-start" }, on && styles.optionOn]}>
                <View style={{ flex: 1, gap: space.md }}>
                  <Text style={type.cardTitle}>{s.title}</Text>
                  {s.documents.map((d) => (
                    <View key={d.docType} style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
                      <IconTile icon={d.docType === "i20" ? GraduationCap : d.docType === "passport" ? BookUser : IdCard} size={40} round />
                      <View style={{ flex: 1 }}>
                        <Text style={type.label}>{d.label}</Text>
                        <Text style={type.small}>
                          Specimen holder {d.holder} · {d.documentNumber} · expires {d.expiresOn}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
                <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
              </Pressable>
            );
          })}
          {!sets ? <ActivityIndicator color={colors.textDim} /> : null}
        </View>
      )}

      {step === "scan" && (
        <View style={{ gap: space.xl, alignItems: "center" }}>
          <View style={styles.scanFrame}>
            <Image source={photos.documents} style={StyleSheet.absoluteFill} contentFit="cover" />
            <View style={styles.scanOverlay} />
            <View style={styles.scanBox}>{!verified ? <ActivityIndicator color={colors.text} size="large" /> : <CircleCheck size={56} color={colors.green} strokeWidth={1.6} />}</View>
          </View>
          <Title center title={verified ? "Documents verified" : "Checking your documents"} subtitle={verified ? "We kept the document description the law asks for. No images." : "Expiry, document type and the I-20 program dates."} />
          {set ? (
            <Card style={{ alignSelf: "stretch", paddingVertical: 4 }}>
              {set.documents.map((d, i) => {
                const v = verified?.find((x) => x.label === d.label);
                return (
                  <Row
                    key={d.docType}
                    first={i === 0}
                    icon={d.docType === "i20" ? FileBadge : BookUser}
                    title={d.label}
                    detail={v ? `Verified · ${v.number}` : "Checking…"}
                    right={v ? <Check size={20} color={colors.green} strokeWidth={2.4} /> : <ActivityIndicator color={colors.textDim} />}
                  />
                );
              })}
            </Card>
          ) : null}
        </View>
      )}

      {step === "deposit" && (
        <View style={{ gap: space.xl }}>
          <Title title="Choose your deposit" subtitle="Your deposit becomes your credit limit. It's held separately, never spent." />
          <View style={{ alignItems: "center", gap: 6, paddingVertical: space.lg }}>
            <Text style={[type.money, { fontSize: 56 }]}>{usd(deposit)}</Text>
            <Text style={[type.small, { color: colors.green }]}>= {usd(deposit)} credit limit</Text>
          </View>
          <View style={{ flexDirection: "row", gap: space.sm, justifyContent: "center", flexWrap: "wrap" }}>
            {DEPOSITS.map((c) => (
              <SoftPill key={c} label={usd(c)} active={deposit === c} onPress={() => setDeposit(c)} />
            ))}
          </View>
          <OutlinedCard style={{ gap: space.sm }}>
            <Text style={type.cardTitle}>Ability to pay</Text>
            <Checkbox checked={income} onToggle={() => setIncome(!income)} label="I have my own income or savings" detail="Campus job, stipend or savings" />
            <Checkbox checked={cosigner} onToggle={() => setCosigner(!cosigner)} label="I have a cosigner aged 21 or older" />
            <Text style={type.small}>The bank has to check you can pay, so tick at least one.</Text>
          </OutlinedCard>
        </View>
      )}

      {step === "review" && (
        <View style={{ gap: space.xl }}>
          <Title title="Review your application" />
          <Card style={{ paddingVertical: 4 }}>
            <Row first icon={CreditCard} title="Secured Bilt Blue" />
            <Row icon={Lock} title={`${usd(deposit)} deposit`} detail="Held separately at Bilt's partner bank" />
            <Row icon={KeyRound} title={`${usd(deposit)} credit limit`} detail="Equal to your deposit" />
            <Row icon={TicketPercent} title="No annual fee" detail="Upgrade to Obsidian or Palladium later, only if you choose" />
          </Card>
          <OutlinedCard style={{ gap: space.md }}>
            <Text style={type.cardTitle}>Deposit pledge</Text>
            <FeatureBox items={[{ icon: Lock, text: "This deposit secures your card. If you don't pay, Bilt's bank can use it." }, { icon: ShieldCheck, text: "It's held separately and returned when you graduate to unsecured." }]} />
            <Checkbox checked={pledge} onToggle={() => setPledge(!pledge)} label="I agree to pledge my deposit" />
          </OutlinedCard>
        </View>
      )}
    </Shell>
  );
}

interface School {
  name: string;
  city: string;
  state: string;
  lat: number;
  lon: number;
}

// When the school search is down, the two sample-partner schools can still be picked.
const FALLBACK_SCHOOLS: School[] = [
  { name: "New York University", city: "New York", state: "New York", lat: 40.7295, lon: -73.9965 },
  { name: "Rutgers University–New Brunswick", city: "New Brunswick", state: "New Jersey", lat: 40.5008, lon: -74.4474 },
];

/** Search-as-you-type school picker over every U.S. college and university (`/api/schools`, OpenStreetMap). */
function SchoolSearch({
  query,
  onQuery,
  selected,
  onSelect,
  onClear,
}: {
  query: string;
  onQuery: (q: string) => void;
  selected?: School;
  onSelect: (s: School) => void;
  onClear: () => void;
}) {
  const [results, setResults] = useState<School[]>([]);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return setResults([]);
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(() => {
      get<{ schools: School[] }>(`/api/schools?q=${encodeURIComponent(q)}`)
        .then((r) => !cancelled && (setResults(r.schools), setFailed(false)))
        .catch(() => !cancelled && setFailed(true))
        .finally(() => !cancelled && setSearching(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  return (
    <View style={{ gap: space.md }}>
      <Text style={type.small}>Your school</Text>
      {selected ? (
        <View style={[styles.option, styles.optionOn]}>
          <IconTile icon={GraduationCap} size={44} round />
          <View style={{ flex: 1 }}>
            <Text style={type.label}>{selected.name}</Text>
            {selected.city ? <Text style={[type.small, { marginTop: 2 }]}>{[selected.city, selected.state].filter(Boolean).join(", ")}</Text> : null}
          </View>
          <SoftPill label="Change" onPress={onClear} />
        </View>
      ) : (
        <>
          <Field value={query} onChangeText={onQuery} placeholder="Search your school" icon={Search} autoCorrect={false} maxLength={60} />
          {query.trim().length >= 2 ? (
            <Card style={{ paddingVertical: 4 }}>
              {results.length ? (
                results.map((r, i) => (
                  <Row
                    key={`${r.name}|${r.city}`}
                    first={i === 0}
                    icon={GraduationCap}
                    title={r.name}
                    detail={[r.city, r.state].filter(Boolean).join(", ")}
                    onPress={() => (onSelect(r), onQuery(""))}
                  />
                ))
              ) : (
                <>
                  <Row
                    first
                    icon={Search}
                    title={searching ? "Searching…" : failed ? "School search is unavailable" : "No school found"}
                    detail={searching ? undefined : failed ? "Try again in a minute, or pick one of these." : "Try its full name, like New York University."}
                  />
                  {failed && !searching
                    ? FALLBACK_SCHOOLS.map((r) => (
                        <Row key={r.name} icon={GraduationCap} title={r.name} detail={`${r.city}, ${r.state}`} onPress={() => (onSelect(r), onQuery(""))} />
                      ))
                    : null}
                </>
              )}
            </Card>
          ) : (
            <Text style={type.small}>Any U.S. college or university. Type at least two letters.</Text>
          )}
        </>
      )}
    </View>
  );
}

function Title({ title, subtitle, center }: { title: string; subtitle?: string; center?: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={[type.display, center && { textAlign: "center" }]}>{title}</Text>
      {subtitle ? <Text style={[type.dim, { fontSize: 15 }, center && { textAlign: "center" }]}>{subtitle}</Text> : null}
    </View>
  );
}

function Shell({
  children,
  progress,
  stepLabel,
  onBack,
  onClose,
  footer,
  error,
}: {
  children: ReactNode;
  progress?: number;
  stepLabel?: string;
  onBack?: () => void;
  onClose: () => void;
  footer?: ReactNode;
  error?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: space.xl, gap: space.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {onBack ? <CircleButton icon={ChevronLeft} label="Back" onPress={onBack} /> : <View style={{ width: TAP }} />}
          <CircleButton icon={X} label="Close" onPress={onClose} />
        </View>
        {progress ? (
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${(progress / 6) * 100}%` }]} />
          </View>
        ) : null}
        {stepLabel ? <Text style={type.small}>{stepLabel}</Text> : null}
      </View>
      <ScrollView contentContainerStyle={{ padding: space.page, paddingBottom: 160 }} keyboardShouldPersistTaps="handled">
        {children}
        {error ? <Text style={[type.dim, { color: colors.red, marginTop: space.lg }]}>{error}</Text> : null}
      </ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>{footer}</View> : null}
    </View>
  );
}

/** First-run welcome: what Bilt Campus is, what you'll need, and what happens next. */
function Intro({ onStart, onClose, invitedBy }: { onStart: () => void; onClose: () => void; invitedBy: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: space.page, paddingBottom: 140, gap: space.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Logo size={28} />
          <CircleButton icon={X} label="Close" onPress={onClose} />
        </View>
        <View style={{ gap: 8, marginTop: space.lg }}>
          {invitedBy ? <Badge label="A classmate invited you" /> : null}
          <Text style={[type.display, { fontSize: 32, lineHeight: 38 }]}>Welcome to Bilt Campus</Text>
          <Text style={[type.dim, { fontSize: 16, lineHeight: 22 }]}>
            Bilt for students, including international students: rent that builds credit, a card on day one, and deals near campus.
          </Text>
        </View>

        <OutlinedCard style={{ gap: space.md }}>
          <Text style={type.cardTitle}>What you'll need</Text>
          <FeatureBox
            items={[
              { icon: BookUser, text: "F-1 students: passport and I-20 (J-1 support is coming)" },
              { icon: IdCard, text: "U.S. students: a driver's license or passport" },
              { icon: Lock, text: "A deposit from $200 to $2,000. It becomes your card limit." },
            ]}
          />
          <Text style={type.small}>This demo uses sample documents. Nothing is uploaded.</Text>
        </OutlinedCard>

        <View style={{ gap: space.md }}>
          <Text style={type.cardTitle}>What happens next</Text>
          {[
            { n: 1, t: "Tell us about you", d: "Your first name and school." },
            { n: 2, t: "Verify your identity", d: "We check your documents' type and dates." },
            { n: 3, t: "Open your card", d: "Choose a deposit and get a secured Bilt Blue." },
          ].map((s) => (
            <View key={s.n} style={{ flexDirection: "row", gap: space.lg, alignItems: "center" }}>
              <View style={styles.stepNum}>
                <Text style={type.label}>{s.n}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={type.label}>{s.t}</Text>
                <Text style={type.small}>{s.d}</Text>
              </View>
            </View>
          ))}
          <Text style={type.small}>Then report your rent to build credit and find deals near campus. About 2 minutes.</Text>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
        <Button label="Get started" trailing={ArrowRight} onPress={onStart} />
      </View>
    </View>
  );
}

function Result({ decision, invited, onFix, onDone }: { decision: CardDecision; invited: boolean; onFix: () => void; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const ok = decision.status === "approved";
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ position: "absolute", top: insets.top + 12, right: space.page, zIndex: 2 }}>
        <CircleButton icon={X} label="Close" onPress={onDone} />
      </View>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 40, paddingHorizontal: space.page, paddingBottom: 170, gap: space.xl }}>
        <Text style={[type.display, { textAlign: "center" }]}>{ok ? "Your card is ready" : "Not approved yet"}</Text>
        <Text style={[type.dim, { textAlign: "center", fontSize: 15 }]}>
          {ok ? `Secured Bilt Blue with a ${usd(decision.limitCents)} limit.` : "Here's exactly why, and how to fix it."}
        </Text>
        <CardArt label={ok ? "Default" : ""} dim={!ok} />
        <Card style={{ gap: space.md }}>
          <Text style={type.cardTitle}>{ok ? "Why you're approved" : "Reasons"}</Text>
          {decision.reasons.map((r) => (
            <View key={r} style={{ flexDirection: "row", gap: space.sm }}>
              {ok ? <Check size={18} color={colors.green} strokeWidth={2.3} /> : <X size={18} color={colors.red} strokeWidth={2.3} />}
              <Text style={[type.body, { flex: 1 }]}>{r}</Text>
            </View>
          ))}
          <Text style={type.small}>{decision.nextStep}</Text>
        </Card>
        {ok ? (
          <View>
            <Text style={[type.title, { marginBottom: space.md }]}>What's next?</Text>
            <View style={{ gap: 10 }}>
              <Row first icon={Lock} title="Save your login" detail="Sign in on another device with your phone or email" onPress={() => router.push("/signin")} />
              <Row icon={KeyRound} title="Report your rent" detail="Turn on-time rent into credit history" onPress={() => router.replace("/home")} />
              <Row icon={TicketPercent} title="Find deals near campus" detail="2x or 3x points at partners" onPress={() => router.replace("/deals")} />
              <Row icon={Users} title="Invite classmates" detail={invited ? "You joined with a classmate's link" : "Share your link"} onPress={() => router.replace({ pathname: "/points", params: { tab: "refer" } })} />
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
        {ok ? <Button label="Go to Bilt Campus" onPress={onDone} /> : <Button label="Fix and try again" onPress={onFix} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  progressTrack: { height: 3, borderRadius: 2, backgroundColor: colors.surfaceHigh, overflow: "hidden" },
  progressFill: { height: 3, backgroundColor: colors.text, borderRadius: 2 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.xl, paddingTop: space.md, backgroundColor: colors.bg },
  stepRow: { flexDirection: "row", gap: space.lg, alignItems: "center", padding: space.lg },
  stepNum: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: colors.stroke, alignItems: "center", justifyContent: "center" },
  option: { flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: "transparent" },
  optionOn: { borderColor: colors.text },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.textFaint, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: colors.text },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.text },
  scanFrame: { width: "100%", height: 200, borderRadius: radius.lg, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  scanOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.55)" },
  scanBox: { width: "78%", height: "70%", borderRadius: radius.md, borderWidth: 2, borderColor: "rgba(255,255,255,0.8)", alignItems: "center", justifyContent: "center" },
});
