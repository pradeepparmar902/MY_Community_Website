import React, { useEffect, useMemo, useState } from "react";
import {
  extractDriveFileId,
  extractYouTubeId,
  filterGalleryByTags,
  getGalleryItemTags,
  getYouTubeThumb,
  isVideoGalleryItem,
  normalizeMediaImageUrl
} from "./portalLinksApi";
import "./PortalExtras.css";

export default function PortalGalleryView({
  mainConfig,
  galleryTags = [],
  title,
  lang = "en",
  portalLabel = ""
}) {
  const [mediaFilter, setMediaFilter] = useState("all"); // all | photos | videos
  const [activeTag, setActiveTag] = useState("All");
  const [selectedItem, setSelectedItem] = useState(null);

  const matchedItems = useMemo(
    () => filterGalleryByTags(mainConfig, galleryTags),
    [mainConfig, galleryTags]
  );

  const photoCount = useMemo(
    () => matchedItems.filter((g) => !isVideoGalleryItem(g)).length,
    [matchedItems]
  );
  const videoCount = useMemo(
    () => matchedItems.filter((g) => isVideoGalleryItem(g)).length,
    [matchedItems]
  );

  const filteredItems = useMemo(() => {
    return matchedItems.filter((item) => {
      const isVid = isVideoGalleryItem(item);
      if (mediaFilter === "photos" && isVid) return false;
      if (mediaFilter === "videos" && !isVid) return false;
      if (activeTag !== "All") {
        const tags = getGalleryItemTags(item).map((t) => t.toLowerCase());
        if (!tags.includes(activeTag.toLowerCase())) return false;
      }
      return true;
    });
  }, [matchedItems, mediaFilter, activeTag]);

  const navigate = (dir) => {
    if (!selectedItem || filteredItems.length === 0) return;
    const idx = filteredItems.findIndex((i) => i.id === selectedItem.id);
    if (idx === -1) return;
    const nextIdx = (idx + dir + filteredItems.length) % filteredItems.length;
    setSelectedItem(filteredItems[nextIdx]);
  };

  useEffect(() => {
    if (!selectedItem) return;
    const onKey = (e) => {
      if (e.key === "Escape") setSelectedItem(null);
      if (e.key === "ArrowLeft") navigate(-1);
      if (e.key === "ArrowRight") navigate(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedItem, filteredItems]);

  const heading = title || (lang === "gu" ? "ફોટો અને વિડિયો ગેલેરી" : "Photo & Video Gallery");

  if (!galleryTags || galleryTags.length === 0 || matchedItems.length === 0) {
    return (
      <div className="px-wrap">
        <div className="px-empty">
          <div className="px-empty-icon">🖼️</div>
          <h3>{lang === "gu" ? "હજુ કોઈ ફોટો કે વિડિયો ઉપલબ્ધ નથી" : "No Linked Photos or Videos Yet"}</h3>
          <p>
            {galleryTags && galleryTags.length > 0
              ? lang === "gu"
                ? `મુખ્ય ફોટો ગેલેરીમાં "${galleryTags.join(", ")}" ટેગ સાથે ફોટો કે વિડિયો અપલોડ કરો — તે અહીં આપમેળે દેખાશે.`
                : `Upload photos or videos with tag "${galleryTags.join(", ")}" in the main Photo Gallery — they will appear here automatically with zero duplicate storage.`
              : lang === "gu"
              ? "એડમિન પેનલમાંથી આ પેજ માટે ગેલેરી ટેગ પસંદ કરો."
              : "Admin can link gallery tag(s) for this page in the Admin panel."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-wrap">
      <div className="px-header">
        <span className="px-eyebrow">
          {portalLabel ? `${portalLabel} • ` : ""}
          {lang === "gu" ? "ગેલેરી" : "Gallery"}
        </span>
        <h2 className="px-title">{heading}</h2>
        <p className="px-sub">
          {matchedItems.length} {lang === "gu" ? "ફોટો/વિડિયો" : "Items"} •{" "}
          {lang === "gu" ? "ટેગ:" : "Tags:"} {galleryTags.join(", ")}
        </p>
      </div>

      {/* Media Type Pills */}
      <div className="px-pill-row">
        <button
          type="button"
          className={`px-pill${mediaFilter === "all" ? " is-active" : ""}`}
          onClick={() => setMediaFilter("all")}
        >
          {lang === "gu" ? `બધા (${matchedItems.length})` : `All (${matchedItems.length})`}
        </button>
        <button
          type="button"
          className={`px-pill${mediaFilter === "photos" ? " is-active" : ""}`}
          onClick={() => setMediaFilter("photos")}
        >
          📷 {lang === "gu" ? `ફોટો (${photoCount})` : `Photos (${photoCount})`}
        </button>
        <button
          type="button"
          className={`px-pill${mediaFilter === "videos" ? " is-active" : ""}`}
          onClick={() => setMediaFilter("videos")}
        >
          ▶️ {lang === "gu" ? `વિડિયો (${videoCount})` : `Videos (${videoCount})`}
        </button>
      </div>

      {/* Sub-Tag Filter Pills (when multiple tags are linked to this page) */}
      {galleryTags.length > 1 && (
        <div className="px-pill-row">
          {["All", ...galleryTags].map((tag) => (
            <button
              key={tag}
              type="button"
              className={`px-pill is-tag${activeTag === tag ? " is-active" : ""}`}
              onClick={() => setActiveTag(tag)}
            >
              {tag === "All" ? (lang === "gu" ? "બધા ટેગ" : "All Tags") : `#${tag}`}
            </button>
          ))}
        </div>
      )}

      {/* Gallery Grid */}
      {filteredItems.length === 0 ? (
        <div className="px-empty">
          <div className="px-empty-icon">📷</div>
          <h3>{lang === "gu" ? "આ ફિલ્ટરમાં કોઈ મીડિયા નથી" : "No media matches this filter"}</h3>
        </div>
      ) : (
        <div className="px-gallery-grid">
          {filteredItems.map((item) => {
            const isVid = isVideoGalleryItem(item);
            const ytId = extractYouTubeId(item.url);
            const thumb = ytId
              ? item.thumbnail || getYouTubeThumb(ytId)
              : normalizeMediaImageUrl(item.thumbnail || item.url);

            return (
              <div
                key={item.id || item.url}
                className="px-gallery-card"
                onClick={() => setSelectedItem(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedItem(item);
                  }
                }}
              >
                <div className="px-gallery-thumb-box">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={item.title || "Gallery media"}
                      className="px-gallery-thumb"
                      loading="lazy"
                    />
                  ) : (
                    <div
                      style={{
                        width: "100%",
                        height: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#fff",
                        fontSize: "2rem"
                      }}
                    >
                      {isVid ? "🎬" : "🖼️"}
                    </div>
                  )}
                  {isVid && (
                    <div className="px-video-badge">
                      <span className="px-video-play">▶</span>
                    </div>
                  )}
                </div>
                <div className="px-gallery-info">
                  <div className="px-gallery-title">
                    {item.title || (isVid ? "Video" : "Photo")}
                  </div>
                  <div className="px-gallery-meta">
                    <span className="px-tag-chip">{item.category || galleryTags[0]}</span>
                    {item.date && <span>{item.date}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {selectedItem && (
        <div className="px-modal-backdrop" onClick={() => setSelectedItem(null)}>
          <div className="px-lightbox" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="px-modal-close"
              onClick={() => setSelectedItem(null)}
              style={{ zIndex: 10 }}
              aria-label="Close"
            >
              ✕
            </button>

            <div className="px-lightbox-media">
              {filteredItems.length > 1 && (
                <>
                  <button
                    type="button"
                    className="px-lightbox-nav prev"
                    onClick={() => navigate(-1)}
                    aria-label="Previous"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="px-lightbox-nav next"
                    onClick={() => navigate(1)}
                    aria-label="Next"
                  >
                    ›
                  </button>
                </>
              )}

              {(() => {
                const ytId = extractYouTubeId(selectedItem.url);
                if (ytId) {
                  return (
                    <iframe
                      src={`https://www.youtube.com/embed/${ytId}?autoplay=1`}
                      title={selectedItem.title || "YouTube Video"}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  );
                }
                if (isVideoGalleryItem(selectedItem)) {
                  const driveId = extractDriveFileId(selectedItem.url);
                  if (driveId) {
                    return (
                      <iframe
                        src={`https://drive.google.com/file/d/${driveId}/preview`}
                        title={selectedItem.title || "Video"}
                        allow="autoplay"
                        allowFullScreen
                      />
                    );
                  }
                  return <video src={selectedItem.url} controls autoPlay />;
                }
                return (
                  <img
                    src={normalizeMediaImageUrl(selectedItem.url)}
                    alt={selectedItem.title || "Photo"}
                  />
                );
              })()}
            </div>

            <div className="px-lightbox-caption">
              <div>
                <div style={{ fontWeight: 800, fontSize: "0.96rem" }}>
                  {selectedItem.title || "Gallery Item"}
                </div>
                {selectedItem.description && (
                  <div style={{ fontSize: "0.82rem", color: "#cbd5e1", marginTop: 3 }}>
                    {selectedItem.description}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {selectedItem.category && (
                  <span className="px-tag-chip">{selectedItem.category}</span>
                )}
                {selectedItem.date && (
                  <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                    {selectedItem.date}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
