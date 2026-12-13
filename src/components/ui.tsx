// Bilt-style building blocks. Every visual decision here traces to a reference frame of the Bilt app.
import { BlurView } from "expo-blur";
import { Image } from "expo-image";
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, X, type LucideIcon } from "lucide-react-native";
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
import { CARD_W, colors, radius, space, TAP, type } from "@/lib/theme";

export type { LucideIcon };

/** Room for the badge Netlify pins to the bottom of the public web copy. */
export const WEB_BADGE_CLEARANCE = 52;
const TAB_CLEARANCE = 112;

export function Icon({ as: Glyph, size = 20, color = colors.text, strokeWidth = 1.75 }: { as: LucideIcon; size?: number; color?: string; strokeWidth?: number }) {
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
        paddingBottom: insets.bottom + bottom + (Platform.OS === "web" ? WEB_BADGE_CLEARANCE : 0),
        paddingHorizontal: padded ? space.xl : 0,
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
export function Chip({ label, icon, onPress, chevron, iconColor, compact }: { label?: string; icon?: LucideIcon; onPress?: () => void; chevron?: boolean; iconColor?: string; compact?: boolean }) {
  const h = compact ? 34 : 40;
  const body = (
    <Glass style={[styles.chip, { height: h, paddingHorizontal: label ? (compact ? 12 : 14) : 0, width: label ? undefined : h }]}>
      {icon ? <Icon as={icon} size={compact ? 15 : 17} color={iconColor ?? colors.text} strokeWidth={2} /> : null}
      {label ? <Text style={[type.label, { fontSize: compact ? 14 : 15 }]}>{label}</Text> : null}
      {chevron ? <Icon as={ChevronDown} size={16} strokeWidth={2} /> : null}
    </Glass>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [{ borderRadius: radius.pill }, pressed && { opacity: 0.75 }]}>
      {body}
    </Pressable>
  );
}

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
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  icon?: LucideIcon;
  trailing?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
}) {
  const primary = variant === "primary";
  const fg = primary ? colors.onPrimary : variant === "danger" ? colors.red : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [
        styles.button,
        primary && { backgroundColor: colors.primary },
        variant === "secondary" && { backgroundColor: colors.surfaceHigh },
        variant === "ghost" && { backgroundColor: "transparent" },
        variant === "danger" && { backgroundColor: colors.redBg },
        (disabled || loading) && { opacity: 0.3 },
        pressed && { opacity: 0.85 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon as={icon} size={19} color={fg} strokeWidth={2} /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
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
          <Icon as={i.icon} size={17} color={colors.textDim} />
          <Text style={[type.dim, { flex: 1 }]}>{i.text}</Text>
        </View>
      ))}
    </View>
  );
}

export function IconTile({ icon, size = 40, color = colors.text, bg = colors.surfaceHigh, round }: { icon: LucideIcon; size?: number; color?: string; bg?: string; round?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: round ? size / 2 : size * 0.3, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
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
        <Text style={type.label}>{title}</Text>
        {detail ? <Text style={[type.small, { marginTop: 2 }]}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <ChevronRight size={20} color={colors.textDim} /> : null)}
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
              <Text style={[type.label, { fontSize: 16, color: on ? colors.text : colors.textDim }]}>{o.label}</Text>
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
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [styles.benefit, { width }, pressed && { opacity: 0.9 }]}>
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
        <View style={styles.viewChip}>
          <Text style={[type.label, { fontSize: 14 }]}>{cta}</Text>
          <Icon as={ArrowUpRight} size={15} strokeWidth={2} />
        </View>
      </View>
    </Pressable>
  );
}

/** Square photo tile with a two-line label underneath (Concierge services). */
export function ServiceTile({ photo, label, onPress }: { photo: number | string; label: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [{ width: 86, alignItems: "center", gap: 8 }, pressed && { opacity: 0.85 }]}>
      <View style={styles.tile}>
        <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      </View>
      <Text style={[type.micro, { textAlign: "center", lineHeight: 15 }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Carousel({ children, gap = 14 }: { children: ReactNode; gap?: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: space.xl, gap }}
      style={{ marginHorizontal: -space.xl }}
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

export function SourceBadge({ source }: { source?: "live" | "recorded" | string }) {
  if (!source) return null;
  return <Badge label={source === "live" ? "Live from Bilt" : "Recorded Bilt data"} tone={source === "live" ? "green" : "dim"} />;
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
  chip: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  softPill: { minHeight: 40, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surfaceHigh, flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start" },
  button: { minHeight: 48, borderRadius: radius.pill, paddingHorizontal: space.xxl, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  buttonText: { fontSize: 16, fontWeight: "500" },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.stroke, padding: space.xl },
  outlined: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.stroke, padding: space.xl, backgroundColor: colors.bg },
  featureBox: { backgroundColor: colors.surfaceHigh, borderRadius: radius.sm, padding: space.lg, gap: 14 },
  rowCard: { flexDirection: "row", alignItems: "center", gap: space.lg, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: space.lg, minHeight: 72, paddingVertical: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingVertical: space.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.stroke },
  segmented: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.stroke, marginHorizontal: -space.xl, paddingHorizontal: space.xl, marginBottom: space.xl },
  segment: { flex: 1, alignItems: "center", paddingTop: space.md, gap: space.md, minHeight: TAP },
  underline: { width: 34, height: 3, borderRadius: 2, backgroundColor: colors.text },
  benefit: { height: 340, borderRadius: radius.lg, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.stroke, overflow: "hidden" },
  benefitPhoto: { height: 142, backgroundColor: colors.surfaceHigh },
  viewChip: { position: "absolute", right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 4, height: 32, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.bg },
  photoTag: { position: "absolute", left: 12, top: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  tile: { width: 86, height: 86, borderRadius: 22, overflow: "hidden", backgroundColor: colors.surfaceHigh },
  field: { flexDirection: "row", alignItems: "center", gap: space.md, borderWidth: 1, borderColor: colors.stroke, borderRadius: radius.sm, paddingHorizontal: space.lg, backgroundColor: colors.bg },
  check: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: TAP, paddingVertical: 6 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: colors.textFaint, alignItems: "center", justifyContent: "center" },
});
