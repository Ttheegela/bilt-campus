// Landing page for a housing referral link: /housing?code=LEO-1A2B3C. Only existing Bilt members can accept.
// Shows the building the referrer named; never the referrer's details.
import { router, useLocalSearchParams } from "expo-router";
import { House } from "lucide-react-native";
import { useState } from "react";
import { Text, View } from "react-native";
import { Badge, Button, ErrorNote, OutlinedCard, Screen, Skeleton } from "@/components/ui";
import { ApiError, invalidate, post, useApi } from "@/lib/api";
import type { Me } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

const RESULT: Record<string, string> = {
  accepted: "Accepted. Your friend's referral is now yours; Bilt pays the reward when you sign the lease.",
  already_yours: "You already accepted this referral.",
  taken: "Another Bilt member already accepted this referral.",
  own_code: "This is your own referral link. Send it to a friend who's on Bilt.",
  not_bilt_member: "Housing referrals are for existing Bilt members.",
  unknown_code: "This referral link isn't valid.",
};

export default function HousingReferral() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const preview = useApi<{ property: string; open: boolean }>(code ? `/api/referrals/preview/${encodeURIComponent(code)}` : null);
  const me = useApi<Me>("/api/me");
  const [result, setResult] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reach Bilt Campus.");
    } finally {
      setBusy(false);
    }
  }

  const accept = () =>
    run(async () => {
      const r = await post<{ result: string }>("/api/referrals/accept", { code });
      setResult(r.result);
    });

  const member = me.data?.student.bilt_member ?? false;

  return (
    <Screen>
      <Badge label="Bilt Campus · Housing referral" tone="gold" />
      <Text style={[type.display, { marginTop: space.lg }]}>A Bilt member referred you to a place</Text>

      {!code || preview.error ? (
        <View style={{ marginTop: space.lg }}>
          <ErrorNote message="This referral link isn't valid." />
        </View>
      ) : (
        <OutlinedCard style={{ marginTop: space.xl, flexDirection: "row", alignItems: "center", gap: space.md }}>
          <House size={24} color={colors.text} strokeWidth={1.8} />
          {preview.data ? <Text style={[type.cardTitle, { flex: 1 }]}>{preview.data.property}</Text> : <Skeleton width="60%" />}
        </OutlinedCard>
      )}

      <Text style={[type.dim, { marginTop: space.md }]}>
        Housing referrals are only for existing Bilt members. The reward is paid by Bilt, never by the landlord.
      </Text>

      <View style={{ marginTop: space.lg, gap: space.sm }}>
        {result ? (
          <>
            <Text style={[type.body, result === "accepted" ? { color: colors.green } : null]}>{RESULT[result] ?? "Something went wrong."}</Text>
            <Button label="Open Bilt Campus" variant="secondary" onPress={() => router.replace({ pathname: "/points", params: { tab: "refer" } })} />
          </>
        ) : preview.data && !preview.data.open ? (
          <Text style={type.body}>{RESULT.taken}</Text>
        ) : me.loading ? null : !me.data ? (
          <>
            <Text style={type.body}>Sign up with your Bilt account first, then open this link again.</Text>
            <Button label="Join Bilt Campus" onPress={() => router.push("/onboarding")} />
          </>
        ) : !member ? (
          <>
            <Text style={type.body}>Do you already have a Bilt account? Only Bilt members can accept.</Text>
            <Button
              label="I have a Bilt account"
              variant="secondary"
              loading={busy}
              onPress={() => run(async () => (await post("/api/me/bilt-member", { member: true }), invalidate("/api/me"), await me.reload()))}
            />
          </>
        ) : (
          <Button label="Accept referral" icon={House} loading={busy} disabled={!preview.data} onPress={accept} />
        )}
        {error ? <Text style={[type.small, { color: colors.red }]}>{error}</Text> : null}
      </View>
    </Screen>
  );
}
