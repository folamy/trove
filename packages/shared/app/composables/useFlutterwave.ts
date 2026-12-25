// packages/shared/app/composables/useFlutterwave.ts
// oxlint-disable promise/avoid-new
interface PayOptions {
  amount: number
  customerEmail: string
  customerPhone?: string
  customerName?: string
  title?: string
  description?: string
  tx_ref: string
  currency?: string
  meta?: Record<string, string | number | boolean>
  onSuccess: (response: FlutterwavePaymentResponse) => void
  onClose?: (cancelled?: boolean) => void
}

interface FlutterwaveModalInstance {
  close: () => void
}

interface ExtendedFlutterwaveConfig extends FlutterwaveConfig {
  meta?: Record<string, string | number | boolean>
}

let scriptLoadPromise: Promise<void> | undefined = undefined

export function useFlutterwave() {
  const config = useRuntimeConfig()
  const isScriptLoaded = ref<boolean>(false)
  const modalInstance = ref<FlutterwaveModalInstance | undefined>(undefined)

  const closeModal = (): void => {
    if (modalInstance.value) {
      modalInstance.value.close()
      modalInstance.value = undefined
    }
  }

  const loadScript = (): Promise<void> => {
    if (import.meta.server) {
      return Promise.resolve()
    }

    if (globalThis.window.FlutterwaveCheckout) {
      isScriptLoaded.value = true
      return Promise.resolve()
    }

    if (scriptLoadPromise) {
      return scriptLoadPromise
    }

    scriptLoadPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://checkout.flutterwave.com/v3.js'
      script.async = true

      script.onload = () => {
        isScriptLoaded.value = true
        resolve()
      }
      script.onerror = () => {
        scriptLoadPromise = undefined
        reject(new Error('Flutterwave SDK failed to load.'))
      }

      document.head.appendChild(script)
    })

    return scriptLoadPromise
  }

  const pay = async (options: PayOptions): Promise<void> => {
    if (import.meta.server) {
      return
    }

    if (!globalThis.window.FlutterwaveCheckout) {
      await loadScript()
    }

    if (globalThis.window.FlutterwaveCheckout) {
      const flwConfig: ExtendedFlutterwaveConfig = {
        public_key: config.public.flwPublicKey,
        tx_ref: options.tx_ref,
        amount: options.amount,
        currency: options.currency ?? 'NGN',
        payment_options: 'card, mobilemoney, ussd',
        customer: {
          email: options.customerEmail,
          phone_number: options.customerPhone || '',
          name: options.customerName || ''
        },
        customizations: {
          title: options.title ?? 'Trove e-Store',
          description: options.description ?? 'Payment for items ordered on Trove e-Store',
          logo: `${globalThis.window.location.origin}/icons/logo-1.png`
        },
        ...(options.meta ? { meta: options.meta } : {}),
        callback: (response: FlutterwavePaymentResponse) => {
          options.onSuccess(response)
        },
        onclose: (cancelled?: boolean) => {
          modalInstance.value = undefined
          options.onClose?.(cancelled)
        }
      }

      const checkout = globalThis.window.FlutterwaveCheckout as unknown as (
        cfg: ExtendedFlutterwaveConfig
      ) => FlutterwaveModalInstance

      modalInstance.value = checkout(flwConfig)
    }
  }

  return {
    pay,
    closeModal,
    isScriptLoaded
  }
}
