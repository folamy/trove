export interface PageTitleState {
  title: string
  caption: string
}

export function usePageTitle() {
  const pageTitle = useState<PageTitleState>('page-title', () => ({
    title: '',
    caption: ''
  }))

  function setPageTitle(next: Partial<PageTitleState>) {
    pageTitle.value = {
      title: next.title ?? '',
      caption: next.caption ?? ''
    }
  }

  function resetPageTitle() {
    pageTitle.value = {
      title: '',
      caption: ''
    }
  }

  return {
    pageTitle,
    setPageTitle,
    resetPageTitle
  }
}
