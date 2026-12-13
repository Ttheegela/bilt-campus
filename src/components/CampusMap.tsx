// Real street map behind the Explore sheet: Esri's Light Gray Canvas tiles (OpenStreetMap and partner data), laid out
// as a grid centered on the student's current location when they allow it (src/lib/location.ts), otherwise on the
// campus, with a location dot and the required attribution.
import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

export const CAMPUS_CENTER = {
  nyu: { lat: 40.7308, lon: -73.9973 }, // Washington Square Park
  "rutgers-nb": { lat: 40.5008, lon: -74.4474 }, // Voorhees Mall, College Avenue campus
} as const;
const ZOOM = 16;
const TILE = 256;

function worldPixel(lat: number, lon: number) {
  const n = 2 ** ZOOM;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n * TILE, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * TILE };
}

export function CampusMap({ campus, center }: { campus: keyof typeof CAMPUS_CENTER; center?: { lat: number; lon: number } }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const at = center ?? CAMPUS_CENTER[campus];
  const c = worldPixel(at.lat, at.lon);
  // Keep the dot a little above the sheet's top edge.
  const left = c.x - size.w / 2;
  const top = c.y - size.h * 0.42;
  const tiles: { x: number; y: number }[] = [];
  if (size.w) {
    for (let x = Math.floor(left / TILE); x <= Math.floor((left + size.w) / TILE); x++)
      for (let y = Math.floor(top / TILE); y <= Math.floor((top + size.h) / TILE); y++) tiles.push({ x, y });
  }
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#EEF0EC" }]} pointerEvents="none" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {tiles.map((t) => (
        <Image
          key={`${t.x}-${t.y}`}
          source={{ uri: `https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${ZOOM}/${t.y}/${t.x}` }}
          style={{ position: "absolute", left: t.x * TILE - left, top: t.y * TILE - top, width: TILE, height: TILE }}
          transition={150}
        />
      ))}
      <View style={[styles.dotHalo, { left: size.w / 2 - 22, top: size.h * 0.42 - 22 }]}>
        <View style={styles.dot} />
      </View>
      <Text style={styles.attribution}>Esri, HERE, Garmin, © OpenStreetMap contributors</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dotHalo: { position: "absolute", width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(17,111,166,0.18)", alignItems: "center", justifyContent: "center" },
  dot: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#1A73E8", borderWidth: 3, borderColor: "#FFFFFF" },
  attribution: { position: "absolute", right: 8, bottom: 32, fontSize: 9, color: "rgba(0,0,0,0.55)" },
});
