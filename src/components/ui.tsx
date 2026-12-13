import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, type ReactNode } from "react";
import { ActivityIndicator, Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, space, TAP, type } from "@/lib/theme";

export type IconName = keyof typeof Ionicons.glyphMap;

/** Room for the badge Netlify pins to the bottom of the public web copy. */
export const WEB_BADGE_CLEARANCE = 52;

/** Scrollable page with room at the bottom for the floating tab bar. */
export function Screen({ children, padded = true, header }: { children: ReactNode; padded?: boolean; header?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: header ? 0 : insets.top + space.md, paddingBottom: insets.bottom + 120 + (Platform.OS === "web" ? WEB_BADGE_CLEARANCE : 0), paddingHorizontal: padded ? space.lg : 0 }}
      showsVerticalScrollIndicator={false}
    >
      {header}
      {children}
    </ScrollView>
  );
}

export function SectionHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={type.title}>{title}</Text>
        {subtitle ? <Text style={[type.dim, { marginTop: 2 }]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (!onPress) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function Chip({ label, icon, onPress, active }: { label: string; icon?: IconName; onPress?: () => void; active?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.chip, active && { backgroundColor: colors.text }, pressed && { opacity: 0.8 }]}
      accessibilityRole={onPress ? "button" : undefined}
    >
      {icon ? <Ionicons name={icon} size={15} color={active ? colors.bg : colors.text} /> : null}
      <Text style={[type.label, active && { color: colors.bg }]}>{label}</Text>
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
}) {
  const fg = variant === "primary" ? colors.bg : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        variant === "primary" && { backgroundColor: colors.text },
        variant === "secondary" && { backgroundColor: colors.cardHigh },
        variant === "ghost" && { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.line },
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Gray placeholder that pulses while data loads. */
export function Skeleton({ height = 16, width = "100%", style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const o = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [o]);
  return <Animated.View style={[{ height, width, borderRadius: radius.sm, backgroundColor: colors.cardHigh, opacity: o }, style]} />;
}

export function Carousel({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md }}
      style={{ marginHorizontal: -space.lg }}
      decelerationRate="fast"
      snapToInterval={232 + space.md}
      snapToAlignment="start"
    >
      {children}
    </ScrollView>
  );
}

const GRADIENTS: [string, string][] = [
  ["#3B2F63", "#14101F"],
  ["#1F4A45", "#0D1A18"],
  ["#5A3A22", "#1C120B"],
  ["#22385A", "#0C1420"],
  ["#4A2235", "#190C12"],
];

/** Tall rounded card: icon, bold title, gray body, picture at the bottom and a "View" chip. */
export function TallCard({
  icon,
  title,
  body,
  image,
  badge,
  seed = 0,
  onPress,
  cta = "View",
}: {
  icon: IconName;
  title: string;
  body: string;
  image?: string;
  badge?: string;
  seed?: number;
  onPress?: () => void;
  cta?: string;
}) {
  const g = GRADIENTS[seed % GRADIENTS.length]!;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.tall, pressed && { opacity: 0.88 }]} accessibilityRole="button">
      <View style={{ padding: space.lg, gap: space.sm, flex: 1 }}>
        <View style={styles.iconBubble}>
          <Ionicons name={icon} size={18} color={colors.text} />
        </View>
        <Text style={type.heading} numberOfLines={2}>
          {title}
        </Text>
        <Text style={type.dim} numberOfLines={3}>
          {body}
        </Text>
      </View>
      <View style={styles.tallPhoto}>
        {image ? (
          <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        ) : (
          <LinearGradient colors={g} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
            <Ionicons name={icon} size={54} color="rgba(255,255,255,0.18)" style={{ position: "absolute", right: 16, bottom: 12 }} />
          </LinearGradient>
        )}
        {badge ? (
          <View style={styles.badge}>
            <Text style={[type.small, { color: colors.text, fontWeight: "600" }]}>{badge}</Text>
          </View>
        ) : null}
        <View style={styles.viewChip}>
          <Text style={[type.label, { color: colors.bg }]}>{cta}</Text>
        </View>
      </View>
    </Pressable>
  );
}

export function Row({ icon, title, detail, right, onPress }: { icon?: IconName; title: string; detail?: string; right?: ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
      {icon ? (
        <View style={styles.iconBubble}>
          <Ionicons name={icon} size={18} color={colors.text} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={type.body}>{title}</Text>
        {detail ? <Text style={type.small}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textFaint} /> : null)}
    </Pressable>
  );
}

export function SourceBadge({ source }: { source?: "live" | "recorded" | string }) {
  if (!source) return null;
  const isLive = source === "live";
  return (
    <View style={[styles.source, { borderColor: isLive ? colors.good : colors.line }]}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isLive ? colors.good : colors.textFaint }} />
      <Text style={[type.small, { color: isLive ? colors.good : colors.textDim }]}>{isLive ? "Live Bilt data" : "Recorded Bilt data"}</Text>
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <Ionicons name="cloud-offline-outline" size={20} color={colors.warn} />
      <Text style={[type.dim, { flex: 1 }]}>{message}</Text>
      {onRetry ? <Chip label="Retry" onPress={onRetry} /> : null}
    </Card>
  );
}

export const styles = StyleSheet.create({
  sectionHeader: { flexDirection: "row", alignItems: "flex-end", marginTop: space.xl, marginBottom: space.md, gap: space.md },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.chip,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },
  button: {
    minHeight: 52,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  buttonText: { fontSize: 16, fontWeight: "700" },
  tall: { width: 232, height: 330, borderRadius: radius.xl, backgroundColor: colors.card, overflow: "hidden" },
  tallPhoto: { height: 150, margin: 8, marginTop: 0, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.cardHigh },
  iconBubble: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.cardHigh, alignItems: "center", justifyContent: "center" },
  viewChip: {
    position: "absolute",
    right: 10,
    bottom: 10,
    minHeight: TAP - 8,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
    justifyContent: "center",
  },
  badge: { position: "absolute", left: 10, top: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(0,0,0,0.55)" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingVertical: space.sm },
  source: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
});
