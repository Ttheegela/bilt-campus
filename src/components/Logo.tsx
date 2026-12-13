// Bilt Campus mark: our own mortarboard emblem (same geometry as scripts/make-icons.py) and the "Bilt Campus"
// wordmark. Not Bilt's logo; Bilt's logo files are never used in this app.
import { Text, View } from "react-native";
import Svg, { Circle, Polygon, Polyline } from "react-native-svg";
import { colors } from "@/lib/theme";

export function Emblem({ size = 28, color = colors.text, tile = true }: { size?: number; color?: string; tile?: boolean }) {
  const fg = tile ? colors.onPrimary : color;
  return (
    <View style={tile ? { width: size, height: size, borderRadius: size * 0.24, backgroundColor: color, alignItems: "center", justifyContent: "center" } : undefined}>
      <Svg width={tile ? size * 0.92 : size} height={tile ? size * 0.92 : size} viewBox="0 0 100 100">
        <Polygon points="34.5,50 65.5,50 65.5,61 50,67 34.5,61" fill={fg} />
        <Polygon points="50,29 80,43 50,57 20,43" fill={fg} stroke={tile ? color : "transparent"} strokeWidth={2.2} />
        <Polyline points="50,43 74,48 74,62" fill="none" stroke={fg} strokeWidth={2} strokeLinejoin="round" />
        <Circle cx={74} cy={64.5} r={2.6} fill={fg} />
      </Svg>
    </View>
  );
}

/** Emblem + "Bilt Campus". `size` is the emblem's height; the text scales with it. */
export function Logo({ size = 28, color = colors.text }: { size?: number; color?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: size * 0.32 }} accessibilityRole="image" accessibilityLabel="Bilt Campus">
      <Emblem size={size} color={color} />
      <Text style={{ fontSize: size * 0.62, fontWeight: "700", letterSpacing: -0.3, color }}>
        Bilt <Text style={{ fontWeight: "400" }}>Campus</Text>
      </Text>
    </View>
  );
}
