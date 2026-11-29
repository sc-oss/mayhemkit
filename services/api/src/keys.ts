import { generateLicenseKeypair } from "@mayhemkit/account";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface KeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
}

/**
 * 解析授权密钥：优先用显式注入，其次环境变量，否则现场生成一对。
 * 生成时不会落盘，落盘由入口按需完成。
 */
export function resolveKeys(opts: { publicKeyPem?: string; privateKeyPem?: string } = {}): KeyPair {
  const envPrivate = process.env.MAYHEMKIT_LICENSE_PRIVATE_KEY;
  const envPublic = process.env.MAYHEMKIT_LICENSE_PUBLIC_KEY;

  const privateKeyPem = opts.privateKeyPem ?? envPrivate;
  const publicKeyPem = opts.publicKeyPem ?? envPublic;

  if (privateKeyPem && publicKeyPem) {
    return { publicKeyPem, privateKeyPem };
  }

  const generated = generateLicenseKeypair();
  return {
    publicKeyPem: publicKeyPem ?? generated.publicKeyPem,
    privateKeyPem: privateKeyPem ?? generated.privateKeyPem,
  };
}

/** 把私钥写到磁盘（默认 ./data/license-private.pem），返回绝对路径。 */
export function persistPrivateKey(privateKeyPem: string, dir = path.resolve("./data")): string {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "license-private.pem");
  writeFileSync(file, privateKeyPem, "utf8");
  return file;
}
