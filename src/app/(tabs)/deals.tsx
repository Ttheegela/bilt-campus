// Campus deals, laid out like Bilt's travel tab: points chip, a hero photo card (the prepaid deal sold through
// Bilt Checkout), partner cards and restaurants with live tables, following the student's location.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as WebBrowser from "expo-web-browser";
import { router, useLocalSearchParams } from "expo-router";
import { CircleCheck, Coffee, Lock, Utensils } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Badge, BenefitCard, Button, Card, Carousel, ErrorNote, Row, Screen, SectionHeader, Skeleton, SourceBadge, TopBar } from "@/components/ui";
import { ApiError, get, imageUrl, post, useApi } from "@/lib/api";
import { CAMPUS_CENTER } from "@/components/CampusMap";
import { distanceKm, useCurrentLocation } from "@/lib/location";
import { photos } from "@/lib/photos";
import { useBookATable } from "@/lib/restaurants";
import type { BiltHome, Campus, Deals as DealsT, Me } from "@/lib/types";
import { colors, radius, space, type } from "@/lib/theme";

interface PrepaidDeal {
  id: string;
  title: string;
  priceCents: number;
  valueCents: number;
}

export default function Deals() {
  const me = useApi<Me>("/api/me");
  const home = useApi<BiltHome>("/api/bilt/home");
  // No campus picker: deals follow the student's location (the campus within 15 km), else their own campus, like
  // Explore. Restaurants come from near the student's location when live Bilt data is on.
  const loc = useCurrentLocation();
  const here = loc.status === "granted" ? loc.coords : undefined;
  const nearestCampus = here
    ? (Object.keys(CAMPUS_CENTER) as Campus[])
        .map((k) => ({ k, km: distanceKm(here, CAMPUS_CENTER[k]) }))
        .sort((a, b) => a.km - b.km)
        .find((x) => x.km < 15)?.k
    : undefined;
  const s = me.data?.student;
  const schoolPoint = s?.school_lat != null && s.school_lon != null ? { lat: s.school_lat, lon: s.school_lon } : undefined;
  // Sample partners exist only around NYU and Rutgers–New Brunswick; any other school has none yet.
  const partnerCampus: Campus | null = nearestCampus ?? s?.campus ?? (schoolPoint ? null : "nyu");
  const campus: Campus = partnerCampus ?? "nyu";
  const deals = useApi<DealsT>(`/api/deals?campus=${campus}`);
  const tables = useBookATable(campus, here ?? schoolPoint, deals.data?.restaurants);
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

  const p = prepaid.data;
  return (
    <Screen>
      <TopBar points={home.data?.points} />

      <View style={styles.hero}>
        <Image source={photos.cafe} style={StyleSheet.absoluteFill} contentFit="cover" />
        <LinearGradient colors={["transparent", "rgba(0,0,0,0.85)"]} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0.25 }} end={{ x: 0, y: 1 }} />
        <View style={styles.heroText}>
          <Text style={[type.title, { fontSize: 24, color: "#FFFFFF" }]}>{p ? "Coffee Pass" : " "}</Text>
          <Text style={[type.body, { color: "rgba(255,255,255,0.85)" }]}>
            {p ? `$${p.valueCents / 100} of coffee at Maple & Steam Café for $${p.priceCents / 100}. Sample partner${partnerCampus ? "" : " near NYU, here so you can try a test payment"}.` : " "}
          </Text>
          {orderStatus === "paid" ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.sm }}>
              <CircleCheck size={20} color={colors.green} />
              <Text style={[type.label, { color: "#FFFFFF" }]}>Paid. Show this screen at Maple & Steam Café.</Text>
            </View>
          ) : (
            <View style={{ marginTop: space.md }}>
              <Button label={orderStatus === "created" ? "Payment not finished, try again" : `Buy with Bilt${p ? ` · $${p.priceCents / 100}` : ""}`} icon={Lock} onPress={buy} loading={buying} disabled={!p} variant="secondary" />
            </View>
          )}
        </View>
      </View>
      <Text style={[type.small, { marginTop: space.sm }]}>Test payment through Bilt Checkout: use a test card, no real money moves. We never see your card.</Text>
      {checkoutError ? <Text style={[type.small, { color: colors.red, marginTop: 4 }]}>{checkoutError}</Text> : null}

      <SectionHeader title="Deals near you" subtitle="Extra points when you pay with your Bilt card" />
      {!partnerCampus ? (
        <Text style={type.dim}>No sample partners near {s?.school_name ?? "your school"} yet.</Text>
      ) : deals.error ? (
        <ErrorNote message="Couldn't load deals." onRetry={deals.reload} />
      ) : (
        <Carousel>
          {deals.data
            ? deals.data.partners.map((d) => (
                <BenefitCard key={d.id} icon={Coffee} title={d.name} body={`${d.deal.summary}. ${d.deal.terms}`} photo={d.image ? imageUrl(d.image) : undefined} tag="Sample partner" />
              ))
            : [0, 1].map((i) => <Skeleton key={i} width={276} height={340} r={radius.xl} />)}
        </Carousel>
      )}

      <SectionHeader
        title="Book a table"
        subtitle={!partnerCampus && !tables.nearYou ? "Sample restaurants near NYU (demo data)" : "Earn points at local restaurants"}
        action={<SourceBadge source={deals.data?.source} />}
      />
      <Card style={{ paddingVertical: 4 }}>
        {!tables.restaurants
          ? [0, 1, 2].map((i) => <Skeleton key={i} height={44} style={{ marginVertical: 10 }} />)
          : tables.restaurants.map((r, i) => {
              const pts = r.offers?.[0]?.total_value ?? r.offers?.[0]?.value;
              return (
                <Row
                  key={r.merchant_catalog_id}
                  first={i === 0}
                  icon={Utensils}
                  title={r.name}
                  detail={[r.description, r.address?.neighborhood].filter(Boolean).join(" · ")}
                  right={pts ? <Badge label={`${pts} pts`} /> : undefined}
                  onPress={() => router.push({ pathname: "/restaurant/[id]", params: { id: r.merchant_catalog_id, name: r.name } })}
                />
              );
            })}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { height: 360, borderRadius: radius.xl, overflow: "hidden", backgroundColor: colors.surface, justifyContent: "flex-end" },
  heroText: { padding: space.xl, gap: 6 },
});
