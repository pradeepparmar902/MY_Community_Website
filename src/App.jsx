import { useEffect, useState } from 'react'
import CharitableTrust from './CharitableTrust'
import MatrimonyPage from './matrimony/MatrimonyPage'
import NewspaperPage from './newspaper/NewspaperPage'
import BandharanPage from './bandharan/BandharanPage'
import ElectionCardPage from './election-card/ElectionCardPage'
import LetterEditorPage from './letter-editor/LetterEditorPage'
import PublicNoticePage from './letter-editor/PublicNoticePage'
import CommunityPortalScaffoldPage from './components/CommunityPortalScaffoldPage'
import { COMMUNITY_SCAFFOLD_PAGES } from './config/communityPagesConfig'
import CommunityShell from './components/CommunityShell'
import { navigateToPortal, resolveActivePortalId } from './config/portalModules'

function App() {
  const [activePortalId, setActivePortalId] = useState(resolveActivePortalId)
  const [lang, setLang] = useState(() => {
    if (typeof window === 'undefined') return 'en'
    return window.localStorage?.getItem('community_portal_lang') === 'gu' ? 'gu' : 'en'
  })

  useEffect(() => {
    const syncRoute = () => setActivePortalId(resolveActivePortalId())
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

  const renderActivePage = () => {
    if (isPublicNoticeRoute()) {
      return <PublicNoticePage lang={lang} onBack={handleBackToMain} />
    }
    switch (activePortalId) {
      case 'matrimony':
        return <MatrimonyPage onBack={handleBackToMain} />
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
          <CommunityPortalScaffoldPage
            config={COMMUNITY_SCAFFOLD_PAGES[activePortalId]}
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
