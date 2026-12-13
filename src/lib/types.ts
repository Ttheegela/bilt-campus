// Shapes returned by server/app.ts.
export type Campus = "nyu" | "rutgers-nb";
export type Source = "live" | "recorded";

export interface Me {
  student: {
    display_name: string;
    /** null for someone who isn't a student (joined through a friend's invite link). */
    campus: Campus | null;
    /** The school they picked (any U.S. college, migration 0005); `campus` is only the sample-partner area. */
    school_name: string | null;
    school_lat: number | null;
    school_lon: number | null;
    is_student: boolean;
    status: "us_citizen" | "permanent_resident" | "student_visa" | "other" | null;
    is_under_21: boolean | null;
    status_recheck_on: string | null;
    bilt_member: boolean;
  };
  identityChecks: { docType: string; number: string; result: string; verifiedAt: string; expiresOn: string }[];
  consents: { type: string; version: string; accepted_at: string }[];
  card: { deposit_cents: number; limit_cents: number; status: string; reasons: { reasons: string[]; nextStep: string } } | null;
}

export interface BiltHome {
  source: Source;
  points: number;
  tier: string;
  biltCashCents: number;
  onTimeRentMonths: number;
  lastRentMonth: string | null;
  creditScore: { credit_score: number; score_rating: string };
  card: { creditLimit: string; currentBalance: string; availableCredit: string; paymentDueDate: string; accountStatus: string };
}

export interface Partner {
  id: string;
  name: string;
  sample: boolean;
  category: string;
  campus: Campus;
  area: string;
  lat: number;
  lon: number;
  image?: string;
  deal: { type: string; summary: string; terms: string; multiplier?: number; percentOff?: number };
}

export interface Restaurant {
  name: string;
  merchant_catalog_id: string;
  description?: string;
  address?: { street?: string; city?: string; neighborhood?: string };
  /** Where the address geocodes to (server/geocode.ts), for the map pin; missing when it couldn't be placed. */
  lat?: number;
  lon?: number;
  distance_miles?: number;
  offers?: { value_type: string; value?: string; total_value?: string; earned_with?: string; text?: string }[];
}

export interface Offer {
  benefit_title: string;
  benefit_description: string;
  default_link?: string;
}

export interface Deals {
  partners: Partner[];
  restaurants: Restaurant[];
  offers: Offer[];
  rentDay: { rent_day_date_display: string; days_until_rent_day: number; offers: { title: string; benefit_description: string; featured_inline_description?: string }[] };
  source: Source;
}

export interface Availability {
  source: Source;
  data: {
    has_availability: boolean;
    reservation_platform?: string;
    booking_url?: string;
    redirect_reason?: string;
    available_reservations: { time: string; raw_time: string; raw_date: string; booking_url?: string }[];
  };
}

export interface CardDecision {
  status: "approved" | "declined";
  depositCents: number;
  limitCents: number;
  reasons: string[];
  nextStep: string;
}
