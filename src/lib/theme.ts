// Dark UI in the spirit of the Bilt app: near-black background, dark gray cards, white text, gray secondary text.
export const colors = {
  bg: "#0A0A0B",
  sheet: "#121214",
  card: "#1C1C1F",
  cardHigh: "#26262A",
  line: "#2E2E33",
  text: "#FFFFFF",
  textDim: "#9A9AA2",
  textFaint: "#6B6B73",
  accent: "#FFFFFF",
  good: "#4ADE80",
  warn: "#FBBF24",
  bad: "#F87171",
  chip: "#232327",
} as const;

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const type = {
  hero: { fontSize: 30, fontWeight: "800" as const, letterSpacing: -0.6, color: colors.text },
  title: { fontSize: 22, fontWeight: "800" as const, letterSpacing: -0.3, color: colors.text },
  heading: { fontSize: 17, fontWeight: "700" as const, color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: colors.text },
  dim: { fontSize: 14, lineHeight: 19, color: colors.textDim },
  small: { fontSize: 12, lineHeight: 16, color: colors.textDim },
  label: { fontSize: 13, fontWeight: "600" as const, color: colors.text },
};

/** Minimum tap target, in points. */
export const TAP = 44;
