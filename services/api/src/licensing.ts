import { signLicense } from "@mayhemkit/account";
import type { LicenseClaims, Plan } from "@mayhemkit/account";
import type { AccountPlan, AccountRow } from "./db.js";

/** 永久卡的 until：一个足够远的固定值 */
export const LIFETIME_MS = Date.parse("2099-01-01T00:00:00Z");
export const TRIAL_MS = 3 * 24 * 60 * 60 * 1000;
export const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/** 返回给客户端的账号摘要（不含口令/恢复码/设备等敏感字段） */
export interface PublicAccount {
  name: string;
  plan: AccountPlan;
  trialUsed: number;
}

export function publicAccount(row: AccountRow): PublicAccount {
  return { name: row.name, plan: row.plan, trialUsed: row.trialUsed };
}

export function planUntil(plan: AccountPlan, expiresAt: number | null, now: number): number {
  if (plan === "lifetime") return LIFETIME_MS;
  if (expiresAt != null) return expiresAt;
  return plan === "trial" ? now + TRIAL_MS : now + MONTH_MS;
}

/** 按账号当前权益签发许可证；plan=none 时返回 null。 */
export function issueLicense(
  row: AccountRow,
  deviceId: string,
  privateKeyPem: string,
): string | null {
  if (row.plan === "none") return null;
  const plan: Plan = row.plan;
  const now = Date.now();
  const claims: LicenseClaims = {
    v: 1,
    deviceId,
    iat: now,
    until: planUntil(row.plan, row.expiresAt, now),
    name: row.name,
    plan,
    expiresAt: row.expiresAt ?? null,
  };
  return signLicense(claims, privateKeyPem);
}
