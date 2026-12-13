// Student onboarding: privacy notice, status question, sample documents, secured card. Every decision is the server's.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, Card, Chip, Screen } from "@/components/ui";
import { ApiError, get, invalidate, post } from "@/lib/api";
import type { CardDecision, Campus } from "@/lib/types";
import { colors, radius, space, TAP, type } from "@/lib/theme";

type Status = "us_citizen" | "permanent_resident" | "student_visa" | "other";
const STATUS_OPTIONS: { value: Status; label: string; detail: string }[] = [
  { value: "us_citizen", label: "U.S. citizen", detail: "Continue with a U.S. ID" },
  { value: "permanent_resident", label: "Permanent resident", detail: "Continue with your green card" },
  { value: "student_visa", label: "On a student visa (F-1 or J-1)", detail: "Passport and I-20 instead of an SSN" },
  { value: "other", label: "Other", detail: "We'll show you what works" },
];

interface SampleSet {
  id: string;
  title: string;
  forStatus: string;
  documents: { docType: string; label: string; holder: string; documentNumber: string; expiresOn: string; school?: string; programEndDate?: string }[];
}

const STEPS = ["About you", "Status", "Documents", "Card"];

export default function Onboarding() {
  // Code from a classmate's invite link (/join?ref=...), recorded by the server when the account is created.
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const [invited, setInvited] = useState(false);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const [name, setName] = useState("");
  const [campus, setCampus] = useState<Campus>("nyu");
  const [isStudent, setIsStudent] = useState(true);
  const [biltMember, setBiltMember] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [status, setStatus] = useState<Status>();
  const [sets, setSets] = useState<SampleSet[]>();
  const [picked, setPicked] = useState<string>();
  const [verified, setVerified] = useState<{ label: string; number: string }[]>();
  const [deposit, setDeposit] = useState(50000);
  const [income, setIncome] = useState(false);
  const [cosigner, setCosigner] = useState(false);
  const [pledge, setPledge] = useState(false);
  const [decision, setDecision] = useState<CardDecision>();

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
        student: isStudent,
        campus: isStudent ? campus : undefined,
        biltMember,
        acceptPrivacyNotice: privacy,
        ref,
      });
      setInvited(res.invite === "joined");
      invalidate("/api/me");
      setStep(1);
    });

  const saveStatus = () =>
    run(async () => {
      await post("/api/onboarding/status", { status });
      setSets(await get<SampleSet[]>("/api/onboarding/sample-documents"));
      setStep(2);
    });

  const verify = () =>
    run(async () => {
      const r = await post<{ verified: boolean; documents: { label: string; number: string }[] }>("/api/onboarding/documents", { sampleSet: picked });
      if (!r.verified) throw new ApiError(400, "A document is expired. Try another.");
      setVerified(r.documents);
    });

  const apply = () =>
    run(async () => {
      await post("/api/consents", { type: "deposit_pledge", accepted: pledge });
      const d = await post<CardDecision>("/api/card/apply", { depositCents: deposit, hasIndependentIncome: income, hasCosigner21: cosigner });
      setDecision(d);
      invalidate("/api/me");
    });

  const usableSets = (sets ?? []).filter((s) => (status === "student_visa" ? s.forStatus === "student_visa" : s.forStatus !== "student_visa"));

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Pressable onPress={() => (step > 0 && !decision ? setStep(step - 1) : router.back())} style={styles.back} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>
          {STEPS.map((s, i) => (
            <View key={s} style={[styles.progress, i <= step && { backgroundColor: colors.text }]} />
          ))}
        </View>
      </View>
      <Text style={[type.small, { marginTop: space.md }]}>
        Step {step + 1} of {STEPS.length} · {STEPS[step]}
      </Text>

      {step === 0 && (
        <View style={{ gap: space.lg, marginTop: space.md }}>
          <Text style={type.hero}>{isStudent ? "Join Bilt as a student" : "Join Bilt Campus"}</Text>
          <Text style={type.dim}>
            {isStudent ? "Build credit from rent, get a card on day one, and save near campus." : "Build credit from rent and get a card on day one."}
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="First name"
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            autoComplete="given-name"
            maxLength={40}
          />
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Chip label="I'm a student" active={isStudent} onPress={() => setIsStudent(true)} />
            <Chip label="Not a student" active={!isStudent} onPress={() => setIsStudent(false)} />
          </View>
          {isStudent ? (
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <Chip label="NYU" active={campus === "nyu"} onPress={() => setCampus("nyu")} />
              <Chip label="Rutgers New Brunswick" active={campus === "rutgers-nb"} onPress={() => setCampus("rutgers-nb")} />
            </View>
          ) : null}
          <Check checked={biltMember} onToggle={() => setBiltMember(!biltMember)} label="I already have a Bilt account" />
          <Card style={{ gap: space.sm }}>
            <Text style={type.heading}>Privacy notice</Text>
            <Text style={type.dim}>
              We keep only what the law and your card need: the type and number of the document we checked (encrypted), your consents, and your card.
              We never store document images, and we never ask your nationality. Delete your data any time from the Card tab.
            </Text>
            <Check checked={privacy} onToggle={() => setPrivacy(!privacy)} label="I've read the privacy notice" />
          </Card>
          <Button label="Continue" onPress={start} loading={busy} disabled={!name.trim() || !privacy} />
        </View>
      )}

      {step === 1 && (
        <View style={{ gap: space.md, marginTop: space.md }}>
          {invited ? <Text style={[type.small, { color: colors.good }]}>You joined through a friend's invite link.</Text> : null}
          <Text style={type.title}>What's your citizenship or immigration status?</Text>
          <Text style={type.dim}>This decides which documents you'll use. It never affects your limit.</Text>
          {STATUS_OPTIONS.map((o) => (
            <Card key={o.value} onPress={() => setStatus(o.value)} style={[styles.option, status === o.value && styles.optionOn]}>
              <View style={{ flex: 1 }}>
                <Text style={type.heading}>{o.label}</Text>
                <Text style={type.dim}>{o.detail}</Text>
              </View>
              <Ionicons name={status === o.value ? "radio-button-on" : "radio-button-off"} size={22} color={colors.text} />
            </Card>
          ))}
          <Button label="Continue" onPress={saveStatus} loading={busy} disabled={!status} />
        </View>
      )}

      {step === 2 && (
        <View style={{ gap: space.md, marginTop: space.md }}>
          <Text style={type.title}>{status === "student_visa" ? "Passport and I-20" : "Your ID"}</Text>
          <View style={styles.notice}>
            <Ionicons name="information-circle" size={18} color={colors.warn} />
            <Text style={[type.small, { flex: 1, color: colors.warn }]}>Demo: choose a sample document. Nothing is uploaded.</Text>
          </View>
          {usableSets.map((s) => (
            <Card key={s.id} onPress={() => !verified && setPicked(s.id)} style={[{ gap: space.sm }, picked === s.id && styles.optionOn]}>
              <Text style={type.heading}>{s.title}</Text>
              {s.documents.map((d) => (
                <View key={d.docType} style={styles.doc}>
                  <Ionicons name={d.docType === "i20" ? "school" : "id-card"} size={20} color={colors.textDim} />
                  <View style={{ flex: 1 }}>
                    <Text style={type.label}>
                      {d.label} · {d.holder}
                    </Text>
                    <Text style={type.small}>
                      {d.documentNumber} · expires {d.expiresOn}
                      {d.school ? ` · ${d.school}` : ""}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          ))}
          {verified ? (
            <Card style={{ gap: space.sm }}>
              {verified.map((d) => (
                <View key={d.label} style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
                  <Ionicons name="checkmark-circle" size={20} color={colors.good} />
                  <Text style={type.body}>
                    {d.label} verified · {d.number}
                  </Text>
                </View>
              ))}
              <Text style={type.small}>Stored: document type and number (encrypted), expiry, method and result. No images.</Text>
            </Card>
          ) : null}
          {verified ? <Button label="Continue" onPress={() => setStep(3)} /> : <Button label="Verify" onPress={verify} loading={busy} disabled={!picked} />}
        </View>
      )}

      {step === 3 && (
        <View style={{ gap: space.md, marginTop: space.md }}>
          <Text style={type.title}>Secured Bilt Blue</Text>
          <Text style={type.dim}>Your deposit becomes your limit. Bilt Blue has no annual fee.</Text>
          <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
            {[20000, 50000, 100000, 200000].map((c) => (
              <Chip key={c} label={`$${c / 100}`} active={deposit === c} onPress={() => !decision && setDeposit(c)} />
            ))}
          </View>
          <Card style={{ gap: space.sm }}>
            <Text style={type.heading}>Ability to pay</Text>
            <Check checked={income} onToggle={() => setIncome(!income)} label="I have my own income or savings (campus job, stipend, savings)" />
            <Check checked={cosigner} onToggle={() => setCosigner(!cosigner)} label="I have a cosigner aged 21 or older" />
            <Text style={type.small}>Under 21, one of these is required by law (Reg Z 1026.51(b)).</Text>
          </Card>
          <Card style={{ gap: space.sm }}>
            <Text style={type.heading}>Deposit pledge</Text>
            <Text style={type.dim}>
              This deposit secures your card. If you don't pay, Bilt's bank can use it. It is held separately and not spent.
            </Text>
            <Check checked={pledge} onToggle={() => setPledge(!pledge)} label="I agree to pledge my deposit" />
          </Card>
          {decision ? (
            <Card style={{ gap: space.sm, borderWidth: 1, borderColor: decision.status === "approved" ? colors.good : colors.bad }}>
              <Text style={[type.title, { color: decision.status === "approved" ? colors.good : colors.bad }]}>
                {decision.status === "approved" ? `Approved: $${decision.limitCents / 100} limit` : "Not yet"}
              </Text>
              {decision.reasons.map((r) => (
                <Text key={r} style={type.body}>
                  • {r}
                </Text>
              ))}
              <Text style={type.dim}>{decision.nextStep}</Text>
            </Card>
          ) : null}
          {decision?.status === "approved" ? (
            <Button label="Go to Bilt Campus" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
          ) : (
            <Button label={decision ? "Try again" : "Open my card"} onPress={apply} loading={busy} />
          )}
        </View>
      )}

      {error ? <Text style={[type.dim, { color: colors.bad, marginTop: space.md }]}>{error}</Text> : null}
    </Screen>
  );
}

function Check({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <Pressable onPress={onToggle} style={styles.check} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <Ionicons name={checked ? "checkbox" : "square-outline"} size={22} color={colors.text} />
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: { width: TAP, height: TAP, borderRadius: TAP / 2, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  progress: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.cardHigh },
  input: { minHeight: 52, borderRadius: radius.md, backgroundColor: colors.card, color: colors.text, paddingHorizontal: space.lg, fontSize: 16 },
  option: { flexDirection: "row", alignItems: "center", gap: space.md, borderWidth: 1, borderColor: "transparent" },
  optionOn: { borderWidth: 1, borderColor: colors.text },
  doc: { flexDirection: "row", gap: space.md, alignItems: "center", paddingVertical: 4 },
  notice: { flexDirection: "row", gap: space.sm, alignItems: "center", padding: space.md, borderRadius: radius.md, backgroundColor: "#2A2410" },
  check: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: TAP },
});
