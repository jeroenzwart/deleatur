<template><button>{{ t.common.save }}</button></template>
<script setup lang="ts">
const label = (name: string): string => t.value.menu[name]
const cancel: string = t.value.common.cancel
</script>
