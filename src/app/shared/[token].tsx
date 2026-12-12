// What a landlord sees from a student's share link: first name and objective rent facts. No status, visa or country.
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { Card, ErrorNote, Row, Screen, Skeleton } from "@/components/ui";
import { useApi } from "@/lib/api";
import { colors, space, type } from "@/lib/theme";

interface Shared {
  firstName: string;
  recipient: string;
  expiresAt: string;
  items: { kind: string; period: string; passed: boolean; disputed: boolean }[];
}

const LABEL: Record<string, string> = {
  on_time_rent: "Rent paid on time",
  lease_completed: "Lease completed",
  move_out_inspection: "Move-out inspection passed",
};

export default function SharedPassport() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const s = useApi<Shared>(`/api/passport/shared/${token}`);
  const onTime = s.data?.items.filter((i) => i.kind === "on_time_rent" && i.passed).length ?? 0;
  return (
    <Screen>
      <Text style={type.small}>Bilt Campus · Rental Passport</Text>
      {s.error ? (
        <View style={{ marginTop: space.lg }}>
          <ErrorNote message={s.error.message} />
        </View>
      ) : !s.data ? (
        <Skeleton height={120} style={{ marginTop: space.lg }} />
      ) : (
        <>
          <Text style={[type.hero, { marginTop: space.sm }]}>{s.data.firstName}'s rental record</Text>
          <Text style={type.dim}>
            Shared with {s.data.recipient}. Link expires {new Date(s.data.expiresAt).toLocaleDateString()}.
          </Text>
          <Card style={{ marginTop: space.lg, flexDirection: "row", alignItems: "center", gap: space.md }}>
            <Ionicons name="checkmark-circle" size={28} color={colors.good} />
            <Text style={type.heading}>{onTime} on-time rent months, from Bilt rent history</Text>
          </Card>
          <Card style={{ marginTop: space.md }}>
            {s.data.items.map((i) => (
              <Row
                key={`${i.kind}-${i.period}`}
                icon={i.passed ? "checkmark" : "close"}
                title={`${LABEL[i.kind] ?? i.kind} · ${i.period}`}
                detail={i.disputed ? "The student disputed this item; it is under review." : undefined}
              />
            ))}
          </Card>
          <Text style={[type.small, { marginTop: space.lg }]}>
            Objective facts only. This record never includes citizenship, immigration status or country. The student can dispute any item.
          </Text>
        </>
      )}
    </Screen>
  );
}
