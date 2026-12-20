import { ConfirmDialog } from '#components'

export interface ConfirmDialogOptions {
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  confirmColor?:
    | 'primary'
    | 'secondary'
    | 'error'
    | 'warning'
    | 'success'
    | 'neutral'
    | 'info'
    | undefined
  icon?: string
}

export function useConfirmDialog() {
  const overlay = useOverlay()
  const modal = overlay.create(ConfirmDialog)

  async function confirm(options: ConfirmDialogOptions): Promise<boolean> {
    const instance = modal.open(options)
    const result = await instance.result
    return Boolean(result)
  }

  return { confirm }
}
