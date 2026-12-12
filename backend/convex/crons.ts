import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.daily("clear expired codes and sessions", { hourUTC: 3, minuteUTC: 17 }, internal.auth.cleanup);
export default crons;
