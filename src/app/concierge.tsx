// Concierge, laid out like Bilt's: close button in a circle, a centered intro, suggestion chips, and a pill
// "Ask anything..." bar. It gets things done: links come back as cards with Copy/Share/Open, anything that changes
// data waits for the student's Confirm tap, and a "Talk to a person" card offers chat, a callback or a scheduled call.
import { router } from "expo-router";
import {
  ArrowUp,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  Check,
  ConciergeBell,
  Copy,
  CreditCard,
  Headset,
  Link2,
  MessageCircle,
  PhoneCall,
  Share2,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, Text, TextInput, View, type TextStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, CircleButton, Icon } from "@/components/ui";
import { ApiError, invalidate, post, useApi } from "@/lib/api";
import type { Me } from "@/lib/types";
import { colors, radius, shadow, space, type } from "@/lib/theme";

const SUGGESTIONS: { icon: LucideIcon; text: string }[] = [
  { icon: Link2, text: "Send me my invite link" },
  { icon: CreditCard, text: "What's my card status?" },
  { icon: CalendarDays, text: "What's on near campus this week?" },
  { icon: Headset, text: "I see a charge I don't recognize" },
];

// Same shape as ConciergeCard in server/concierge.ts.
type Card =
  | { kind: "link"; label: string; url: string }
  | { kind: "passport_share"; label: string; recipient: string }
  | { kind: "passport_dispute"; label: string; itemId: string; note: string }
  | { kind: "housing_referral"; label: string; property: string }
  | { kind: "human_help"; topic: string; summary: string };

interface Turn {
  from: "me" | "concierge";
  text: string;
  cards?: Card[];
}

const SITE = "https://bilt-campus.netlify.app";
const ORIGIN = Platform.OS === "web" ? window.location.origin : SITE;
const URL_RE = /(https?:\/\/[^\s)]+[^\s).,!?;:'"])/g;
const ANSWER_TIMEOUT_MS = 45_000; // the model may call a few tools before it answers

/** Opens links in answers: this app's own pages in the app, anything else in the browser. */
function openLink(url: string) {
  if (url.startsWith(ORIGIN) || url.startsWith(SITE)) {
    const path = url.replace(ORIGIN, "").replace(SITE, "") || "/";
    router.push(path as never);
  } else {
    void Linking.openURL(url);
  }
}

async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    window.prompt("Copy this link", url); // no clipboard access (e.g. plain http on a LAN address)
  }
}

/** The phone's share sheet (it has Copy too); on web, the browser's share sheet or else the clipboard. */
async function shareLink(url: string) {
  try {
    await Share.share({ message: url });
  } catch {
    if (Platform.OS === "web") await copyLink(url);
  }
}

/** Answer text with tappable links. */
function Linked({ text, style }: { text: string; style: TextStyle[] }) {
  const parts = text.split(URL_RE);
  return (
    <Text style={style}>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Text key={i} style={{ textDecorationLine: "underline", color: colors.primary }} onPress={() => openLink(p)} accessibilityRole="link">
            {p}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

function CardBox({ children }: { children: ReactNode }) {
  return (
    <View style={{ alignSelf: "flex-start", width: "86%", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.lg, gap: space.md, backgroundColor: colors.bg }}>
      {children}
    </View>
  );
}

function LinkCard({ card }: { card: Extract<Card, { kind: "link" }> }) {
  const [copied, setCopied] = useState(false);
  return (
    <CardBox>
      <View style={{ gap: 2 }}>
        <Text style={type.label}>{card.label}</Text>
        <Text style={type.small} numberOfLines={1}>
          {card.url.replace(/^https?:\/\//, "")}
        </Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {Platform.OS === "web" ? (
          <Button size="sm" variant="secondary" icon={copied ? Check : Copy} label={copied ? "Copied" : "Copy"} onPress={() => void copyLink(card.url).then(() => setCopied(true))} />
        ) : null}
        <Button size="sm" variant="secondary" icon={Share2} label="Share" onPress={() => void shareLink(card.url)} />
        <Button size="sm" variant="ghost" icon={ArrowUpRight} label="Open" onPress={() => openLink(card.url)} />
      </View>
    </CardBox>
  );
}

/** Runs a confirmed action through the app's own API and returns the concierge's follow-up. */
async function runAction(card: Exclude<Card, { kind: "link" } | { kind: "human_help" }>): Promise<Turn> {
  if (card.kind === "passport_share") {
    const share = await post<{ token: string }>("/api/passport/shares", { recipient: card.recipient });
    invalidate("/api/passport");
    return {
      from: "concierge",
      text: `Done. Send this link to ${card.recipient}. It shows your rent record for 14 days, and you can revoke it in Rental Passport.`,
      cards: [{ kind: "link", label: "Rental Passport link", url: `${ORIGIN}/shared/${share.token}` }],
    };
  }
  if (card.kind === "passport_dispute") {
    await post(`/api/passport/items/${card.itemId}/dispute`, { note: card.note });
    invalidate("/api/passport");
    return { from: "concierge", text: "Dispute filed. It's marked on that item in Rental Passport." };
  }
  const referral = await post<{ code: string }>("/api/referrals", { property: card.property });
  invalidate("/api/referrals");
  return {
    from: "concierge",
    text: "Referral created. Send this link to your friend; they need a Bilt account to accept.",
    cards: [{ kind: "link", label: `Housing referral: ${card.property}`, url: `${ORIGIN}/housing?code=${referral.code}` }],
  };
}

const CONFIRM_DETAIL: Record<string, string> = {
  passport_share: "Makes a link that shows your on-time rent record. It expires in 14 days and you can revoke it anytime.",
  housing_referral: "Makes a link for one friend who has a Bilt account. Bilt pays the points.",
};

function ConfirmCard({ card, onDone }: { card: Exclude<Card, { kind: "link" } | { kind: "human_help" }>; onDone: (t: Turn) => void }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "skipped">("idle");
  async function confirm() {
    setState("busy");
    try {
      onDone(await runAction(card));
      setState("done");
    } catch (e) {
      setState("idle");
      onDone({ from: "concierge", text: e instanceof ApiError ? e.message : "That didn't go through. Try again." });
    }
  }
  return (
    <CardBox>
      <View style={{ gap: 2 }}>
        <Text style={type.label}>{card.label}</Text>
        <Text style={type.small}>{card.kind === "passport_dispute" ? `"${card.note}"` : CONFIRM_DETAIL[card.kind]}</Text>
      </View>
      {state === "done" || state === "skipped" ? (
        <Text style={type.small}>{state === "done" ? "Done" : "Not now"}</Text>
      ) : (
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <Button size="sm" label="Confirm" loading={state === "busy"} onPress={() => void confirm()} />
          <Button size="sm" variant="ghost" label="Not now" disabled={state === "busy"} onPress={() => setState("skipped")} />
        </View>
      )}
    </CardBox>
  );
}

/** The next four whole hours between 9 AM and 7 PM, at least 30 minutes away. */
function callSlots(): Date[] {
  const slots: Date[] = [];
  const t = new Date();
  t.setMinutes(0, 0, 0);
  while (slots.length < 4) {
    t.setHours(t.getHours() + 1);
    if (t.getHours() >= 9 && t.getHours() <= 19 && t.getTime() > Date.now() + 30 * 60_000) slots.push(new Date(t));
  }
  return slots;
}
const slotLabel = (d: Date) => d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function HumanCard({ card, onDone }: { card: Extract<Card, { kind: "human_help" }>; onDone: (t: Turn) => void }) {
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function choose(channel: "chat" | "callback" | "scheduled", at?: Date) {
    setBusy(true);
    try {
      const r = await post<{ ref: string }>("/api/concierge/handoff", { channel, topic: card.topic, at: at?.toISOString() });
      const text =
        channel === "chat"
          ? `You're in line for a Bilt Member Services specialist (case ${r.ref}). They'll join this chat with the summary above, so you won't need to repeat yourself.`
          : channel === "callback"
            ? `A specialist will call the phone number on your Bilt account within 5-10 minutes (case ${r.ref}).`
            : `Call booked for ${slotLabel(at!)} (case ${r.ref}). A specialist will call the phone number on your Bilt account.`;
      onDone({ from: "concierge", text });
      setDone(true);
    } catch (e) {
      onDone({ from: "concierge", text: e instanceof ApiError ? e.message : "That didn't go through. Try again." });
    } finally {
      setBusy(false);
    }
  }

  const option = (icon: LucideIcon, label: string, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh }, pressed && { opacity: 0.8 }]}
    >
      <Icon as={icon} size={18} />
      <Text style={[type.label, { fontSize: 14 }]}>{label}</Text>
    </Pressable>
  );

  return (
    <CardBox>
      <View style={{ gap: 2 }}>
        <Text style={type.label}>Talk to a person</Text>
        <Text style={type.small}>What the specialist will see: {card.summary}</Text>
      </View>
      {done ? (
        <Text style={type.small}>Requested. Prototype: in the Bilt app this opens a Member Services case; no call is placed here.</Text>
      ) : picking ? (
        <View style={{ gap: space.sm }}>
          {callSlots().map((d) => option(CalendarClock, slotLabel(d), () => void choose("scheduled", d)))}
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          {option(MessageCircle, "Chat with a person here", () => void choose("chat"))}
          {option(PhoneCall, "Call me back in 5-10 minutes", () => void choose("callback"))}
          {option(CalendarClock, "Schedule a call", () => setPicking(true))}
        </View>
      )}
      {busy ? <ActivityIndicator color={colors.textDim} style={{ alignSelf: "flex-start" }} /> : null}
    </CardBox>
  );
}

export default function Concierge() {
  const insets = useSafeAreaInsets();
  const me = useApi<Me>("/api/me");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const toEnd = () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  const add = (t: Turn) => {
    setTurns((all) => [...all, t]);
    toEnd();
  };

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    setDraft("");
    setTurns((t) => [...t, { from: "me", text: question }]);
    setBusy(true);
    try {
      // The last few turns, so follow-ups like "send me that link" work.
      const history = turns.slice(-6).map((t) => ({ role: t.from === "me" ? "user" : "assistant", text: t.text }));
      const { answer, cards } = await post<{ answer: string; cards?: Card[] }>("/api/concierge", { question, history, origin: ORIGIN }, ANSWER_TIMEOUT_MS);
      setTurns((t) => [...t, { from: "concierge", text: answer, cards }]);
    } catch (e) {
      setTurns((t) => [...t, { from: "concierge", text: e instanceof ApiError ? e.message : "I couldn't reach the server. Try again." }]);
    } finally {
      setBusy(false);
      toEnd();
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: space.lg, flexDirection: "row", justifyContent: "flex-end" }}>
        <CircleButton icon={X} label="Close" onPress={() => router.back()} />
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: space.xl, gap: space.md, flexGrow: 1, justifyContent: turns.length ? "flex-start" : "center" }}>
        {turns.length === 0 ? (
          <View style={{ alignItems: "center", gap: space.md }}>
            <ConciergeBell size={40} color="#8E9196" fill="#A9ACB1" strokeWidth={1.6} />
            <Text style={[type.cardTitle, { textAlign: "center", fontWeight: "600" }]}>{me.data ? `Welcome, ${me.data.student.display_name}` : "Welcome"}</Text>
            <Text style={[type.dim, { textAlign: "center" }]}>
              Your concierge sends links, checks your card and rent, files disputes, finds tables and gets you a person. Please don't type document or account numbers.
            </Text>
            <Text style={[type.small, { textAlign: "center", fontSize: 12 }]}>It can't change your limit; fixed rules set it. Questions are logged without personal details.</Text>
          </View>
        ) : null}
        {turns.map((t, i) => (
          <View key={i} style={{ gap: space.sm }}>
            <View
              style={{
                alignSelf: t.from === "me" ? "flex-end" : "flex-start",
                maxWidth: "86%",
                backgroundColor: t.from === "me" ? colors.primary : colors.surfaceHigh,
                borderRadius: 20,
                paddingHorizontal: space.lg,
                paddingVertical: space.md,
              }}
            >
              {t.from === "me" ? <Text style={[type.body, { color: colors.onPrimary }]}>{t.text}</Text> : <Linked text={t.text} style={[type.body]} />}
            </View>
            {t.cards?.map((card, j) =>
              card.kind === "link" ? (
                <LinkCard key={j} card={card} />
              ) : card.kind === "human_help" ? (
                <HumanCard key={j} card={card} onDone={add} />
              ) : (
                <ConfirmCard key={j} card={card} onDone={add} />
              ),
            )}
          </View>
        ))}
        {busy ? <ActivityIndicator color={colors.textDim} style={{ alignSelf: "flex-start" }} /> : null}
      </ScrollView>

      {turns.length === 0 ? (
        <View style={{ paddingHorizontal: space.lg, gap: space.sm, alignItems: "flex-start", marginBottom: space.lg }}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s.text} onPress={() => ask(s.text)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surfaceHigh }, pressed && { opacity: 0.8 }]}>
              <s.icon size={16} color={colors.text} strokeWidth={2} />
              <Text style={[type.label, { fontSize: 14 }]}>{s.text}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ paddingHorizontal: space.lg, paddingBottom: insets.bottom + space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.bg, paddingLeft: space.xl, paddingRight: 8, ...shadow.bar, shadowOpacity: 0.12, shadowRadius: 20 }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => ask(draft)}
            placeholder="Ask anything..."
            placeholderTextColor={colors.textDim}
            style={{ flex: 1, color: colors.text, fontSize: 17, minHeight: 44, outlineStyle: "none" } as unknown as TextStyle}
            maxLength={500}
            returnKeyType="send"
          />
          <Pressable
            onPress={() => ask(draft)}
            disabled={!draft.trim() || busy}
            accessibilityLabel="Send"
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: !draft.trim() || busy ? colors.surfaceHigh : colors.primary, alignItems: "center", justifyContent: "center" }}
          >
            <ArrowUp size={20} color={!draft.trim() || busy ? colors.textFaint : colors.onPrimary} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
