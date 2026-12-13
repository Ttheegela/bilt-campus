// Explore: the Bilt home layout. Map header with glass chips, then a bottom sheet with "Your benefits near campus"
// cards, shortcut photo tiles, an editorial headline, campus partners and restaurants.
import { router } from "expo-router";
import { Circle, CircleCheck, CreditCard, GraduationCap, KeyRound, MessageSquare, Navigation, User, Utensils } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BenefitCard, Button, Carousel, Chip, compactPoints, OutlinedCard, ErrorNote, Row, Screen, SectionHeader, ServiceTile, Skeleton, SoftPill, Badge, Card } from "@/components/ui";
import { CAMPUS_CENTER, CampusMap, type MapPin } from "@/components/CampusMap";
import { Logo } from "@/components/Logo";
import { distanceKm, requestLocation, useCurrentLocation } from "@/lib/location";
import { useBookATable } from "@/lib/restaurants";
import { imageUrl, useApi } from "@/lib/api";
import { photos } from "@/lib/photos";
import type { BiltHome, Deals, Me } from "@/lib/types";
import { colors, radius, shadow, space, type } from "@/lib/theme";



export default function Explore() {
  const insets = useSafeAreaInsets();
  const me = useApi<Me>("/api/me");
  const home = useApi<BiltHome>(me.data ? "/api/bilt/home" : null);
  const auth = useApi<{ account: { login: string } | null }>(me.data ? "/api/auth/me" : null);
  // The map follows the student's current location when they allow it, otherwise their campus. Deals use the
  // campus they're near (within 15 km), else their own campus; the Campus deals tab can switch campuses.
  const loc = useCurrentLocation();
  const [askedAgain, setAskedAgain] = useState(false);
  // The sheet's handle opens a bigger map (most of the screen) and closes it again.
  const [bigMap, setBigMap] = useState(false);
  const { height: screenH } = useWindowDimensions();
  const here = loc.status === "granted" ? loc.coords : undefined;
  const nearest = here
    ? (Object.keys(CAMPUS_CENTER) as (keyof typeof CAMPUS_CENTER)[])
        .map((k) => ({ k, km: distanceKm(here, CAMPUS_CENTER[k]) }))
        .sort((a, b) => a.km - b.km)
        .find((x) => x.km < 15)?.k
    : undefined;
  const s = me.data?.student;
  const schoolPoint = s?.school_lat != null && s.school_lon != null ? { lat: s.school_lat, lon: s.school_lon } : undefined;
  // Sample partners exist only around NYU and Rutgers–New Brunswick; any other school has none yet.
  const partnerCampus = nearest ?? s?.campus ?? (schoolPoint ? null : "nyu");
  const campus = partnerCampus ?? "nyu";
  const showingYou = !!here;
  const locationBlocked = askedAgain && (loc.status === "denied" || loc.status === "unavailable");
  const deals = useApi<Deals>(`/api/deals?campus=${campus}`);
  const tables = useBookATable(campus, here ?? schoolPoint, deals.data?.restaurants);
  const signedUp = !!me.data;
  // Map pins: partner examples near a partner campus, and Bilt restaurants that could be placed (server/geocode.ts).
  const pins: MapPin[] = [
    ...(partnerCampus ? (deals.data?.partners ?? []) : []).map((p) => ({
      id: `partner-${p.id}`,
      lat: p.lat,
      lon: p.lon,
      label: `${p.name} · ${p.deal.summary}`,
      kind: "partner" as const,
      onPress: () => router.push("/deals"),
    })),
    ...(tables.restaurants ?? []).flatMap((r) =>
      r.lat != null && r.lon != null
        ? [
            {
              id: `restaurant-${r.merchant_catalog_id}`,
              lat: r.lat,
              lon: r.lon,
              label: r.name,
              kind: "restaurant" as const,
              onPress: () => router.push({ pathname: "/restaurant/[id]", params: { id: r.merchant_catalog_id, name: r.name } }),
            },
          ]
        : [],
    ),
  ];
  const card = me.data?.card;
  const rentMonths = home.data?.onTimeRentMonths;
  const reporting = !!me.data?.consents.some((c) => c.type === "rent_reporting");
  // "Start here" checklist for a signed-in student, from what the server already knows about them.
  const steps = [
    { title: "Verify your documents", detail: "Passport and I-20, or a U.S. ID", done: !!me.data?.identityChecks.some((k) => k.result === "verified"), go: () => router.push("/onboarding") },
    { title: "Open your secured card", detail: "Choose a deposit", done: card?.status === "approved", go: () => router.push("/onboarding") },
    { title: "Turn on rent reporting", detail: "On-time rent builds your credit", done: reporting, go: () => router.push("/home") },
    { title: "Save your login", detail: "Sign in on another device with your phone or email", done: !!auth.data?.account, go: () => router.push("/signin") },
    { title: "Share your Rental Passport", detail: "When you apply for a place", done: false, go: () => router.push({ pathname: "/home", params: { tab: "passport" } }) },
  ];

  return (
    <Screen
      padded={false}
      header={
        <View style={[styles.map, { paddingTop: insets.top + 10 }, bigMap && { height: Math.max(290, screenH * 0.72) }]}>
          <CampusMap campus={campus} center={here ?? schoolPoint} pins={pins} clearTop={insets.top + 125} />
          <View style={styles.logoRow}>
            <View style={styles.logoPill}>
              <Logo size={22} />
            </View>
          </View>
          <View style={styles.chips}>
            <Chip icon={User} textColor={colors.blue} label={home.data ? `${compactPoints(home.data.points)} pts` : "Join"} onPress={() => router.push("/account")} />
            <View style={{ flex: 1 }} />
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
        <Pressable
          onPress={() => setBigMap((b) => !b)}
          accessibilityRole="button"
          accessibilityLabel={bigMap ? "Show less map" : "Show more map"}
          hitSlop={12}
          style={{ alignSelf: "stretch", alignItems: "center", paddingVertical: 6 }}
        >
          <View style={styles.handle} />
        </Pressable>

        {showingYou ? (
          <Text style={[type.small, { marginTop: space.md }]}>
            Your location centers the map (map tiles come from Esri) and finds Bilt restaurants near you. Bilt Campus doesn't store it.
          </Text>
        ) : null}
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
                ? "Your benefits"
                : "Bilt for students"
          }
          subtitle={signedUp ? `Curated for you, ${me.data!.student.display_name}` : "Curated by your concierge"}
        />
        {signedUp && !steps.slice(0, 4).every((x) => x.done) ? (
          <OutlinedCard style={{ gap: 4, marginBottom: space.xl, paddingVertical: space.md }}>
            <Text style={[type.cardTitle, { marginBottom: 4, marginTop: 4 }]}>Start here</Text>
            {steps.map((st, i) => (
              <Row
                key={st.title}
                first={i === 0}
                icon={st.done ? CircleCheck : Circle}
                title={st.title}
                detail={st.done ? "Done" : st.detail}
                onPress={st.done ? undefined : st.go}
              />
            ))}
          </OutlinedCard>
        ) : null}
        {!signedUp && !me.loading ? (
          <OutlinedCard style={{ gap: space.md, marginBottom: space.xl }}>
            <Text style={type.cardTitle}>New here? How Bilt Campus works</Text>
            {[
              "Verify with your passport and I-20, or a U.S. ID",
              "Choose a deposit; it becomes your card's limit",
              "Pay rent through Bilt to build credit and earn points",
            ].map((t, i) => (
              <View key={t} style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
                <View style={styles.guideNum}>
                  <Text style={[type.label, { fontSize: 13 }]}>{i + 1}</Text>
                </View>
                <Text style={[type.dim, { flex: 1, color: colors.text }]}>{t}</Text>
              </View>
            ))}
            <Button size="sm" label="Get started" onPress={() => router.push("/onboarding")} />
            <Button size="sm" variant="secondary" label="Already joined? Sign in" onPress={() => router.push("/signin")} />
          </OutlinedCard>
        ) : null}
        <Carousel>
          {!signedUp ? (
            <BenefitCard
              icon={GraduationCap}
              title="Join Bilt as a student"
              body="Apply with your passport and I-20. Your rent builds credit from day one."
              photo={photos.campus}
              cta="Get started"
              onPress={() => router.push("/onboarding")}
            />
          ) : null}
          <BenefitCard
            icon={KeyRound}
            title="Turn rent into credit"
            body={
              reporting
                ? "Rent reporting is on. Each on-time month counts toward your credit."
                : rentMonths == null
                  ? "Your on-time rent on Bilt can be reported to the credit bureaus."
                  : `${rentMonths} on-time rent months on Bilt. Report them to build your credit.`
            }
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
        </Carousel>

        <SectionHeader
          title="Shortcuts"
          action={<SoftPill label="Ask" icon={MessageSquare} onPress={() => router.push("/concierge")} />}
        />
        <Carousel gap={12}>
          <ServiceTile photo={photos.dinner} label={"Book a\ntable"} onPress={() => router.push("/deals")} />
          <ServiceTile photo={photos.cafe} label={"Campus\ndeals"} onPress={() => router.push("/deals")} />
          <ServiceTile photo={photos.keys} label={"Report my\nrent"} onPress={() => router.push("/home")} />
          <ServiceTile photo={photos.apartment} label={"Rental\nPassport"} onPress={() => router.push({ pathname: "/home", params: { tab: "passport" } })} />
          <ServiceTile photo={photos.moving} label={"Refer a\nfriend"} onPress={() => router.push({ pathname: "/points", params: { tab: "refer" } })} />
        </Carousel>


        <Text style={[type.headline, { marginTop: space.xxl + 8 }]}>Students unlock rewards in their neighborhood</Text>

        <SectionHeader title="Earn points at Bilt partners" subtitle="Pay with your Bilt card near campus." />
        {!partnerCampus ? (
          <Text style={type.dim}>No sample partners near {s?.school_name ?? "your school"} yet. Restaurants on Bilt are below.</Text>
        ) : deals.error ? (
          <ErrorNote message="Couldn't load Bilt partners." onRetry={deals.reload} />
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
                body={`${p.deal.summary}.`}
                photo={p.image ? imageUrl(p.image) : undefined}
                tag="Sample partner"
              />
            ))}
          </Carousel>
        )}

        <SectionHeader title="Book a table" subtitle={tables.nearYou ? "Restaurants on Bilt near you." : partnerCampus ? "Restaurants on Bilt." : "Sample restaurants near NYU (demo data)."} />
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
        {signedUp && home.error ? <View style={{ marginTop: space.lg }}><ErrorNote message="Couldn't load your Bilt data." onRetry={home.reload} /></View> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  map: { height: 290, backgroundColor: "#EEF0EC", overflow: "hidden" },
  guideNum: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  logoRow: { flexDirection: "row", paddingHorizontal: space.xl, marginBottom: space.sm },
  logoPill: { height: 40, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.bg, justifyContent: "center", ...shadow.chip },
  chips: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: space.xl },
  sheet: { marginTop: -26, backgroundColor: colors.sheet, borderTopLeftRadius: 30, borderTopRightRadius: 32, paddingHorizontal: space.page, paddingTop: 10, minHeight: 700 },
  handle: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.15)" },
});

// Keep a reference so tree-shaking doesn't drop the image component used by tiles on web.
