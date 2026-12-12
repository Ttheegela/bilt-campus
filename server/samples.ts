// Sample documents for the demo document step. There is no upload field: a real KYC vendor and the partner bank's
// CIP program would read real documents in production. The passport uses ICAO 9303's specimen values (Utopia, UTO).
export interface SampleDocument {
  docType: "passport" | "i20" | "us_drivers_license";
  label: string;
  holder: string;
  documentNumber: string;
  issuingCountry: string;
  expiresOn: string;
  dateOfBirth: string;
  /** I-20 only: program end date, which sets when status is re-checked. */
  programEndDate?: string;
  school?: string;
}

export const SAMPLE_SETS = {
  "f1-student": {
    title: "International student (F-1)",
    forStatus: "student_visa",
    documents: [
      {
        docType: "passport",
        label: "Passport",
        holder: "ANNA SAMPLE",
        documentNumber: "L898902C3",
        issuingCountry: "UTO",
        expiresOn: "2031-04-15",
        dateOfBirth: "2004-08-12",
      },
      {
        docType: "i20",
        label: "Form I-20",
        holder: "ANNA SAMPLE",
        documentNumber: "N0012345678",
        issuingCountry: "USA",
        expiresOn: "2028-05-31",
        dateOfBirth: "2004-08-12",
        programEndDate: "2028-05-31",
        school: "New York University",
      },
    ],
  },
  "us-student": {
    title: "U.S. student, under 21",
    forStatus: "us_citizen",
    documents: [
      {
        docType: "us_drivers_license",
        label: "Driver's license",
        holder: "JORDAN SAMPLE",
        documentNumber: "S00000000000000",
        issuingCountry: "USA",
        expiresOn: "2030-03-02",
        dateOfBirth: "2007-03-02",
      },
    ],
  },
} as const satisfies Record<string, { title: string; forStatus: string; documents: readonly SampleDocument[] }>;

export type SampleSetId = keyof typeof SAMPLE_SETS;

export function ageOn(dateOfBirth: string, today = new Date()): number {
  const dob = new Date(`${dateOfBirth}T00:00:00Z`);
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const m = today.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}
