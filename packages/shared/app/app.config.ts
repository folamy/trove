export default defineAppConfig({
  ui: {
    colors: {
      primary: 'trove',
      secondary: 'trove-secondary',
      accent: 'trove-accent',
      neutral: 'trove-dark'
    },
    button: {
      defaultVariants: {
        size: 'lg'
      },
      slots: {
        base: 'font-semibold cursor-pointer'
      },
      variants: {
        size: {
          sm: { base: 'px-3.5 py-2 text-xs' },
          md: { base: 'px-4 py-2.5 text-sm' },
          lg: { base: 'px-5 py-2.5 text-sm' },
          xl: { base: 'px-6 py-3 text-base' }
        }
      }
    },
    input: {
      defaultVariants: {
        size: 'lg'
      },
      slots: {
        base: 'min-h-12 text-base sm:text-sm'
      }
    },
    select: {
      defaultVariants: {
        size: 'lg'
      },
      slots: {
        base: 'min-h-12 text-base sm:text-sm'
      }
    },
    selectMenu: {
      defaultVariants: {
        size: 'lg'
      },
      slots: {
        base: 'min-h-12 text-base sm:text-sm'
      }
    },
    textarea: {
      defaultVariants: {
        size: 'lg'
      },
      slots: {
        base: 'text-base sm:text-sm'
      }
    },
    breadcrumb: {
      slots: {
        root: 'hidden md:flex'
      }
    }
  }
})
