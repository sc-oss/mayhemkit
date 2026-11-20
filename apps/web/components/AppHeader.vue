<script setup lang="ts">
const { locale, setLocale, ui, t } = useI18n()

const links = computed(() => [
  { to: '/', label: ui.value.navHome },
  { to: '/stats', label: ui.value.navStats },
  { to: '/guide', label: ui.value.navGuide },
  { to: '/help', label: ui.value.navHelp },
  { to: '/download', label: ui.value.navDownload },
  { to: '/privacy', label: ui.value.navPrivacy },
])
</script>

<template>
  <header class="app-header">
    <div class="container header-inner">
      <NuxtLink to="/" class="brand">
        <span class="brand-mark" aria-hidden="true">⚔</span>
        <span class="brand-text">{{ t.brand }}</span>
      </NuxtLink>

      <nav class="nav" aria-label="Main navigation">
        <NuxtLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="nav-link"
          exact-active-class="active"
        >
          {{ l.label }}
        </NuxtLink>
      </nav>

      <div class="lang-switch" role="group" aria-label="Language">
        <button
          class="lang-btn"
          :class="{ active: locale === 'zh-CN' }"
          @click="setLocale('zh-CN')"
        >
          中文
        </button>
        <button
          class="lang-btn"
          :class="{ active: locale === 'en-US' }"
          @click="setLocale('en-US')"
        >
          EN
        </button>
      </div>
    </div>
  </header>
</template>
