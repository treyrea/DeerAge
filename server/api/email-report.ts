import { handleEmailReportRequest } from "../src/email-report.js";
import { vercel } from "../src/vercel.js";

export default vercel(handleEmailReportRequest);
