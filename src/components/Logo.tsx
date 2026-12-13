// Bilt Campus wordmark: the name set in the system font, "Bilt" bold and "Campus" regular. No symbol, and never
// Bilt's logo files. scripts/make-icons.py draws the same wordmark into the app icon, favicon and splash.
import { Text } from "react-native";
import { colors } from "@/lib/theme";

/** "Bilt Campus". `size` is the line height the wordmark fills. */
export function Logo({ size = 28, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Text accessibilityRole="image" accessibilityLabel="Bilt Campus" style={{ fontSize: size * 0.8, fontWeight: "700", letterSpacing: -0.4, color }}>
      Bilt <Text style={{ fontWeight: "400" }}>Campus</Text>
    </Text>
  );
}
