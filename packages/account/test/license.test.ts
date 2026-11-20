import { test } from "node:test";
import assert from "node:assert/strict";
import { generateLicenseKeypair, privateKeyFromPem } from "../src/keys.ts";
import { signLicense, verifyLicense, type LicenseClaims } from "../src/license.ts";
import { newDeviceId } from "../src/device.ts";

const { publicKeyPem, privateKeyPem } = generateLicenseKeypair();
const deviceId = newDeviceId();
const now = 1_800_000_000_000;

function claims(over: Partial<LicenseClaims> = {}): LicenseClaims {
  return { v: 1, deviceId, iat: now - 60_000, until: now + 86_400_000, ...over };
}

test("round-trips a valid license", () => {
  const token = signLicense(claims(), privateKeyFromPem(privateKeyPem));
  const r = verifyLicense(token, publicKeyPem, deviceId, now);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.payload.deviceId, deviceId);
});

test("rejects a tampered payload", () => {
  const token = signLicense(claims(), privateKeyFromPem(privateKeyPem));
  const [data, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify(claims({ plan: "lifetime" }))).toString("base64url");
  const r = verifyLicense(`${forged}.${sig}`, publicKeyPem, deviceId, now);
  assert.deepEqual(r, { ok: false, reason: "signature" });
});

test("rejects a license bound to another device", () => {
  const token = signLicense(claims(), privateKeyFromPem(privateKeyPem));
  const r = verifyLicense(token, publicKeyPem, newDeviceId(), now);
  assert.deepEqual(r, { ok: false, reason: "device" });
});

test("rejects expired and clock-rewound licenses", () => {
  const expired = signLicense(claims({ until: now - 1 }), privateKeyFromPem(privateKeyPem));
  assert.deepEqual(verifyLicense(expired, publicKeyPem, deviceId, now), { ok: false, reason: "stale" });

  const futureIat = signLicense(claims({ iat: now + 3_600_000 }), privateKeyFromPem(privateKeyPem));
  assert.deepEqual(verifyLicense(futureIat, publicKeyPem, deviceId, now), { ok: false, reason: "clock" });
});

test("clock skew tolerance of 5 minutes", () => {
  const token = signLicense(claims({ iat: now }), privateKeyFromPem(privateKeyPem));
  const r = verifyLicense(token, publicKeyPem, deviceId, now + 60_000);
  assert.equal(r.ok, true);
});
