<script setup lang="ts">
const props = withDefaults(
  // oxlint-disable-next-line vue/define-props-destructuring
  defineProps<{
    title: string
    shareText?: string
    label?: string
    path?: string
  }>(),
  {
    shareText: '',
    label: 'Share this item:',
    path: ''
  }
)

const route = useRoute()
const config = useRuntimeConfig()
const toast = useToast()
const { shareNativeContent, triggerHaptic } = useNativeBridge()

const buyerBaseUrl = computed(() => {
  const configured = String(config.public.buyerUrl || '').replace(/\/$/, '')
  if (configured && !configured.includes('localhost')) {
    return configured
  }
  const apiBase = String(config.public.apiBaseUrl || '').replace(/\/$/, '')
  if (apiBase && !apiBase.includes('localhost')) {
    return apiBase
  }
  return import.meta.client && !globalThis.window.location.origin.includes('localhost')
    ? globalThis.window.location.origin
    : configured || 'https://vercel.app'
})

const targetUrl = computed(() => {
  const relPath = props.path || route.fullPath
  return `${buyerBaseUrl.value}${relPath.startsWith('/') ? relPath : `/${relPath}`}`
})

const messageText = computed(() => props.shareText.trim() || `Check out ${props.title} on Trove:`)

const socialShareLinks = computed(() => {
  const encodedUrl = encodeURIComponent(targetUrl.value)
  const encodedWhatsapp = encodeURIComponent(`${messageText.value} ${targetUrl.value}`)

  return [
    {
      label: 'Share on WhatsApp',
      icon: 'i-mdi-whatsapp',
      href: `https://wa.me${encodedWhatsapp}`,
      color: 'success' as const
    },
    {
      label: 'Share on X',
      icon: 'i-simple-icons-x',
      href: `https://twitter.com${encodeURIComponent(messageText.value)}&url=${encodedUrl}`,
      color: 'neutral' as const
    },
    {
      label: 'Share on Facebook',
      icon: 'i-mdi-facebook',
      href: `https://facebook.com${encodedUrl}`,
      color: 'info' as const
    }
  ]
})

async function handleCopyLink() {
  if (!import.meta.client) {
    return
  }
  await triggerHaptic('light')
  await navigator.clipboard.writeText(targetUrl.value)
  toast.add({
    title: 'Link copied to clipboard!',
    color: 'success',
    icon: 'i-mdi-content-copy'
  })
}

async function handleNativeShare() {
  await shareNativeContent({
    title: props.title,
    text: messageText.value,
    url: targetUrl.value,
    dialogTitle: `Share ${props.title}`
  })
}
</script>

<template>
  <div
    class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-default bg-elevated/30 px-3.5 py-2.5"
  >
    <span class="text-xs font-bold text-muted">{{ label }}</span>

    <div class="flex items-center gap-1.5">
      <UButton
        v-for="social in socialShareLinks"
        :key="social.label"
        round
        size="lg"
        :color="social.color"
        variant="soft"
        :icon="social.icon"
        :aria-label="social.label"
        :href="social.href"
        target="_blank"
        rel="noopener noreferrer"
      />

      <UButton
        round
        size="lg"
        color="primary"
        variant="soft"
        icon="i-mdi-content-copy"
        aria-label="Copy link"
        @click="handleCopyLink"
      />

      <UButton
        size="lg"
        color="neutral"
        variant="outline"
        icon="i-mdi-share-variant-outline"
        label="Share"
        class="rounded-full"
        @click="handleNativeShare"
      />
    </div>
  </div>
</template>
