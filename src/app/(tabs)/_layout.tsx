// Floating dark pill tab bar with five icons, plus a separate white round concierge button, like the Bilt app.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from "expo-router/ui";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "@/lib/theme";
import { WEB_BADGE_CLEARANCE, type IconName } from "@/components/ui";

const TABS: { name: string; href: "/" | "/deals" | "/rent" | "/card" | "/passport"; icon: IconName; label: string }[] = [
  { name: "index", href: "/", icon: "home", label: "Home" },
  { name: "deals", href: "/deals", icon: "pricetags", label: "Deals" },
  { name: "rent", href: "/rent", icon: "key", label: "Rent and credit" },
  { name: "card", href: "/card", icon: "card", label: "Card" },
  { name: "passport", href: "/passport", icon: "id-card", label: "Rental Passport" },
];

type TabButtonProps = TabTriggerSlotProps & { icon: IconName; label: string };

function TabButton({ icon, label, isFocused, ...props }: TabButtonProps) {
  return (
    <Pressable {...(props as object)} style={styles.tab} accessibilityLabel={label} accessibilityRole="tab">
      <Ionicons name={isFocused ? icon : (`${icon}-outline` as IconName)} size={22} color={isFocused ? colors.text : colors.textFaint} />
    </Pressable>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  // On the public web copy, Netlify's Free plan pins a "Powered by Netlify" badge to the bottom right; sit above it.
  const bottom = Math.max(insets.bottom, 12) + (Platform.OS === "web" ? WEB_BADGE_CLEARANCE : 0);
  // TabTriggers must be direct children of TabList: that's how expo-router/ui registers the routes.
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <View style={{ ...styles.pill, bottom }}>
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <TabButton icon={t.icon} label={t.label} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
      <Pressable
        onPress={() => router.push("/concierge")}
        style={({ pressed }) => [styles.concierge, { bottom }, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel="Ask the concierge"
      >
        <Ionicons name="sparkles" size={22} color={colors.bg} />
      </Pressable>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: "absolute",
    left: 16,
    right: 16 + 60 + 10,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: "rgba(28,28,31,0.96)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 6,
  },
  tab: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  concierge: { position: "absolute", right: 16, width: 60, height: 60, borderRadius: 30, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" },
});
