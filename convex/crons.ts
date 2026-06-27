import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

/**
 * Scheduled jobs.
 *  - drain the notification outbox (FR-19)
 *  - release expired inventory reservations (FR-9)
 *  - watch the shop's TON wallet for inbound payments and fulfill matching orders
 *  - expire TON orders whose payment window lapsed (release stock)
 */
const crons = cronJobs();

crons.interval("drain notification outbox", { seconds: 60 }, internal.notifications.drain, {});
crons.interval("release expired reservations", { seconds: 60 }, internal.physical.releaseExpiredReservations, {});
crons.interval("watch ton payments", { seconds: 20 }, internal.ton.watch, {});
crons.interval("expire ton orders", { seconds: 60 }, internal.ton.expireTonOrders, {});

export default crons;
