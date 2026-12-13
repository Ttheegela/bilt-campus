// Design tokens measured from the logged-in Bilt web app (bilt.com, Dec 12 2026): near-white page, near-black
// type, grey secondary text, outlined white cards (24px radius), light grey pills, a near-black primary pill,
// blue for the points balance and green for positive values.
export const colors = {
  bg: "#FDFEFF", // page background
  sheet: "#FDFEFF", // bottom sheet over the map
  surface: "#F5F8FA", // filled rows and cards
  surfaceHigh: "#F1F3F6", // secondary pills, icon tiles, inset boxes
  stroke: "rgba(0,0,0,0.14)", // icon tiles, service tiles, inputs (Bilt's 1px inset ring)
  border: "#CCCFD1", // outlined cards, underline-tab rule, list separators
  hairline: "rgba(0,0,0,0.08)",
  glass: "rgba(255,255,255,0.78)", // chips and the tab bar over photos and the map
  glassStrong: "rgba(255,255,255,0.88)",
  text: "#0C0C0C",
  textDim: "#6A6A6A",
  textFaint: "#9A9A9A",
  gold: "#0C0C0C", // icon tint on benefit cards (black on web)
  blue: "#116FA6", // points balance
  green: "#00794D", // available credit, positive badges
  greenBg: "rgba(0,121,77,0.10)",
  red: "#C4320A",
  redBg: "rgba(196,50,10,0.08)",
  primary: "#202223", // the "Pay card" / "Get started" pill
  onPrimary: "#FFFFFF", // text on the primary pill
} as const;

export const radius = { xs: 10, sm: 14, md: 18, lg: 24, xl: 32, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, page: 24, xxl: 28, section: 36 } as const;

const font = { color: colors.text } as const;
export const type = {
  display: { ...font, fontSize: 28, fontWeight: "500" as const, letterSpacing: -0.4, lineHeight: 34 },
  headline: { ...font, fontSize: 26, fontWeight: "500" as const, letterSpacing: -0.36, lineHeight: 32 },
  address: { ...font, fontSize: 20, fontWeight: "700" as const, lineHeight: 28 }, // "10 Main St, 7E ⌄" on Bilt's Home tab
  title: { ...font, fontSize: 22, fontWeight: "500" as const, letterSpacing: -0.24, lineHeight: 28 },
  cardTitle: { ...font, fontSize: 18, fontWeight: "500" as const, letterSpacing: -0.12, lineHeight: 24 },
  body: { ...font, fontSize: 16, lineHeight: 22 },
  label: { ...font, fontSize: 15, fontWeight: "500" as const },
  dim: { fontSize: 15, lineHeight: 20, color: colors.textDim },
  small: { fontSize: 13, lineHeight: 18, color: colors.textDim },
  micro: { fontSize: 12, lineHeight: 16, fontWeight: "500" as const, color: colors.text },
  money: { ...font, fontSize: 40, fontWeight: "500" as const, letterSpacing: -0.54 },
};

/** Minimum tap target, in points. */
export const TAP = 44;
/** Benefit card size, measured on bilt.com at 390px. */
export const CARD_W = 278;
export const CARD_H = 324;
/** Soft shadows measured on bilt.com. */
export const shadow = {
  card: { shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  chip: { shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  bar: { shadowColor: "#000", shadowOpacity: 0.16, shadowRadius: 32, shadowOffset: { width: 0, height: 12 } },
} as const;
