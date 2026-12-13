// Concierge, laid out like Bilt's: close button in a circle, a centered intro, suggestion chips, and a pill
// "Ask anything..." bar. Answers explain decisions the app already made; it's never on a tap path.
import { router } from "expo-router";
import { ArrowUp, ConciergeBell, CreditCard, KeyRound, TicketPercent, X, type LucideIcon } from "lucide-react-native";
import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View, type TextStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleButton } from "@/components/ui";
import { ApiError, post, useApi } from "@/lib/api";
import type { Me } from "@/lib/types";
import { colors, radius, shadow, space, type } from "@/lib/theme";

const SUGGESTIONS: { icon: LucideIcon; text: string }[] = [
  { icon: CreditCard, text: "Why is my card limit what it is?" },
  { icon: TicketPercent, text: "Best deal near campus right now?" },
  { icon: KeyRound, text: "How does my rent build credit?" },
];

interface Turn {
  from: "me" | "concierge";
  text: string;
}

const SITE = "https://bilt-campus.netlify.app";
const ORIGIN = Platform.OS === "web" ? window.location.origin : SITE;
const URL_RE = /(https?:\/\/[^\s)]+[^\s).,!?;:'"])/g;

/** Opens links in answers: this app's own pages in the app, anything else in the browser. */
function openLink(url: string) {
  if (url.startsWith(ORIGIN) || url.startsWith(SITE)) {
    const path = url.replace(ORIGIN, "").replace(SITE, "") || "/";
    router.push(path as never);
  } else {
    void Linking.openURL(url);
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

export default function Concierge() {
  const insets = useSafeAreaInsets();
  const me = useApi<Me>("/api/me");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    setDraft("");
    setTurns((t) => [...t, { from: "me", text: question }]);
    setBusy(true);
    try {
      // The last few turns, so follow-ups like "send me that link" work.
      const history = turns.slice(-6).map((t) => ({ role: t.from === "me" ? "user" : "assistant", text: t.text }));
      const { answer } = await post<{ answer: string }>("/api/concierge", { question, history, origin: ORIGIN });
      setTurns((t) => [...t, { from: "concierge", text: answer }]);
    } catch (e) {
      setTurns((t) => [...t, { from: "concierge", text: e instanceof ApiError ? e.message : "I couldn't reach the server. Try again." }]);
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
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
            <Text style={[type.dim, { textAlign: "center" }]}>Your concierge explains your card, your rent and deals near campus. Please don't type document or account numbers.</Text>
            <Text style={[type.small, { textAlign: "center", fontSize: 12 }]}>It can't change your limit; fixed rules set it.</Text>
          </View>
        ) : null}
        {turns.map((t, i) => (
          <View
            key={i}
            style={{
              alignSelf: t.from === "me" ? "flex-end" : "flex-start",
              maxWidth: "86%",
              backgroundColor: t.from === "me" ? colors.primary : colors.surfaceHigh,
              borderRadius: 20,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
            }}
          >
            {t.from === "me" ? (
              <Text style={[type.body, { color: colors.onPrimary }]}>{t.text}</Text>
            ) : (
              <Linked text={t.text} style={[type.body]} />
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
