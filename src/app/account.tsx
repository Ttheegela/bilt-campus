// Account sheet behind the points chip, laid out like Bilt's: a Status card and a Points card side by side,
// the student's campus, then rows for referrals, the Rental Passport and their data.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ChevronRight, Coins, FileLock2, GraduationCap, KeyRound, Layers, ScrollText, UserPlus, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, CircleButton, Skeleton } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { BiltHome, Me } from "@/lib/types";
import { colors, radius, space, type } from "@/lib/theme";


export default function Account() {
  const insets = useSafeAreaInsets();
  const me = useApi<Me>("/api/me");
  const home = useApi<BiltHome>(me.data ? "/api/bilt/home" : null);
  // The saved login (phone or email), if any. /signin handles signing in, saving a login and showing it.
  const auth = useApi<{ account: { login: string } | null }>("/api/auth/me");
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const go = (href: Parameters<typeof router.push>[0]) => {
    close();
    setTimeout(() => router.push(href), 0);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: space.page, paddingBottom: 48, gap: space.md }}>
      <View style={{ alignItems: "flex-end", marginBottom: 72 }}>
        <CircleButton icon={X} label="Close" onPress={close} />
      </View>

      {!me.loading && !me.data ? (
        <View style={{ gap: space.lg }}>
          <Text style={type.headline}>Join Bilt Campus</Text>
          <Text style={type.dim}>Sign up to see your points, your secured card and your Rental Passport.</Text>
          <Button label="Get started" onPress={() => go("/onboarding")} />
          <Button label="Already joined? Sign in" variant="secondary" onPress={() => go("/signin")} />
        </View>
      ) : (
      <>
      <View style={{ flexDirection: "row", gap: space.md }}>
        <Pressable onPress={() => go("/points")} style={({ pressed }) => [styles.tile, { overflow: "hidden" }, pressed && { opacity: 0.9 }]} accessibilityRole="button">
          <LinearGradient colors={["#8FA6C8", "#4F6E9F"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <TileHead icon={<Layers size={22} color="#FFFFFF" strokeWidth={2} />} light />
          <Text style={[type.small, { color: "rgba(255,255,255,0.85)" }]}>Your Status</Text>
          {home.data ? <Text style={[type.cardTitle, { color: "#FFFFFF" }]}>{home.data.tier.replace(/ Tier$/i, "")}</Text> : <Skeleton width={60} />}
        </Pressable>
        <Pressable onPress={() => go("/points")} style={({ pressed }) => [styles.tile, { backgroundColor: colors.surface }, pressed && { opacity: 0.9 }]} accessibilityRole="button">
          <TileHead icon={<Coins size={22} color={colors.text} strokeWidth={2} />} />
          <Text style={[type.small, { color: colors.text }]}>Your Points</Text>
          {home.data ? <Text style={type.cardTitle}>{home.data.points.toLocaleString("en-US")}</Text> : <Skeleton width={60} />}
        </Pressable>
      </View>

      <Pressable onPress={() => go(me.data ? "/home" : "/onboarding")} style={({ pressed }) => [styles.wide, pressed && { opacity: 0.9 }]} accessibilityRole="button">
        <TileHead icon={<GraduationCap size={22} color={colors.text} strokeWidth={1.8} />} />
        <Text style={[type.small, { color: colors.text }]}>You</Text>
        <Text style={[type.body, { color: colors.textDim }]}>
          {me.data ? `${me.data.student.display_name} · Student` : "Join Bilt Campus"}
        </Text>
      </Pressable>

      <View style={{ height: space.sm }} />
      <SheetRow icon={<ScrollText size={20} color={colors.text} strokeWidth={1.8} />} label="Rental Passport" onPress={() => go({ pathname: "/home", params: { tab: "passport" } })} />
      <Pressable onPress={() => go({ pathname: "/points", params: { tab: "refer" } })} style={({ pressed }) => [styles.refer, pressed && { opacity: 0.9 }]} accessibilityRole="button">
        <UserPlus size={20} color={colors.blue} strokeWidth={1.8} />
        <Text style={[type.label, { flex: 1, fontSize: 16, color: colors.blue }]}>Refer a friend</Text>
        <ChevronRight size={20} color={colors.blue} />
      </Pressable>
      <SheetRow
        icon={<KeyRound size={20} color={colors.text} strokeWidth={1.8} />}
        label={auth.data?.account ? auth.data.account.login : "Save your login"}
        onPress={() => go("/signin")}
      />
      <SheetRow icon={<FileLock2 size={20} color={colors.text} strokeWidth={1.8} />} label="Your data" onPress={() => go("/wallet")} />
      </>
      )}
    </ScrollView>
  );
}

function TileHead({ icon, light }: { icon: ReactNode; light?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: "auto" }}>
      {icon}
      <ChevronRight size={20} color={light ? "#FFFFFF" : colors.text} />
    </View>
  );
}

function SheetRow({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]} accessibilityRole="button">
      {icon}
      <Text style={[type.label, { flex: 1, fontSize: 16 }]}>{label}</Text>
      <ChevronRight size={20} color={colors.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, height: 136, borderRadius: radius.lg, padding: space.lg, gap: 4 },
  wide: { height: 120, borderRadius: radius.lg, padding: space.lg, gap: 4, backgroundColor: colors.surface },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingHorizontal: space.sm },
  refer: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: "#EAF3FA" },
});
