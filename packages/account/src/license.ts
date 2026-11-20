import { sign, verify } from "node:crypto";
import type { KeyObject } from "node:crypto";
import { privateKeyFromPem, publicKeyFromPem } from "./keys.js";

export type Plan = "trial" | "month" | "lifetime";

export interface LicenseClaims {
  v: 1;
  deviceId: string;
  /** 签发时间（epoch ms） */
  iat: number;
  /** 权益截止（epoch ms，永久卡给一个很远的值） */
  until: number;
  name?: string;
  plan?: Plan;
  expiresAt?: number | null;
}

export type VerifyError =
  | "malformed"
  | "signature"
  | "device"
  | "clock"
  | "stale";

export type VerifyResult =
  | { ok: true; payload: LicenseClaims }
  | { ok: false; reason: VerifyError };

/**
 * 签发：base64url(payload JSON) + "." + base64url(Ed25519 签名)。
 * 客户端离线校验，无需联网即可判断权益。
 */
export function signLicense(payload: LicenseClaims, privateKey: KeyObject | string): string {
  const key = typeof privateKey === "string" ? privateKeyFromPem(privateKey) : privateKey;
  const data = Buffer.from(JSON.stringify(payload), "utf8");
  const sig = sign(null, data, key);
  return `${data.toString("base64url")}.${sig.toString("base64url")}`;
}

/** 校验：签名 → 结构 → 设备绑定 → 时钟（防改表） → 有效期 */
export function verifyLicense(
  token: string,
  publicKeyPem: string,
  deviceId: string,
  nowMs: number,
  clockSkewMs = 300_000,
): VerifyResult {
  const dot = token.indexOf(".");
  if (dot <= 0) return { ok: false, reason: "malformed" };

  let data: Buffer;
  let sig: Buffer;
  try {
    data = Buffer.from(token.slice(0, dot), "base64url");
    sig = Buffer.from(token.slice(dot + 1), "base64url");
  } catch {
    return { ok: false, reason: "malformed" };
  }

  let valid = false;
  try {
    valid = verify(null, data, publicKeyFromPem(publicKeyPem), sig);
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (!valid) return { ok: false, reason: "signature" };

  let o: LicenseClaims;
  try {
    o = JSON.parse(data.toString("utf8")) as LicenseClaims;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (o.v !== 1) return { ok: false, reason: "malformed" };
  if (o.deviceId !== deviceId) return { ok: false, reason: "device" };
  if (nowMs < o.iat - clockSkewMs) return { ok: false, reason: "clock" };
  if (nowMs > o.until) return { ok: false, reason: "stale" };
  return { ok: true, payload: o };
}
