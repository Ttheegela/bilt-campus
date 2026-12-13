# Design audit: Bilt Campus vs. the Bilt web app

Measured on the logged-in Bilt web app (bilt.com) at a 390 px wide viewport on Dec 12, 2026, then compared screen by screen with Bilt Campus. Use these numbers when checking or changing any screen. Tokens live in `src/lib/theme.ts`; shared components in `src/components/ui.tsx`.

## Measured Bilt values

| Element | Bilt | Where in our code |
|---|---|---|
| Page | background #FDFEFF, text #0C0C0C, secondary #6A6A6A, side margins 24 | `colors.bg/text/textDim`, `space.page` |
| Tab bar | glass pill 288×56 at 16 px from the left, white 56% + blur, shadow 0 12 32 rgba(0,0,0,.16); 24 px icons, inactive grey outline, active black solid | `src/app/(tabs)/_layout.tsx` |
| Concierge button | black circle 56, 14 px right of the bar, 16 px from the edge, same shadow | `_layout.tsx` |
| Points chip | white pill 42 tall, shadow 0 8 16 rgba(0,0,0,.12), person icon + "4.3k pts" in blue #116FA6, 14 px; opens the account sheet | `TopBar`, `Chip`, `src/app/account.tsx` |
| Calendar | 40 px circle, #F1F3F6 | `TopBar`, `CircleButton` |
| Underline tabs | labels 16 px, active #0C0C0C, inactive #6A6A6A; indicator 32×4 with rounded top; 0.5 px rule #CCCFD1 | `Segmented` |
| Section title | 22 px, weight ~460, tracking −0.24; subtitle 16 px grey | `SectionHeader`, `type.title` |
| Home headline | 20 px bold with ⌄ | `type.address` |
| Benefit card | 278×324, radius 32, 0.5 px border #CCCFD1, shadow 0 2 4 rgba(0,0,0,.12); title 18 px; white "View ↗" pill 32 tall on the photo | `BenefitCard` |
| Outlined card | 1 px #CCCFD1, radius 24 | `Card`, `OutlinedCard` |
| Feature box | #F5F8FA, radius 10, padding 20; lines 14 px black, medium | `FeatureBox` |
| Primary pill | #202223, white text; 48 tall full width, 40 tall inside cards (14 px text) | `Button`, `size="sm"` |
| Light pill | #F1F3F6, 40 tall (32 for "View") | `SoftPill` |
| Row card | #F5F8FA, radius 24, padding 24; icon tile 48, radius 12, white with 1 px inset ring; title 16 px; grey chevron | `RowCard`, `IconTile` |
| Service tile | 80×80, radius 16, 1 px ring; label 12 px, 2 lines, 12 px below | `ServiceTile` |
| Concierge | grey bell glyph, "Welcome, name", stacked suggestion pills, white input pill with shadow | `src/app/concierge.tsx` |
| Wallet | "Wallet ⌄" 26 px, "+" circle 40; card with "Default" pill; flat grey "View" pill | `src/app/(tabs)/wallet.tsx` |

## What changed in this pass
- Light theme with the measured tokens (was dark).
- Tab bar and concierge button at Bilt's exact size and position; grey inactive icons, solid active icon.
- Points chip and calendar header on every tab; the chip opens an account sheet (Status, Points, Campus, Rental Passport, Refer a friend, Your data), like Bilt's.
- Real street map on Explore (Esri Light Gray Canvas tiles with attribution), replacing a drawn placeholder.
- Benefit cards, underline tabs, row cards, icon tiles, service tiles, feature boxes and buttons resized to the table above.
- Daylight photography (our own generated images) instead of the dark set.
- Source labels are a small "● Live" / "Recorded" note instead of green pills; developer wording removed from screens.
- Concierge restyled to Bilt's layout.
- Onboarding: privacy notice moved onto the overview, "Step N of 3" under the progress bar, documents-first question instead of a citizenship question, the only sample document preselected, plainer deposit wording.

## Still different (known)
- Font: Bilt uses GT America (licensed); we use the system font.
- Bilt's points carousel is a cover-flow with side cards and dots; ours is a straight carousel.
- "Wallet ⌄" doesn't open a "Your wallet" sheet yet.
- Bilt's web Explore has no map; its phone app does. We keep the map.
