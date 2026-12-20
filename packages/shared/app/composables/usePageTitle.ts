type RouteLocationNormalizedLoaded = ReturnType<typeof useRoute>
type RouteLocationNormalized = RouteLocationNormalizedLoaded

export interface PageHeader {
  title: string
  caption?: string
}

type AnyRoute = RouteLocationNormalized

export const usePageTitle = (initialRoute?: AnyRoute) => {
  const resolveRoute = (override?: AnyRoute): AnyRoute => override ?? initialRoute ?? useRoute()

  const getFallbackHeader = (targetRoute?: AnyRoute): PageHeader => {
    const r = resolveRoute(targetRoute)
    return {
      title: (r.meta.title as string) ?? '',
      caption: (r.meta.caption as string) ?? ''
    }
  }

  const pageTitle = useState<PageHeader>('page-title', () => getFallbackHeader())

  const setPageTitle = (data: PageHeader) => {
    pageTitle.value = {
      title: data.title,
      caption: data.caption ?? ''
    }
  }

  const resetPageTitle = (targetRoute?: AnyRoute) => {
    pageTitle.value = getFallbackHeader(targetRoute)
  }

  return {
    pageTitle,
    setPageTitle,
    resetPageTitle
  }
}
