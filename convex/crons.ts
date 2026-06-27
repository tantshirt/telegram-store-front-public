import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

/**
 * Scheduled jobs.
 *  - drain the notification outbox (FR-19)
 *  - release expired inventory reservations (FR-9)
 */
const crons = cronJobs();

crons.interval("drain notification outbox", { seconds: 60 }, internal.notifications.drain, {});
crons.interval("release expired reservations", { seconds: 60 }, internal.physical.releaseExpiredReservations, {});

export default crons;
