<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t, tm } = useI18n()
const items: string[] = ['dashboard', 'reports', 'billing']
const days: string[] = tm('calendar.days')

function errorText(status: number): string {
  return t(`errors.${status}`)
}
</script>

<template>
  <h1>{{ $t('message.hello', { name: 'Ada' }) }}</h1>
  <nav>
    <a v-for="item in items" :key="item">{{ $t('menu.' + item) }}</a>
  </nav>
  <p>{{ $t('fruit.apple', 3) }}</p>
  <span v-for="day in days" :key="day">{{ day }}</span>
  <footer>{{ errorText(404) }}</footer>
</template>
