import { buildApp } from "./app.js";
import { persistPrivateKey, resolveKeys } from "./keys.js";

const envPrivateKey = process.env.MAYHEMKIT_LICENSE_PRIVATE_KEY;

const keys = resolveKeys();
if (!envPrivateKey) {
  // 未提供私钥：现场生成并落盘，避免每次启动更换密钥导致已签发许可证失效。
  const file = persistPrivateKey(keys.privateKeyPem);
  console.log(`[license] 已生成新私钥并写入 ${file}`);
}

const { app, publicKeyPem } = buildApp({
  publicKeyPem: keys.publicKeyPem,
  privateKeyPem: keys.privateKeyPem,
  logger: true,
});

console.log(`[license] 公钥（SPKI PEM）：\n${publicKeyPem}`);

const port = Number(process.env.PORT ?? 3000);
app
  .listen({ port, host: "0.0.0.0" })
  .then((address) => {
    console.log(`[api] listening on ${address}`);
  })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
