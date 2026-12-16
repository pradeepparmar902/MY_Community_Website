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
    badgeEn: 'Admin',
    badgeGu: 'એડમિન'
  }
]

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

export const getEnabledPortalModules = () =>
  PORTAL_MODULES.filter((mod) => isPortalModuleEnabled(mod))

export const resolveActivePortalId = () => {
  if (typeof window === 'undefined') return 'home'

  const hash = (window.location.hash || '').toLowerCase()
  const path = (window.location.pathname || '').toLowerCase()
  const params = new URLSearchParams(window.location.search)
  const queryPage = (params.get('page') || '').toLowerCase()

  const enabled = getEnabledPortalModules()

  for (const mod of enabled) {
    if (!mod.slug) continue
    const slug = mod.slug.toLowerCase()
    const matches =
      hash.startsWith(`#/${slug}`) ||
      hash === `#${slug}` ||
      path.endsWith(`/${slug}`) ||
      queryPage === slug

    if (matches) return mod.id
  }

  return 'home'
}

export const navigateToPortal = (portalId) => {
  if (typeof window === 'undefined') return
  const target = PORTAL_MODULES.find((m) => m.id === portalId) || PORTAL_MODULES[0]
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
