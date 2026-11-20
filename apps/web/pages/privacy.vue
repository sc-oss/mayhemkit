<script setup lang="ts">
const { t, pick } = useI18n()
</script>

<template>
  <div class="page">
    <div class="page-head">
      <h1>{{ pick('隐私政策', 'Privacy') }}</h1>
      <p class="page-desc">{{ pick('我们如何对待你的数据。', 'How we treat your data.') }}</p>
    </div>

    <section class="section">
      <h2>{{ pick('数据收集', 'Data collection') }}</h2>
      <p class="prose">
        {{ pick(
          '本站是纯静态数据站，不在浏览器中收集或上传任何个人信息；语言偏好等设置仅保存在本地。',
          'This is a purely static data site. It does not collect or upload any personal information in the browser; preferences such as language are stored locally only.',
        ) }}
      </p>
    </section>

    <section class="section">
      <h2>{{ pick('统计信息', 'Analytics') }}</h2>
      <p class="prose">
        {{ pick(
          '本站不接入第三方统计或广告追踪脚本。',
          'This site does not include third-party analytics or ad tracking scripts.',
        ) }}
      </p>
    </section>

    <section class="section">
      <h2>{{ pick('免责声明', 'Disclaimer') }}</h2>
      <p class="prose">
        {{ t.brand }} ——
        {{ pick(
          '为演示项目，数据来自本地模拟，不构成任何游戏或竞技建议。',
          'is a demo project; its data comes from local simulation and does not constitute game or competitive advice.',
        ) }}
      </p>
    </section>
  </div>
</template>
