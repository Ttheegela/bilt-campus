import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, Text, View } from "react-native";
import { Card, Chip, ErrorNote, Screen, SectionHeader, Skeleton, SourceBadge } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Availability } from "@/lib/types";
import { colors, space, TAP, type } from "@/lib/theme";

/** Live table availability from Bilt. Booking opens Bilt's own booking link; we don't book on the member's behalf. */
export default function Restaurant() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const date = tomorrowIfLate();
  const a = useApi<Availability>(`/api/restaurants/${id}/availability?date=${date}&party=2`);
  const slots = a.data?.data.available_reservations ?? [];

  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={{ width: TAP, height: TAP, justifyContent: "center" }} accessibilityLabel="Back">
        <Ionicons name="chevron-back" size={24} color={colors.text} />
      </Pressable>
      <Text style={type.hero}>{name ?? "Restaurant"}</Text>
      <SectionHeader title="Tables for 2" subtitle={date} right={<SourceBadge source={a.data?.source} />} />
      {a.error ? <ErrorNote message="Couldn't check availability." onRetry={a.reload} /> : null}
      <Card style={{ gap: space.md }}>
        {a.loading && !a.data ? (
          <Skeleton height={80} />
        ) : slots.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {slots.slice(0, 18).map((s) => (
              <Chip key={s.raw_time} label={s.time} onPress={() => s.booking_url && WebBrowser.openBrowserAsync(s.booking_url)} />
            ))}
          </View>
        ) : (
          <Text style={type.dim}>No times found for this day. Try the Bilt app for other dates.</Text>
        )}
        {a.data?.data.redirect_reason ? <Text style={type.small}>Booking opens Bilt's booking page, where you confirm.</Text> : null}
        <Text style={type.small}>Booking through Bilt adds +0.5x points at partner restaurants (simulated bonus).</Text>
      </Card>
    </Screen>
  );
}

function tomorrowIfLate() {
  const d = new Date();
  if (d.getHours() >= 20) d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}
