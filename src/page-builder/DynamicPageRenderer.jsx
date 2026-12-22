import { useEffect, useMemo, useState } from "react";
import DOMPurify from "dompurify";
import "./pageBuilder.css";
import PortalTeamView from "../components/PortalTeamView";
import PortalGalleryView from "../components/PortalGalleryView";
import FreehandHeroStage, { FREEHAND_PRESETS } from "./FreehandHeroStage";
import { usePortalLinks } from "../components/usePortalLinks";
import {
  extractDriveFileId,
  extractYouTubeId,
  normalizeMediaImageUrl
} from "../components/portalLinksApi";
import { getStoredAdminAuth } from "../matrimony/matrimonyApi";
import {
  canUserEditSpecificDynamicPage,
  loadDynamicPagesStore,
  SECTION_THEMES
} from "./pageBuilderApi";

function pickLang(lang, enVal, guVal) {
  if (lang === "gu") return guVal || enVal || "";
  return enVal || guVal || "";
}

function resolveDocLinks(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return { viewUrl: "", downloadUrl: "" };
  const driveId = extractDriveFileId(url);
  if (driveId) {
    return {
      viewUrl: `https://drive.google.com/file/d/${driveId}/view`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${driveId}`
    };
  }
  return { viewUrl: url, downloadUrl: url };
}

export default function DynamicPageRenderer({
  pageId = "",
  pageSlug = "",
  previewPage = null,
  lang = "en",
  onBack = null,
  onOpenBuilder = null,
  onUpdateSection = null,
  onRequestAddHeroImage = null
}) {
  const [store, setStore] = useState({ pages: [] });
  const [loading, setLoading] = useState(!previewPage);
  const [activeTab, setActiveTab] = useState("main");
  const [openFaqIds, setOpenFaqIds] = useState({});
  const [lightboxImg, setLightboxImg] = useState("");
  const [adminAuth, setAdminAuth] = useState(() => getStoredAdminAuth());

  useEffect(() => {
    if (previewPage) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    loadDynamicPagesStore(adminAuth?.idToken || "").then((data) => {
      if (!mounted) return;
      setStore(data);
      setLoading(false);
    });
    const reload = () => {
      loadDynamicPagesStore(getStoredAdminAuth()?.idToken || "").then((data) => {
        if (mounted) setStore(data);
      });
    };
    window.addEventListener("dynamic-pages-updated", reload);
    return () => {
      mounted = false;
      window.removeEventListener("dynamic-pages-updated", reload);
    };
  }, [pageId, pageSlug, Boolean(previewPage)]);

  useEffect(() => {
    const syncAuth = () => setAdminAuth(getStoredAdminAuth());
    window.addEventListener("storage", syncAuth);
    window.addEventListener("trust-auth-changed", syncAuth);
    return () => {
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("trust-auth-changed", syncAuth);
    };
  }, []);

  const page = useMemo(() => {
    if (previewPage) return previewPage;
    const list = Array.isArray(store?.pages) ? store.pages : [];
    if (pageId) {
      const byId = list.find((p) => p.id === pageId);
      if (byId) return byId;
    }
    if (pageSlug) {
      const clean = String(pageSlug).trim().toLowerCase();
      return (
        list.find((p) => String(p.slug || "").toLowerCase() === clean) ||
        list.find((p) => String(p.id || "").toLowerCase() === clean) ||
        null
      );
    }
    return null;
  }, [previewPage, store?.pages, pageId, pageSlug]);

  const effectivePortalId = page?.id || pageId || pageSlug || "dynamic-page";
  const { mainConfig, linkConfig, portalView } = usePortalLinks(effectivePortalId);

  const canEdit = useMemo(
    () => (page ? canUserEditSpecificDynamicPage(page, adminAuth, mainConfig) : false),
    [page, adminAuth, mainConfig]
  );

  // Extract optional sub-tabs defined on sections (`tabGroup`)
  const visibleSections = useMemo(
    () => (Array.isArray(page?.sections) ? page.sections.filter((s) => s && s.visible !== false) : []),
    [page?.sections]
  );

  const customTabs = useMemo(() => {
    const map = new Map();
    visibleSections.forEach((sec) => {
      const key = String(sec.tabGroup || "").trim();
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, {
          id: `tab:${key}`,
          groupKey: key,
          labelEn: key,
          labelGu: String(sec.tabGroupGu || "").trim() || key
        });
      }
    });
    return Array.from(map.values());
  }, [visibleSections]);

  useEffect(() => {
    setActiveTab("main");
  }, [effectivePortalId]);

  useEffect(() => {
    if (portalView === "team" && linkConfig.showTeam) setActiveTab("team");
    else if (portalView === "gallery" && linkConfig.showGallery) setActiveTab("gallery");
  }, [portalView, linkConfig.showTeam, linkConfig.showGallery]);

  if (loading) {
    return (
      <div className="dpb-page-wrap">
        <div className="dpb-container" style={{ textAlign: "center", paddingTop: 64, color: "#64748b" }}>
          Loading page...
        </div>
      </div>
    );
  }

  if (!page || (page.status === "draft" && !canEdit && !previewPage) || (page.adminOnly && !canEdit && !previewPage)) {
    return (
      <div className="dpb-page-wrap">
        <div className="dpb-container">
          <div className="dpb-panel" style={{ maxWidth: 540, margin: "48px auto", textAlign: "center", padding: 32 }}>
            <div style={{ fontSize: "2.5rem", marginBottom: 10 }}>📄</div>
            <h2 style={{ margin: "0 0 8px", color: "#0f2d3a" }}>
              {lang === "gu" ? "પેજ ઉપલબ્ધ નથી" : "Page Not Available"}
            </h2>
            <p style={{ margin: "0 0 18px", color: "#64748b", fontSize: "0.9rem" }}>
              {lang === "gu"
                ? "આ પેજ હાલમાં ડ્રાફ્ટમાં છે અથવા અસ્તિત્વમાં નથી."
                : "This page is currently in draft mode or does not exist."}
            </p>
            {onBack && (
              <button type="button" className="dpb-btn dpb-btn-primary" onClick={onBack}>
                ← {lang === "gu" ? "મુખ્ય પેજ" : "Back to Home"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const pageTitle = pickLang(lang, page.titleEn || page.labelEn, page.titleGu || page.labelGu);

  const handleShareWhatsApp = () => {
    const shareUrl = window.location.href;
    const text = `*${pageTitle}*\n${pickLang(lang, page.subtitleEn, page.subtitleGu)}\n\n👉 ${shareUrl}`.trim();
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  // Sections to display when `activeTab` is 'main' or a specific `tab:<group>`
  const sectionsToRender = visibleSections.filter((sec) => {
    if (sec.type === "hero" && !sec.tabGroup) return activeTab === "main" || activeTab.startsWith("tab:");
    const grp = String(sec.tabGroup || "").trim();
    if (activeTab === "main") {
      if (customTabs.length === 0) return true;
      // Show ungrouped sections + first tab group by default so page is never empty
      return !grp || grp === customTabs[0]?.groupKey;
    }
    if (activeTab.startsWith("tab:")) {
      const wanted = activeTab.slice(4);
      return grp === wanted;
    }
    return false;
  });

  const renderSection = (sec) => {
    const themeObj = SECTION_THEMES.find((t) => t.id === sec.theme) || SECTION_THEMES[0];
    const padClass = `pad-${sec.padding || "normal"}`;
    const isCenter = sec.align === "center";

    if (sec.type === "hero") {
      const badge = pickLang(lang, sec.badgeEn, sec.badgeGu);
      const title = pickLang(lang, sec.titleEn, sec.titleGu);
      const sub = pickLang(lang, sec.subtitleEn, sec.subtitleGu);
      const pBtn = pickLang(lang, sec.primaryBtnTextEn, sec.primaryBtnTextGu);
      const sBtn = pickLang(lang, sec.secondaryBtnTextEn, sec.secondaryBtnTextGu);
      const imgUrl = normalizeMediaImageUrl(sec.imageUrl);
      const isStudioPreviewEditable = Boolean(previewPage && onUpdateSection);

      if (
        sec.layout === "freehand" ||
        (isStudioPreviewEditable && (!sec.layout || sec.layout === "centered"))
      ) {
        return (
          <FreehandHeroStage
            key={sec.id}
            sec={sec}
            lang={lang}
            editable={isStudioPreviewEditable}
            onUpdate={
              isStudioPreviewEditable ? (patch) => onUpdateSection(sec.id, patch) : null
            }
            onRequestAddImage={
              isStudioPreviewEditable && onRequestAddHeroImage
                ? (onAdded) => onRequestAddHeroImage(sec, onAdded)
                : null
            }
          />
        );
      }

      const activateFreehandBtn = isStudioPreviewEditable ? (
        <button
          type="button"
          className="dpb-fh-enable-float"
          onClick={() => {
            const preset =
              sec.layout === "split_left" && imgUrl
                ? FREEHAND_PRESETS.logo_left
                : sec.layout === "split_right" && imgUrl
                  ? FREEHAND_PRESETS.logo_right
                  : FREEHAND_PRESETS.centered_stack;
            onUpdateSection(sec.id, {
              layout: "freehand",
              freehandHeight: sec.freehandHeight || preset.height,
              freehandPos: sec.freehandPos || JSON.parse(JSON.stringify(preset.pos))
            });
          }}
        >
          ✋ Enable Freehand Drag &amp; Position
        </button>
      ) : null;

      if (sec.layout === "cover") {
        const op = typeof sec.overlayOpacity === "number" ? sec.overlayOpacity : 0.6;
        return (
          <section
            key={sec.id}
            className="dpb-hero"
            style={{ background: themeObj.bg, color: "#ffffff" }}
          >
            {activateFreehandBtn}
            <div
              className="dpb-hero-cover"
              style={{
                minHeight: Number(sec.minHeight) || 300,
                backgroundImage: imgUrl ? `url("${imgUrl}")` : undefined,
                textAlign: isCenter ? "center" : "left"
              }}
            >
              <div
                className="dpb-hero-overlay"
                style={{
                  background: imgUrl
                    ? `linear-gradient(135deg, rgba(15, 45, 58, ${op}), rgba(15, 23, 42, ${Math.max(
                        0.3,
                        op - 0.15
                      )}))`
                    : themeObj.bg
                }}
              />
              <div
                className="dpb-hero-inner"
                style={isCenter ? { display: "flex", flexDirection: "column", alignItems: "center" } : undefined}
              >
                {badge && <div className="dpb-hero-badge">{badge}</div>}
                {title && <h1 className="dpb-hero-title">{title}</h1>}
                {sub && <p className="dpb-hero-sub">{sub}</p>}
                {(pBtn || sBtn) && (
                  <div className="dpb-hero-btns" style={isCenter ? { justifyContent: "center" } : undefined}>
                    {pBtn && sec.primaryBtnUrl && (
                      <a
                        href={sec.primaryBtnUrl}
                        target={sec.primaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                        rel="noopener noreferrer"
                        className="dpb-btn dpb-btn-primary"
                      >
                        {pBtn}
                      </a>
                    )}
                    {sBtn && sec.secondaryBtnUrl && (
                      <a
                        href={sec.secondaryBtnUrl}
                        target={sec.secondaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                        rel="noopener noreferrer"
                        className="dpb-btn dpb-btn-outline"
                      >
                        {sBtn}
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      }

      if ((sec.layout === "split_right" || sec.layout === "split_left") && imgUrl) {
        const textCol = (
          <div>
            {badge && <div className="dpb-hero-badge">{badge}</div>}
            {title && <h1 className="dpb-hero-title">{title}</h1>}
            {sub && <p className="dpb-hero-sub">{sub}</p>}
            {(pBtn || sBtn) && (
              <div className="dpb-hero-btns">
                {pBtn && sec.primaryBtnUrl && (
                  <a
                    href={sec.primaryBtnUrl}
                    target={sec.primaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-primary"
                  >
                    {pBtn}
                  </a>
                )}
                {sBtn && sec.secondaryBtnUrl && (
                  <a
                    href={sec.secondaryBtnUrl}
                    target={sec.secondaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-outline"
                  >
                    {sBtn}
                  </a>
                )}
              </div>
            )}
          </div>
        );
        const imgCol = (
          <div className="dpb-hero-img-box">
            <img
              src={imgUrl}
              alt={title || "Hero"}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              onClick={() => {
                if (!isStudioPreviewEditable) setLightboxImg(imgUrl);
              }}
            />
          </div>
        );
        return (
          <section
            key={sec.id}
            className="dpb-hero"
            style={{ background: themeObj.bg, color: themeObj.text, border: `1px solid ${themeObj.border}` }}
          >
            {activateFreehandBtn}
            <div className={`dpb-hero-split${sec.layout === "split_left" ? " is-left" : ""}`}>
              {sec.layout === "split_left" ? (
                <>
                  {imgCol}
                  {textCol}
                </>
              ) : (
                <>
                  {textCol}
                  {imgCol}
                </>
              )}
            </div>
          </section>
        );
      }

      // Centered / clean hero (supports optional centered portrait/card/banner image!)
      const centeredLayout = sec.layout === "centered" || isCenter || !sec.layout;
      const heroShape = sec.heroImageShape || "portrait";
      return (
        <section
          key={sec.id}
          className="dpb-hero"
          style={{
            background: themeObj.bg,
            color: themeObj.text,
            border: `1px solid ${themeObj.border}`,
            padding: "32px 28px",
            textAlign: centeredLayout ? "center" : "left"
          }}
        >
          {activateFreehandBtn}
          <div
            style={
              centeredLayout
                ? { maxWidth: 820, margin: "0 auto", display: "flex", flexDirection: "column", alignItems: "center" }
                : undefined
            }
          >
            {badge && <div className="dpb-hero-badge">{badge}</div>}
            {(imgUrl || (Array.isArray(sec.extraImages) && sec.extraImages.length > 0)) && (
              <div
                className={`dpb-hero-centered-media shape-${heroShape}`}
                style={{
                  gap: 14,
                  flexWrap: "wrap",
                  justifyContent: centeredLayout ? "center" : "flex-start"
                }}
              >
                {imgUrl && (
                  <img
                    src={imgUrl}
                    alt={title || "Hero"}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    style={{ cursor: "default" }}
                  />
                )}
                {(Array.isArray(sec.extraImages) ? sec.extraImages : []).map((ex, i) => {
                  const exUrl = normalizeMediaImageUrl(ex?.url);
                  if (!exUrl) return null;
                  return (
                    <img
                      key={ex.id || i}
                      src={exUrl}
                      alt={title || `Hero ${i + 2}`}
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      style={{ cursor: "default" }}
                    />
                  );
                })}
              </div>
            )}
            {title && <h1 className="dpb-hero-title">{title}</h1>}
            {sub && <p className="dpb-hero-sub">{sub}</p>}
            {(pBtn || sBtn) && (
              <div className="dpb-hero-btns">
                {pBtn && sec.primaryBtnUrl && (
                  <a
                    href={sec.primaryBtnUrl}
                    target={sec.primaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-primary"
                  >
                    {pBtn}
                  </a>
                )}
                {sBtn && sec.secondaryBtnUrl && (
                  <a
                    href={sec.secondaryBtnUrl}
                    target={sec.secondaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-outline"
                  >
                    {sBtn}
                  </a>
                )}
              </div>
            )}
          </div>
        </section>
      );
    }

    const heading = pickLang(lang, sec.headingEn, sec.headingGu);
    const subheading = pickLang(lang, sec.subheadingEn, sec.subheadingGu);

    return (
      <section
        key={sec.id}
        className={`dpb-sec ${padClass}`}
        style={{
          background: themeObj.bg,
          color: themeObj.text,
          borderColor: themeObj.border
        }}
      >
        {(heading || subheading) && (
          <div className={`dpb-sec-head${isCenter ? " is-center" : ""}`}>
            {heading && <h2 className="dpb-sec-title">{heading}</h2>}
            {subheading && <p className="dpb-sec-sub">{subheading}</p>}
          </div>
        )}

        {/* RICH TEXT */}
        {sec.type === "richtext" && (
          <div
            className="dpb-richtext-body"
            style={{ textAlign: isCenter ? "center" : "left" }}
            dangerouslySetInnerHTML={{
              __html: DOMPurify.sanitize(pickLang(lang, sec.htmlEn, sec.htmlGu) || "")
            }}
          />
        )}

        {/* IMAGE + TEXT / BANNER */}
        {sec.type === "image_text" && (() => {
          const imgUrl = normalizeMediaImageUrl(sec.imageUrl);
          const title = pickLang(lang, sec.titleEn, sec.titleGu);
          const body = pickLang(lang, sec.bodyEn, sec.bodyGu);
          const caption = pickLang(lang, sec.captionEn, sec.captionGu);
          const btnLbl = pickLang(lang, sec.btnTextEn, sec.btnTextGu);

          const mediaEl = imgUrl ? (
            <div>
              <div
                className={`dpb-imgtext-media${sec.imageRounded !== false ? " is-rounded" : ""}`}
                style={{
                  aspectRatio: sec.aspectRatio && sec.aspectRatio !== "auto" ? sec.aspectRatio : undefined
                }}
              >
                <img
                  src={imgUrl}
                  alt={sec.imageAlt || title || "Section image"}
                  onClick={() => setLightboxImg(imgUrl)}
                />
              </div>
              {caption && (
                <div style={{ fontSize: "0.78rem", opacity: 0.78, marginTop: 6, textAlign: "center" }}>
                  {caption}
                </div>
              )}
            </div>
          ) : null;

          const textEl = (title || body || btnLbl) ? (
            <div style={{ textAlign: isCenter ? "center" : "left" }}>
              {title && (
                <h3 style={{ margin: "0 0 10px", fontSize: "1.35rem", fontWeight: 800 }}>
                  {title}
                </h3>
              )}
              {body && (
                <div
                  style={{ fontSize: "0.95rem", lineHeight: 1.68, opacity: 0.92, whiteSpace: "pre-line" }}
                >
                  {body}
                </div>
              )}
              {btnLbl && sec.btnUrl && (
                <div style={{ marginTop: 16 }}>
                  <a
                    href={sec.btnUrl}
                    target={sec.btnUrl.startsWith("#") ? "_self" : "_blank"}
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-primary"
                  >
                    {btnLbl}
                  </a>
                </div>
              )}
            </div>
          ) : null;

          if (sec.layout === "banner" || sec.layout === "top" || !textEl || !mediaEl) {
            return (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {mediaEl}
                {textEl}
              </div>
            );
          }

          return (
            <div className={`dpb-imgtext-grid${sec.layout === "right" ? " is-right" : ""}`}>
              {sec.layout === "right" ? (
                <>
                  {textEl}
                  {mediaEl}
                </>
              ) : (
                <>
                  {mediaEl}
                  {textEl}
                </>
              )}
            </div>
          );
        })()}

        {/* CARDS GRID */}
        {sec.type === "cards" && (
          <div className={`dpb-cards-grid cols-${sec.columns || 2}`}>
            {(sec.items || []).map((c, idx) => {
              const cImg = normalizeMediaImageUrl(c.imageUrl);
              const cTitle = pickLang(lang, c.titleEn, c.titleGu);
              const cDesc = pickLang(lang, c.descEn, c.descGu);
              const bullets =
                lang === "gu" && Array.isArray(c.bulletsGu) && c.bulletsGu.filter(Boolean).length > 0
                  ? c.bulletsGu.filter(Boolean)
                  : (c.bulletsEn || []).filter(Boolean);
              const cBtn = pickLang(lang, c.btnTextEn, c.btnTextGu);

              return (
                <article key={c.id || idx} className="dpb-card-item">
                  {cImg && (
                    <div className="dpb-card-photo">
                      <img src={cImg} alt={cTitle} onClick={() => setLightboxImg(cImg)} />
                    </div>
                  )}
                  <div className="dpb-card-body">
                    {!cImg && c.icon && <div className="dpb-card-icon">{c.icon}</div>}
                    {cTitle && <h3>{cTitle}</h3>}
                    {cDesc && <p>{cDesc}</p>}
                    {bullets.length > 0 && (
                      <ul className="dpb-card-bullets">
                        {bullets.map((b, bIdx) => (
                          <li key={bIdx}>{b}</li>
                        ))}
                      </ul>
                    )}
                    {cBtn && c.btnUrl && (
                      <div style={{ marginTop: "auto", paddingTop: 8 }}>
                        <a
                          href={c.btnUrl}
                          target={c.btnUrl.startsWith("#") ? "_self" : "_blank"}
                          rel="noopener noreferrer"
                          className="dpb-btn dpb-btn-outline"
                          style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                        >
                          {cBtn} →
                        </a>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* IMPACT STATS */}
        {sec.type === "stats" && (
          <div className="dpb-stats-grid">
            {(sec.items || []).map((st, idx) => (
              <div key={st.id || idx} className="dpb-stat-box">
                {st.icon && <div style={{ fontSize: "1.6rem" }}>{st.icon}</div>}
                <div className="dpb-stat-num">{st.value}</div>
                <div className="dpb-stat-lbl">{pickLang(lang, st.labelEn, st.labelGu)}</div>
              </div>
            ))}
          </div>
        )}

        {/* MEDIA SHOWCASE (VIDEOS & PHOTOS) */}
        {sec.type === "media_showcase" && (
          <div className={`dpb-cards-grid cols-${sec.columns || 3}`}>
            {(sec.items || []).filter((m) => m.url).map((m, idx) => {
              const ytId = extractYouTubeId(m.url);
              const isYt = m.mediaType === "youtube" || Boolean(ytId);
              const imgUrl = isYt ? "" : normalizeMediaImageUrl(m.url);
              const mTitle = pickLang(lang, m.titleEn, m.titleGu);
              return (
                <div key={m.id || idx} className="dpb-media-card">
                  <div className="dpb-media-frame">
                    {isYt && ytId ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}`}
                        title={mTitle || "Video"}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <img
                        src={imgUrl}
                        alt={mTitle || "Photo"}
                        style={{ cursor: "zoom-in" }}
                        onClick={() => setLightboxImg(imgUrl)}
                      />
                    )}
                  </div>
                  {mTitle && (
                    <div style={{ padding: "10px 12px", fontSize: "0.86rem", fontWeight: 700 }}>
                      {mTitle}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* PDF / DOCUMENTS */}
        {sec.type === "documents" && (
          <div className="dpb-docs-list">
            {(sec.items || []).map((doc, idx) => {
              const dTitle = pickLang(lang, doc.titleEn, doc.titleGu);
              const dDesc = pickLang(lang, doc.descEn, doc.descGu);
              const { viewUrl, downloadUrl } = resolveDocLinks(doc.fileUrl);
              return (
                <div key={doc.id || idx} className="dpb-doc-row">
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start", minWidth: 0 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: "#fef2f2",
                        color: "#dc2626",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "1.2rem",
                        flexShrink: 0
                      }}
                    >
                      📄
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.92rem", color: "#0f2d3a" }}>
                        {dTitle || "Document"}
                      </div>
                      {dDesc && (
                        <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: 2 }}>
                          {dDesc}
                        </div>
                      )}
                      {doc.date && (
                        <div style={{ fontSize: "0.72rem", color: "#94a3b8", marginTop: 2 }}>
                          📅 {doc.date}
                        </div>
                      )}
                    </div>
                  </div>
                  {viewUrl ? (
                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                      <a
                        href={viewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dpb-btn dpb-btn-outline"
                        style={{ padding: "6px 10px", fontSize: "0.76rem" }}
                      >
                        👁️ View
                      </a>
                      <a
                        href={downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dpb-btn dpb-btn-primary"
                        style={{ padding: "6px 10px", fontSize: "0.76rem" }}
                      >
                        ⬇️ PDF
                      </a>
                    </div>
                  ) : (
                    <span style={{ fontSize: "0.74rem", color: "#94a3b8", fontWeight: 600 }}>
                      Coming Soon
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TIMELINE OR FAQ ACCORDION */}
        {sec.type === "timeline_faq" && (
          sec.mode === "faq" ? (
            <div className="dpb-faq-list">
              {(sec.items || []).map((it, idx) => {
                const key = it.id || `${sec.id}_${idx}`;
                const isOpen = openFaqIds[key] ?? idx === 0;
                return (
                  <div key={key} className="dpb-faq-item">
                    <button
                      type="button"
                      className="dpb-faq-q"
                      onClick={() => setOpenFaqIds((p) => ({ ...p, [key]: !isOpen }))}
                    >
                      <span>{pickLang(lang, it.titleEn, it.titleGu)}</span>
                      <span style={{ color: "#e8650a" }}>{isOpen ? "▲" : "▼"}</span>
                    </button>
                    {isOpen && (
                      <div className="dpb-faq-a" style={{ whiteSpace: "pre-line" }}>
                        {pickLang(lang, it.descEn, it.descGu)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="dpb-timeline">
              {(sec.items || []).map((it, idx) => (
                <div key={it.id || idx} className="dpb-tl-item">
                  <div className="dpb-tl-dot" />
                  {it.tag && (
                    <span
                      style={{
                        display: "inline-block",
                        fontSize: "0.7rem",
                        fontWeight: 800,
                        padding: "2px 9px",
                        borderRadius: 999,
                        background: "#fff7ed",
                        color: "#c2410c",
                        border: "1px solid #fed7aa",
                        marginBottom: 6
                      }}
                    >
                      {it.tag}
                    </span>
                  )}
                  <h4 style={{ margin: "0 0 4px", fontSize: "0.98rem", color: "#0f2d3a" }}>
                    {pickLang(lang, it.titleEn, it.titleGu)}
                  </h4>
                  <p style={{ margin: 0, fontSize: "0.86rem", color: "#475569", lineHeight: 1.58, whiteSpace: "pre-line" }}>
                    {pickLang(lang, it.descEn, it.descGu)}
                  </p>
                </div>
              ))}
            </div>
          )
        )}

        {/* CALL TO ACTION / WHATSAPP BANNER */}
        {sec.type === "cta" && (() => {
          const cTitle = pickLang(lang, sec.titleEn, sec.titleGu);
          const cSub = pickLang(lang, sec.subtitleEn, sec.subtitleGu);
          const pBtn = pickLang(lang, sec.primaryBtnTextEn, sec.primaryBtnTextGu);
          const cleanDigits = String(sec.whatsappPhone || "").replace(/\D/g, "");
          const waHref = cleanDigits
            ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(sec.whatsappMessage || "")}`
            : "";

          return (
            <div style={{ textAlign: isCenter ? "center" : "left" }}>
              {cTitle && (
                <h2 style={{ margin: "0 0 6px", fontSize: "1.45rem", fontWeight: 800 }}>
                  {cTitle}
                </h2>
              )}
              {cSub && (
                <p style={{ margin: "0 auto 16px", fontSize: "0.95rem", opacity: 0.9, maxWidth: 680 }}>
                  {cSub}
                </p>
              )}
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  justifyContent: isCenter ? "center" : "flex-start"
                }}
              >
                {pBtn && sec.primaryBtnUrl && (
                  <a
                    href={sec.primaryBtnUrl}
                    target={sec.primaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-primary"
                  >
                    {pBtn}
                  </a>
                )}
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-whatsapp"
                  >
                    💬 {lang === "gu" ? "WhatsApp પર સંપર્ક કરો" : "Connect on WhatsApp"}
                  </a>
                )}
              </div>
            </div>
          );
        })()}
      </section>
    );
  };

  return (
    <div className="dpb-page-wrap">
      <div className="dpb-container" style={previewPage ? { padding: "8px 4px 24px" } : undefined}>
        {/* TOP NAVIGATION & ACTION BAR */}
        <div className="dpb-page-nav">
          <div className="dpb-nav-tabs">
            {customTabs.length === 0 ? (
              <button
                type="button"
                className={`dpb-nav-tab${activeTab === "main" ? " is-active" : ""}`}
                onClick={() => setActiveTab("main")}
              >
                {page.icon || "📄"} {pageTitle}
              </button>
            ) : (
              customTabs.map((t, idx) => {
                const isAct = activeTab === t.id || (activeTab === "main" && idx === 0);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`dpb-nav-tab${isAct ? " is-active" : ""}`}
                    onClick={() => setActiveTab(t.id)}
                  >
                    {lang === "gu" ? t.labelGu : t.labelEn}
                  </button>
                );
              })
            )}

            {linkConfig.showTeam && (
              <button
                type="button"
                className={`dpb-nav-tab${activeTab === "team" ? " is-active" : ""}`}
                onClick={() => setActiveTab("team")}
              >
                👥 {lang === "gu" ? "અમારી ટીમ" : "Our Team"}
              </button>
            )}

            {linkConfig.showGallery && (
              <button
                type="button"
                className={`dpb-nav-tab${activeTab === "gallery" ? " is-active" : ""}`}
                onClick={() => setActiveTab("gallery")}
              >
                🖼️ {lang === "gu" ? "ગેલેરી" : "Gallery"}
              </button>
            )}
          </div>

          {!previewPage && (
            <div className="dpb-nav-actions">
              {page.status === "draft" && (
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "#fef3c7",
                    color: "#92400e"
                  }}
                >
                  DRAFT
                </span>
              )}
              <button
                type="button"
                className="dpb-btn dpb-btn-whatsapp"
                style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                onClick={handleShareWhatsApp}
              >
                💬 {lang === "gu" ? "શેર" : "Share"}
              </button>
              {canEdit && onOpenBuilder && (
                <button
                  type="button"
                  className="dpb-btn dpb-btn-primary"
                  style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                  onClick={() => onOpenBuilder(page.id)}
                >
                  🧩 {lang === "gu" ? "પેજ એડિટ કરો" : "Edit Page & Sections"}
                </button>
              )}
              {onBack && (
                <button
                  type="button"
                  className="dpb-btn dpb-btn-outline"
                  style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                  onClick={onBack}
                >
                  ← {lang === "gu" ? "મુખ્ય પેજ" : "Home"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* MAIN DYNAMIC SECTIONS */}
        {(activeTab === "main" || activeTab.startsWith("tab:")) && (
          <div className="dpb-sections-stack">
            {sectionsToRender.length === 0 ? (
              <div className="dpb-panel" style={{ textAlign: "center", padding: 36, color: "#64748b" }}>
                {lang === "gu"
                  ? "આ પેજમાં હજુ કોઈ વિભાગ ઉમેરવામાં આવ્યો નથી."
                  : "No visible sections added to this page yet."}
              </div>
            ) : (
              sectionsToRender.map(renderSection)
            )}
          </div>
        )}

        {/* MANDATORY LINKED OUR TEAM HIERARCHY */}
        {activeTab === "team" && (
          <PortalTeamView
            mainConfig={mainConfig}
            committeeName={linkConfig.teamCommittee}
            title={linkConfig.teamTitle}
            lang={lang}
            portalLabel={pageTitle}
          />
        )}

        {/* MANDATORY LINKED PHOTO & VIDEO GALLERY */}
        {activeTab === "gallery" && (
          <PortalGalleryView
            mainConfig={mainConfig}
            galleryTags={linkConfig.galleryTags}
            title={linkConfig.galleryTitle}
            lang={lang}
            portalLabel={pageTitle}
          />
        )}
      </div>

      {/* IMAGE ZOOM LIGHTBOX */}
      {lightboxImg && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.88)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20
          }}
          onClick={() => setLightboxImg("")}
        >
          <img
            src={lightboxImg}
            alt="Zoomed"
            style={{
              maxWidth: "94vw",
              maxHeight: "90vh",
              borderRadius: 12,
              boxShadow: "0 20px 50px rgba(0,0,0,0.45)"
            }}
          />
        </div>
      )}
    </div>
  );
}
