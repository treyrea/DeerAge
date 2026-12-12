import { handleOfflineLog } from "../src/offline-log.js";
import { vercel } from "../src/vercel.js";

export default vercel(handleOfflineLog);
