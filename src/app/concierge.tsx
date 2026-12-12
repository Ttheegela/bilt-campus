// Concierge: answers from facts the server already computed. Opened from the white round button; never on a tap path.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chip } from "@/components/ui";
import { ApiError, post } from "@/lib/api";
import { colors, radius, space, TAP, type } from "@/lib/theme";

const SUGGESTIONS = ["Why is my card limit what it is?", "Best deal near campus right now?", "How does my rent build credit?", "When can I get an unsecured card?"];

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
      <View style={{ paddingTop: insets.top + space.sm, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Pressable onPress={() => router.back()} style={{ width: TAP, height: TAP, justifyContent: "center" }} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={type.title}>Concierge</Text>
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: space.lg, gap: space.md }}>
        {turns.length === 0 ? (
          <View style={{ gap: space.md }}>
            <Text style={type.dim}>Ask about your card, rent or deals near campus. Please don't type personal details like document or account numbers.</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {SUGGESTIONS.map((s) => (
                <Chip key={s} label={s} onPress={() => ask(s)} />
              ))}
            </View>
            <Text style={type.small}>Answers explain decisions the app already made; the concierge can't change your limit or eligibility.</Text>
          </View>
        ) : null}
        {turns.map((t, i) => (
          <View
            key={i}
            style={{
              alignSelf: t.from === "me" ? "flex-end" : "flex-start",
              maxWidth: "85%",
              backgroundColor: t.from === "me" ? colors.text : colors.card,
              borderRadius: radius.lg,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
            }}
          >
            <Text style={[type.body, t.from === "me" && { color: colors.bg }]}>{t.text}</Text>
          </View>
        ))}
        {busy ? <ActivityIndicator color={colors.textDim} style={{ alignSelf: "flex-start" }} /> : null}
      </ScrollView>

      <View style={{ flexDirection: "row", gap: space.sm, padding: space.lg, paddingBottom: insets.bottom + space.md }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => ask(draft)}
          placeholder="Ask the concierge"
          placeholderTextColor={colors.textFaint}
          style={{ flex: 1, minHeight: 48, borderRadius: radius.pill, backgroundColor: colors.card, color: colors.text, paddingHorizontal: space.lg, fontSize: 16 }}
          maxLength={500}
          returnKeyType="send"
        />
        <Pressable
          onPress={() => ask(draft)}
          disabled={!draft.trim() || busy}
          style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", opacity: !draft.trim() || busy ? 0.4 : 1 }}
          accessibilityLabel="Send"
        >
          <Ionicons name="arrow-up" size={22} color={colors.bg} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
