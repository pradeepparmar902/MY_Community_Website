import { useEffect, useState } from 'react'
import { getEnabledPortalModules, navigateToPortal } from '../config/portalModules'
import {
  canSeeLetterEditorMenu,
  checkLetterEditorAccess,
  getLetterEditorAuth,
  loadLetterEditorStore,
  signInLetterEditorAdmin,
  signOutLetterEditorAdmin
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
  const [portalAuth, setPortalAuth] = useState(() => getLetterEditorAuth())
  const [mobileOpen, setMobileOpen] = useState(false)
  const [adminLoginOpen, setAdminLoginOpen] = useState(false)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPass, setLoginPass] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginErr, setLoginErr] = useState('')

  useEffect(() => {
    let mounted = true
    const syncAuth = async () => {
      const auth = getLetterEditorAuth()
      if (mounted) setPortalAuth(auth)
      // Fast local check first (instant for Super Admin & cached sub-admins)
      const localAllowed = canSeeLetterEditorMenu()
      if (mounted) setCanViewAdminPortals(localAllowed)

      // If logged in as a sub-admin on a fresh device (e.g. mobile), verify against cloud allowedAdmins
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

  const handlePortalAdminLogin = async (e) => {
    e.preventDefault()
    setLoginBusy(true)
    setLoginErr('')
    try {
      const signed = await signInLetterEditorAdmin(loginEmail.trim(), loginPass)
      setPortalAuth(signed)
      // Check cloud allowedAdmins so delegated sub-admins immediately unlock their pages
      let allowed = canSeeLetterEditorMenu()
      if (!allowed && signed?.idToken) {
        try {
          const store = await loadLetterEditorStore(signed.idToken)
          allowed = checkLetterEditorAccess(signed, store?.allowedAdmins).allowed
        } catch {
          // ignore
        }
      }
      setCanViewAdminPortals(allowed)
      setAdminLoginOpen(false)
      setLoginEmail('')
      setLoginPass('')
      window.dispatchEvent(new Event('trust-auth-changed'))
      window.dispatchEvent(new Event('storage'))
    } catch (err) {
      setLoginErr(err?.message || 'Invalid email or password.')
    } finally {
      setLoginBusy(false)
    }
  }

  const handlePortalAdminLogout = () => {
    signOutLetterEditorAdmin()
    setPortalAuth(null)
    setCanViewAdminPortals(false)
    window.dispatchEvent(new Event('trust-auth-changed'))
    window.dispatchEvent(new Event('storage'))
    if (activePortalId === 'letter-editor') {
      navigateToPortal('home')
    }
  }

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
          {/* Portal Admin Sign-In (grants access only to permitted portal pages & functions — separate from Footer Backend Login) */}
          {portalAuth?.email ? (
            <div className="cs-admin-pill" title={`Signed in as ${portalAuth.email}`}>
              <span>🛡️</span>
              {!isCompact && (
                <>
                  <span className="cs-admin-email">{portalAuth.email}</span>
                  <button
                    type="button"
                    className="cs-admin-logout"
                    onClick={handlePortalAdminLogout}
                    title="Sign Out"
                  >
                    {lang === 'en' ? 'Logout' : 'લોગઆઉટ'}
                  </button>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="cs-admin-signin-btn"
              onClick={() => {
                setLoginErr('')
                setAdminLoginOpen(true)
              }}
              title={lang === 'en' ? 'Portal Admin Sign In' : 'પોર્ટલ એડમિન સાઇન ઇન'}
            >
              <span>🔐</span>
              {!isCompact && (
                <span>{lang === 'en' ? 'Admin Sign In' : 'એડમિન સાઇન ઇન'}</span>
              )}
            </button>
          )}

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

      {/* Portal Admin Sign-In Modal */}
      {adminLoginOpen && (
        <div
          className="cs-modal-backdrop"
          onClick={() => setAdminLoginOpen(false)}
        >
          <form
            className="cs-modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handlePortalAdminLogin}
          >
            <div className="cs-modal-head">
              <strong>🔐 {lang === 'en' ? 'Portal Admin Sign In' : 'પોર્ટલ એડમિન સાઇન ઇન'}</strong>
              <button
                type="button"
                className="cs-modal-close"
                onClick={() => setAdminLoginOpen(false)}
              >
                ✕
              </button>
            </div>
            <p className="cs-modal-sub">
              {lang === 'en'
                ? 'Sign in with your admin email to unlock your permitted community portal pages & tools.'
                : 'તમારા એડમિન ઈમેલથી સાઇન ઇન કરો અને મંજૂર કરેલ પોર્ટલ વિભાગોનો ઉપયોગ કરો.'}
            </p>
            {loginErr && <div className="cs-modal-err">{loginErr}</div>}
            <label className="cs-modal-label">
              {lang === 'en' ? 'Admin Email' : 'એડમિન ઈમેલ'}
              <input
                type="email"
                className="cs-modal-input"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
                placeholder="admin@example.com"
                autoComplete="username"
              />
            </label>
            <label className="cs-modal-label">
              {lang === 'en' ? 'Password' : 'પાસવર્ડ'}
              <input
                type="password"
                className="cs-modal-input"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                required
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </label>
            <button
              type="submit"
              className="cs-modal-submit"
              disabled={loginBusy}
            >
              {loginBusy
                ? lang === 'en'
                  ? 'Signing in...'
                  : 'સાઇન ઇન થઈ રહ્યું છે...'
                : lang === 'en'
                  ? 'Sign In'
                  : 'સાઇન ઇન કરો'}
            </button>
          </form>
        </div>
      )}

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
