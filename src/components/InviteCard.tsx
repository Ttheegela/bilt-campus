// "Invite friends": the share link for anyone, student or not, and how many joined through it (never who).
// The other referral system, housing referrals between Bilt members, is HousingReferralCard on Points > Refer.
// Phones open the share sheet; the web uses the browser's share menu, or copies the link.
import { Share2, Users } from "lucide-react-native";
import { useState } from "react";
import { Platform, Share, StyleSheet, Text, View } from "react-native";
import { Button, OutlinedCard, Skeleton } from "@/components/ui";
import { useApi } from "@/lib/api";
import { colors, space, type } from "@/lib/theme";

interface Invite {
  code: string;
  path: string;
  joined: number;
  joinedAllTime: number;
}

// Same rule as the Passport share links: this site's address on the web, the public site in the phone app.
const SITE = "https://bilt-campus.netlify.app";
const linkFor = (path: string) => `${Platform.OS === "web" ? window.location.origin : SITE}${path}`;
const message = (url: string) => `I'm using Bilt Campus to build credit from rent. Join with my link: ${url}`;

export function InviteCard({ style }: { style?: object }) {
  const invite = useApi<Invite>("/api/invites");
  // Bilt's own card referral program, read live from Bilt (Bilt Member MCP).
  const bilt = useApi<{ biltCardReferrals: { fulfilledCount: number } }>("/api/referrals");
  const [note, setNote] = useState<string>();

  async function share(url: string) {
    setNote(undefined);
    try {
      if (Platform.OS !== "web") {
        await Share.share({ message: message(url) });
        return;
      }
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Bilt Campus", text: message(url), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNote("Link copied. Paste it in a group chat or message.");
    } catch (e) {
      // Closing the share menu is not an error.
      if (e instanceof Error && e.name === "AbortError") return;
      setNote("Couldn't share. Copy the link above instead.");
    }
  }

  if (invite.error) return null;
  const d = invite.data;
  const joined = d?.joined ?? 0;
  const url = d ? linkFor(d.path) : "";

  return (
    <OutlinedCard style={[{ gap: space.lg }, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={styles.icon}>
          <Users size={20} color={colors.gold} strokeWidth={1.8} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.cardTitle}>Invite friends</Text>
          {d ? (
            <Text style={type.dim}>
              {joined === 0 ? "Students or not, share your link with anyone new to Bilt." : `${joined} friend${joined === 1 ? "" : "s"} joined with your link.`}
            </Text>
          ) : (
            <Skeleton width="70%" />
          )}
        </View>
      </View>
      {d ? (
        <Text selectable numberOfLines={1} style={[type.small, styles.link]} accessibilityLabel="Your invite link">
          {url}
        </Text>
      ) : null}
      <Button label="Share invite link" icon={Share2} disabled={!d} onPress={() => d && share(url)} />
      {note ? <Text style={type.small}>{note}</Text> : null}
      {bilt.data ? <Text style={type.small}>Bilt card referrals that earned points (from Bilt): {bilt.data.biltCardReferrals.fulfilledCount}</Text> : null}
    </OutlinedCard>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: 13, backgroundColor: colors.surfaceHigh, alignItems: "center", justifyContent: "center" },
  link: { backgroundColor: colors.surfaceHigh, borderRadius: 12, paddingHorizontal: space.md, paddingVertical: space.sm, color: colors.textDim },
});
