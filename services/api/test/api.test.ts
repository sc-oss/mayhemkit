import { test } from "node:test";
import assert from "node:assert/strict";
import { generateLicenseKeypair, verifyLicense } from "@mayhemkit/account";
import { buildApp, type ApiApp } from "../src/app.js";

const MONTH_CODE = "TEST-MONTH-0000-0000-0001";

interface Fixture {
  app: ApiApp["app"];
  publicKeyPem: string;
}

function makeApp(redeemCodes = `${MONTH_CODE}:month`): Fixture {
  const keypair = generateLicenseKeypair();
  const built = buildApp({
    dbPath: ":memory:",
    publicKeyPem: keypair.publicKeyPem,
    privateKeyPem: keypair.privateKeyPem,
    redeemCodes,
    logger: false,
  });
  return { app: built.app, publicKeyPem: built.publicKeyPem };
}

test("注册 → 登录 → me → 兑换月卡，并校验 license 与 deviceId", async (t) => {
  const { app, publicKeyPem } = makeApp();
  t.after(() => app.close());

  const deviceId = "device-full-flow-0001";

  const reg = await app.inject({
    method: "POST",
    url: "/account/register",
    payload: { name: "alice", password: "pw123456", deviceId },
  });
  assert.equal(reg.statusCode, 201);
  const regBody = reg.json();
  assert.equal(regBody.account.name, "alice");
  assert.equal(regBody.account.plan, "none");
  assert.equal(regBody.account.trialUsed, 0);
  assert.equal(regBody.license, null);
  assert.match(regBody.recoveryKey, /^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/);

  const login = await app.inject({
    method: "POST",
    url: "/account/login",
    payload: { name: "alice", password: "pw123456", deviceId },
  });
  assert.equal(login.statusCode, 200);
  const loginBody = login.json();
  assert.ok(loginBody.token);
  assert.equal(loginBody.account.plan, "none");

  const me = await app.inject({
    method: "GET",
    url: "/account/me",
    headers: { authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(me.statusCode, 200);
  assert.equal(me.json().account.name, "alice");

  const redeem = await app.inject({
    method: "POST",
    url: "/account/redeem",
    headers: { authorization: `Bearer ${loginBody.token}` },
    payload: { code: MONTH_CODE },
  });
  assert.equal(redeem.statusCode, 200);
  const redeemBody = redeem.json();
  assert.equal(redeemBody.account.plan, "month");
  assert.ok(redeemBody.license);

  const verified = verifyLicense(redeemBody.license, publicKeyPem, deviceId, Date.now());
  assert.equal(verified.ok, true);
  if (verified.ok) {
    assert.equal(verified.payload.deviceId, deviceId);
    assert.equal(verified.payload.plan, "month");
  }
});

test("重复注册返回 409", async (t) => {
  const { app } = makeApp();
  t.after(() => app.close());

  const payload = { name: "bob", password: "pw123456", deviceId: "d-bob" };
  const first = await app.inject({ method: "POST", url: "/account/register", payload });
  assert.equal(first.statusCode, 201);

  const second = await app.inject({ method: "POST", url: "/account/register", payload });
  assert.equal(second.statusCode, 409);
  assert.equal(second.json().reason, "invalid");
});

test("密码错误登录返回 401 wrong-credentials", async (t) => {
  const { app } = makeApp();
  t.after(() => app.close());

  await app.inject({
    method: "POST",
    url: "/account/register",
    payload: { name: "carol", password: "pw123456", deviceId: "d-carol" },
  });
  const login = await app.inject({
    method: "POST",
    url: "/account/login",
    payload: { name: "carol", password: "wrong-pass", deviceId: "d-carol" },
  });
  assert.equal(login.statusCode, 401);
  assert.equal(login.json().reason, "wrong-credentials");
});

test("兑换码：无效码 bad-code，重复使用 already-used", async (t) => {
  const { app } = makeApp();
  t.after(() => app.close());

  const reg = await app.inject({
    method: "POST",
    url: "/account/register",
    payload: { name: "dave", password: "pw123456", deviceId: "d-dave" },
  });
  const headers = { authorization: `Bearer ${reg.json().token}` };

  const bad = await app.inject({
    method: "POST",
    url: "/account/redeem",
    headers,
    payload: { code: "NOPE-0000-0000-0000" },
  });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().reason, "bad-code");

  const ok = await app.inject({
    method: "POST",
    url: "/account/redeem",
    headers,
    payload: { code: MONTH_CODE },
  });
  assert.equal(ok.statusCode, 200);

  const again = await app.inject({
    method: "POST",
    url: "/account/redeem",
    headers,
    payload: { code: MONTH_CODE },
  });
  assert.equal(again.statusCode, 400);
  assert.equal(again.json().reason, "already-used");
});

test("登录/注册限流：同一 IP 15 分钟内超 10 次返回 too-many-attempts", async (t) => {
  const { app } = makeApp();
  t.after(() => app.close());

  for (let i = 0; i < 10; i++) {
    const res = await app.inject({
      method: "POST",
      url: "/account/register",
      payload: { name: `user${i}`, password: "pw123456", deviceId: `d-${i}` },
    });
    assert.equal(res.statusCode, 201);
  }

  const blocked = await app.inject({
    method: "POST",
    url: "/account/register",
    payload: { name: "userX", password: "pw123456", deviceId: "d-x" },
  });
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.json().reason, "too-many-attempts");
});
