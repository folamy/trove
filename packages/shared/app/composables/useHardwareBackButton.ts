import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'

export function useHardwareBackButton(options?: { rootTabs?: string[] }) {
  const router = useRouter()
  const route = useRoute()

  const rootTabs = new Set((options?.rootTabs ?? ['/']).map(path => path.replace(/\/$/, '') || '/'))

  let lastExitPromptAt = 0
  let listenerHandle: { remove: () => Promise<void> } | null = null

  async function register() {
    if (!import.meta.client || !Capacitor.isNativePlatform()) {
      return
    }

    listenerHandle = await CapApp.addListener('backButton', () => {
      // 1. If any Nuxt UI modal, slideover, or drawer is open, close it first
      const openDialog = globalThis.document.querySelector(
        '[role="dialog"][data-state="open"], [data-vaul-drawer][data-state="open"]'
      )
      if (openDialog) {
        globalThis.document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })
        )
        return
      }

      const currentPath = route.path.replace(/\/$/, '') || '/'

      // 2. If on a sub-page (not a root tab), navigate back
      if (!rootTabs.has(currentPath)) {
        if (globalThis.window.history.length > 1) {
          router.back()
        } else {
          void navigateTo('/', { replace: true })
        }
        return
      }

      // 3. If on a secondary root tab (e.g., /kitchen or /earnings), return to Home ('/') first
      if (currentPath !== '/') {
        void navigateTo('/', { replace: true })
        return
      }

      // 4. Already on Home ('/'): require double-tap within 2s to exit app
      const now = Date.now()
      if (now - lastExitPromptAt < 2000) {
        void CapApp.exitApp()
      } else {
        lastExitPromptAt = now
        notify({
          message: 'Press back again to exit',
          type: 'info'
        })
      }
    })
  }

  onMounted(() => {
    void register()
  })

  onBeforeUnmount(() => {
    if (listenerHandle) {
      void listenerHandle.remove()
    }
  })
}
