import type { Readable } from "node:stream";

/** 帧头（子进程应答的第一行 JSON，随后跟 width*height*4 字节 RGBA） */
export interface FrameHeader {
  kind: "frame" | "error";
  width: number;
  height: number;
  channels: number;
  /** 平均亮度，用于黑屏检测 */
  luma: number;
  /** 本帧是否为“新帧”（用于冻结检测） */
  fresh: boolean;
  /** 采集耗时 ms */
  ms: number;
  message?: string;
}

export interface Frame {
  header: FrameHeader;
  buffer: Buffer;
}

export interface CapCommand {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function encodeCap(cmd: CapCommand): string {
  return `CAP ${Math.round(cmd.x)} ${Math.round(cmd.y)} ${Math.round(cmd.width)} ${Math.round(cmd.height)}\n`;
}

export const RELEASE = "RELEASE\n";

/** 极简流式读取器：逐行 + 定长字节读取（子进程 stdio 协议用） */
export class StreamReader {
  private buf = Buffer.alloc(0);
  private ended = false;
  private waiters: Array<() => void> = [];

  constructor(stream: Readable) {
    stream.on("data", (c: Buffer) => {
      this.buf = Buffer.concat([this.buf, c]);
      this.notify();
    });
    stream.on("end", () => {
      this.ended = true;
      this.notify();
    });
    stream.on("error", () => {
      this.ended = true;
      this.notify();
    });
  }

  private notify(): void {
    for (const w of this.waiters.splice(0)) w();
  }

  private async waitData(min: number): Promise<void> {
    while (this.buf.length < min && !this.ended) {
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    }
    if (this.buf.length < min && this.ended) throw new Error("stream closed");
  }

  async readLine(): Promise<string> {
    for (;;) {
      const idx = this.buf.indexOf(0x0a);
      if (idx >= 0) {
        const line = this.buf.subarray(0, idx).toString("utf8");
        this.buf = this.buf.subarray(idx + 1);
        return line;
      }
      await this.waitData(this.buf.length + 1);
    }
  }

  async readBytes(n: number): Promise<Buffer> {
    await this.waitData(n);
    const out = this.buf.subarray(0, n);
    this.buf = this.buf.subarray(n);
    return Buffer.from(out);
  }
}

export function parseFrameHeader(line: string): FrameHeader {
  const h = JSON.parse(line) as FrameHeader;
  if (h.kind !== "frame" && h.kind !== "error") throw new Error("unknown frame kind");
  return h;
}
