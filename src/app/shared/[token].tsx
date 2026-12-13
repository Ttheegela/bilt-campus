// What a landlord sees from a student's share link: first name and objective rent facts. No status, visa or country.
import { useLocalSearchParams } from "expo-router";
import { Check, CircleCheck, Flag, X } from "lucide-react-native";
import { Text, View } from "react-native";
import { Badge, Card, ErrorNote, OutlinedCard, Row, Screen, Skeleton } from "@/components/ui";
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
    <Screen bottom={40}>
      <Badge label="Bilt Campus · Rental Passport" tone="gold" />
      {s.error ? (
        <View style={{ marginTop: space.xl }}>
          <ErrorNote message={s.error.message} />
        </View>
      ) : !s.data ? (
        <Skeleton height={140} style={{ marginTop: space.xl }} />
      ) : (
        <>
          <Text style={[type.display, { marginTop: space.lg }]}>{s.data.firstName}'s rental record</Text>
          <Text style={[type.dim, { marginTop: 6 }]}>
            Shared with {s.data.recipient}. Link expires {new Date(s.data.expiresAt).toLocaleDateString()}.
          </Text>
          <OutlinedCard style={{ marginTop: space.xl, flexDirection: "row", alignItems: "center", gap: space.md }}>
            <CircleCheck size={30} color={colors.green} strokeWidth={1.7} />
            <Text style={[type.cardTitle, { flex: 1 }]}>{onTime} on-time rent months, from the demo Bilt account</Text>
          </OutlinedCard>
          <Card style={{ marginTop: space.lg, paddingVertical: 4 }}>
            {s.data.items.map((i, idx) => (
              <Row
                key={`${i.kind}-${i.period}`}
                first={idx === 0}
                icon={i.disputed ? Flag : i.passed ? Check : X}
                title={LABEL[i.kind] ?? i.kind}
                detail={i.disputed ? `${i.period} · The student disputed this item; it is under review.` : i.period}
              />
            ))}
          </Card>
          <Text style={[type.small, { marginTop: space.xl }]}>
            Objective facts only. This record never includes citizenship, immigration status or country. The student can dispute any item.
          </Text>
        </>
      )}
    </Screen>
  );
}
