<script setup lang="ts">
const { t, ui } = useI18n()
const year = new Date().getFullYear()
</script>

<template>
  <footer class="app-footer">
    <div class="container footer-inner">
      <p class="footer-brand">{{ t.brand }}</p>
      <p class="footer-note">{{ ui.footerNote }}</p>
      <p class="footer-meta">© {{ year }} · {{ ui.dataDisclaimer }}</p>
    </div>
  </footer>
</template>
