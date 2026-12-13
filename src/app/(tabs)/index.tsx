// Explore: the Bilt home layout. Map header with glass chips, then a bottom sheet with "Your benefits near campus"
// cards, "Concierge services" photo tiles, an editorial headline, campus partners and restaurants.
import { router } from "expo-router";
import { CalendarDays, CreditCard, Globe, GraduationCap, KeyRound, MessageSquare, Navigation, User, Utensils } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BenefitCard, Carousel, Chip, ErrorNote, Row, Screen, SectionHeader, ServiceTile, Skeleton, SoftPill, Badge, Card } from "@/components/ui";
import { InviteCard } from "@/components/InviteCard";
import { CampusMap } from "@/components/CampusMap";
import { imageUrl, useApi } from "@/lib/api";
import { photos } from "@/lib/photos";
import type { BiltHome, Deals, Me } from "@/lib/types";
import { colors, radius, space, type } from "@/lib/theme";

const CAMPUS = { nyu: { label: "NYU", area: "Washington Square" }, "rutgers-nb": { label: "Rutgers", area: "College Ave" } } as const;

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K` : String(n));

export default function Explore() {
  const insets = useSafeAreaInsets();
  const me = useApi<Me>("/api/me");
  const home = useApi<BiltHome>("/api/bilt/home");
  const [pick, setPick] = useState<"nyu" | "rutgers-nb">();
  const campus = pick ?? me.data?.student.campus ?? "nyu";
  const deals = useApi<Deals>(`/api/deals?campus=${campus}`);
  const signedUp = !!me.data;
  const card = me.data?.card;
  const rentMonths = home.data?.onTimeRentMonths;

  return (
    <Screen
      padded={false}
      header={
        <View style={[styles.map, { paddingTop: insets.top + 10 }]}>
          <CampusMap campus={campus} />
          <View style={styles.chips}>
            <Chip icon={User} iconColor={colors.blue} label={home.data ? `${compact(home.data.points)} pts` : "— pts"} onPress={() => router.push("/points")} />
            <View style={{ flex: 1 }} />
            <Chip icon={CalendarDays} onPress={() => router.push("/home")} />
            <Chip icon={Navigation} label={`Near ${CAMPUS[campus].label}`} chevron onPress={() => setPick(campus === "nyu" ? "rutgers-nb" : "nyu")} />
          </View>
        </View>
      }
    >
      <View style={styles.sheet}>
        <View style={styles.handle} />

        <SectionHeader
          style={{ marginTop: space.lg }}
          title={signedUp ? `Your benefits near ${CAMPUS[campus].area}` : `Bilt for students at ${CAMPUS[campus].label}`}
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

        <SectionHeader title="Earn points at campus partners" subtitle="Pay with your Bilt card. Partners pay for placement through Whop." />
        {deals.error ? (
          <ErrorNote message="Couldn't load campus partners." onRetry={deals.reload} />
        ) : !deals.data ? (
          <Carousel>
            {[0, 1].map((i) => (
              <Skeleton key={i} width={276} height={340} r={radius.xl} />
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

        <SectionHeader title={`Book a table near ${CAMPUS[campus].label}`} subtitle="Restaurants on Bilt. Availability is live." />
        <Card style={{ paddingVertical: 4 }}>
          {!deals.data
            ? [0, 1, 2].map((i) => <Skeleton key={i} height={44} style={{ marginVertical: 10 }} />)
            : deals.data.restaurants.slice(0, 4).map((r, i) => {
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
  chips: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: space.lg },
  sheet: { marginTop: -26, backgroundColor: colors.sheet, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: space.xl, paddingTop: 10, minHeight: 700 },
  handle: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.15)" },
});

// Keep a reference so tree-shaking doesn't drop the image component used by tiles on web.
