// Daily purge of detached records past their retain_until date (server/retention.ts).
// Scheduled functions run only on published production deploys, in UTC, with a 30-second limit; deploy previews
// don't run them on a schedule. To test: "Run now" in the Netlify UI, or `netlify functions:invoke purge-expired`.
// Logs counts only, never personal data.

import { purgeExpired } from "../../server/retention.ts";

export default async (_req: Request) => {
  const result = await purgeExpired();
  console.log(`retention.purge ${JSON.stringify(result)}`);
};

export const config = {
  schedule: "@daily",
};
