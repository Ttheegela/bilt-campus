// Netlify Server entry. The app lives in server/app.ts so tests can import it without the platform.
import type { Config } from "@netlify/server";
import app from "../../server/app.ts";

export default app;

export const config: Config = {
  path: "/api/*",
};
