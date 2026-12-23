/**
 * Central registry of all Community Portal pages and left-sidebar menu items.
 * Add new pages here to automatically expose them in the router and left side panel.
 */

export const PORTAL_MODULES = [
  {
    id: 'home',
    group: 'main',
    hash: '',
    slug: '',
    icon: '🏠',
    labelEn: 'Home',
    labelGu: 'મુખ્ય પેજ',
    descEn: 'Main community website, events & trust updates',
    descGu: 'મુખ્ય સમુદાય વેબસાઇટ, કાર્યક્રમો અને માહિતી',
    alwaysEnabled: true
  },
  {
    id: 'matrimony',
    group: 'portals',
    hash: '#/matrimony',
    slug: 'matrimony',
    icon: '💍',
    labelEn: 'Matrimony',
    labelGu: 'લગ્ન પરિચય',
    descEn: 'Community biodata & match directory',
    descGu: 'સમાજ લગ્ન પરિચય અને બાયોડેટા પોર્ટલ',
    storageKey: 'trust_matrimony_enabled',
    envDisableKey: 'VITE_DISABLE_MATRIMONY',
    badgeEn: 'Active',
    badgeGu: 'ચાલુ'
  },
  {
    id: 'newspaper',
    group: 'portals',
    hash: '#/newspaper',
    slug: 'newspaper',
    icon: '📰',
    labelEn: 'Meghu Pushp',
    labelGu: 'મેઘુ પુષ્પ',
    descEn: 'Community newspaper & monthly e-paper archive',
    descGu: 'સમાજનું અખબાર અને માસિક ઈ-પેપર સંગ્રહ',
    storageKey: 'trust_newspaper_enabled',
    envDisableKey: 'VITE_DISABLE_NEWSPAPER',
    badgeEn: 'New',
    badgeGu: 'નવું'
  },
  {
    id: 'bandharan',
    group: 'portals',
    hash: '#/bandharan',
    slug: 'bandharan',
    icon: '📜',
    labelEn: 'Bandharan',
    labelGu: 'બંધારણ',
    descEn: 'Social rule book, constitution & bylaws',
    descGu: 'સામાજિક નિયમ પુસ્તિકા અને બંધારણ',
    storageKey: 'trust_bandharan_enabled',
    envDisableKey: 'VITE_DISABLE_BANDHARAN',
    badgeEn: 'New',
    badgeGu: 'નવું'
  },
  {
    id: 'election-card',
    group: 'portals',
    hash: '#/election-card',
    slug: 'election-card',
    icon: '🪪',
    labelEn: 'Election Card',
    labelGu: 'ચૂંટણી કાર્ડ',
    descEn: 'Member voter ID registration & card setup',
    descGu: 'સભ્ય ચૂંટણી કાર્ડ નોંધણી અને સેટઅપ',
    storageKey: 'trust_election_card_enabled',
    envDisableKey: 'VITE_DISABLE_ELECTION_CARD',
    badgeEn: 'New',
    badgeGu: 'નવું'
  },
  {
    id: 'education',
    group: 'portals',
    hash: '#/education',
    slug: 'education',
    icon: '🎓',
    labelEn: 'Education',
    labelGu: 'શિક્ષણ',
    descEn: 'Scholarships, student felicitation & career guidance',
    descGu: 'શિષ્યવૃત્તિ, વિદ્યાર્થી સન્માન અને કારકિર્દી માર્ગદર્શન',
    storageKey: 'trust_education_enabled',
    envDisableKey: 'VITE_DISABLE_EDUCATION',
    badgeEn: 'New',
    badgeGu: 'નવું'
  },
  {
    id: 'samuh-lagan',
    group: 'portals',
    hash: '#/samuh-lagan',
    slug: 'samuh-lagan',
    icon: '💒',
    labelEn: 'Samuh Lagan',
    labelGu: 'સમૂહ લગ્ન',
    descEn: 'Community mass wedding details, rules & donors',
    descGu: 'સમાજ સમૂહ લગ્ન માહિતી, નિયમો અને દાતાશ્રીઓ',
    storageKey: 'trust_samuh_lagan_enabled',
    envDisableKey: 'VITE_DISABLE_SAMUH_LAGAN',
    badgeEn: 'New',
    badgeGu: 'નવું'
  },
  {
    id: 'babasaheb',
    group: 'portals',
    hash: '#/babasaheb',
    slug: 'babasaheb',
    icon: '⚖️',
    labelEn: 'Babasaheb',
    labelGu: 'બાબાસાહેબ',
    descEn: 'Dr. Babasaheb Ambedkar life, constitution & Jayanti',
    descGu: 'ડૉ. બાબાસાહેબ આંબેડકર જીવન, બંધારણ અને જયંતિ',
    storageKey: 'trust_babasaheb_enabled',
    envDisableKey: 'VITE_DISABLE_BABASAHEB',
    badgeEn: 'New',
    badgeGu: 'નવું'
  },
  {
    id: 'about-meghwal',
    group: 'portals',
    hash: '#/about-meghwal',
    slug: 'about-meghwal',
    icon: '🏛️',
    labelEn: 'About Meghwal',
    labelGu: 'મેઘવાળ સમાજ',
    descEn: 'Meghwal community history, heritage & culture',
    descGu: 'મેઘવાળ સમાજનો ઇતિહાસ, વારસો અને સંસ્કૃતિ',
    storageKey: 'trust_about_meghwal_enabled',
    envDisableKey: 'VITE_DISABLE_ABOUT_MEGHWAL',
    badgeEn: 'New',
    badgeGu: 'નવું'
  },
  {
    id: 'letter-editor',
    group: 'portals',
    hash: '#/letter-editor',
    slug: 'letter-editor',
    icon: '✉️',
    labelEn: 'Letter & WhatsApp',
    labelGu: 'લેટર / WhatsApp',
    descEn: 'Admin-only MS Word style letter & WhatsApp broadcast editor',
    descGu: 'એડમિન માટે લેટર અને WhatsApp મેસેજ એડિટર',
    storageKey: 'trust_letter_editor_enabled',
    envDisableKey: 'VITE_DISABLE_LETTER_EDITOR',
    adminOnly: true,
    adminKind: 'letter-editor',
    badgeEn: 'Admin',
    badgeGu: 'એડમિન'
  },
  {
    id: 'page-builder',
    group: 'portals',
    hash: '#/page-builder',
    slug: 'page-builder',
    icon: '🧩',
    labelEn: 'Page Builder',
    labelGu: 'પેજ બિલ્ડર',
    descEn: 'Create & customize dynamic community pages and sections',
    descGu: 'નવા સમુદાય પેજ અને વિભાગો બનાવો અને સજાવો',
    storageKey: 'trust_page_builder_enabled',
    envDisableKey: 'VITE_DISABLE_PAGE_BUILDER',
    adminOnly: true,
    adminKind: 'page-builder',
    badgeEn: 'Admin',
    badgeGu: 'એડમિન'
  }
]

export const readCachedDynamicPagesIndex = () => {
  if (typeof window === 'undefined') return []
  if (Array.isArray(window.__MMP_DYNAMIC_PAGES_INDEX__)) {
    return window.__MMP_DYNAMIC_PAGES_INDEX__
  }
  try {
    const raw = window.localStorage?.getItem('trust_dynamic_pages_index_v1')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // ignore
  }
  return []
}

export const readCachedPortalVisibility = () => {
  if (typeof window === 'undefined') return {}
  if (
    window.__MMP_PORTAL_VISIBILITY__ &&
    typeof window.__MMP_PORTAL_VISIBILITY__ === 'object'
  ) {
    return window.__MMP_PORTAL_VISIBILITY__
  }
  try {
    const raw = window.localStorage?.getItem('trust_portal_visibility_v1')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') return parsed
    }
  } catch {
    // ignore
  }
  return {}
}

export const cachePortalVisibility = (visMap) => {
  const safe = visMap && typeof visMap === 'object' ? visMap : {}
  if (typeof window !== 'undefined') {
    window.__MMP_PORTAL_VISIBILITY__ = safe
  }
  try {
    window.localStorage?.setItem('trust_portal_visibility_v1', JSON.stringify(safe))
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('dynamic-pages-updated'))
  }
}

export const isCommunityPortalsHost = () => {
  if (typeof window === 'undefined') return true
  const host = (window.location.hostname || '').toLowerCase()
  if (host.includes('vdiyagohil') || host.includes('vidyagohil')) return false
  return true
}

export const isPortalModuleEnabled = (mod) => {
  if (!mod) return false
  if (mod.alwaysEnabled) return true

  if (typeof window !== 'undefined' && mod.storageKey) {
    const stored = window.localStorage?.getItem(mod.storageKey)
    if (stored === 'false') return false
    if (stored === 'true') return true
  }

  if (mod.envDisableKey && import.meta.env?.[mod.envDisableKey] === 'true') {
    return false
  }

  return isCommunityPortalsHost()
}

export const getEnabledPortalModules = ({ includeHidden = false } = {}) => {
  const base = PORTAL_MODULES.filter((mod) => isPortalModuleEnabled(mod))
  if (!isCommunityPortalsHost()) return base

  const dynIndex = readCachedDynamicPagesIndex()
  const visMap = readCachedPortalVisibility()

  const builtinOverrides = new Map()
  const customPages = []

  if (Array.isArray(dynIndex)) {
    for (const entry of dynIndex) {
      if (!entry || !entry.id) continue
      if (entry.isBuiltin) {
        builtinOverrides.set(entry.id, entry)
      } else if (entry.slug) {
        customPages.push(entry)
      }
    }
  }

  customPages.sort((a, b) => (a.order || 999) - (b.order || 999))

  const isPortalHidden = (modId, fallbackShowInSidebar = true) => {
    if (modId === 'home' || modId === 'letter-editor' || modId === 'page-builder') {
      return false
    }
    const entry = visMap?.[modId]
    if (typeof entry === 'boolean') return !entry
    if (entry && typeof entry === 'object' && typeof entry.visible === 'boolean') {
      return !entry.visible
    }
    return fallbackShowInSidebar === false
  }

  const publicAndMain = []
  const adminTools = []

  for (const mod of base) {
    if (mod.id === 'letter-editor' || mod.id === 'page-builder') {
      adminTools.push({ ...mod, hiddenInMenu: false })
      continue
    }
    const ov = builtinOverrides.get(mod.id)
    const hiddenInMenu = isPortalHidden(mod.id, ov ? ov.showInSidebar !== false : true)
    if (hiddenInMenu && !includeHidden) continue

    if (ov) {
      const isDraftOrAdmin = Boolean(ov.adminOnly || ov.status === 'draft')
      publicAndMain.push({
        ...mod,
        icon: ov.icon || mod.icon,
        labelEn: ov.labelEn || mod.labelEn,
        labelGu: ov.labelGu || mod.labelGu,
        descEn: ov.descEn || mod.descEn,
        descGu: ov.descGu || mod.descGu,
        badgeEn: ov.status === 'draft' ? 'Draft' : (ov.badgeEn ?? mod.badgeEn),
        badgeGu: ov.status === 'draft' ? 'ડ્રાફ્ટ' : (ov.badgeGu ?? mod.badgeGu),
        adminOnly: isDraftOrAdmin,
        adminKind: isDraftOrAdmin ? 'dynamic-page' : undefined,
        permissionId: ov.permissionId || mod.id.replace(/-/g, '_'),
        hiddenInMenu
      })
    } else {
      publicAndMain.push({ ...mod, hiddenInMenu })
    }
  }

  for (const p of customPages) {
    const cleanSlug = String(p.slug).trim().toLowerCase()
    if (!cleanSlug) continue
    const modId = `p/${cleanSlug}`
    const hiddenInMenu = isPortalHidden(modId, p.showInSidebar !== false)
    if (hiddenInMenu && !includeHidden) continue

    const isDraftOrAdmin = Boolean(p.adminOnly || p.status === 'draft')
    publicAndMain.push({
      id: modId,
      pageId: p.id,
      group: 'portals',
      hash: `#/p/${cleanSlug}`,
      slug: `p/${cleanSlug}`,
      dynamicSlug: cleanSlug,
      icon: p.icon || '📄',
      labelEn: p.labelEn || 'Page',
      labelGu: p.labelGu || p.labelEn || 'પેજ',
      descEn: p.descEn || '',
      descGu: p.descGu || '',
      badgeEn: p.status === 'draft' ? 'Draft' : (p.badgeEn ?? 'New'),
      badgeGu: p.status === 'draft' ? 'ડ્રાફ્ટ' : (p.badgeGu ?? 'નવું'),
      adminOnly: isDraftOrAdmin,
      adminKind: isDraftOrAdmin ? 'dynamic-page' : undefined,
      permissionId: p.permissionId || `dynpage_${cleanSlug.replace(/-/g, '_')}`,
      hiddenInMenu
    })
  }

  return [...publicAndMain, ...adminTools]
}

export const resolveActivePortalId = () => {
  if (typeof window === 'undefined') return 'home'

  const rawHash = window.location.hash || ''
  const hashNoQuery = rawHash.split('?')[0].toLowerCase()
  const path = (window.location.pathname || '').toLowerCase()
  const params = new URLSearchParams(window.location.search)
  const queryPage = (params.get('page') || '').toLowerCase()

  if (isCommunityPortalsHost()) {
    if (hashNoQuery === '#/page-builder' || hashNoQuery.startsWith('#/page-builder/')) {
      return 'page-builder'
    }
    if (hashNoQuery.startsWith('#/p/')) {
      const slug = hashNoQuery.slice(4).split('/')[0].trim()
      if (slug) return `p/${slug}`
    }
  }

  // Check all static & dynamic portal modules (even if hidden from public sidebar so admins can preview/develop them)
  const candidates = isCommunityPortalsHost()
    ? [...PORTAL_MODULES.filter((m) => isPortalModuleEnabled(m)), ...getEnabledPortalModules({ includeHidden: true })]
    : PORTAL_MODULES.filter((m) => isPortalModuleEnabled(m))

  for (const mod of candidates) {
    if (!mod.slug) continue
    const slug = mod.slug.toLowerCase()
    const matches =
      hashNoQuery === `#/${slug}` ||
      hashNoQuery.startsWith(`#/${slug}/`) ||
      hashNoQuery === `#${slug}` ||
      path.endsWith(`/${slug}`) ||
      queryPage === slug

    if (matches) return mod.id
  }

  return 'home'
}

export const navigateToPortal = (portalId) => {
  if (typeof window === 'undefined') return
  const allMods = getEnabledPortalModules({ includeHidden: true })
  const target =
    allMods.find((m) => m.id === portalId) ||
    PORTAL_MODULES.find((m) => m.id === portalId) ||
    (String(portalId || '').startsWith('p/')
      ? { id: portalId, hash: `#/${portalId}` }
      : PORTAL_MODULES[0])
  const url = new URL(window.location.href)
  url.searchParams.delete('page')

  // Clean any trailing portal slug in pathname
  for (const mod of PORTAL_MODULES) {
    if (mod.slug && url.pathname.toLowerCase().endsWith(`/${mod.slug}`)) {
      url.pathname = url.pathname.replace(new RegExp(`/${mod.slug}$`, 'i'), '/')
    }
  }

  url.hash = target.hash || ''
  window.history.pushState({}, '', url.toString())
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
