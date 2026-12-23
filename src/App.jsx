import { useEffect, useState } from 'react'
import CharitableTrust from './CharitableTrust'
import MatrimonyPage from './matrimony/MatrimonyPage'
import NewspaperPage from './newspaper/NewspaperPage'
import BandharanPage from './bandharan/BandharanPage'
import ElectionCardPage from './election-card/ElectionCardPage'
import LetterEditorPage from './letter-editor/LetterEditorPage'
import PublicNoticePage from './letter-editor/PublicNoticePage'
import DynamicPageRenderer from './page-builder/DynamicPageRenderer'
import DynamicPageBuilder from './page-builder/DynamicPageBuilder'
import CommunityShell from './components/CommunityShell'
import { navigateToPortal, resolveActivePortalId } from './config/portalModules'

const readBuilderTargetPageId = () => {
  if (typeof window === 'undefined') return ''
  const rawHash = window.location.hash || ''
  const qIdx = rawHash.indexOf('?')
  if (qIdx === -1) return ''
  const sp = new URLSearchParams(rawHash.slice(qIdx + 1))
  return sp.get('page') || ''
}

function App() {
  const [activePortalId, setActivePortalId] = useState(resolveActivePortalId)
  const [builderPageId, setBuilderPageId] = useState(readBuilderTargetPageId)
  const [lang, setLang] = useState(() => {
    if (typeof window === 'undefined') return 'en'
    return window.localStorage?.getItem('community_portal_lang') === 'gu' ? 'gu' : 'en'
  })

  useEffect(() => {
    const syncRoute = () => {
      setActivePortalId(resolveActivePortalId())
      setBuilderPageId(readBuilderTargetPageId())
    }
    window.addEventListener('hashchange', syncRoute)
    window.addEventListener('popstate', syncRoute)
    return () => {
      window.removeEventListener('hashchange', syncRoute)
      window.removeEventListener('popstate', syncRoute)
    }
  }, [])

  const handleToggleLang = () => {
    setLang((prev) => {
      const next = prev === 'en' ? 'gu' : 'en'
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem('community_portal_lang', next)
      }
      return next
    })
  }

  const handleBackToMain = () => {
    navigateToPortal('home')
  }

  const isPublicNoticeRoute = () => {
    if (typeof window === 'undefined') return false
    const sp = new URLSearchParams(window.location.search)
    return (sp.get('page') || '').toLowerCase() === 'notice'
  }

  const handleOpenBuilderForPage = (targetPageId) => {
    window.location.hash = `#/page-builder?page=${encodeURIComponent(targetPageId)}`
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const renderActivePage = () => {
    if (isPublicNoticeRoute()) {
      return <PublicNoticePage lang={lang} onBack={handleBackToMain} />
    }
    if (String(activePortalId || '').startsWith('p/')) {
      return (
        <DynamicPageRenderer
          pageSlug={activePortalId.slice(2)}
          lang={lang}
          onBack={handleBackToMain}
          onOpenBuilder={handleOpenBuilderForPage}
        />
      )
    }
    switch (activePortalId) {
      case 'matrimony':
        return <MatrimonyPage lang={lang} onToggleLang={handleToggleLang} onBack={handleBackToMain} />
      case 'newspaper':
        return <NewspaperPage lang={lang} onBack={handleBackToMain} />
      case 'bandharan':
        return <BandharanPage lang={lang} onBack={handleBackToMain} />
      case 'election-card':
        return <ElectionCardPage lang={lang} onBack={handleBackToMain} />
      case 'education':
      case 'samuh-lagan':
      case 'babasaheb':
      case 'about-meghwal':
        return (
          <DynamicPageRenderer
            pageId={activePortalId}
            lang={lang}
            onBack={handleBackToMain}
            onOpenBuilder={handleOpenBuilderForPage}
          />
        )
      case 'page-builder':
        return (
          <DynamicPageBuilder
            initialPageId={builderPageId}
            lang={lang}
            onBack={handleBackToMain}
          />
        )
      case 'letter-editor':
        return <LetterEditorPage lang={lang} onBack={handleBackToMain} />
      case 'home':
      default:
        return <CharitableTrust />
    }
  }

  return (
    <CommunityShell
      activePortalId={activePortalId}
      lang={lang}
      onToggleLang={handleToggleLang}
    >
      {renderActivePage()}
    </CommunityShell>
  )
}

export default App
