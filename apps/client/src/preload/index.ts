import { contextBridge, ipcRenderer } from 'electron'

const INVOKE = new Set([
  'status:get',
  'prefs:get',
  'prefs:set',
  'account:register',
  'account:login',
  'account:reset',
  'account:redeem',
  'account:logout',
  'account:change-password',
  'account:delete',
  'account:refresh',
  'overlay:preview',
  'overlay:get',
  'game:fix-window-mode',
  'capture:manual',
  'calibrate:capture',
  'recognize:debug',
  'champion:detail',
  'lcu:detect',
  'app:quit',
  'app:open-logs',
])

const EVENTS = new Set(['status:changed', 'overlay:changed'])

const api = {
  invoke(channel: string, ...args: unknown[]): Promise<unknown> {
    return INVOKE.has(channel)
      ? ipcRenderer.invoke(channel, ...args)
      : Promise.reject(new Error(`未授权的通道: ${channel}`))
  },
  on(channel: string, cb: (...args: unknown[]) => void): () => void {
    if (!EVENTS.has(channel)) throw new Error(`未授权的事件: ${channel}`)
    const handler = (_e: unknown, ...args: unknown[]) => cb(...args)
    ipcRenderer.on(channel, handler)
    return () => ipcRenderer.removeListener(channel, handler)
  },
}

contextBridge.exposeInMainWorld('hexvv', api)
