import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import type { CapCommand, Frame } from "./protocol.js";
import { StreamReader, encodeCap, parseFrameHeader, RELEASE } from "./protocol.js";

export interface DxgiCaptureOptions {
  exePath: string;
  spawnImpl?: (exe: string) => ChildProcessWithoutNullStreams;
}

/**
 * DXGI Desktop Duplication 采集客户端。
 * 与 mayhemkit-capture.exe 通过 stdio 文本协议通信：
 *   → "CAP x y w h\n"   返回一行 JSON 头 + RGBA 原始帧
 *   → "RELEASE\n"       释放桌面复制（省 GPU），下次自动重建
 */
export class DxgiCapture {
  private child: ChildProcessWithoutNullStreams | null = null;
  private reader: StreamReader | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly options: DxgiCaptureOptions) {}

  isUsable(): boolean {
    return this.options.exePath.length > 0 && existsSync(this.options.exePath);
  }

  private ensureChild(): void {
    if (this.child) return;
    const spawnImpl = this.options.spawnImpl ?? ((exe: string) => spawn(exe, [], { stdio: "pipe", windowsHide: true }));
    this.child = spawnImpl(this.options.exePath);
    this.reader = new StreamReader(this.child.stdout);
    this.child.on("exit", () => {
      this.child = null;
      this.reader = null;
    });
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  capture(cmd: CapCommand, timeoutMs = 2500): Promise<Frame> {
    return this.enqueue(async () => {
      this.ensureChild();
      if (!this.child || !this.reader) throw new Error("capture child unavailable");
      this.child.stdin.write(encodeCap(cmd));
      const header = parseFrameHeader(await this.reader.readLine());
      if (header.kind === "error") throw new Error(header.message ?? "capture error");
      const bytes = header.width * header.height * header.channels;
      const buffer = await this.reader.readBytes(bytes);
      return { header, buffer };
    });
  }

  release(): Promise<void> {
    return this.enqueue(async () => {
      if (this.child && this.child.stdin.writable) this.child.stdin.write(RELEASE);
    });
  }

  close(): void {
    this.child?.kill();
    this.child = null;
    this.reader = null;
  }
}
