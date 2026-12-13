// Bilt-style building blocks. Every visual decision here traces to a reference frame of the Bilt app.
import { BlurView } from "expo-blur";
import { Image } from "expo-image";
import { router } from "expo-router";
import { ArrowUpRight, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, User, X, type LucideIcon } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CARD_H, CARD_W, colors, radius, shadow, space, TAP, type } from "@/lib/theme";

export type { LucideIcon };

/** Room for the "Powered by Netlify" badge that Netlify's Free plan pins to the bottom of netlify.app pages. */
export const webBadgeClearance = () =>
  Platform.OS === "web" && typeof location !== "undefined" && location.hostname.endsWith("netlify.app") ? 52 : 0;
const TAB_CLEARANCE = 112;

export function Icon({ as: Glyph, size = 20, color = colors.text, strokeWidth = 1.9 }: { as: LucideIcon; size?: number; color?: string; strokeWidth?: number }) {
  // Wrapped so the icon stacks above Glass's absolutely positioned blur layer on web.
  return (
    <View>
      <Glyph size={size} color={color} strokeWidth={strokeWidth} />
    </View>
  );
}

/** Translucent material for chips and bars that sit on top of the map or photos. */
export function Glass({ style, children, strong }: { style?: StyleProp<ViewStyle>; children?: ReactNode; strong?: boolean }) {
  return (
    <View style={[{ overflow: "hidden", backgroundColor: strong ? colors.glassStrong : colors.glass }, style]}>
      <BlurView intensity={40} tint="light" style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

/** Scrollable page on the near-black background, with room for the floating tab bar. */
export function Screen({ children, header, padded = true, bottom = TAB_CLEARANCE }: { children: ReactNode; header?: ReactNode; padded?: boolean; bottom?: number }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{
        paddingTop: header ? 0 : insets.top + space.sm,
        paddingBottom: insets.bottom + bottom + webBadgeClearance(),
        paddingHorizontal: padded ? space.page : 0,
      }}
      showsVerticalScrollIndicator={false}
    >
      {header}
      {children}
    </ScrollView>
  );
}

/** "Wallet ⌄" style page title with an optional round glass action on the right. */
export function PageHeader({ title, chevron, right, onBack }: { title: string; chevron?: boolean; right?: ReactNode; onBack?: () => void }) {
  return (
    <View style={styles.pageHeader}>
      {onBack ? <CircleButton icon={ChevronLeft} onPress={onBack} label="Back" /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
        <Text style={type.headline} numberOfLines={1}>
          {title}
        </Text>
        {chevron ? <ChevronDown size={20} color={colors.text} strokeWidth={2} /> : null}
      </View>
      {right}
    </View>
  );
}

/** Round icon button: light grey on the page (Bilt's "+" next to "Wallet"), glass when it sits on a photo. */
export function CircleButton({ icon, onPress, label, size = 40, onPhoto }: { icon: LucideIcon; onPress?: () => void; label: string; size?: number; onPhoto?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={({ pressed }) => [pressed && { opacity: 0.7 }]}>
      {!onPhoto ? (
        <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceHigh }]}>
          <Icon as={icon} size={size * 0.5} strokeWidth={1.8} />
        </View>
      ) : (
        <Glass style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
          <Icon as={icon} size={size * 0.45} strokeWidth={2} />
        </Glass>
      )}
    </Pressable>
  );
}

export function SectionHeader({ title, subtitle, action, style }: { title: string; subtitle?: string; action?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: space.xxl, marginBottom: space.lg }, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md }}>
        <Text style={[type.title, { flex: 1 }]}>{title}</Text>
        {action}
      </View>
      {subtitle ? <Text style={[type.dim, { marginTop: 4 }]}>{subtitle}</Text> : null}
    </View>
  );
}

/** Glass pill, like "4.3K pts", "Near me ⌄", "Try Text" and the "View" chip on photos. */
/** White pill with a soft shadow, like Bilt's "4.3k pts" chip; also used over the map. */
export function Chip({
  label,
  icon,
  onPress,
  chevron,
  iconColor,
  textColor,
  compact,
}: {
  label?: string;
  icon?: LucideIcon;
  onPress?: () => void;
  chevron?: boolean;
  iconColor?: string;
  textColor?: string;
  compact?: boolean;
}) {
  const h = compact ? 34 : 42;
  const body = (
    <View style={[styles.chip, { height: h, paddingHorizontal: label ? (compact ? 12 : 14) : 0, width: label ? undefined : h }]}>
      {icon ? <Icon as={icon} size={compact ? 15 : 16} color={iconColor ?? textColor ?? colors.text} strokeWidth={2.2} /> : null}
      {label ? <Text style={[type.label, { fontSize: 14, color: textColor ?? colors.text }]}>{label}</Text> : null}
      {chevron ? <Icon as={ChevronDown} size={16} color={textColor ?? colors.text} strokeWidth={2} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [{ borderRadius: radius.pill }, pressed && { opacity: 0.75 }]}>
      {body}
    </Pressable>
  );
}

/** Bilt's header on every tab: the points chip (opens the account sheet) and a round calendar button. */
export function TopBar({ points, onCalendar }: { points?: number; onCalendar?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space.lg }}>
      <Chip icon={User} label={points == null ? "— pts" : `${compactPoints(points)} pts`} textColor={colors.blue} onPress={() => router.push("/account")} />
      <CircleButton icon={CalendarDays} label="Rent Day and payments" onPress={onCalendar ?? (() => router.push("/home"))} />
    </View>
  );
}

export const compactPoints = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : `${n}`);

/** Solid dark pill (the "Try Text" / "Try now" style) used on plain backgrounds. */
export function SoftPill({ label, icon, onPress, gold, active }: { label: string; icon?: LucideIcon; onPress?: () => void; gold?: boolean; active?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={({ pressed }) => [styles.softPill, active && { backgroundColor: colors.text }, pressed && { opacity: 0.75 }]}
    >
      {icon ? <Icon as={icon} size={17} color={active ? colors.onPrimary : gold ? colors.gold : colors.text} strokeWidth={2} /> : null}
      <Text style={[type.label, active && { color: colors.onPrimary }, gold && { color: colors.gold }]}>{label}</Text>
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  trailing,
  loading,
  disabled,
  size = "lg",
}: {
  label: string;
  onPress: () => void;
  size?: "lg" | "sm";
  variant?: "primary" | "secondary" | "ghost" | "danger";
  icon?: LucideIcon;
  trailing?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
}) {
  const primary = variant === "primary";
  const off = !!(disabled || loading);
  const fg = off && !loading ? colors.textFaint : primary ? colors.onPrimary : variant === "danger" ? colors.red : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [
        styles.button,
        size === "sm" && { minHeight: 40, paddingHorizontal: space.lg },
        primary && { backgroundColor: colors.primary },
        variant === "secondary" && { backgroundColor: colors.surfaceHigh },
        variant === "ghost" && { backgroundColor: "transparent" },
        variant === "danger" && { backgroundColor: colors.redBg },
        disabled && !loading && { backgroundColor: colors.surfaceHigh },
        pressed && { opacity: 0.85 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon as={icon} size={19} color={fg} strokeWidth={2} /> : null}
      <Text style={[styles.buttonText, size === "sm" && { fontSize: 14 }, { color: fg }]}>{label}</Text>
      {trailing && !loading ? <Icon as={trailing} size={19} color={fg} strokeWidth={2} /> : null}
    </Pressable>
  );
}

/** Filled card surface. */
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (!onPress) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.88 }]}>
      {children}
    </Pressable>
  );
}

/** Outlined card, like "BillPay for Home" on the Bilt Home tab. */
export function OutlinedCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.outlined, style]}>{children}</View>;
}

/** Gray inset box with small icon lines inside an outlined card. */
export function FeatureBox({ items }: { items: { icon: LucideIcon; text: string }[] }) {
  return (
    <View style={styles.featureBox}>
      {items.map((i) => (
        <View key={i.text} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Icon as={i.icon} size={15} strokeWidth={2} />
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 18, fontWeight: "500", color: colors.text, letterSpacing: -0.12 }}>{i.text}</Text>
        </View>
      ))}
    </View>
  );
}

export function IconTile({ icon, size = 48, color = colors.text, bg = colors.bg, round }: { icon: LucideIcon; size?: number; color?: string; bg?: string; round?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: round ? size / 2 : size / 4, backgroundColor: bg, borderWidth: 1, borderColor: colors.stroke, alignItems: "center", justifyContent: "center" }}>
      <Icon as={icon} size={size * 0.5} color={color} />
    </View>
  );
}

/** A row in its own rounded surface, like "Housing credits ›" on the Bilt Points tab. */
export function RowCard({ icon, title, detail, right, onPress, iconColor }: { icon?: LucideIcon; title: string; detail?: string; right?: ReactNode; onPress?: () => void; iconColor?: string }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} style={({ pressed }) => [styles.rowCard, pressed && { opacity: 0.85 }]}>
      {icon ? <IconTile icon={icon} color={iconColor} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[type.label, { fontSize: 16, letterSpacing: -0.12 }]}>{title}</Text>
        {detail ? <Text style={[type.small, { marginTop: 2 }]}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <ChevronRight size={20} color={colors.textDim} strokeWidth={1.8} /> : null)}
    </Pressable>
  );
}

/** A row inside a card, separated by hairlines (e.g. "Payment history ›"). */
export function Row({ icon, title, detail, right, onPress, first }: { icon?: LucideIcon; title: string; detail?: string; right?: ReactNode; onPress?: () => void; first?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} style={({ pressed }) => [styles.row, !first && styles.rowLine, pressed && { opacity: 0.8 }]}>
      {icon ? <Icon as={icon} size={19} color={colors.textDim} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={type.label}>{title}</Text>
        {detail ? <Text style={[type.small, { marginTop: 2 }]}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <ChevronRight size={18} color={colors.textDim} /> : null)}
    </Pressable>
  );
}

export function Badge({ label, tone = "green" }: { label: string; tone?: "green" | "gold" | "dim" | "red" }) {
  const c = tone === "green" ? [colors.greenBg, colors.green] : tone === "red" ? [colors.redBg, colors.red] : tone === "gold" ? [colors.surfaceHigh, colors.text] : [colors.surfaceHigh, colors.textDim];
  return (
    <View style={{ backgroundColor: c[0], borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" }}>
      <Text style={[type.micro, { color: c[1] }]}>{label}</Text>
    </View>
  );
}

/** Text tabs with a short underline, like "My home | Find a home" and "Points | Credits | Status". */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={styles.segment}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {o.icon && on ? <Icon as={o.icon} size={16} strokeWidth={2} /> : null}
              <Text style={[type.label, { fontSize: 16, letterSpacing: -0.12, color: on ? colors.text : colors.textDim }]}>{o.label}</Text>
            </View>
            <View style={[styles.underline, { opacity: on ? 1 : 0 }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tall benefit card: gold line icon, title, gray body, photo flush at the bottom, glass "View" chip. */
export function BenefitCard({
  icon,
  title,
  body,
  photo,
  tag,
  cta = "View",
  onPress,
  width = CARD_W,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  photo?: number | string;
  tag?: string;
  cta?: string;
  onPress?: () => void;
  width?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.benefit, { width }, pressed && { opacity: 0.9 }]}
    >
      <View style={{ paddingHorizontal: 22, paddingTop: 22, paddingBottom: 16, gap: 10, flex: 1 }}>
        <Icon as={icon} size={21} color={colors.gold} strokeWidth={1.6} />
        <Text style={type.cardTitle} numberOfLines={2}>
          {title}
        </Text>
        <Text style={type.dim} numberOfLines={3}>
          {body}
        </Text>
      </View>
      <View style={styles.benefitPhoto}>
        {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surfaceHigh }]} />}
        {tag ? (
          <Glass style={styles.photoTag}>
            <Text style={type.micro}>{tag}</Text>
          </Glass>
        ) : null}
        {onPress ? (
          <View style={styles.viewChip}>
            <Text style={[type.label, { fontSize: 14 }]}>{cta}</Text>
            <Icon as={ArrowUpRight} size={15} strokeWidth={2} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Square photo tile with a two-line label underneath (Concierge services). */
export function ServiceTile({ photo, label, onPress }: { photo: number | string; label: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [{ width: 80, alignItems: "center", gap: 12 }, pressed && { opacity: 0.85 }]}>
      <View style={styles.tile}>
        <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      </View>
      <Text style={[type.micro, { textAlign: "center", lineHeight: 16 }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Carousel({ children, gap = 16 }: { children: ReactNode; gap?: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: space.page, gap, paddingBottom: 6 }}
      style={{ marginHorizontal: -space.page }}
      decelerationRate="fast"
    >
      {children}
    </ScrollView>
  );
}

export function Field(props: TextInputProps & { icon?: LucideIcon; label?: string }) {
  const { icon, label, style, onFocus, onBlur, ...rest } = props;
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {label ? <Text style={type.small}>{label}</Text> : null}
      <View style={[styles.field, focused && { borderColor: colors.textDim }]}>
        {icon ? <Icon as={icon} size={18} color={colors.textDim} /> : null}
        <TextInput
          placeholderTextColor={colors.textFaint}
          // The field's border shows focus; drop the browser's own outline on web.
          style={[{ flex: 1, color: colors.text, fontSize: 17, minHeight: 52, outlineStyle: "none" } as unknown as TextStyle, style]}
          onFocus={(e) => (setFocused(true), onFocus?.(e))}
          onBlur={(e) => (setFocused(false), onBlur?.(e))}
          {...rest}
        />
      </View>
    </View>
  );
}

export function Checkbox({ checked, onToggle, label, detail }: { checked: boolean; onToggle: () => void; label: string; detail?: string }) {
  return (
    <Pressable onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked }} style={styles.check}>
      <View style={[styles.box, checked && { backgroundColor: colors.text, borderColor: colors.text }]}>{checked ? <Check size={15} color={colors.onPrimary} strokeWidth={3} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={type.label}>{label}</Text>
        {detail ? <Text style={[type.small, { marginTop: 2 }]}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Gray placeholder that pulses while data loads. */
export function Skeleton({ height = 16, width = "100%", style, r = radius.xs }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle>; r?: number }) {
  const o = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 0.9, duration: 700, useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(o, { toValue: 0.45, duration: 700, useNativeDriver: Platform.OS !== "web" }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [o]);
  return <Animated.View style={[{ height, width, borderRadius: r, backgroundColor: colors.surfaceHigh, opacity: o }, style]} />;
}

/** Quiet data-source note ("Live" or "Recorded"); Bilt screens never badge their own data. */
export function SourceBadge({ source }: { source?: "live" | "recorded" | string }) {
  if (!source) return null;
  const live = source === "live";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: live ? colors.green : colors.textFaint }} />
      <Text style={type.small}>{live ? "Live" : "Recorded"}</Text>
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <Text style={[type.dim, { flex: 1 }]}>{message}</Text>
      {onRetry ? <SoftPill label="Retry" onPress={onRetry} /> : null}
    </Card>
  );
}

export { ArrowUpRight, ChevronLeft, ChevronRight, X };

export const styles = StyleSheet.create({
  pageHeader: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, marginBottom: space.lg },
  circle: { alignItems: "center", justifyContent: "center" },
  chip: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.pill, backgroundColor: colors.bg, ...shadow.chip },
  softPill: { minHeight: 40, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surfaceHigh, flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start" },
  button: { minHeight: 48, borderRadius: radius.pill, paddingHorizontal: space.xxl, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  buttonText: { fontSize: 16, fontWeight: "500" },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.xl },
  outlined: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.xl, backgroundColor: colors.bg },
  featureBox: { backgroundColor: colors.surface, borderRadius: 10, padding: space.xl, gap: space.md },
  rowCard: { flexDirection: "row", alignItems: "center", gap: space.lg, backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.page, minHeight: 96, paddingVertical: space.page },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingVertical: space.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  segmented: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, marginBottom: space.section },
  segment: { flex: 1, alignItems: "center", paddingTop: space.md, gap: space.md, minHeight: TAP },
  underline: { width: 32, height: 4, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: colors.text },
  benefit: { height: CARD_H, borderRadius: radius.xl, backgroundColor: colors.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: "hidden", ...shadow.card },
  benefitPhoto: { height: 132, backgroundColor: colors.surfaceHigh },
  viewChip: { position: "absolute", right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 4, height: 32, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.bg },
  photoTag: { position: "absolute", left: 12, top: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  tile: { width: 80, height: 80, borderRadius: 16, overflow: "hidden", backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.stroke },
  field: { flexDirection: "row", alignItems: "center", gap: space.md, borderWidth: 1, borderColor: colors.stroke, borderRadius: radius.sm, paddingHorizontal: space.lg, backgroundColor: colors.bg },
  check: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: TAP, paddingVertical: 6 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: colors.textFaint, alignItems: "center", justifyContent: "center" },
});
