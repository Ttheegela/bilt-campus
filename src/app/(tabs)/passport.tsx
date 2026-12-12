import { Text } from "react-native";
import { Card, Screen, SectionHeader } from "@/components/ui";
import { type } from "@/lib/theme";

export default function Passport() {
  return (
    <Screen>
      <Text style={type.hero}>Rental Passport</Text>
      <SectionHeader title="Coming next" subtitle="Objective facts you own and share per application" />
      <Card>
        <Text style={type.dim}>On-time rent from Bilt, lease completed, move-out inspection passed. Never citizenship, visa status or country.</Text>
      </Card>
    </Screen>
  );
}
