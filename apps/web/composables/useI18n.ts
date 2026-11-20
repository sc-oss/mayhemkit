import { dict, format } from '@mayhemkit/shared'
import type { Dict, DictKey, Locale } from '@mayhemkit/shared'
import { uiStrings } from '~/utils/strings'

/**
 * 轻量 i18n：复用 @mayhemkit/shared 的 dict()/format() 处理核心文案，
 * 额外 UI 文案走 utils/strings.ts 的 uiStrings。
 */
export function useI18n() {
  const locale = useState<Locale>('locale', () => 'zh-CN')

  const t = computed<Dict>(() => dict(locale.value))
  const ui = computed(() => uiStrings[locale.value])

  function setLocale(next: Locale) {
    locale.value = next
  }

  function tr(key: DictKey, vars?: Record<string, string | number>): string {
    const template = t.value[key]
    return vars ? format(template, vars) : template
  }

  function pick(zh: string, en: string): string {
    return locale.value === 'en-US' ? en : zh
  }

  return { locale, t, ui, setLocale, tr, pick }
}
