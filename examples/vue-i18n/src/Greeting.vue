<template>
  <p>{{ $t('hello') }}</p>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

useI18n()
</script>

<i18n>
{
  "en": {
    "hello": "Good morning",
    "farewell": "Good night"
  },
  "nl": {
    "hello": "Goedemorgen",
    "farewell": "Welterusten"
  }
}
</i18n>
