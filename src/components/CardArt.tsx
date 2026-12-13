// Our own rendering of a secured Bilt Blue card: navy with a street-grid pattern, chip, and a text wordmark.
// No Bilt logo files are used.
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, G, Line, LinearGradient, Rect, Stop } from "react-native-svg";
import { radius } from "@/lib/theme";

const STREETS: [number, number, number, number][] = [
  [-20, 40, 360, 10], [-20, 95, 360, 70], [-20, 150, 360, 128], [-20, 205, 360, 190],
  [40, -10, 70, 230], [110, -10, 135, 230], [185, -10, 205, 230], [255, -10, 270, 230], [320, -10, 330, 230],
  [-10, 230, 200, -10],
];

export function CardArt({ label = "Default", sublabel = "SECURED", width = 320, dim }: { label?: string; sublabel?: string; width?: number; dim?: boolean }) {
  const height = width * 0.63;
  return (
    <View style={[styles.wrap, { width, height, opacity: dim ? 0.45 : 1 }]} accessibilityLabel="Bilt Blue card">
      <Svg width={width} height={height} viewBox="0 0 340 214" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="navy" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#24324F" />
            <Stop offset="1" stopColor="#111827" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="340" height="214" fill="url(#navy)" />
        <G stroke="#3C4D72" strokeWidth="1.2" opacity="0.7">
          {STREETS.map(([x1, y1, x2, y2], i) => (
            <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
          ))}
        </G>
        <Rect x="26" y="78" width="40" height="30" rx="6" fill="#C9CBD1" opacity="0.9" />
        <G stroke="#9EA2AB" strokeWidth="1">
          <Line x1="26" y1="93" x2="66" y2="93" />
          <Line x1="46" y1="78" x2="46" y2="108" />
        </G>
      </Svg>
      <Text style={styles.word}>BILT BLUE</Text>
      <Text style={styles.sub}>{sublabel}</Text>
      {label ? (
        <View style={styles.pill}>
          <Text style={styles.pillText}>{label}</Text>
        </View>
      ) : null}
      <View style={styles.marks}>
        <View style={[styles.dot, { backgroundColor: "rgba(255,255,255,0.55)" }]} />
        <View style={[styles.dot, { backgroundColor: "rgba(255,255,255,0.3)", marginLeft: -10 }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.md, overflow: "hidden", backgroundColor: "#151D30", alignSelf: "center" },
  word: { position: "absolute", left: 24, top: 22, color: "rgba(255,255,255,0.92)", fontSize: 22, fontWeight: "300", letterSpacing: 6 },
  sub: { position: "absolute", left: 26, bottom: 20, color: "rgba(255,255,255,0.7)", fontSize: 11, letterSpacing: 2, fontWeight: "600" },
  pill: { position: "absolute", right: 16, top: 16, backgroundColor: "#FFFFFF", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { color: "#0C0C0C", fontSize: 12, fontWeight: "600" },
  marks: { position: "absolute", right: 22, bottom: 18, flexDirection: "row" },
  dot: { width: 26, height: 26, borderRadius: 13 },
});
