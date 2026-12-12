import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Button, Card, Chip, ErrorNote, Row, Screen, SectionHeader, Skeleton, SourceBadge } from "@/components/ui";
import { ApiError, get, post, useApi } from "@/lib/api";
import type { Campus, Deals as DealsT, Me } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

interface PrepaidDeal {
  id: string;
  title: string;
  priceCents: number;
  valueCents: number;
}

export default function Deals() {
  const me = useApi<Me>("/api/me");
  const [pick, setPick] = useState<Campus>();
  const campus = pick ?? me.data?.student.campus ?? "nyu";
  const deals = useApi<DealsT>(`/api/deals?campus=${campus}`);
  const prepaid = useApi<PrepaidDeal>("/api/checkout/deal");
  const { order } = useLocalSearchParams<{ order?: string }>();
  const [buying, setBuying] = useState(false);
  const [orderStatus, setOrderStatus] = useState<string>();
  const [checkoutError, setCheckoutError] = useState<string>();

  // Back from Bilt's checkout page: confirm with Bilt before showing "paid".
  useEffect(() => {
    if (!order) return;
    get<{ status: string }>(`/api/checkout/${order}`)
      .then((r) => setOrderStatus(r.status))
      .catch((e) => setCheckoutError(e instanceof ApiError ? e.message : "Couldn't confirm the payment."));
  }, [order]);

  async function buy() {
    setBuying(true);
    setCheckoutError(undefined);
    try {
      const { checkoutUrl, orderId } = await post<{ checkoutUrl: string; orderId: string }>("/api/checkout", {});
      if (Platform.OS === "web") {
        window.location.assign(checkoutUrl);
        return;
      }
      await WebBrowser.openBrowserAsync(checkoutUrl);
      const r = await get<{ status: string }>(`/api/checkout/${orderId}`);
      setOrderStatus(r.status);
    } catch (e) {
      setCheckoutError(e instanceof ApiError ? e.message : "Couldn't start checkout.");
    } finally {
      setBuying(false);
    }
  }

  return (
    <Screen>
      <Text style={type.hero}>Campus deals</Text>
      <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
        <Chip label="NYU" active={campus === "nyu"} onPress={() => setPick("nyu")} />
        <Chip label="Rutgers" active={campus === "rutgers-nb"} onPress={() => setPick("rutgers-nb")} />
      </View>

      <SectionHeader title="Prepaid student deal" subtitle="Paid through Bilt Checkout. We never see your card." />
      <Card style={{ gap: space.md }}>
        {prepaid.data ? (
          <>
            <Text style={type.heading}>{prepaid.data.title}</Text>
            <Text style={type.dim}>
              ${(prepaid.data.valueCents / 100).toFixed(0)} of coffee for ${(prepaid.data.priceCents / 100).toFixed(0)}. Staging checkout with test cards, no real money.
            </Text>
            {orderStatus === "paid" ? (
              <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
                <Ionicons name="checkmark-circle" size={22} color={colors.good} />
                <Text style={type.body}>Paid. Your pass is ready.</Text>
              </View>
            ) : (
              <Button label={orderStatus === "created" ? "Payment not finished: try again" : "Buy with Bilt"} icon="lock-closed" onPress={buy} loading={buying} />
            )}
            {checkoutError ? <Text style={[type.small, { color: colors.bad }]}>{checkoutError}</Text> : null}
          </>
        ) : (
          <Skeleton height={90} />
        )}
      </Card>

      <SectionHeader title="Partner deals" subtitle="Extra points when you pay with your Bilt card" />
      {deals.error ? <ErrorNote message="Couldn't load deals." onRetry={deals.reload} /> : null}
      <Card>
        {deals.loading && !deals.data
          ? [0, 1].map((i) => <Skeleton key={i} height={44} style={{ marginVertical: 6 }} />)
          : deals.data?.partners.map((p) => (
              <Row key={p.id} icon="pricetag" title={`${p.name} · Sample partner`} detail={`${p.deal.summary} · ${p.deal.terms}`} />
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
