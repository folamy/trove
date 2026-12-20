export function useSellerInspector() {
  const inspectingSellerId = useState<string | null>('admin-inspect-seller-id', () => null)
  const inspectorOpen = useState<boolean>('admin-inspect-seller-open', () => false)

  function openSellerInspector(sellerId?: string | null) {
    if (!sellerId) {
      return
    }
    inspectingSellerId.value = sellerId
    inspectorOpen.value = true
  }

  function closeSellerInspector() {
    inspectorOpen.value = false
  }

  return {
    inspectingSellerId,
    inspectorOpen,
    openSellerInspector,
    closeSellerInspector
  }
}
