import { DatabaseSync, type StatementSync } from "node:sqlite";
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

/** 账号权益级别：none 未开通、trial 体验、month 月卡、lifetime 永久 */
export type AccountPlan = "none" | "trial" | "month" | "lifetime";

/** accounts 表的一行（从 SQLite 读取后的形状） */
export interface AccountRow {
  name: string;
  passwordHash: string;
  passwordSalt: string;
  recoveryKey: string;
  plan: AccountPlan;
  expiresAt: number | null;
  trialUsed: number;
  token: string | null;
  deviceId: string | null;
  createdAt: number;
}

export interface RedeemCode {
  code: string;
  plan: string;
}

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

function randomGroup(): string {
  let out = "";
  for (let i = 0; i < 4; i++) out += ALPHABET.charAt(randomInt(ALPHABET.length));
  return out;
}

/** 恢复码：4 组小写字母数字，形如 abcd-ef12-gh34-jk56 */
export function generateRecoveryKey(): string {
  return `${randomGroup()}-${randomGroup()}-${randomGroup()}-${randomGroup()}`;
}

export function generateSalt(): string {
  return randomBytes(16).toString("hex");
}

export function generateToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), "utf8");
  const expected = Buffer.from(expectedHash, "utf8");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

type SqlRow = Record<string, string | number | bigint | null | Uint8Array>;

function toAccount(row: SqlRow): AccountRow {
  return row as unknown as AccountRow;
}

export class Store {
  readonly db: DatabaseSync;

  private readonly insertAccountStmt: StatementSync;
  private readonly selectByNameStmt: StatementSync;
  private readonly selectByTokenStmt: StatementSync;
  private readonly updateSessionStmt: StatementSync;
  private readonly updateTokenStmt: StatementSync;
  private readonly updatePasswordStmt: StatementSync;
  private readonly updatePlanStmt: StatementSync;
  private readonly deleteAccountStmt: StatementSync;
  private readonly selectRedeemCodeStmt: StatementSync;
  private readonly selectRedemptionStmt: StatementSync;
  private readonly insertRedemptionStmt: StatementSync;
  private readonly insertRedeemCodeStmt: StatementSync;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") {
      mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        name         TEXT PRIMARY KEY,
        passwordHash TEXT NOT NULL,
        passwordSalt TEXT NOT NULL,
        recoveryKey  TEXT NOT NULL,
        plan         TEXT NOT NULL DEFAULT 'none',
        expiresAt    INTEGER,
        trialUsed    INTEGER NOT NULL DEFAULT 0,
        token        TEXT,
        deviceId     TEXT,
        createdAt    INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS redemptions (
        code   TEXT PRIMARY KEY,
        plan   TEXT NOT NULL,
        usedBy TEXT,
        usedAt INTEGER
      );
      CREATE TABLE IF NOT EXISTS redeemCodes (
        code TEXT PRIMARY KEY,
        plan TEXT NOT NULL
      );
    `);

    this.insertAccountStmt = this.db.prepare(
      `INSERT INTO accounts (name, passwordHash, passwordSalt, recoveryKey, plan, expiresAt, trialUsed, token, deviceId, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    this.selectByNameStmt = this.db.prepare(`SELECT * FROM accounts WHERE name = ?`);
    this.selectByTokenStmt = this.db.prepare(`SELECT * FROM accounts WHERE token = ?`);
    this.updateSessionStmt = this.db.prepare(`UPDATE accounts SET token = ?, deviceId = ? WHERE name = ?`);
    this.updateTokenStmt = this.db.prepare(`UPDATE accounts SET token = ? WHERE name = ?`);
    this.updatePasswordStmt = this.db.prepare(
      `UPDATE accounts SET passwordHash = ?, passwordSalt = ? WHERE name = ?`,
    );
    this.updatePlanStmt = this.db.prepare(
      `UPDATE accounts SET plan = ?, expiresAt = ?, trialUsed = ? WHERE name = ?`,
    );
    this.deleteAccountStmt = this.db.prepare(`DELETE FROM accounts WHERE name = ?`);
    this.selectRedeemCodeStmt = this.db.prepare(`SELECT code, plan FROM redeemCodes WHERE code = ?`);
    this.selectRedemptionStmt = this.db.prepare(`SELECT code FROM redemptions WHERE code = ?`);
    this.insertRedemptionStmt = this.db.prepare(
      `INSERT INTO redemptions (code, plan, usedBy, usedAt) VALUES (?, ?, ?, ?)`,
    );
    this.insertRedeemCodeStmt = this.db.prepare(
      `INSERT OR IGNORE INTO redeemCodes (code, plan) VALUES (?, ?)`,
    );
  }

  createAccount(row: AccountRow): void {
    this.insertAccountStmt.run(
      row.name,
      row.passwordHash,
      row.passwordSalt,
      row.recoveryKey,
      row.plan,
      row.expiresAt,
      row.trialUsed,
      row.token,
      row.deviceId,
      row.createdAt,
    );
  }

  getAccountByName(name: string): AccountRow | undefined {
    const row = this.selectByNameStmt.get(name);
    return row ? toAccount(row) : undefined;
  }

  getAccountByToken(token: string): AccountRow | undefined {
    const row = this.selectByTokenStmt.get(token);
    return row ? toAccount(row) : undefined;
  }

  updateSession(name: string, token: string, deviceId: string): void {
    this.updateSessionStmt.run(token, deviceId, name);
  }

  updateToken(name: string, token: string | null): void {
    this.updateTokenStmt.run(token, name);
  }

  updatePassword(name: string, passwordHash: string, passwordSalt: string): void {
    this.updatePasswordStmt.run(passwordHash, passwordSalt, name);
  }

  updatePlan(name: string, plan: AccountPlan, expiresAt: number | null, trialUsed: number): void {
    this.updatePlanStmt.run(plan, expiresAt, trialUsed, name);
  }

  deleteAccount(name: string): void {
    this.deleteAccountStmt.run(name);
  }

  seedRedeemCodes(codes: RedeemCode[]): void {
    for (const c of codes) {
      this.insertRedeemCodeStmt.run(c.code, c.plan);
    }
  }

  getRedeemCode(code: string): RedeemCode | undefined {
    const row = this.selectRedeemCodeStmt.get(code);
    return row ? { code: row.code as string, plan: row.plan as string } : undefined;
  }

  isRedeemed(code: string): boolean {
    return this.selectRedemptionStmt.get(code) !== undefined;
  }

  markRedeemed(code: string, plan: string, usedBy: string, usedAt: number): void {
    this.insertRedemptionStmt.run(code, plan, usedBy, usedAt);
  }

  close(): void {
    this.db.close();
  }
}
