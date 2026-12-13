// Restaurant: hero photo, live table times from Bilt as pills, and booking through Bilt's own booking page.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ChevronLeft, Sparkles, Users } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleButton, ErrorNote, FeatureBox, OutlinedCard, Screen, SectionHeader, Skeleton, SoftPill, SourceBadge } from "@/components/ui";
import { useApi } from "@/lib/api";
import { photos } from "@/lib/photos";
import type { Availability } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

export default function Restaurant() {
  const insets = useSafeAreaInsets();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const date = tomorrowIfLate();
  const a = useApi<Availability>(`/api/restaurants/${id}/availability?date=${date}&party=2`);
  const slots = a.data?.data.available_reservations ?? [];
  const day = new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

  return (
    <Screen
      bottom={40}
      header={
        <View style={styles.hero}>
          <Image source={photos.dinner} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient colors={["rgba(0,0,0,0.25)", "transparent", colors.bg]} style={StyleSheet.absoluteFill} />
          <View style={{ position: "absolute", top: insets.top + 8, left: space.lg }}>
            <CircleButton icon={ChevronLeft} label="Back" onPress={() => router.back()} onPhoto size={44} />
          </View>
        </View>
      }
    >
      <Text style={[type.display, { marginTop: -24 }]}>{name ?? "Restaurant"}</Text>
      <SectionHeader title="Tables for 2" subtitle={day} action={<SourceBadge source={a.data?.source} />} />
      {a.error ? <ErrorNote message="Couldn't check availability." onRetry={a.reload} /> : null}
      {a.loading && !a.data ? (
        <Skeleton height={100} />
      ) : slots.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {slots.slice(0, 15).map((s) => (
            <SoftPill key={s.raw_time} label={s.time} onPress={() => s.booking_url && WebBrowser.openBrowserAsync(s.booking_url)} />
          ))}
        </View>
      ) : (
        <Text style={type.dim}>No tables found for this day. Try the Bilt app for other dates.</Text>
      )}
      <OutlinedCard style={{ marginTop: space.xxl, gap: space.md }}>
        <Text style={type.cardTitle}>Booking through Bilt</Text>
        <FeatureBox
          items={[
            { icon: Users, text: "You confirm on Bilt's booking page; we never book for you" },
            { icon: Sparkles, text: "Students earn +0.5x points when they book through Bilt (simulated)" },
          ]}
        />
      </OutlinedCard>
    </Screen>
  );
}

function tomorrowIfLate() {
  const d = new Date();
  if (d.getHours() >= 20) d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

const styles = StyleSheet.create({
  hero: { height: 300, backgroundColor: colors.surface },
});

