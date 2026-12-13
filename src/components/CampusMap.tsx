// Real street map behind the Explore sheet: Esri's Light Gray Canvas tiles (OpenStreetMap and partner data), laid out
// as a grid centered on the student's current location when they allow it (src/lib/location.ts), otherwise on the
// campus, with a location dot, tappable pins for restaurants and partners, and the required attribution.
import { Image } from "expo-image";
import { ChevronRight, Tag, Utensils } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export const CAMPUS_CENTER = {
  nyu: { lat: 40.7308, lon: -73.9973 }, // Washington Square Park
  "rutgers-nb": { lat: 40.5008, lon: -74.4474 }, // Voorhees Mall, College Avenue campus
} as const;
const ZOOM = 15; // about 1.5 km across a phone: room for the restaurants and partners around campus
const TILE = 256;
const PIN = 30;

export interface MapPin {
  id: string;
  lat: number;
  lon: number;
  label: string;
  kind: "restaurant" | "partner";
  onPress: () => void;
}

function worldPixel(lat: number, lon: number) {
  const n = 2 ** ZOOM;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n * TILE, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * TILE };
}

/** `clearTop`: height covered by the screen's own controls; the dot and pins sit in the open area below it. */
export function CampusMap({
  campus,
  center,
  pins = [],
  clearTop = 0,
}: {
  campus: keyof typeof CAMPUS_CENTER;
  center?: { lat: number; lon: number };
  pins?: MapPin[];
  clearTop?: number;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [open, setOpen] = useState<string>();
  const at = center ?? CAMPUS_CENTER[campus];
  const c = worldPixel(at.lat, at.lon);
  // The dot sits in the middle of the open area between the controls and the sheet's top edge.
  const bottom = size.h - 44;
  const dotY = clearTop ? (clearTop + bottom) / 2 : size.h * 0.42;
  const left = c.x - size.w / 2;
  const top = c.y - dotY;
  const tiles: { x: number; y: number }[] = [];
  if (size.w) {
    for (let x = Math.floor(left / TILE); x <= Math.floor((left + size.w) / TILE); x++)
      for (let y = Math.floor(top / TILE); y <= Math.floor((top + size.h) / TILE); y++) tiles.push({ x, y });
  }
  // Pins on screen only, clear of the sheet's rounded top edge.
  const placed = size.w
    ? pins
        .map((p) => {
          const w = worldPixel(p.lat, p.lon);
          return { ...p, x: w.x - left, y: w.y - top };
        })
        .filter((p) => p.x > PIN / 2 && p.x < size.w - PIN / 2 && p.y > Math.max(clearTop, 0) + PIN / 2 && p.y < bottom)
    : [];
  const selected = placed.find((p) => p.id === open);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#EEF0EC" }]} pointerEvents="box-none" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {tiles.map((t) => (
        <Image
          key={`${t.x}-${t.y}`}
          source={{ uri: `https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${ZOOM}/${t.y}/${t.x}` }}
          style={{ position: "absolute", left: t.x * TILE - left, top: t.y * TILE - top, width: TILE, height: TILE }}
          transition={150}
          pointerEvents="none"
        />
      ))}
      <View pointerEvents="none" style={[styles.dotHalo, { left: size.w / 2 - 22, top: dotY - 22 }]}>
        <View style={styles.dot} />
      </View>
      {placed.map((p) => {
        const on = p.id === open;
        const Icon = p.kind === "restaurant" ? Utensils : Tag;
        return (
          <Pressable
            key={p.id}
            onPress={() => setOpen(on ? undefined : p.id)}
            accessibilityRole="button"
            accessibilityLabel={p.label}
            style={[styles.pin, { left: p.x - PIN / 2, top: p.y - PIN / 2 }, on && styles.pinOn]}
          >
            <Icon size={15} color={on ? "#FFFFFF" : "#0C0C0C"} strokeWidth={2.2} />
          </Pressable>
        );
      })}
      {selected ? (
        <Pressable
          onPress={selected.onPress}
          accessibilityRole="button"
          style={[styles.callout, { left: Math.min(Math.max(selected.x - 110, 8), size.w - 228), top: Math.max(selected.y - PIN / 2 - 46, 4) }]}
        >
          <Text style={styles.calloutText} numberOfLines={1}>
            {selected.label}
          </Text>
          <ChevronRight size={16} color="#0C0C0C" />
        </Pressable>
      ) : null}
      <Text pointerEvents="none" style={styles.attribution}>
        Esri, HERE, Garmin, © OpenStreetMap contributors
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dotHalo: { position: "absolute", width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(17,111,166,0.18)", alignItems: "center", justifyContent: "center" },
  dot: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#1A73E8", borderWidth: 3, borderColor: "#FFFFFF" },
  pin: {
    position: "absolute",
    width: PIN,
    height: PIN,
    borderRadius: PIN / 2,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  pinOn: { backgroundColor: "#0C0C0C" },
  callout: {
    position: "absolute",
    width: 220,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 14,
    paddingRight: 10,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  calloutText: { flex: 1, fontSize: 14, fontWeight: "600", color: "#0C0C0C" },
  attribution: { position: "absolute", right: 8, bottom: 32, fontSize: 9, color: "rgba(0,0,0,0.55)" },
});
