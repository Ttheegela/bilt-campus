// Housing referral, on Points > Refer: a Bilt member moving out refers another existing Bilt member to rent their
// place. One link per building, one person per link. The reward is a Bilt member-get-member reward paid by Bilt,
// never by the property manager. Server: server/referrals.ts and migration 0004.
import { CircleCheck, House, KeyRound } from "lucide-react-native";
import { useState } from "react";
import { Platform, Share, Text, View } from "react-native";
import { Button, Field, OutlinedCard, Row, SoftPill } from "@/components/ui";
import { ApiError, invalidate, post, useApi } from "@/lib/api";
import type { Me } from "@/lib/types";
import { colors, space, type } from "@/lib/theme";

interface Referrals {
  referrals: { code: string; property: string; status: string; accepted_at: string | null }[];
}

const SITE = "https://bilt-campus.netlify.app";
const linkFor = (code: string) => `${Platform.OS === "web" ? window.location.origin : SITE}/housing?code=${code}`;
const message = (property: string, url: string) =>
  `I'm moving out of ${property}. You're on Bilt too, so you can take my referral for it: ${url}`;

export function HousingReferralCard({ me, onMemberChange }: { me: Me; onMemberChange: () => void }) {
  const member = me.student.bilt_member;
  const referrals = useApi<Referrals>(member ? "/api/referrals" : null);
  const [property, setProperty] = useState("");
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function act(fn: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setNote(undefined);
    try {
      await fn();
      if (done) setNote(done);
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "Couldn't reach Bilt Campus.");
    } finally {
      setBusy(false);
    }
  }

  async function share(property: string, code: string) {
    const url = linkFor(code);
    if (Platform.OS !== "web") return void (await Share.share({ message: message(property, url) }));
    if (typeof navigator.share === "function") return void (await navigator.share({ title: "Housing referral", text: message(property, url), url }));
    await navigator.clipboard.writeText(url);
    setNote("Link copied. Send it to a friend who's on Bilt.");
  }

  if (!member) {
    return (
      <OutlinedCard style={{ gap: space.lg }}>
        <Header />
        <Text style={type.dim}>Housing referrals are between Bilt members: you and the friend you refer both need a Bilt account.</Text>
        <Button
          label="I have a Bilt account"
          variant="secondary"
          icon={CircleCheck}
          loading={busy}
          onPress={() => act(async () => (await post("/api/me/bilt-member", { member: true }), invalidate("/api/me"), onMemberChange()))}
        />
        {note ? <Text style={type.small}>{note}</Text> : null}
      </OutlinedCard>
    );
  }

  return (
    <OutlinedCard style={{ gap: space.lg }}>
      <Header />
      <Field value={property} onChangeText={setProperty} placeholder="The building you're moving out of" maxLength={80} />
      <Button
        label="Create referral link"
        icon={House}
        loading={busy}
        disabled={!property.trim()}
        onPress={() =>
          act(async () => {
            const r = await post<{ code: string; property: string }>("/api/referrals", { property });
            setProperty("");
            await referrals.reload();
            // The link exists now; if sharing or the clipboard is blocked, it's still listed below with a Share button.
            await share(r.property, r.code).catch(() => setNote("Referral link created. Use Share below to send it."));
          })
        }
      />
      {(referrals.data?.referrals ?? []).map((r, i) => (
        <Row
          key={r.code}
          first={i === 0}
          icon={r.accepted_at ? CircleCheck : House}
          title={r.property}
          detail={r.accepted_at ? "Accepted by a Bilt member" : "Waiting for your friend"}
          right={r.accepted_at ? undefined : <SoftPill label="Share" onPress={() => act(() => share(r.property, r.code))} />}
        />
      ))}
      {note ? <Text style={type.small}>{note}</Text> : null}
    </OutlinedCard>
  );
}

function Header() {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <KeyRound size={20} color={colors.text} strokeWidth={1.8} />
        <Text style={type.cardTitle}>Moving out? Refer a Bilt member</Text>
      </View>
      <Text style={type.dim}>Pass your place to a friend who's on Bilt. You both earn Bilt points, paid by Bilt (in production), never by your landlord.</Text>
    </View>
  );
}
