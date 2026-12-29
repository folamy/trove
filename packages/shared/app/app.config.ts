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
        size: 'xl'
      },
      variants: {
        size: {
          sm: { base: 'px-3 py-2 text-xs' },
          md: { base: 'px-3.5 py-2.5 text-sm' },
          lg: { base: 'px-4 py-2.5 text-sm' },
          xl: { base: 'px-4.5 py-3.5 text-base' }
        }
      }
    },
    select: {
      defaultVariants: {
        size: 'lg'
      },
      variants: {
        size: {
          md: { base: 'px-3.5 py-2.5 text-sm' },
          lg: { base: 'px-4 py-2.5 text-sm' }
        }
      }
    },
    selectMenu: {
      defaultVariants: {
        size: 'lg'
      },
      variants: {
        size: {
          md: { base: 'px-3.5 py-2.5 text-sm' },
          lg: { base: 'px-4 py-2.5 text-sm' }
        }
      }
    },
    textarea: {
      defaultVariants: {
        size: 'lg'
      },
      variants: {
        size: {
          md: { base: 'px-3.5 py-2.5 text-sm' },
          lg: { base: 'px-4 py-2.5 text-sm' }
        }
      }
    }
  }
})
