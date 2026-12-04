import { handlePaywallLoad } from "../src/paywall-log.js";
import { vercel } from "../src/vercel.js";

export default vercel(handlePaywallLoad);
