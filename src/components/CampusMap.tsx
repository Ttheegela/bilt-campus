// Real street map behind the Explore sheet: Esri's Light Gray Canvas tiles (OpenStreetMap and partner data), laid out
// as a grid centered on the student's current location when they allow it (src/lib/location.ts), otherwise on the
// campus, with a location dot, tappable pins for restaurants and partners, drag to move, +/- to zoom, and the
// required attribution.
import { Image } from "expo-image";
import { ChevronRight, LocateFixed, Minus, Plus, Tag, Utensils } from "lucide-react-native";
import { useMemo, useRef, useState } from "react";
import { PanResponder, Platform, Pressable, StyleSheet, Text, View, type PointerEvent } from "react-native";

export const CAMPUS_CENTER = {
  nyu: { lat: 40.7308, lon: -73.9973 }, // Washington Square Park
  "rutgers-nb": { lat: 40.5008, lon: -74.4474 }, // Voorhees Mall, College Avenue campus
} as const;
const START_ZOOM = 15; // about 1.5 km across a phone: room for the restaurants and partners around campus
const MIN_ZOOM = 12;
const MAX_ZOOM = 18;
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

function worldPixel(lat: number, lon: number, zoom: number) {
  const n = 2 ** zoom;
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
  // Drag to move the map, +/- to zoom; "Recenter" puts the dot back in the middle.
  const [zoom, setZoom] = useState(START_ZOOM);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
        onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => setDrag({ x: g.dx, y: g.dy }),
        onPanResponderRelease: (_e, g) => {
          setPan((p) => ({ x: p.x - g.dx, y: p.y - g.dy }));
          setDrag({ x: 0, y: 0 });
        },
        onPanResponderTerminate: () => setDrag({ x: 0, y: 0 }),
      }),
    [],
  );
  // On the web, plain pointer events (mouse and finger): the page's scroll view claims PanResponder gestures there.
  const press = useRef<{ x: number; y: number; moving: boolean } | null>(null);
  const pointer = {
    onPointerDown: (e: PointerEvent) => {
      press.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, moving: false };
    },
    onPointerMove: (e: PointerEvent) => {
      const s = press.current;
      if (!s) return;
      const dx = e.nativeEvent.clientX - s.x;
      const dy = e.nativeEvent.clientY - s.y;
      if (!s.moving) {
        if (Math.abs(dx) + Math.abs(dy) <= 6) return; // a tap on a pin stays a tap
        s.moving = true;
        (e.currentTarget as unknown as Element).setPointerCapture?.(e.nativeEvent.pointerId);
      }
      setDrag({ x: dx, y: dy });
    },
    onPointerUp: (e: PointerEvent) => {
      const s = press.current;
      press.current = null;
      if (!s?.moving) return;
      setPan((p) => ({ x: p.x - (e.nativeEvent.clientX - s.x), y: p.y - (e.nativeEvent.clientY - s.y) }));
      setDrag({ x: 0, y: 0 });
    },
    onPointerCancel: () => {
      press.current = null;
      setDrag({ x: 0, y: 0 });
    },
  };
  const zoomBy = (d: number) => {
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + d));
    if (next === zoom) return;
    const f = 2 ** (next - zoom);
    setPan((p) => ({ x: p.x * f, y: p.y * f })); // keep the same place in the middle
    setZoom(next);
    setOpen(undefined);
  };
  const moved = pan.x !== 0 || pan.y !== 0 || zoom !== START_ZOOM;
  const at = center ?? CAMPUS_CENTER[campus];
  const c = worldPixel(at.lat, at.lon, zoom);
  // The dot sits in the middle of the open area between the controls and the sheet's top edge.
  const bottom = size.h - 44;
  const dotY = clearTop ? (clearTop + bottom) / 2 : size.h * 0.42;
  const left = c.x - size.w / 2 + pan.x - drag.x;
  const top = c.y - dotY + pan.y - drag.y;
  const tiles: { x: number; y: number }[] = [];
  if (size.w) {
    for (let x = Math.floor(left / TILE); x <= Math.floor((left + size.w) / TILE); x++)
      for (let y = Math.floor(top / TILE); y <= Math.floor((top + size.h) / TILE); y++) tiles.push({ x, y });
  }
  // Pins on screen only, clear of the sheet's rounded top edge.
  const placed = size.w
    ? pins
        .map((p) => {
          const w = worldPixel(p.lat, p.lon, zoom);
          return { ...p, x: w.x - left, y: w.y - top };
        })
        .filter((p) => p.x > PIN / 2 && p.x < size.w - PIN / 2 && p.y > Math.max(clearTop, 0) + PIN / 2 && p.y < bottom)
    : [];
  const selected = placed.find((p) => p.id === open);
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: "#EEF0EC" }, { cursor: "grab", userSelect: "none", touchAction: "none" } as object]}
      {...(Platform.OS === "web" ? pointer : responder.panHandlers)}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {tiles.map((t) => (
        <Image
          key={`${t.x}-${t.y}`}
          source={{ uri: `https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${zoom}/${t.y}/${t.x}` }}
          style={{ position: "absolute", left: t.x * TILE - left, top: t.y * TILE - top, width: TILE, height: TILE }}
          transition={150}
          pointerEvents="none"
        />
      ))}
      <View pointerEvents="none" style={[styles.dotHalo, { left: size.w / 2 - 22 - pan.x + drag.x, top: dotY - 22 - pan.y + drag.y }]}>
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
      <View style={[styles.controls, { top: Math.max(clearTop, 8) }]}>
        <Pressable onPress={() => zoomBy(1)} accessibilityRole="button" accessibilityLabel="Zoom in" style={styles.control}>
          <Plus size={18} color="#0C0C0C" strokeWidth={2.2} />
        </Pressable>
        <Pressable onPress={() => zoomBy(-1)} accessibilityRole="button" accessibilityLabel="Zoom out" style={styles.control}>
          <Minus size={18} color="#0C0C0C" strokeWidth={2.2} />
        </Pressable>
        {moved ? (
          <Pressable
            onPress={() => {
              setPan({ x: 0, y: 0 });
              setZoom(START_ZOOM);
            }}
            accessibilityRole="button"
            accessibilityLabel="Recenter the map"
            style={styles.control}
          >
            <LocateFixed size={18} color="#0C0C0C" strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </View>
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
  controls: { position: "absolute", right: 12, gap: 8 },
  control: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  attribution: { position: "absolute", right: 8, bottom: 32, fontSize: 9, color: "rgba(0,0,0,0.55)" },
});
