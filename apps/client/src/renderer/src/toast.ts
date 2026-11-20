import { ref } from 'vue'

/** 全局轻量 toast：跨路由也能看到。 */
export const toastMessage = ref('')
let timer: ReturnType<typeof setTimeout> | null = null

export function showToast(message: string, ms = 2200): void {
  toastMessage.value = message
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    toastMessage.value = ''
    timer = null
  }, ms)
}
