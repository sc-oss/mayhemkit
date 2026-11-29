import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import path from "node:path";
import {
  Store,
  generateRecoveryKey,
  generateSalt,
  generateToken,
  hashPassword,
  verifyPassword,
  type AccountPlan,
  type AccountRow,
} from "./db.js";
import { resolveKeys } from "./keys.js";
import { LIFETIME_MS, MONTH_MS, TRIAL_MS, issueLicense, publicAccount } from "./licensing.js";
import { RateLimiter } from "./rate-limit.js";
import { getDataset } from "./data.js";

const DEFAULT_REDEEM_CODES = [
  "MONTH-1111-AAAA-0001:month",
  "MONTH-1111-AAAA-0002:month",
  "MONTH-1111-AAAA-0003:month",
  "TRIAL-1111-AAAA-0001:trial",
  "LIFETIME-1111-AAAA-0001:lifetime",
].join(",");

export interface BuildAppOptions {
  dbPath?: string;
  publicKeyPem?: string;
  privateKeyPem?: string;
  redeemCodes?: string;
  logger?: boolean;
}

export interface ApiApp {
  app: FastifyInstance;
  publicKeyPem: string;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

function parseRedeemCodes(input: string): Array<{ code: string; plan: string }> {
  const out: Array<{ code: string; plan: string }> = [];
  for (const part of input.split(",")) {
    const pair = part.trim();
    if (!pair) continue;
    const idx = pair.lastIndexOf(":");
    if (idx <= 0) continue;
    const code = pair.slice(0, idx).trim();
    const plan = pair.slice(idx + 1).trim();
    if (code && plan) out.push({ code, plan });
  }
  return out;
}

function bearerToken(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (typeof header !== "string") return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1]!.trim() : null;
}

function fail(reply: FastifyReply, status: number, error: string, reason: string): FastifyReply {
  return reply.status(status).send({ error, reason });
}

export function buildApp(options: BuildAppOptions = {}): ApiApp {
  const keys = resolveKeys({
    publicKeyPem: options.publicKeyPem,
    privateKeyPem: options.privateKeyPem,
  });

  const dbPath =
    options.dbPath ?? process.env.MAYHEMKIT_API_DB ?? path.resolve("./data/mayhemkit.db");
  const store = new Store(dbPath);
  const redeemCodes = options.redeemCodes ?? process.env.MAYHEMKIT_REDEEM_CODES ?? DEFAULT_REDEEM_CODES;
  store.seedRedeemCodes(parseRedeemCodes(redeemCodes));

  const rateLimiter = new RateLimiter();
  const dataset = getDataset();

  const app: FastifyInstance = Fastify({ logger: options.logger ?? false });
  app.register(cors, { origin: true });

  /** 校验 Bearer token 并返回账号；失败时已写入响应并返回 null。 */
  function requireAccount(req: FastifyRequest, reply: FastifyReply): AccountRow | null {
    const token = bearerToken(req);
    if (!token) {
      fail(reply, 401, "未登录", "missing");
      return null;
    }
    const account = store.getAccountByToken(token);
    if (!account) {
      fail(reply, 401, "登录已失效", "missing");
      return null;
    }
    return account;
  }

  app.get("/health", async () => ({ ok: true }));

  app.post("/account/register", async (req, reply) => {
    if (!rateLimiter.allow(req.ip)) {
      return fail(reply, 429, "尝试过于频繁，请稍后再试", "too-many-attempts");
    }
    const body = (req.body ?? {}) as { name?: unknown; password?: unknown; deviceId?: unknown };
    const name = str(body.name);
    const password = str(body.password);
    const deviceId = str(body.deviceId);
    if (!name || !password || !deviceId) {
      return fail(reply, 400, "参数缺失", "invalid");
    }
    if (store.getAccountByName(name)) {
      return fail(reply, 409, "账号已存在", "invalid");
    }
    const salt = generateSalt();
    const passwordHash = hashPassword(password, salt);
    const recoveryKey = generateRecoveryKey();
    const token = generateToken();
    store.createAccount({
      name,
      passwordHash,
      passwordSalt: salt,
      recoveryKey,
      plan: "none",
      expiresAt: null,
      trialUsed: 0,
      token,
      deviceId,
      createdAt: Date.now(),
    });
    const account = store.getAccountByName(name)!;
    return reply.status(201).send({
      token,
      account: publicAccount(account),
      license: issueLicense(account, deviceId, keys.privateKeyPem),
      recoveryKey,
    });
  });

  app.post("/account/login", async (req, reply) => {
    if (!rateLimiter.allow(req.ip)) {
      return fail(reply, 429, "尝试过于频繁，请稍后再试", "too-many-attempts");
    }
    const body = (req.body ?? {}) as { name?: unknown; password?: unknown; deviceId?: unknown };
    const name = str(body.name);
    const password = str(body.password);
    const deviceId = str(body.deviceId);
    if (!name || !password || !deviceId) {
      return fail(reply, 400, "参数缺失", "invalid");
    }
    const account = store.getAccountByName(name);
    if (!account || !verifyPassword(password, account.passwordSalt, account.passwordHash)) {
      return fail(reply, 401, "账号或密码错误", "wrong-credentials");
    }
    const token = generateToken();
    store.updateSession(name, token, deviceId);
    const updated = store.getAccountByName(name)!;
    return reply.send({
      token,
      account: publicAccount(updated),
      license: issueLicense(updated, deviceId, keys.privateKeyPem),
    });
  });

  app.get("/account/me", async (req, reply) => {
    const account = requireAccount(req, reply);
    if (!account) return;
    const license = account.deviceId ? issueLicense(account, account.deviceId, keys.privateKeyPem) : null;
    return reply.send({ account: publicAccount(account), license });
  });

  app.post("/account/redeem", async (req, reply) => {
    const account = requireAccount(req, reply);
    if (!account) return;
    const code = str(((req.body ?? {}) as { code?: unknown }).code);
    if (!code) {
      return fail(reply, 400, "参数缺失", "invalid");
    }
    if (store.isRedeemed(code)) {
      return fail(reply, 400, "兑换码已使用", "already-used");
    }
    const seed = store.getRedeemCode(code);
    if (!seed || (seed.plan !== "trial" && seed.plan !== "month" && seed.plan !== "lifetime")) {
      return fail(reply, 400, "兑换码无效", "bad-code");
    }

    const now = Date.now();
    let plan: AccountPlan;
    let expiresAt: number | null;
    let trialUsed = account.trialUsed;

    if (seed.plan === "trial") {
      if (account.trialUsed) {
        return fail(reply, 400, "体验卡已使用过", "already-used");
      }
      trialUsed = 1;
      if (account.plan === "none") {
        plan = "trial";
        expiresAt = now + TRIAL_MS;
      } else {
        plan = account.plan;
        expiresAt = account.expiresAt;
      }
    } else if (seed.plan === "month") {
      if (account.plan === "lifetime") {
        plan = "lifetime";
        expiresAt = LIFETIME_MS;
      } else {
        plan = "month";
        expiresAt = Math.max(now, account.expiresAt ?? now) + MONTH_MS;
      }
    } else {
      plan = "lifetime";
      expiresAt = LIFETIME_MS;
    }

    store.updatePlan(account.name, plan, expiresAt, trialUsed);
    store.markRedeemed(code, seed.plan, account.name, now);

    const updated = store.getAccountByName(account.name)!;
    const license = updated.deviceId ? issueLicense(updated, updated.deviceId, keys.privateKeyPem) : null;
    return reply.send({ account: publicAccount(updated), license });
  });

  app.post("/account/reset", async (req, reply) => {
    const body = (req.body ?? {}) as {
      name?: unknown;
      recoveryKey?: unknown;
      password?: unknown;
      deviceId?: unknown;
    };
    const name = str(body.name);
    const recoveryKey = str(body.recoveryKey);
    const password = str(body.password);
    const deviceId = str(body.deviceId);
    if (!name || !recoveryKey || !password || !deviceId) {
      return fail(reply, 400, "参数缺失", "invalid");
    }
    const account = store.getAccountByName(name);
    if (!account || account.recoveryKey !== recoveryKey) {
      return fail(reply, 401, "恢复码错误", "wrong-credentials");
    }
    const salt = generateSalt();
    store.updatePassword(name, hashPassword(password, salt), salt);
    const token = generateToken();
    store.updateSession(name, token, deviceId);
    const updated = store.getAccountByName(name)!;
    return reply.send({
      token,
      account: publicAccount(updated),
      license: issueLicense(updated, deviceId, keys.privateKeyPem),
    });
  });

  app.post("/account/password", async (req, reply) => {
    const account = requireAccount(req, reply);
    if (!account) return;
    const body = (req.body ?? {}) as { oldPassword?: unknown; newPassword?: unknown };
    const oldPassword = str(body.oldPassword);
    const newPassword = str(body.newPassword);
    if (!oldPassword || !newPassword) {
      return fail(reply, 400, "参数缺失", "invalid");
    }
    if (!verifyPassword(oldPassword, account.passwordSalt, account.passwordHash)) {
      return fail(reply, 401, "旧密码错误", "wrong-credentials");
    }
    const salt = generateSalt();
    store.updatePassword(account.name, hashPassword(newPassword, salt), salt);
    return reply.send({ ok: true });
  });

  app.post("/account/logout", async (req, reply) => {
    const account = requireAccount(req, reply);
    if (!account) return;
    store.updateToken(account.name, null);
    return reply.send({ ok: true });
  });

  app.post("/account/delete", async (req, reply) => {
    const account = requireAccount(req, reply);
    if (!account) return;
    const password = str(((req.body ?? {}) as { password?: unknown }).password);
    if (!password) {
      return fail(reply, 400, "参数缺失", "invalid");
    }
    if (!verifyPassword(password, account.passwordSalt, account.passwordHash)) {
      return fail(reply, 401, "密码错误", "wrong-credentials");
    }
    store.deleteAccount(account.name);
    return reply.send({ ok: true });
  });

  app.get("/data/manifest.json", async () => dataset.manifest);

  app.get("/data/:dataId/stats-builds.json.gz", async (req, reply) => {
    const dataId = (req.params as { dataId: string }).dataId;
    if (dataId !== dataset.manifest.dataId) {
      return fail(reply, 404, "数据不存在", "invalid");
    }
    return reply.type("application/gzip").send(dataset.gzBuffer);
  });

  app.addHook("onClose", async () => {
    store.close();
  });

  return { app, publicKeyPem: keys.publicKeyPem };
}
