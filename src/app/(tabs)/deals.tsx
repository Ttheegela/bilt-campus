import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Card, Chip, ErrorNote, Row, Screen, SectionHeader, Skeleton, SourceBadge } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Campus, Deals as DealsT, Me } from "@/lib/types";
import { space, type } from "@/lib/theme";

export default function Deals() {
  const me = useApi<Me>("/api/me");
  const [pick, setPick] = useState<Campus>();
  const campus = pick ?? me.data?.student.campus ?? "nyu";
  const deals = useApi<DealsT>(`/api/deals?campus=${campus}`);

  return (
    <Screen>
      <Text style={type.hero}>Campus deals</Text>
      <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
        <Chip label="NYU" active={campus === "nyu"} onPress={() => setPick("nyu")} />
        <Chip label="Rutgers" active={campus === "rutgers-nb"} onPress={() => setPick("rutgers-nb")} />
      </View>

      <SectionHeader title="Partner deals" subtitle="Extra points when you pay with your Bilt card" />
      {deals.error ? <ErrorNote message="Couldn't load deals." onRetry={deals.reload} /> : null}
      <Card>
        {deals.loading && !deals.data
          ? [0, 1].map((i) => <Skeleton key={i} height={44} style={{ marginVertical: 6 }} />)
          : deals.data?.partners.map((p) => (
              <Row key={p.id} icon="pricetag" title={p.name} detail={`${p.deal.summary} · ${p.deal.terms}`} />
            ))}
      </Card>

      <SectionHeader title="Book a table" subtitle="Real restaurants from Bilt's search" right={<SourceBadge source={deals.data?.source} />} />
      <Card>
        {(deals.data?.restaurants ?? []).map((r) => (
          <Row
            key={r.merchant_catalog_id}
            icon="restaurant"
            title={r.name}
            detail={[r.description, r.address?.neighborhood].filter(Boolean).join(" · ")}
            onPress={() => router.push({ pathname: "/restaurant/[id]", params: { id: r.merchant_catalog_id, name: r.name } })}
          />
        ))}
      </Card>
    </Screen>
  );
}
