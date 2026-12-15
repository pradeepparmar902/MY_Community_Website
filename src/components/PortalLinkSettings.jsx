import React, { useEffect, useMemo, useState } from "react";
import {
  getCommitteesSummary,
  getGalleryTagsSummary,
  getPortalLinkConfig,
  savePortalLinkConfig
} from "./portalLinksApi";
import "./PortalExtras.css";

export default function PortalLinkSettings({
  portalId,
  portalLabel = "This Page",
  mainConfig,
  idToken,
  onSaved
}) {
  const initial = useMemo(
    () => getPortalLinkConfig(mainConfig, portalId),
    [mainConfig, portalId]
  );

  const [showTeam, setShowTeam] = useState(initial.showTeam);
  const [teamCommittee, setTeamCommittee] = useState(initial.teamCommittee);
  const [teamTitle, setTeamTitle] = useState(initial.teamTitle);
  const [showGallery, setShowGallery] = useState(initial.showGallery);
  const [galleryTags, setGalleryTags] = useState(initial.galleryTags);
  const [galleryTitle, setGalleryTitle] = useState(initial.galleryTitle);
  const [customTagInput, setCustomTagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    setShowTeam(initial.showTeam);
    setTeamCommittee(initial.teamCommittee);
    setTeamTitle(initial.teamTitle);
    setShowGallery(initial.showGallery);
    setGalleryTags(initial.galleryTags);
    setGalleryTitle(initial.galleryTitle);
  }, [
    initial.showTeam,
    initial.teamCommittee,
    initial.teamTitle,
    initial.showGallery,
    initial.galleryTags.join("|"),
    initial.galleryTitle
  ]);

  const committees = useMemo(() => getCommitteesSummary(mainConfig), [mainConfig]);
  const allTags = useMemo(() => getGalleryTagsSummary(mainConfig), [mainConfig]);

  const toggleTag = (tag) => {
    setGalleryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleAddCustomTag = () => {
    const clean = customTagInput.trim();
    if (!clean) return;
    if (!galleryTags.includes(clean)) {
      setGalleryTags((prev) => [...prev, clean]);
    }
    setCustomTagInput("");
  };

  const handleSave = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const updatedMain = await savePortalLinkConfig(
        portalId,
        {
          showTeam,
          teamCommittee,
          teamTitle,
          showGallery,
          galleryTags,
          galleryTitle
        },
        idToken
      );
      setStatus({ type: "ok", text: "Saved! Team & Gallery links updated (zero duplicate storage)." });
      if (typeof onSaved === "function") onSaved(updatedMain);
    } catch (err) {
      setStatus({ type: "err", text: err?.message || "Failed to save links." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-admin-card">
      <div className="px-admin-head">
        <div>
          <h3>🔗 Link Our Team &amp; Photo Gallery — {portalLabel}</h3>
          <p>
            Connect a committee from the main <strong>Our Team</strong> section and tag(s) from the main{" "}
            <strong>Photo &amp; Video Gallery</strong>. No files or member records are duplicated.
          </p>
        </div>
      </div>

      <div className="px-admin-grid">
        {/* 1. Our Team Committee Linkage */}
        <div className="px-admin-box">
          <label className="px-switch-row">
            <span>👥 Show &quot;Our Team&quot; Tab on {portalLabel}</span>
            <input
              type="checkbox"
              checked={showTeam}
              onChange={(e) => setShowTeam(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: "#e8650a" }}
            />
          </label>

          <div>
            <label className="px-label">Select Team Group / Committee (with Hierarchy)</label>
            <select
              className="px-select"
              value={teamCommittee}
              onChange={(e) => {
                setTeamCommittee(e.target.value);
                if (e.target.value && !showTeam) setShowTeam(true);
              }}
            >
              <option value="">-- Select a Committee --</option>
              {committees.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.count} {c.count === 1 ? "member" : "members"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="px-label">Custom Heading (Optional)</label>
            <input
              type="text"
              className="px-input"
              value={teamTitle}
              onChange={(e) => setTeamTitle(e.target.value)}
              placeholder={`e.g. ${portalLabel} Committee`}
            />
          </div>
        </div>

        {/* 2. Photo & Video Gallery Tag Linkage */}
        <div className="px-admin-box">
          <label className="px-switch-row">
            <span>🖼️ Show &quot;Photo Gallery&quot; Tab on {portalLabel}</span>
            <input
              type="checkbox"
              checked={showGallery}
              onChange={(e) => setShowGallery(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: "#e8650a" }}
            />
          </label>

          <div>
            <label className="px-label">
              Select Gallery Tag(s) ({galleryTags.length} selected)
            </label>
            <div className="px-tag-picker">
              {allTags.length === 0 && galleryTags.length === 0 && (
                <span style={{ fontSize: "0.78rem", color: "#6b7280" }}>
                  No gallery tags found yet. Upload photos/videos in main Photo Gallery or pre-add a tag below.
                </span>
              )}
              {allTags.map((t) => {
                const selected = galleryTags.includes(t.tag);
                return (
                  <button
                    key={t.tag}
                    type="button"
                    className={`px-tag-option${selected ? " is-selected" : ""}`}
                    onClick={() => {
                      toggleTag(t.tag);
                      if (!selected && !showGallery) setShowGallery(true);
                    }}
                  >
                    <span>{selected ? "✓" : "+"}</span>
                    <span>{t.tag}</span>
                    <span style={{ opacity: 0.7, fontSize: "0.72rem" }}>({t.total})</span>
                  </button>
                );
              })}
              {/* Show any custom pre-linked tags that don't have media uploaded yet */}
              {galleryTags
                .filter((tg) => !allTags.some((a) => a.tag === tg))
                .map((tg) => (
                  <button
                    key={tg}
                    type="button"
                    className="px-tag-option is-selected"
                    onClick={() => toggleTag(tg)}
                  >
                    <span>✓</span>
                    <span>{tg}</span>
                    <span style={{ opacity: 0.7, fontSize: "0.72rem" }}>(0)</span>
                  </button>
                ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: 6 }}>
            <input
              type="text"
              className="px-input"
              value={customTagInput}
              onChange={(e) => setCustomTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCustomTag();
                }
              }}
              placeholder="Or pre-link a new tag name (e.g. Meghu Pushp)"
            />
            <button
              type="button"
              onClick={handleAddCustomTag}
              style={{
                padding: "0 12px",
                borderRadius: 9,
                border: "1px solid #d1d5db",
                background: "#fff",
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap"
              }}
            >
              + Add
            </button>
          </div>

          <div>
            <label className="px-label">Custom Gallery Heading (Optional)</label>
            <input
              type="text"
              className="px-input"
              value={galleryTitle}
              onChange={(e) => setGalleryTitle(e.target.value)}
              placeholder={`e.g. ${portalLabel} Photos & Videos`}
            />
          </div>
        </div>
      </div>

      <div className="px-admin-footer">
        <div>
          {status && (
            <span className={`px-status-msg ${status.type}`}>{status.text}</span>
          )}
        </div>
        <button
          type="button"
          className="px-save-btn"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? "Saving..." : "💾 Save Team & Gallery Links"}
        </button>
      </div>
    </div>
  );
}
