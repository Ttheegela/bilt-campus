// Housing referral, on the Rent tab: a Bilt member moving out refers another existing Bilt member to rent their
// place. One link per building, one person per link. The reward is a Bilt member-get-member reward paid by Bilt,
// never by the property manager. Server: server/referrals.ts and migration 0004.
import { useState } from "react";
import { Platform, Share, Text, TextInput } from "react-native";
import { Button, Card, Chip, Row } from "@/components/ui";
import { ApiError, invalidate, post, useApi } from "@/lib/api";
import type { Me } from "@/lib/types";
import { colors, radius, space, type } from "@/lib/theme";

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
      <Card style={{ gap: space.md }}>
        <Text style={type.body}>Housing referrals are between Bilt members: you and the friend you refer both need a Bilt account.</Text>
        <Button
          label="I have a Bilt account"
          variant="secondary"
          icon="checkmark-circle-outline"
          loading={busy}
          onPress={() => act(async () => (await post("/api/me/bilt-member", { member: true }), invalidate("/api/me"), onMemberChange()))}
        />
        {note ? <Text style={type.small}>{note}</Text> : null}
      </Card>
    );
  }

  return (
    <Card style={{ gap: space.md }}>
      <TextInput
        value={property}
        onChangeText={setProperty}
        placeholder="The building you're moving out of"
        placeholderTextColor={colors.textFaint}
        style={{ minHeight: 48, borderRadius: radius.md, backgroundColor: colors.cardHigh, color: colors.text, paddingHorizontal: space.lg, fontSize: 16 }}
        maxLength={80}
      />
      <Button
        label="Create referral link"
        icon="home-outline"
        loading={busy}
        disabled={!property.trim()}
        onPress={() =>
          act(async () => {
            const r = await post<{ code: string; property: string }>("/api/referrals", { property });
            setProperty("");
            await referrals.reload();
            await share(r.property, r.code);
          })
        }
      />
      {(referrals.data?.referrals ?? []).map((r) => (
        <Row
          key={r.code}
          icon={r.accepted_at ? "checkmark-circle" : "home-outline"}
          title={r.property}
          detail={r.accepted_at ? "Accepted by a Bilt member" : "Waiting for your friend"}
          right={r.accepted_at ? undefined : <Chip label="Share" onPress={() => act(() => share(r.property, r.code))} />}
        />
      ))}
      {note ? <Text style={type.small}>{note}</Text> : null}
    </Card>
  );
}
