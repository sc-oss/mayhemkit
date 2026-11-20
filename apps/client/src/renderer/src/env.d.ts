/// <reference types="vite/client" />

export {}

declare global {
  interface Window {
    hexvv: {
      invoke(channel: string, ...args: unknown[]): Promise<unknown>
      on(channel: string, cb: (...args: unknown[]) => void): () => void
    }
  }
}
