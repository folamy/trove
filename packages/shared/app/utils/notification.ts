type NativeToastOptions = Parameters<ReturnType<typeof useToast>['add']>[0]

export interface NotifyOptions extends Omit<
  NativeToastOptions,
  'title' | 'description' | 'color' | 'type'
> {
  message: string
  type?: 'positive' | 'negative' | 'warning' | 'info'
  caption?: string
  replace?: boolean
}

export function notify(opts: NotifyOptions) {
  if (import.meta.server) {
    return
  }

  const nuxtApp = tryUseNuxtApp()
  if (!nuxtApp) {
    return
  }

  const colorMap = {
    positive: 'success',
    negative: 'error',
    warning: 'warning',
    info: 'info'
  } as const

  const iconMap = {
    positive: 'i-mdi-check-circle-outline',
    negative: 'i-mdi-alert-circle-outline',
    warning: 'i-mdi-alert-outline',
    info: 'i-mdi-information-outline'
  } as const

  const { message, type = 'info', caption, replace = true, icon, id, ...rest } = opts

  const resolvedIcon = icon ? (icon.startsWith('i-') ? icon : `i-${icon}`) : iconMap[type]

  void nuxtApp.runWithContext(() => {
    const toast = useToast()
    if (replace) {
      toast.clear()
    }
    const refId = id ?? (replace ? createReference() : undefined)

    toast.add({
      ...rest,
      id: refId,
      title: message,
      description: caption,
      color: colorMap[type],
      icon: resolvedIcon
    })
  })
}
