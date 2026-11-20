import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
} from "node:crypto";

export interface LicenseKeypair {
  /** SPKI PEM */
  publicKeyPem: string;
  /** PKCS#8 PEM（仅服务端持有） */
  privateKeyPem: string;
}

/** 生成一对 Ed25519 授权密钥（服务端签发、客户端只拿公钥） */
export function generateLicenseKeypair(): LicenseKeypair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  };
}

export function privateKeyFromPem(pem: string): KeyObject {
  return createPrivateKey(pem);
}

export function publicKeyFromPem(pem: string): KeyObject {
  return createPublicKey(pem);
}
