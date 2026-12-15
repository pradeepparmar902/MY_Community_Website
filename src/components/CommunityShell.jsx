import { useEffect, useState } from 'react'
import { getEnabledPortalModules, navigateToPortal } from '../config/portalModules'
import {
  canSeeLetterEditorMenu,
  checkLetterEditorAccess,
  getLetterEditorAuth,
  loadLetterEditorStore
} from '../letter-editor/letterEditorApi'
import './CommunityShell.css'

const isDirectReaderDeepLink = () => {
  if (typeof window === 'undefined') return false
  const sp = new URLSearchParams(window.location.search)
  if (sp.get('edition') || sp.get('section') || (sp.get('page') || '').toLowerCase() === 'notice') return true
  const hash = window.location.hash || ''
  return hash.includes('edition=') || hash.includes('section=')
}

export default function CommunityShell({
  activePortalId,
  lang,
  onToggleLang,
  children
}) {
  const [canViewAdminPortals, setCanViewAdminPortals] = useState(() => canSeeLetterEditorMenu())
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    let mounted = true
    const syncAuth = async () => {
      // Fast local check first (instant for Super Admin & cached sub-admins)
      const localAllowed = canSeeLetterEditorMenu()
      if (mounted) setCanViewAdminPortals(localAllowed)

      // If logged in as a sub-admin on a fresh device (e.g. mobile), verify against cloud allowedAdmins
      const auth = getLetterEditorAuth()
      if (auth?.idToken && !localAllowed) {
        try {
          const store = await loadLetterEditorStore(auth.idToken)
          if (mounted) {
            setCanViewAdminPortals(checkLetterEditorAccess(auth, store?.allowedAdmins).allowed)
          }
        } catch {
          // ignore
        }
      }
    }
    syncAuth()
    window.addEventListener('storage', syncAuth)
    window.addEventListener('focus', syncAuth)
    window.addEventListener('trust-auth-changed', syncAuth)
    return () => {
      mounted = false
      window.removeEventListener('storage', syncAuth)
      window.removeEventListener('focus', syncAuth)
      window.removeEventListener('trust-auth-changed', syncAuth)
    }
  }, [activePortalId, mobileOpen])

  const modules = getEnabledPortalModules()
  const portalModules = modules.filter(
    (m) => m.group === 'portals' && (!m.adminOnly || canViewAdminPortals)
  )
  const mainModules = modules.filter((m) => m.group === 'main')

  // If no extra community portals are enabled on this host, render content directly without a sidebar
  const hasPortals = portalModules.length > 0

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false
    if ((activePortalId === 'newspaper' || activePortalId === 'bandharan') && isDirectReaderDeepLink()) return true
    return window.localStorage?.getItem('community_sidebar_collapsed') === 'true'
  })

  useEffect(() => {
    if ((activePortalId === 'newspaper' || activePortalId === 'bandharan') && isDirectReaderDeepLink()) {
      setCollapsed(true)
    }
  }, [activePortalId])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem('community_sidebar_collapsed', String(collapsed))
    }
  }, [collapsed])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!hasPortals) {
    return <>{children}</>
  }

  const handleSelect = (id) => {
    setMobileOpen(false)
    navigateToPortal(id)
  }

  // Never render icon-only collapsed mode inside the full-width mobile slide-out drawer
  const isCompact = collapsed && !mobileOpen

  return (
    <div className="cs-layout">
      {mobileOpen && (
        <div
          className="cs-mobile-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`cs-sidebar${isCompact ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}
        aria-label={lang === 'en' ? 'Community Navigation' : 'સમુદાય મેનુ'}
      >
        <div className="cs-sidebar-header">
          <div
            className="cs-brand"
            onClick={() => handleSelect('home')}
            title={lang === 'en' ? 'Community Hub' : 'સમુદાય પોર્ટલ'}
          >
            <span className="cs-brand-icon">🏛️</span>
            {!isCompact && (
              <div className="cs-brand-text">
                <span className="cs-brand-title">
                  {lang === 'en' ? 'Community Hub' : 'સમુદાય પોર્ટલ'}
                </span>
                <span className="cs-brand-sub">
                  {lang === 'en' ? 'All Services & Pages' : 'તમામ સેવાઓ'}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            className="cs-collapse-btn"
            onClick={() => {
              if (mobileOpen) {
                setMobileOpen(false)
              } else {
                setCollapsed((prev) => !prev)
              }
            }}
            title={
              mobileOpen
                ? 'Close menu'
                : collapsed
                  ? 'Expand sidebar'
                  : 'Collapse sidebar'
            }
            aria-label={
              mobileOpen
                ? 'Close menu'
                : collapsed
                  ? 'Expand sidebar'
                  : 'Collapse sidebar'
            }
          >
            {mobileOpen ? '✕' : collapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="cs-nav-body">
          <div className="cs-nav-group">
            <div className="cs-group-label">
              {isCompact ? '•••' : lang === 'en' ? 'Main Website' : 'મુખ્ય વેબસાઇટ'}
            </div>
            {mainModules.map((mod) => {
              const label = lang === 'en' ? mod.labelEn : mod.labelGu
              const active = activePortalId === mod.id
              return (
                <button
                  key={mod.id}
                  type="button"
                  className={`cs-nav-item${active ? ' is-active' : ''}`}
                  onClick={() => handleSelect(mod.id)}
                  title={label}
                >
                  <span className="cs-nav-icon">{mod.icon}</span>
                  {!isCompact && (
                    <span className="cs-nav-label-wrap">
                      <span className="cs-nav-label">{label}</span>
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="cs-nav-group">
            <div className="cs-group-label">
              {isCompact ? '•••' : lang === 'en' ? 'Community Portals' : 'સમુદાય વિભાગો'}
            </div>
            {portalModules.map((mod) => {
              const label = lang === 'en' ? mod.labelEn : mod.labelGu
              const badge = lang === 'en' ? mod.badgeEn : mod.badgeGu
              const active = activePortalId === mod.id
              return (
                <button
                  key={mod.id}
                  type="button"
                  className={`cs-nav-item${active ? ' is-active' : ''}`}
                  onClick={() => handleSelect(mod.id)}
                  title={label}
                >
                  <span className="cs-nav-icon">{mod.icon}</span>
                  {!isCompact && (
                    <span className="cs-nav-label-wrap">
                      <span className="cs-nav-label">{label}</span>
                      {badge && <span className="cs-nav-badge">{badge}</span>}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </nav>

        <div className="cs-sidebar-footer">
          <button
            type="button"
            className="cs-lang-btn"
            onClick={onToggleLang}
            title={lang === 'en' ? 'Switch to Gujarati' : 'Switch to English'}
          >
            <span>🌐</span>
            {!isCompact && <span>{lang === 'en' ? 'ગુજરાતીમાં જુઓ' : 'View in English'}</span>}
          </button>
        </div>
      </aside>

      <div className="cs-main">{children}</div>

      <button
        type="button"
        className="cs-mobile-fab"
        onClick={() => setMobileOpen(true)}
        aria-label={lang === 'en' ? 'Open Community Menu' : 'સમુદાય મેનુ ખોલો'}
      >
        <span>☰</span>
        <span>{lang === 'en' ? 'Portals' : 'મેનુ'}</span>
      </button>
    </div>
  )
}
