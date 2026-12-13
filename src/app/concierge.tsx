// Concierge, laid out like Bilt's: close button in a circle, a centered intro, suggestion chips, and a pill
// "Ask anything..." bar. Answers explain decisions the app already made; it's never on a tap path.
import { router } from "expo-router";
import { ArrowUp, ConciergeBell, CreditCard, KeyRound, TicketPercent, X, type LucideIcon } from "lucide-react-native";
import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, type TextStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleButton } from "@/components/ui";
import { ApiError, post } from "@/lib/api";
import { colors, radius, space, type } from "@/lib/theme";

const SUGGESTIONS: { icon: LucideIcon; text: string }[] = [
  { icon: CreditCard, text: "Why is my card limit what it is?" },
  { icon: TicketPercent, text: "Best deal near campus right now?" },
  { icon: KeyRound, text: "How does my rent build credit?" },
];

interface Turn {
  from: "me" | "concierge";
  text: string;
}

export default function Concierge() {
  const insets = useSafeAreaInsets();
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
      const { answer } = await post<{ answer: string }>("/api/concierge", { question });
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
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: space.lg, flexDirection: "row" }}>
        <CircleButton icon={X} label="Close" onPress={() => router.back()} />
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: space.xl, gap: space.md, flexGrow: 1, justifyContent: turns.length ? "flex-start" : "center" }}>
        {turns.length === 0 ? (
          <View style={{ alignItems: "center", gap: space.md }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" }}>
              <ConciergeBell size={34} color={colors.onPrimary} strokeWidth={1.7} />
            </View>
            <Text style={[type.title, { textAlign: "center", marginTop: space.sm }]}>Ask your campus concierge</Text>
            <Text style={[type.dim, { textAlign: "center", fontSize: 15 }]}>About your card, your rent, or deals near campus. Please don't type document or account numbers.</Text>
            <Text style={[type.small, { textAlign: "center" }]}>It explains decisions the app made. It can't change your limit.</Text>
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
            <Text style={[type.body, t.from === "me" && { color: colors.onPrimary }]}>{t.text}</Text>
          </View>
        ))}
        {busy ? <ActivityIndicator color={colors.textDim} style={{ alignSelf: "flex-start" }} /> : null}
      </ScrollView>

      {turns.length === 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm }} style={{ flexGrow: 0, marginBottom: space.md }}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s.text} onPress={() => ask(s.text)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surfaceHigh }, pressed && { opacity: 0.8 }]}>
              <s.icon size={17} color={colors.text} strokeWidth={1.8} />
              <Text style={type.label}>{s.text}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={{ paddingHorizontal: space.lg, paddingBottom: insets.bottom + space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.surfaceHigh, paddingLeft: space.xl, paddingRight: 6 }}>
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
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", opacity: !draft.trim() || busy ? 0.35 : 1 }}
          >
            <ArrowUp size={22} color={colors.onPrimary} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
