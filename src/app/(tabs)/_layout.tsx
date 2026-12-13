// Floating white glass pill tab bar with five line icons (the active one black and bold), plus a separate black
// round concierge button with a service bell: Bilt's navigation.
import { router } from "expo-router";
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from "expo-router/ui";
import { ConciergeBell, CreditCard, House, MapPin, TicketPercent, Sparkles, type LucideIcon } from "lucide-react-native";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass, WEB_BADGE_CLEARANCE } from "@/components/ui";
import { colors, radius } from "@/lib/theme";

const TABS: { name: string; href: "/" | "/home" | "/deals" | "/points" | "/wallet"; icon: LucideIcon; label: string }[] = [
  { name: "index", href: "/", icon: MapPin, label: "Explore" },
  { name: "home", href: "/home", icon: House, label: "Home and rent" },
  { name: "deals", href: "/deals", icon: TicketPercent, label: "Campus deals" },
  { name: "points", href: "/points", icon: Sparkles, label: "Points" },
  { name: "wallet", href: "/wallet", icon: CreditCard, label: "Wallet" },
];

type TabButtonProps = TabTriggerSlotProps & { icon: LucideIcon; label: string };

function TabButton({ icon: Glyph, label, isFocused, ...props }: TabButtonProps) {
  return (
    <Pressable {...(props as object)} style={styles.tab} accessibilityLabel={label} accessibilityRole="tab" accessibilityState={{ selected: !!isFocused }}>
      <View style={styles.capsule}>
        <Glyph size={22} color={isFocused ? colors.text : colors.textDim} strokeWidth={isFocused ? 2.3 : 1.7} />
      </View>
    </Pressable>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  // On the public web copy, Netlify's Free plan pins a "Powered by Netlify" badge to the bottom right; sit above it.
  const bottom = Math.max(insets.bottom - 6, 12) + (Platform.OS === "web" ? WEB_BADGE_CLEARANCE : 0);
  // TabTriggers must be direct children of TabList: that's how expo-router/ui registers the routes.
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <View style={{ ...styles.bar, bottom }}>
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <TabButton icon={t.icon} label={t.label} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
      <Glass strong style={[styles.barGlass, { bottom }]} />
      <Pressable
        onPress={() => router.push("/concierge")}
        style={({ pressed }) => [styles.concierge, { bottom }, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel="Ask the concierge"
      >
        <ConciergeBell size={25} color={colors.onPrimary} strokeWidth={1.9} />
      </Pressable>
    </Tabs>
  );
}

const BAR_RIGHT = 16 + 62 + 10;
const styles = StyleSheet.create({
  // The glass sits under the tab row (TabList's child can't hold a blur on web), and the row sits on top.
  barGlass: { position: "absolute", left: 16, right: BAR_RIGHT, height: 62, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, zIndex: 1, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  bar: { position: "absolute", left: 16, right: BAR_RIGHT, height: 62, flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 6, zIndex: 2 },
  tab: { flex: 1, height: 62, alignItems: "center", justifyContent: "center" },
  capsule: { width: 58, height: 46, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  concierge: { position: "absolute", right: 16, width: 62, height: 62, borderRadius: 31, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", zIndex: 2, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
});
