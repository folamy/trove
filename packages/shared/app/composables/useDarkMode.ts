export function useDarkMode() {
  const colorMode = useColorMode()
  const isDark = computed(() => colorMode.value === 'dark')

  const logoSrc = computed(() => (isDark.value ? '/icons/dark-logo.png' : '/icons/light-logo.png'))

  return {
    colorMode,
    isDark,
    logoSrc
  }
}
