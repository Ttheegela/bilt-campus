// Floating white glass pill tab bar with five line icons (the active one black and bold), plus a separate black
// round concierge button with a service bell: Bilt's navigation.
import { router } from "expo-router";
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from "expo-router/ui";
import { Coins, ConciergeBell, CreditCard, House, MapPin, TicketPercent, type LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass, webBadgeClearance } from "@/components/ui";
import { colors, radius, shadow } from "@/lib/theme";

const TABS: { name: string; href: "/" | "/home" | "/deals" | "/points" | "/wallet"; icon: LucideIcon; label: string }[] = [
  { name: "index", href: "/", icon: MapPin, label: "Explore" },
  { name: "home", href: "/home", icon: House, label: "Home and rent" },
  { name: "deals", href: "/deals", icon: TicketPercent, label: "Campus deals" },
  { name: "points", href: "/points", icon: Coins, label: "Points" },
  { name: "wallet", href: "/wallet", icon: CreditCard, label: "Wallet" },
];

type TabButtonProps = TabTriggerSlotProps & { icon: LucideIcon; label: string };

function TabButton({ icon: Glyph, label, isFocused, ...props }: TabButtonProps) {
  return (
    <Pressable {...(props as object)} style={styles.tab} accessibilityLabel={label} accessibilityRole="tab" accessibilityState={{ selected: !!isFocused }}>
      <View style={styles.capsule}>
        {/* Bilt: inactive icons are grey outlines; the active one is black and solid. */}
        <Glyph size={24} color={isFocused ? colors.text : colors.textDim} strokeWidth={isFocused ? 2.4 : 1.7} fill={isFocused && FILLABLE.has(label) ? colors.text : "none"} />
      </View>
    </Pressable>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // On the public web copy, Netlify's Free plan pins a "Powered by Netlify" badge to the bottom right; sit above it.
  const bottom = Math.max(insets.bottom - 6, 12) + webBadgeClearance();
  // Bilt's bar, measured at 390px: a 288x56 pill 16px from the left, a 56px bell 14px to its right.
  const barW = Math.min(BAR_W, width - 2 * EDGE - BELL - GAP);
  const left = Math.max(EDGE, (width - (barW + GAP + BELL)) / 2);
  // TabTriggers must be direct children of TabList: that's how expo-router/ui registers the routes.
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <View style={{ ...styles.bar, bottom, left, width: barW }}>
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <TabButton icon={t.icon} label={t.label} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
      <Glass strong style={[styles.barGlass, { bottom, left, width: barW }]} />
      <Pressable
        onPress={() => router.push("/concierge")}
        style={({ pressed }) => [styles.concierge, { bottom, left: left + barW + GAP }, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel="Ask the concierge"
      >
        <ConciergeBell size={24} color={colors.onPrimary} strokeWidth={2} fill={colors.onPrimary} />
      </Pressable>
    </Tabs>
  );
}

const BAR_W = 288;
const BAR_H = 56;
const BELL = 56;
const GAP = 14;
const EDGE = 16;
// Icons that read well filled (Bilt's active glyphs are solid).
const FILLABLE = new Set(["Explore", "Home and rent"]);
const styles = StyleSheet.create({
  // The glass sits under the tab row (TabList's child can't hold a blur on web), and the row sits on top.
  barGlass: { position: "absolute", height: BAR_H, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.56)", zIndex: 1, ...shadow.bar },
  bar: { position: "absolute", height: BAR_H, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, zIndex: 2 },
  tab: { flex: 1, height: BAR_H, alignItems: "center", justifyContent: "center" },
  capsule: { width: 54, height: BAR_H, alignItems: "center", justifyContent: "center" },
  concierge: { position: "absolute", width: BELL, height: BELL, borderRadius: BELL / 2, backgroundColor: "#000000", alignItems: "center", justifyContent: "center", zIndex: 2, ...shadow.bar },
});
