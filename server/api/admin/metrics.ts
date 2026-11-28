import { handleAdminMetrics } from "../../src/metrics.js";
import { vercel } from "../../src/vercel.js";

export default vercel(handleAdminMetrics);
