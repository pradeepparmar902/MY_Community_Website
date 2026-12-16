import { useEffect, useState } from "react";
import "../styles/PortalScaffold.css";
import PortalTeamView from "./PortalTeamView";
import PortalGalleryView from "./PortalGalleryView";
import PortalLinkSettings from "./PortalLinkSettings";
import { usePortalLinks } from "./usePortalLinks";
import {
  getStoredAccessRoles,
  getStoredAdminAuth,
  isMasterAdminEmail
} from "../matrimony/matrimonyApi";

/**
 * Reusable Community Portal Page with mandatory Our Team (hierarchy),
 * tag-linked Photo & Video Gallery, and Access-Control-gated Admin Setup.
 */
export default function CommunityPortalScaffoldPage({ config, lang = "en", onBack }) {
  const {
    portalId,
    permissionId,
    icon,
    titleEn,
    titleGu,
    subtitleEn,
    subtitleGu,
    sections = []
  } = config;

  const [activeTab, setActiveTab] = useState(sections[0]?.id || "overview");
  const { mainConfig, setMainConfig, linkConfig, portalView } = usePortalLinks(portalId);
  const [adminAuth, setAdminAuth] = useState(() => getStoredAdminAuth());

  useEffect(() => {
    setActiveTab(sections[0]?.id || "overview");
  }, [portalId]);

  useEffect(() => {
    const syncAuth = () => setAdminAuth(getStoredAdminAuth());
    window.addEventListener("storage", syncAuth);
    return () => window.removeEventListener("storage", syncAuth);
  }, []);

  const hasPageAdminAccess = (() => {
    if (!adminAuth?.idToken || !adminAuth?.email) return false;
    const cleanEmail = String(adminAuth.email).trim().toLowerCase();
    if (isMasterAdminEmail(cleanEmail)) return true;
    const roles = Array.isArray(mainConfig?.access?.roles)
      ? mainConfig.access.roles
      : getStoredAccessRoles();
    const match = (roles || []).find(
      (r) => String(r?.email || "").trim().toLowerCase() === cleanEmail
    );
    return Boolean(
      match &&
        Array.isArray(match.permissions) &&
        (match.permissions.includes(permissionId) || match.permissions.includes("all"))
    );
  })();

  useEffect(() => {
    if (portalView === "team" && linkConfig.showTeam) setActiveTab("team");
    else if (portalView === "gallery" && linkConfig.showGallery) setActiveTab("gallery");
  }, [portalView, linkConfig.showTeam, linkConfig.showGallery]);

  const tabs = [
    ...sections.map((s) => ({
      id: s.id,
      labelEn: s.labelEn,
      labelGu: s.labelGu
    })),
    ...(linkConfig.showTeam
      ? [{ id: "team", labelEn: "👥 Our Team", labelGu: "👥 અમારી ટીમ" }]
      : []),
    ...(linkConfig.showGallery
      ? [{ id: "gallery", labelEn: "🖼️ Gallery", labelGu: "🖼️ ગેલેરી" }]
      : []),
    ...(hasPageAdminAccess
      ? [{ id: "admin", labelEn: "⚙️ Admin Setup", labelGu: "⚙️ એડમિન સેટઅપ" }]
      : [])
  ];

  const activeSection = sections.find((s) => s.id === activeTab);

  return (
    <div className="portal-page">
      <div className="portal-container">
        <header className="portal-hero">
          <div className="portal-hero-left">
            <div className="portal-hero-icon">{icon}</div>
            <div>
              <h1 className="portal-hero-title">{lang === "gu" ? titleGu : titleEn}</h1>
              <p className="portal-hero-sub">{lang === "gu" ? subtitleGu : subtitleEn}</p>
            </div>
          </div>

          <div className="portal-hero-actions">
            <span className="portal-pill">
              {lang === "gu" ? "માળખું તૈયાર છે" : "Structure Ready"}
            </span>
            {onBack && (
              <button type="button" className="portal-btn-secondary" onClick={onBack}>
                ← {lang === "gu" ? "મુખ્ય પેજ" : "Back to Home"}
              </button>
            )}
          </div>
        </header>

        <div className="portal-tabs" role="tablist" aria-label={titleEn}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`portal-tab${activeTab === tab.id ? " is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {lang === "gu" ? tab.labelGu : tab.labelEn}
            </button>
          ))}
        </div>

        {activeSection && (
          <div className="portal-grid">
            {(activeSection.cards || []).map((card, idx) => (
              <section key={idx} className="portal-card">
                <div className="portal-card-icon">{card.icon}</div>
                <h3>{lang === "gu" ? card.titleGu : card.titleEn}</h3>
                <p>{lang === "gu" ? card.descGu : card.descEn}</p>
                {Array.isArray(card.bulletsEn) && card.bulletsEn.length > 0 && (
                  <ul className="portal-list">
                    {(lang === "gu" ? card.bulletsGu || card.bulletsEn : card.bulletsEn).map(
                      (b, i) => (
                        <li key={i}>{b}</li>
                      )
                    )}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}

        {activeTab === "team" && (
          <PortalTeamView
            mainConfig={mainConfig}
            committeeName={linkConfig.teamCommittee}
            title={linkConfig.teamTitle}
            lang={lang}
            portalLabel={lang === "gu" ? titleGu : titleEn}
          />
        )}

        {activeTab === "gallery" && (
          <PortalGalleryView
            mainConfig={mainConfig}
            galleryTags={linkConfig.galleryTags}
            title={linkConfig.galleryTitle}
            lang={lang}
            portalLabel={lang === "gu" ? titleGu : titleEn}
          />
        )}

        {activeTab === "admin" && hasPageAdminAccess && (
          <div>
            <section className="portal-card" style={{ marginBottom: 16 }}>
              <div className="portal-card-icon">⚙️</div>
              <h3>
                {lang === "gu"
                  ? `${titleGu} — એડમિન સેટઅપ`
                  : `${titleEn} — Admin Setup`}
              </h3>
              <p>
                {lang === "gu"
                  ? "આ પેજની માહિતી, નિયમો અને વિભાગો ટૂંક સમયમાં ઉમેરવામાં આવશે. અહીંથી તમે મુખ્ય Our Team અને Photo Gallery આ પેજ સાથે લિંક કરી શકો છો."
                  : "Content management for this page will be added next. You can link a committee from Our Team and media tags from Photo & Video Gallery right now below."}
              </p>
            </section>

            <PortalLinkSettings
              portalId={portalId}
              portalLabel={titleEn}
              mainConfig={mainConfig}
              idToken={adminAuth?.idToken}
              onSaved={(updatedMain) => setMainConfig(updatedMain)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
