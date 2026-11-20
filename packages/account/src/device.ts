import { randomUUID } from "node:crypto";

/** 设备标识：安装时随机生成，用于单设备在线与凭证绑定。不读取硬件序列号。 */
export function newDeviceId(): string {
  return randomUUID();
}
