import { useEffect, useState } from 'react'
import '../styles/PortalScaffold.css'
import PortalTeamView from '../components/PortalTeamView'
import PortalGalleryView from '../components/PortalGalleryView'
import PortalLinkSettings from '../components/PortalLinkSettings'
import { usePortalLinks } from '../components/usePortalLinks'
import {
  getStoredAccessRoles,
  getStoredAdminAuth,
  isMasterAdminEmail
} from '../matrimony/matrimonyApi'

const BASE_TABS = [
  { id: 'apply', labelEn: 'Apply / Register', labelGu: 'નવું કાર્ડ અરજી' },
  { id: 'status', labelEn: 'Check Status', labelGu: 'સ્ટેટસ તપાસો' },
  { id: 'card', labelEn: 'Digital ID Preview', labelGu: 'ડિજિટલ કાર્ડ પ્રિવ્યૂ' },
  { id: 'admin', labelEn: 'Admin Setup', labelGu: 'એડમિન સેટઅપ' }
]

export default function ElectionCardPage({ lang = 'en', onBack }) {
  const [activeTab, setActiveTab] = useState('apply')
  const { mainConfig, setMainConfig, linkConfig, portalView } = usePortalLinks('election-card')
  const adminAuth = getStoredAdminAuth()
  const hasElectionAdminAccess = (() => {
    if (!adminAuth?.idToken || !adminAuth?.email) return false
    const cleanEmail = String(adminAuth.email).trim().toLowerCase()
    if (isMasterAdminEmail(cleanEmail)) return true
    const roles = Array.isArray(mainConfig?.access?.roles)
      ? mainConfig.access.roles
      : getStoredAccessRoles()
    const match = (roles || []).find(
      (r) => String(r?.email || '').trim().toLowerCase() === cleanEmail
    )
    return Boolean(
      match &&
        Array.isArray(match.permissions) &&
        (match.permissions.includes('election_card') || match.permissions.includes('all'))
    )
  })()

  useEffect(() => {
    if (portalView === 'team' && linkConfig.showTeam) setActiveTab('team')
    else if (portalView === 'gallery' && linkConfig.showGallery) setActiveTab('gallery')
  }, [portalView, linkConfig.showTeam, linkConfig.showGallery])

  const tabs = [
    ...BASE_TABS.slice(0, 3),
    ...(linkConfig.showTeam
      ? [{ id: 'team', labelEn: '👥 Our Team', labelGu: '👥 અમારી ટીમ' }]
      : []),
    ...(linkConfig.showGallery
      ? [{ id: 'gallery', labelEn: '🖼️ Gallery', labelGu: '🖼️ ગેલેરી' }]
      : []),
    ...(hasElectionAdminAccess ? [BASE_TABS[3]] : [])
  ]

  return (
    <div className="portal-page">
      <div className="portal-container">
        <header className="portal-hero">
          <div className="portal-hero-left">
            <div className="portal-hero-icon">🪪</div>
            <div>
              <h1 className="portal-hero-title">
                {lang === 'en' ? 'Election Card Setup' : 'ચૂંટણી કાર્ડ સેટઅપ'}
              </h1>
              <p className="portal-hero-sub">
                {lang === 'en'
                  ? 'Register community voters, verify membership, and issue QR-enabled digital election ID cards.'
                  : 'સમાજ મતદાર નોંધણી, સભ્ય ચકાસણી અને QR કોડ સાથેનું ડિજિટલ ચૂંટણી કાર્ડ સેટઅપ.'}
              </p>
            </div>
          </div>

          <div className="portal-hero-actions">
            <span className="portal-pill">
              {lang === 'en' ? 'Structure Ready' : 'માળખું તૈયાર છે'}
            </span>
            {onBack && (
              <button type="button" className="portal-btn-secondary" onClick={onBack}>
                ← {lang === 'en' ? 'Back to Home' : 'મુખ્ય પેજ'}
              </button>
            )}
          </div>
        </header>

        <section className="portal-toolbar">
          <div className="portal-tabs">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`portal-tab${activeTab === tab.id ? ' is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {lang === 'en' ? tab.labelEn : tab.labelGu}
              </button>
            ))}
          </div>
        </section>

        {activeTab === 'apply' && (
          <section className="portal-grid">
            <article className="portal-card">
              <div className="portal-card-header">
                <h2 className="portal-card-title">
                  {lang === 'en' ? '1. Member Verification' : '૧. સભ્ય ચકાસણી'}
                </h2>
                <span className="portal-tag">{lang === 'en' ? 'Step 1' : 'પગલું ૧'}</span>
              </div>
              <p className="portal-card-desc">
                {lang === 'en'
                  ? 'Verify voter eligibility using registered mobile number, family head ID, or membership number.'
                  : 'નોંધાયેલ મોબાઇલ નંબર અથવા સભ્ય આઈડી દ્વારા મતદાર પાત્રતાની ચકાસણી.'}
              </p>
            </article>

            <article className="portal-card">
              <div className="portal-card-header">
                <h2 className="portal-card-title">
                  {lang === 'en' ? '2. Photo & Ward Details' : '૨. ફોટો અને વોર્ડ વિગત'}
                </h2>
                <span className="portal-tag">{lang === 'en' ? 'Step 2' : 'પગલું ૨'}</span>
              </div>
              <p className="portal-card-desc">
                {lang === 'en'
                  ? 'Collect passport photo, date of birth, village/ward/zone, and ID proof per election rules.'
                  : 'ચૂંટણી નિયમો મુજબ પાસપોર્ટ ફોટો, જન્મ તારીખ, ગામ/વોર્ડ અને ઓળખ પુરાવો.'}
              </p>
            </article>

            <article className="portal-card">
              <div className="portal-card-header">
                <h2 className="portal-card-title">
                  {lang === 'en' ? '3. Approval & QR Card' : '૩. મંજૂરી અને QR કાર્ડ'}
                </h2>
                <span className="portal-tag">{lang === 'en' ? 'Step 3' : 'પગલું ૩'}</span>
              </div>
              <p className="portal-card-desc">
                {lang === 'en'
                  ? 'Once approved by the election committee, members can download or print their official QR Election Card.'
                  : 'ચૂંટણી સમિતિની મંજૂરી બાદ સભ્યો પોતાનું અધિકૃત QR ચૂંટણી કાર્ડ ડાઉનલોડ કે પ્રિન્ટ કરી શકશે.'}
              </p>
            </article>
          </section>
        )}

        {activeTab === 'status' && (
          <section className="portal-placeholder-box">
            <strong>
              {lang === 'en' ? 'Application Status Lookup Slot' : 'અરજી સ્ટેટસ તપાસ વિભાગ'}
            </strong>
            <p className="portal-card-desc">
              {lang === 'en'
                ? 'Members will enter their Mobile Number or Application ID here to track Pending / Approved / Rejected status.'
                : 'સભ્યો અહીં મોબાઇલ નંબર અથવા અરજી નંબર નાખીને પોતાનું સ્ટેટસ જાણી શકશે.'}
            </p>
          </section>
        )}

        {activeTab === 'card' && (
          <section className="portal-placeholder-box">
            <strong>
              {lang === 'en' ? 'Printable QR Election Card Preview' : 'પ્રિન્ટેબલ QR ચૂંટણી કાર્ડ પ્રિવ્યૂ'}
            </strong>
            <p className="portal-card-desc">
              {lang === 'en'
                ? 'Will render the official community Election ID Card with photo, Voter ID, Ward/Zone, and QR code (PDF download ready).'
                : 'અહીં ફોટો, મતદાર નંબર, વોર્ડ/ઝોન અને QR કોડ સાથેનું ચૂંટણી કાર્ડ પ્રિવ્યૂ અને PDF ડાઉનલોડ ઉપલબ્ધ થશે.'}
            </p>
          </section>
        )}

        {activeTab === 'team' && (
          <PortalTeamView
            mainConfig={mainConfig}
            committeeName={linkConfig.teamCommittee}
            title={linkConfig.teamTitle}
            lang={lang}
            portalLabel={lang === 'en' ? 'Election Card' : 'ચૂંટણી કાર્ડ'}
          />
        )}

        {activeTab === 'gallery' && (
          <PortalGalleryView
            mainConfig={mainConfig}
            galleryTags={linkConfig.galleryTags}
            title={linkConfig.galleryTitle}
            lang={lang}
            portalLabel={lang === 'en' ? 'Election Card' : 'ચૂંટણી કાર્ડ'}
          />
        )}

        {activeTab === 'admin' && (
          <>
            <section className="portal-placeholder-box">
              <strong>
                {lang === 'en' ? 'Election Committee Admin Controls' : 'ચૂંટણી સમિતિ એડમિન કંટ્રોલ'}
              </strong>
              <p className="portal-card-desc">
                {lang === 'en'
                  ? 'Configure voter eligibility rules, wards/zones, approval workflow, voter list Excel/PDF export, and QR verification.'
                  : 'મતદાર પાત્રતાના નિયમો, વોર્ડ/ઝોન, મંજૂરી પ્રક્રિયા અને મતદાર યાદી Excel/PDF એક્સપોર્ટ અહીં સેટ થશે.'}
              </p>
            </section>
            <PortalLinkSettings
              portalId="election-card"
              portalLabel="Election Card"
              mainConfig={mainConfig}
              idToken={adminAuth?.idToken}
              onSaved={(updatedMain) => setMainConfig(updatedMain)}
            />
          </>
        )}
      </div>
    </div>
  )
}
