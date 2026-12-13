// School directory for the campus search in onboarding. Bilt Campus launches at the two campuses with an `id`
// (they have partner deals and map data on the server, server/bilt.ts CAMPUSES); every other school shows as
// "Coming soon" and can't be picked yet.
import type { Campus } from "@/lib/types";

export interface School {
  name: string;
  city: string;
  id?: Campus;
}

export const SCHOOLS: School[] = [
  { name: "New York University", city: "New York, NY", id: "nyu" },
  { name: "Rutgers University–New Brunswick", city: "New Brunswick, NJ", id: "rutgers-nb" },
  { name: "Columbia University", city: "New York, NY" },
  { name: "The New School", city: "New York, NY" },
  { name: "Fordham University", city: "Bronx, NY" },
  { name: "Baruch College, CUNY", city: "New York, NY" },
  { name: "Hunter College, CUNY", city: "New York, NY" },
  { name: "Pace University", city: "New York, NY" },
  { name: "Stevens Institute of Technology", city: "Hoboken, NJ" },
  { name: "New Jersey Institute of Technology", city: "Newark, NJ" },
  { name: "Rutgers University–Newark", city: "Newark, NJ" },
  { name: "Princeton University", city: "Princeton, NJ" },
  { name: "Boston University", city: "Boston, MA" },
  { name: "Northeastern University", city: "Boston, MA" },
  { name: "Harvard University", city: "Cambridge, MA" },
  { name: "Massachusetts Institute of Technology", city: "Cambridge, MA" },
  { name: "University of Pennsylvania", city: "Philadelphia, PA" },
  { name: "Temple University", city: "Philadelphia, PA" },
  { name: "Drexel University", city: "Philadelphia, PA" },
  { name: "Georgetown University", city: "Washington, DC" },
  { name: "George Washington University", city: "Washington, DC" },
  { name: "University of Chicago", city: "Chicago, IL" },
  { name: "Northwestern University", city: "Evanston, IL" },
  { name: "University of Illinois Chicago", city: "Chicago, IL" },
  { name: "University of Southern California", city: "Los Angeles, CA" },
  { name: "University of California, Los Angeles", city: "Los Angeles, CA" },
  { name: "University of California, Berkeley", city: "Berkeley, CA" },
  { name: "Stanford University", city: "Stanford, CA" },
  { name: "University of Washington", city: "Seattle, WA" },
  { name: "University of Texas at Austin", city: "Austin, TX" },
  { name: "University of Miami", city: "Coral Gables, FL" },
  { name: "Georgia Institute of Technology", city: "Atlanta, GA" },
];

/** Case- and accent-insensitive match on the school name, its initials (NYU, MIT) or its city. */
export function searchSchools(query: string, limit = 6): School[] {
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const q = norm(query.trim());
  if (!q) return SCHOOLS.slice(0, 5);
  const initials = (s: string) => norm(s).split(/[\s–-]+/).filter((w) => !["of", "the", "at"].includes(w)).map((w) => w[0]).join("");
  return SCHOOLS.filter((s) => norm(s.name).includes(q) || norm(s.city).includes(q) || initials(s.name).startsWith(q)).slice(0, limit);
}
