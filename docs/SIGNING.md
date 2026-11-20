# 代码签名

原版 hexvv 的痛点之一：**安装包无数字签名**，每次安装都触发 SmartScreen“未知发布者”，流失一半用户。
本项目把签名做成可复用的管线，缺的只是证书。

## 开发期（自签，仅本机测试）

```powershell
# 生成自签代码签名证书（一次性）
$cert = New-SelfSignedCertificate -Type CodeSigningCert `
  -Subject "CN=MayhemKit Dev" -CertStoreLocation Cert:\CurrentUser\My
$cert.Thumbprint

# 导出 PFX（带密码）
$pwd = ConvertTo-SecureString "devpass" -AsPlainText -Force
Export-PfxCertificate -Cert $cert -FilePath dev-cert.pfx -Password $pwd

# 构建时注入
$env:CSC_LINK = (Resolve-Path dev-cert.pfx)
$env:CSC_KEY_PASSWORD = "devpass"
npm run dist -w @mayhemkit/client
```

## 生产（正式发布）

1. 从受信任 CA 购买 **OV / EV 代码签名证书**（Windows 平台签名用 `signtool.exe` 兼容的 PFX）。
2. CI 里注入 `CSC_LINK` / `CSC_KEY_PASSWORD`（机密，放密钥库，不落盘明文）。
3. electron-builder 会自动对 exe 与安装器签名。
4. EV 证书会更快积累 SmartScreen 信誉，减少首次下载拦截。

## 为什么这仍不足

- SmartScreen 信誉是累积的：新签名的 exe 早期仍可能被拦，需要持续同一证书发布。
- 若预算有限，先签名安装器（NSIS），再逐步覆盖 exe。

## 加固补充

- `electron-builder.yml` 已开 `asar: true` + `compression: maximum`。
- 主进程产物由 electron-vite 做生产压缩（`minify: esbuild`）。
- 关键授权逻辑在 `@mayhemkit/account`（Ed25519 校验），若追求更强，可把校验下沉到 native addon；默认已配合**服务端双重校验**（token 短时 + 服务端结算权益），本地 patch 只能骗离线态，联网即失效。
