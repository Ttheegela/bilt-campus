// Explore: the Bilt home layout. Map header with glass chips, then a bottom sheet with "Your benefits near campus"
// cards, "Concierge services" photo tiles, an editorial headline, campus partners and restaurants.
import { router } from "expo-router";
import { CalendarDays, CreditCard, Globe, GraduationCap, KeyRound, MessageSquare, Navigation, User, Utensils } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BenefitCard, Carousel, Chip, compactPoints, ErrorNote, Row, Screen, SectionHeader, ServiceTile, Skeleton, SoftPill, Badge, Card } from "@/components/ui";
import { InviteCard } from "@/components/InviteCard";
import { CAMPUS_CENTER, CampusMap } from "@/components/CampusMap";
import { distanceKm, requestLocation, useCurrentLocation } from "@/lib/location";
import { useBookATable } from "@/lib/restaurants";
import { imageUrl, useApi } from "@/lib/api";
import { photos } from "@/lib/photos";
import type { BiltHome, Deals, Me } from "@/lib/types";
import { colors, radius, space, type } from "@/lib/theme";

const CAMPUS = { nyu: { label: "NYU", area: "Washington Square" }, "rutgers-nb": { label: "Rutgers", area: "College Ave" } } as const;


export default function Explore() {
  const insets = useSafeAreaInsets();
  const me = useApi<Me>("/api/me");
  const home = useApi<BiltHome>("/api/bilt/home");
  // The map follows the student's current location when they allow it, otherwise their campus. Deals use the
  // campus they're near (within 15 km), else their own campus; the Campus deals tab can switch campuses.
  const loc = useCurrentLocation();
  const [askedAgain, setAskedAgain] = useState(false);
  const here = loc.status === "granted" ? loc.coords : undefined;
  const nearest = here
    ? (Object.keys(CAMPUS_CENTER) as (keyof typeof CAMPUS_CENTER)[])
        .map((k) => ({ k, km: distanceKm(here, CAMPUS_CENTER[k]) }))
        .sort((a, b) => a.km - b.km)
        .find((x) => x.km < 15)?.k
    : undefined;
  const campus = nearest ?? me.data?.student.campus ?? "nyu";
  const showingYou = !!here;
  const locationBlocked = askedAgain && (loc.status === "denied" || loc.status === "unavailable");
  const deals = useApi<Deals>(`/api/deals?campus=${campus}`);
  const tables = useBookATable(campus, here, deals.data?.restaurants);
  const signedUp = !!me.data;
  const card = me.data?.card;
  const rentMonths = home.data?.onTimeRentMonths;

  return (
    <Screen
      padded={false}
      header={
        <View style={[styles.map, { paddingTop: insets.top + 10 }]}>
          <CampusMap campus={campus} center={here} />
          <View style={styles.chips}>
            <Chip icon={User} textColor={colors.blue} label={home.data ? `${compactPoints(home.data.points)} pts` : "— pts"} onPress={() => router.push("/account")} />
            <View style={{ flex: 1 }} />
            <Chip icon={CalendarDays} onPress={() => router.push("/home")} />
            <Chip
              icon={Navigation}
              label={showingYou ? "Near you" : loc.status === "asking" ? "Finding you…" : "Use my location"}
              onPress={() => {
                setAskedAgain(true);
                requestLocation();
              }}
            />
          </View>
        </View>
      }
    >
      <View style={styles.sheet}>
        <View style={styles.handle} />

        {locationBlocked ? (
          <Text style={[type.small, { marginTop: space.md }]}>
            {loc.status === "denied"
              ? "Location is blocked for this site. Allow it from the location icon in your browser's address bar (and for your browser in your computer's privacy settings), then tap Use my location."
              : "Couldn't find your location. Check that location services are on, then tap Use my location."}
          </Text>
        ) : null}
        <SectionHeader
          style={{ marginTop: space.lg }}
          title={
            showingYou && !nearest
              ? "Your benefits near you"
              : signedUp
                ? `Your benefits near ${CAMPUS[campus].area}`
                : `Bilt for students at ${CAMPUS[campus].label}`
          }
          subtitle={signedUp ? `Curated for you, ${me.data!.student.display_name}` : "Curated by your concierge"}
        />
        <Carousel>
          {!signedUp ? (
            <BenefitCard
              icon={GraduationCap}
              title="Join Bilt as a student"
              body="Passport and I-20 instead of an SSN. Your rent builds credit from day one."
              photo={photos.campus}
              cta="Get started"
              onPress={() => router.push("/onboarding")}
            />
          ) : null}
          <BenefitCard
            icon={KeyRound}
            title="Turn rent into credit"
            body={rentMonths == null ? "Your on-time rent on Bilt can be reported to the credit bureaus." : `${rentMonths} on-time rent months on Bilt. Report them to build your credit.`}
            photo={photos.keys}
            onPress={() => router.push("/home")}
          />
          <BenefitCard
            icon={CreditCard}
            title={card?.status === "approved" ? `Your $${card.limit_cents / 100} Bilt Blue` : "A card on day one"}
            body={card?.status === "approved" ? "Your deposit is your limit. Pay on time to graduate to unsecured." : "Secured Bilt Blue: your deposit sets your limit, no annual fee."}
            photo={photos.apartment}
            onPress={() => router.push(signedUp ? "/wallet" : "/onboarding")}
          />
          <BenefitCard
            icon={Globe}
            title="No foreign transaction fees"
            body="Use your Bilt card at home and abroad with no foreign transaction fees."
            photo={photos.documents}
            onPress={() => router.push("/points")}
          />
        </Carousel>

        <SectionHeader
          title="Concierge services"
          subtitle="Your concierge books for you, and you're rewarded along the way."
          action={<SoftPill label="Try Text" icon={MessageSquare} onPress={() => router.push("/concierge")} />}
        />
        <Carousel gap={12}>
          <ServiceTile photo={photos.dinner} label={"Book a\ntable"} onPress={() => router.push("/deals")} />
          <ServiceTile photo={photos.cafe} label={"Campus\ndeals"} onPress={() => router.push("/deals")} />
          <ServiceTile photo={photos.keys} label={"Report my\nrent"} onPress={() => router.push("/home")} />
          <ServiceTile photo={photos.apartment} label={"Rental\nPassport"} onPress={() => router.push({ pathname: "/home", params: { tab: "passport" } })} />
          <ServiceTile photo={photos.moving} label={"Refer a\nfriend"} onPress={() => router.push({ pathname: "/points", params: { tab: "refer" } })} />
        </Carousel>

        {signedUp ? <InviteCard style={{ marginTop: space.xxl }} /> : null}

        <Text style={[type.headline, { marginTop: space.xxl + 8 }]}>Students unlock rewards in their neighborhood</Text>

        <SectionHeader title="Earn points at campus partners" subtitle="Pay with your Bilt card near campus." />
        {deals.error ? (
          <ErrorNote message="Couldn't load campus partners." onRetry={deals.reload} />
        ) : !deals.data ? (
          <Carousel>
            {[0, 1].map((i) => (
              <Skeleton key={i} width={278} height={324} r={radius.xl} />
            ))}
          </Carousel>
        ) : (
          <Carousel>
            {deals.data.partners.map((p) => (
              <BenefitCard
                key={p.id}
                icon={Utensils}
                title={p.name}
                body={`${p.deal.summary}. ${p.area}.`}
                photo={p.image ? imageUrl(p.image) : undefined}
                tag="Sample partner"
                onPress={() => router.push("/deals")}
              />
            ))}
          </Carousel>
        )}

        <SectionHeader title={`Book a table near ${tables.nearYou ? "you" : CAMPUS[campus].label}`} subtitle="Restaurants on Bilt. Availability is live." />
        <Card style={{ paddingVertical: 4 }}>
          {!tables.restaurants
            ? [0, 1, 2].map((i) => <Skeleton key={i} height={44} style={{ marginVertical: 10 }} />)
            : tables.restaurants.slice(0, 4).map((r, i) => {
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
        {home.error ? <View style={{ marginTop: space.lg }}><ErrorNote message="Couldn't load your Bilt data." onRetry={home.reload} /></View> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  map: { height: 290, backgroundColor: "#EEF0EC", overflow: "hidden" },
  chips: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: space.xl },
  sheet: { marginTop: -26, backgroundColor: colors.sheet, borderTopLeftRadius: 30, borderTopRightRadius: 32, paddingHorizontal: space.page, paddingTop: 10, minHeight: 700 },
  handle: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.15)" },
});

// Keep a reference so tree-shaking doesn't drop the image component used by tiles on web.
