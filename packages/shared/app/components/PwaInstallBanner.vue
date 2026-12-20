<script setup lang="ts">
const props = withDefaults(
  // oxlint-disable-next-line vue/define-props-destructuring
  defineProps<{
    appName?: string
  }>(),
  {
    appName: 'Trove'
  }
)

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const { $pwa } = useNuxtApp()

const dismissedCookie = useCookie<boolean>('trove_pwa_prompt_dismissed', {
  default: () => false,
  path: '/',
  maxAge: 60 * 60 * 24 * 7,
  sameSite: 'lax'
})

const deferredPrompt = shallowRef<BeforeInstallPromptEvent | null>(null)
const installing = ref(false)
const isIosSafari = ref(false)
const isStandalone = ref(false)

function onBeforeInstallPrompt(e: Event) {
  e.preventDefault()
  deferredPrompt.value = e as BeforeInstallPromptEvent
}

function onAppInstalled() {
  deferredPrompt.value = null
  isStandalone.value = true
}

onMounted(() => {
  const ua = globalThis.window.navigator.userAgent
  const isIos = /iPad|iPhone|iPod/.test(ua)
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
  isStandalone.value =
    globalThis.window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((globalThis.window.navigator as Navigator & { standalone?: boolean }).standalone)

  isIosSafari.value = isIos && isSafari && !isStandalone.value

  globalThis.window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  globalThis.window.addEventListener('appinstalled', onAppInstalled)
})

onBeforeUnmount(() => {
  if (import.meta.client) {
    globalThis.window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    globalThis.window.removeEventListener('appinstalled', onAppInstalled)
  }
})

const canNativeInstall = computed(() =>
  Boolean(deferredPrompt.value || ($pwa?.showInstallPrompt && !$pwa?.isPWAInstalled))
)

const isVisible = computed(() =>
  Boolean(
    !isStandalone.value && !dismissedCookie.value && (canNativeInstall.value || isIosSafari.value)
  )
)

async function handleInstall() {
  installing.value = true
  try {
    if (deferredPrompt.value) {
      const { outcome } = await deferredPrompt.value.prompt()
      if (outcome === 'accepted') {
        deferredPrompt.value = null
      }
      return
    }
    if ($pwa?.install) {
      await $pwa.install()
    }
  } finally {
    installing.value = false
  }
}

function handleDismiss() {
  dismissedCookie.value = true
  deferredPrompt.value = null
  $pwa?.cancelInstall?.()
}
</script>

<template>
  <ClientOnly>
    <Transition
      enter-active-class="transition duration-300 ease-out"
      enter-from-class="translate-y-4 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-4 opacity-0"
    >
      <div
        v-if="isVisible"
        class="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-2xl border border-default bg-default/95 p-3.5 shadow-xl backdrop-blur-md sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96"
      >
        <div class="flex items-center gap-3">
          <img
            src="/icons/favicon-192.png"
            :alt="props.appName"
            class="size-11 shrink-0 rounded-xl border border-default bg-white p-1"
          />

          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-bold text-highlighted">
              Install {{ props.appName }} App
            </div>
            <p v-if="canNativeInstall" class="line-clamp-1 text-xs text-muted">
              Faster access, offline support & instant updates
            </p>
            <p v-else class="text-xs leading-snug text-muted">
              Tap <UIcon name="i-mdi-export-variant" class="inline size-3.5 text-primary" />
              <strong>Share</strong> then <strong>Add to Home Screen</strong>
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <UButton
              v-if="canNativeInstall"
              size="xs"
              color="primary"
              variant="solid"
              icon="i-mdi-download"
              label="Install"
              class="rounded-full font-bold"
              :loading="installing"
              @click="handleInstall"
            />

            <UButton
              round
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              aria-label="Dismiss install prompt"
              @click="handleDismiss"
            />
          </div>
        </div>
      </div>
    </Transition>
  </ClientOnly>
</template>
