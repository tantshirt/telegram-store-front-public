/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as analytics from "../analytics.js";
import type * as auth from "../auth.js";
import type * as crons from "../crons.js";
import type * as fulfillment from "../fulfillment.js";
import type * as http from "../http.js";
import type * as initData from "../initData.js";
import type * as migrations from "../migrations.js";
import type * as notifications from "../notifications.js";
import type * as orders from "../orders.js";
import type * as owner from "../owner.js";
import type * as payload from "../payload.js";
import type * as payments from "../payments.js";
import type * as physical from "../physical.js";
import type * as products from "../products.js";
import type * as providerPacks from "../providerPacks.js";
import type * as refunds from "../refunds.js";
import type * as seed from "../seed.js";
import type * as telegram from "../telegram.js";
import type * as telegramWebhook from "../telegramWebhook.js";
import type * as ton from "../ton.js";
import type * as totp from "../totp.js";
import type * as url from "../url.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  analytics: typeof analytics;
  auth: typeof auth;
  crons: typeof crons;
  fulfillment: typeof fulfillment;
  http: typeof http;
  initData: typeof initData;
  migrations: typeof migrations;
  notifications: typeof notifications;
  orders: typeof orders;
  owner: typeof owner;
  payload: typeof payload;
  payments: typeof payments;
  physical: typeof physical;
  products: typeof products;
  providerPacks: typeof providerPacks;
  refunds: typeof refunds;
  seed: typeof seed;
  telegram: typeof telegram;
  telegramWebhook: typeof telegramWebhook;
  ton: typeof ton;
  totp: typeof totp;
  url: typeof url;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
