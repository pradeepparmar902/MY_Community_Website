import React, { useRef, useState } from "react";
import { normalizeMediaImageUrl } from "../components/portalLinksApi";
import { SECTION_THEMES } from "./pageBuilderApi";

export const FREEHAND_PRESETS = {
  centered_stack: {
    label: "⬌ Centered Stack",
    height: 330,
    pos: {
      badge: { x: 50, y: 14, align: "center", scale: 100 },
      image: { x: 50, y: 42, size: 120, shape: "circle" },
      title: { x: 50, y: 69, align: "center", width: 82, scale: 100 },
      subtitle: { x: 50, y: 85, align: "center", width: 76, scale: 100 },
      buttons: { x: 50, y: 94, align: "center" }
    }
  },
  logo_left: {
    label: "⬅ Logo Left + Text Right",
    height: 290,
    pos: {
      badge: { x: 57, y: 20, align: "left", scale: 100 },
      image: { x: 14, y: 50, size: 132, shape: "circle" },
      title: { x: 57, y: 47, align: "left", width: 66, scale: 100 },
      subtitle: { x: 57, y: 74, align: "left", width: 66, scale: 100 },
      buttons: { x: 57, y: 90, align: "left" }
    }
  },
  logo_right: {
    label: "➡ Text Left + Logo Right",
    height: 290,
    pos: {
      badge: { x: 43, y: 20, align: "left", scale: 100 },
      image: { x: 86, y: 50, size: 132, shape: "circle" },
      title: { x: 43, y: 47, align: "left", width: 66, scale: 100 },
      subtitle: { x: 43, y: 74, align: "left", width: 66, scale: 100 },
      buttons: { x: 43, y: 90, align: "left" }
    }
  }
};

export function normalizeFreehandPos(rawPos, hasImage = true) {
  const base = hasImage
    ? FREEHAND_PRESETS.centered_stack.pos
    : {
        badge: { x: 50, y: 22, align: "center", scale: 100 },
        image: { x: 15, y: 50, size: 120, shape: "circle" },
        title: { x: 50, y: 48, align: "center", width: 82, scale: 100 },
        subtitle: { x: 50, y: 74, align: "center", width: 76, scale: 100 },
        buttons: { x: 50, y: 90, align: "center" }
      };
  const src = rawPos && typeof rawPos === "object" ? rawPos : {};
  return {
    badge: { ...base.badge, ...(src.badge || {}) },
    image: { ...base.image, ...(src.image || {}) },
    title: { ...base.title, ...(src.title || {}) },
    subtitle: { ...base.subtitle, ...(src.subtitle || {}) },
    buttons: { ...base.buttons, ...(src.buttons || {}) }
  };
}

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

const ELEMENT_LABELS = {
  badge: "🏷️ Top Badge",
  image: "🖼️ Logo / Image",
  title: "🔤 Main Heading",
  subtitle: "📝 Subtitle Text",
  buttons: "🔘 Action Buttons"
};

export default function FreehandHeroStage({
  sec,
  lang = "en",
  editable = false,
  onUpdate = null,
  onImageClick = null
}) {
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const [selectedKey, setSelectedKey] = useState("image");
  const [activeDragKey, setActiveDragKey] = useState("");
  const [snapGuide, setSnapGuide] = useState({ x: false, y: false });
  const [cleanPreviewInEdit, setCleanPreviewInEdit] = useState(false);

  const themeObj = SECTION_THEMES.find((t) => t.id === sec.theme) || SECTION_THEMES[0];
  const pick = (en, gu) => (lang === "gu" && String(gu || "").trim() ? gu : en || gu || "");

  const badge = pick(sec.badgeEn, sec.badgeGu);
  const title = pick(sec.titleEn, sec.titleGu);
  const sub = pick(sec.subtitleEn, sec.subtitleGu);
  const pBtn = pick(sec.primaryBtnTextEn, sec.primaryBtnTextGu);
  const sBtn = pick(sec.secondaryBtnTextEn, sec.secondaryBtnTextGu);
  const imgUrl = normalizeMediaImageUrl(sec.imageUrl);
  const hasButtons = Boolean((pBtn && sec.primaryBtnUrl) || (sBtn && sec.secondaryBtnUrl));

  const heroH = clamp(Number(sec.freehandHeight) || 330, 180, 620);
  const pos = normalizeFreehandPos(sec.freehandPos, Boolean(imgUrl));
  const bgCover = sec.freehandBgCover ? imgUrl : "";
  const showHandles = editable && !cleanPreviewInEdit;

  const commitPos = (key, patch) => {
    if (!onUpdate) return;
    const nextPos = {
      ...pos,
      [key]: { ...(pos[key] || {}), ...patch }
    };
    onUpdate({ layout: "freehand", freehandPos: nextPos });
  };

  // Pointer drag start for moving an element freehand (mouse + touch)
  const startMoveDrag = (key, e) => {
    if (!showHandles || !onUpdate || !stageRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedKey(key);
    setActiveDragKey(key);
    const rect = stageRef.current.getBoundingClientRect();
    const cur = pos[key] || { x: 50, y: 50 };
    dragRef.current = {
      mode: "move",
      key,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: Number(cur.x) || 50,
      startY: Number(cur.y) || 50,
      rectW: Math.max(1, rect.width),
      rectH: Math.max(1, rect.height)
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Pointer drag for resizing the Logo/Image directly via its bottom-right handle
  const startImageResize = (e) => {
    if (!showHandles || !onUpdate) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedKey("image");
    setActiveDragKey("image");
    dragRef.current = {
      mode: "resize-image",
      key: "image",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startSize: Number(pos.image?.size) || 120
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Pointer drag for resizing the Hero Banner height via bottom edge
  const startHeightResize = (e) => {
    if (!showHandles || !onUpdate) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      mode: "resize-height",
      startClientY: e.clientY,
      startH: heroH
    };
    setActiveDragKey("__height__");
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d || !onUpdate) return;
    e.preventDefault();

    if (d.mode === "move") {
      const dxPct = ((e.clientX - d.startClientX) / d.rectW) * 100;
      const dyPct = ((e.clientY - d.startClientY) / d.rectH) * 100;
      let nextX = clamp(d.startX + dxPct, 3, 97);
      let nextY = clamp(d.startY + dyPct, 5, 95);

      let snapX = false;
      let snapY = false;
      if (!e.shiftKey) {
        if (Math.abs(nextX - 50) < 1.3) {
          nextX = 50;
          snapX = true;
        }
        if (Math.abs(nextY - 50) < 1.5) {
          nextY = 50;
          snapY = true;
        }
      }
      setSnapGuide({ x: snapX, y: snapY });
      commitPos(d.key, {
        x: Math.round(nextX * 10) / 10,
        y: Math.round(nextY * 10) / 10
      });
    } else if (d.mode === "resize-image") {
      const delta = Math.max(e.clientX - d.startClientX, e.clientY - d.startClientY);
      const nextSize = Math.round(clamp(d.startSize + delta, 48, 300));
      commitPos("image", { size: nextSize });
    } else if (d.mode === "resize-height") {
      const nextH = Math.round(clamp(d.startH + (e.clientY - d.startClientY), 180, 620));
      onUpdate({ layout: "freehand", freehandHeight: nextH });
    }
  };

  const endPointerDrag = (e) => {
    if (!dragRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragRef.current = null;
    setActiveDragKey("");
    setSnapGuide({ x: false, y: false });
  };

  // Optional clean vertical stack on narrow mobile screens ONLY if admin explicitly enabled 'stack'
  const mobileStackClass = sec.freehandMobileMode === "stack" ? " is-mobile-stack" : "";

  // Responsive container-query sizing so exact freehand positions scale proportionally on phones & desktops
  const stageHeightCss = `min(${heroH}px, calc(${((heroH / 920) * 100).toFixed(2)}cqw + 76px))`;
  const imgSize = clamp(Number(pos.image?.size) || 120, 48, 300);
  const imgSizeCss = `min(${imgSize}px, ${((imgSize / 920) * 100 * 1.22).toFixed(2)}cqw)`;
  const imgShape = pos.image?.shape || "circle";

  const badgeScale = (Number(pos.badge?.scale) || 100) / 100;
  const titleScale = (Number(pos.title?.scale) || 100) / 100;
  const subScale = (Number(pos.subtitle?.scale) || 100) / 100;

  const selObj = pos[selectedKey] || {};

  // Order items top-to-bottom by `y` in case `is-mobile-stack` is opted into
  const orderedStackKeys = ["badge", "image", "title", "subtitle", "buttons"].sort(
    (a, b) => (Number(pos[a]?.y) || 50) - (Number(pos[b]?.y) || 50)
  );
  const orderIndexMap = Object.fromEntries(orderedStackKeys.map((k, idx) => [k, idx + 1]));

  return (
    <div className="dpb-freehand-root">
      {/* INTERACTIVE INSPECTOR TOOLBAR (ONLY IN BUILDER / EDITABLE MODE) */}
      {editable && (
        <div className="dpb-fh-toolbar">
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.76rem", fontWeight: 800, color: "#9a3412" }}>
              ✋ Freehand Drag &amp; Position:
            </span>
            {Object.entries(ELEMENT_LABELS).map(([k, lbl]) => {
              if (k === "image" && !imgUrl) return null;
              if (k === "badge" && !badge) return null;
              if (k === "title" && !title) return null;
              if (k === "subtitle" && !sub) return null;
              if (k === "buttons" && !hasButtons) return null;
              const isSel = selectedKey === k && !cleanPreviewInEdit;
              return (
                <button
                  key={k}
                  type="button"
                  className="dpb-mini-btn"
                  style={
                    isSel
                      ? { background: "#e8650a", color: "#fff", borderColor: "#e8650a" }
                      : undefined
                  }
                  onClick={() => {
                    setCleanPreviewInEdit(false);
                    setSelectedKey(k);
                  }}
                >
                  {lbl}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: 700 }}>Quick Start:</span>
            {Object.entries(FREEHAND_PRESETS).map(([pk, preset]) => (
              <button
                key={pk}
                type="button"
                className="dpb-mini-btn"
                onClick={() =>
                  onUpdate &&
                  onUpdate({
                    layout: "freehand",
                    freehandHeight: preset.height,
                    freehandPos: JSON.parse(JSON.stringify(preset.pos))
                  })
                }
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              className="dpb-mini-btn"
              style={
                cleanPreviewInEdit
                  ? { background: "#0f2d3a", color: "#fff", borderColor: "#0f2d3a" }
                  : undefined
              }
              onClick={() => setCleanPreviewInEdit((v) => !v)}
            >
              {cleanPreviewInEdit ? "✋ Resume Dragging" : "👁️ Hide Guides"}
            </button>
          </div>
        </div>
      )}

      {/* SELECTED ELEMENT FINE-TUNE CONTROLS */}
      {showHandles && (
        <div className="dpb-fh-subbar">
          <strong style={{ fontSize: "0.76rem", color: "#0f2d3a" }}>
            Selected: {ELEMENT_LABELS[selectedKey] || "Element"}{" "}
            <span style={{ color: "#64748b", fontWeight: 600 }}>
              (X: {Math.round(Number(selObj.x) || 50)}%, Y: {Math.round(Number(selObj.y) || 50)}%)
            </span>
          </strong>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="dpb-mini-btn"
              onClick={() => commitPos(selectedKey, { x: 50 })}
              title="Snap selected element to horizontal center"
            >
              ⬌ Center X
            </button>

            {selectedKey === "image" && imgUrl && (
              <>
                <label className="dpb-fh-inline-ctrl">
                  Logo Size: <strong>{imgSize}px</strong>
                  <input
                    type="range"
                    min={48}
                    max={280}
                    value={imgSize}
                    onChange={(e) => commitPos("image", { size: Number(e.target.value) })}
                  />
                </label>
                <label className="dpb-fh-inline-ctrl">
                  Shape:
                  <select
                    className="dpb-select"
                    style={{ padding: "3px 7px", fontSize: "0.75rem", width: "auto" }}
                    value={imgShape}
                    onChange={(e) => commitPos("image", { shape: e.target.value })}
                  >
                    <option value="circle">Circle Emblem</option>
                    <option value="rounded">Rounded Card</option>
                    <option value="clean">Clean / No Frame</option>
                  </select>
                </label>
              </>
            )}

            {(selectedKey === "title" || selectedKey === "subtitle") && (
              <>
                <label className="dpb-fh-inline-ctrl">
                  Box Width: <strong>{selObj.width || 72}%</strong>
                  <input
                    type="range"
                    min={22}
                    max={96}
                    value={selObj.width || 72}
                    onChange={(e) => commitPos(selectedKey, { width: Number(e.target.value) })}
                  />
                </label>
                <label className="dpb-fh-inline-ctrl">
                  Text Size: <strong>{selObj.scale || 100}%</strong>
                  <input
                    type="range"
                    min={65}
                    max={145}
                    value={selObj.scale || 100}
                    onChange={(e) => commitPos(selectedKey, { scale: Number(e.target.value) })}
                  />
                </label>
                <div style={{ display: "inline-flex", gap: 3 }}>
                  {["left", "center", "right"].map((al) => (
                    <button
                      key={al}
                      type="button"
                      className="dpb-mini-btn"
                      style={
                        (selObj.align || "center") === al
                          ? { background: "#0f2d3a", color: "#fff" }
                          : undefined
                      }
                      onClick={() => commitPos(selectedKey, { align: al })}
                    >
                      {al === "left" ? "⬅ Left" : al === "center" ? "⬌ Center" : "➡ Right"}
                    </button>
                  ))}
                </div>
              </>
            )}

            {selectedKey === "badge" && (
              <label className="dpb-fh-inline-ctrl">
                Badge Size: <strong>{selObj.scale || 100}%</strong>
                <input
                  type="range"
                  min={75}
                  max={150}
                  value={selObj.scale || 100}
                  onChange={(e) => commitPos("badge", { scale: Number(e.target.value) })}
                />
              </label>
            )}

            <label className="dpb-fh-inline-ctrl">
              Banner Height: <strong>{heroH}px</strong>
              <input
                type="range"
                min={180}
                max={540}
                value={heroH}
                onChange={(e) =>
                  onUpdate && onUpdate({ layout: "freehand", freehandHeight: Number(e.target.value) })
                }
              />
            </label>
          </div>
        </div>
      )}

      {/* THE HERO FREEHAND STAGE */}
      <section
        className={`dpb-hero dpb-freehand-wrap${showHandles ? " is-editable" : ""}${mobileStackClass}`}
        style={{
          background: themeObj.bg,
          color: themeObj.text,
          border: `1px solid ${themeObj.border}`
        }}
      >
        <div
          ref={stageRef}
          className="dpb-freehand-stage"
          style={{
            height: stageHeightCss,
            backgroundImage: bgCover ? `url("${bgCover}")` : undefined
          }}
        >
          {bgCover && (
            <div
              className="dpb-hero-overlay"
              style={{
                background: `linear-gradient(135deg, rgba(15, 45, 58, ${
                  sec.overlayOpacity ?? 0.65
                }), rgba(15, 23, 42, ${Math.max(0.3, (sec.overlayOpacity ?? 0.65) - 0.15)}))`
              }}
            />
          )}

          {/* CENTER SNAP GUIDES WHILE DRAGGING */}
          {showHandles && snapGuide.x && <div className="dpb-fh-guide-x" />}
          {showHandles && snapGuide.y && <div className="dpb-fh-guide-y" />}

          {/* 1. DRAGGABLE TOP BADGE */}
          {badge && (
            <div
              className={`dpb-fh-item${
                showHandles && selectedKey === "badge" ? " is-selected" : ""
              }${activeDragKey === "badge" ? " is-dragging" : ""}`}
              style={{
                left: `${pos.badge.x}%`,
                top: `${pos.badge.y}%`,
                order: orderIndexMap.badge,
                zIndex: 4
              }}
              onPointerDown={(e) => startMoveDrag("badge", e)}
              onPointerMove={handlePointerMove}
              onPointerUp={endPointerDrag}
              onPointerCancel={endPointerDrag}
            >
              <div
                className="dpb-hero-badge"
                style={{
                  margin: 0,
                  fontSize: `clamp(0.54rem, ${((11.8 * badgeScale) / 920 * 100).toFixed(2)}cqw, ${(
                    0.75 * badgeScale
                  ).toFixed(2)}rem)`
                }}
              >
                {badge}
              </div>
              {showHandles && activeDragKey === "badge" && (
                <span className="dpb-fh-coords">
                  {Math.round(pos.badge.x)}%, {Math.round(pos.badge.y)}%
                </span>
              )}
            </div>
          )}

          {/* 2. DRAGGABLE & RESIZABLE LOGO / HERO IMAGE */}
          {imgUrl && !sec.freehandBgCover && (
            <div
              className={`dpb-fh-item${
                showHandles && selectedKey === "image" ? " is-selected" : ""
              }${activeDragKey === "image" ? " is-dragging" : ""}`}
              style={{
                left: `${pos.image.x}%`,
                top: `${pos.image.y}%`,
                order: orderIndexMap.image,
                zIndex: 3
              }}
              onPointerDown={(e) => startMoveDrag("image", e)}
              onPointerMove={handlePointerMove}
              onPointerUp={endPointerDrag}
              onPointerCancel={endPointerDrag}
            >
              <div
                className={`dpb-fh-logo shape-${imgShape}`}
                style={{ width: imgSizeCss, height: imgShape === "rounded" ? "auto" : imgSizeCss }}
              >
                <img
                  src={imgUrl}
                  alt={title || "Hero"}
                  draggable={false}
                  onClick={() => {
                    if (!editable && onImageClick) onImageClick(imgUrl);
                  }}
                />
                {showHandles && (
                  <span
                    className="dpb-fh-resize-knob"
                    title="Drag corner to resize logo"
                    onPointerDown={startImageResize}
                    onPointerMove={handlePointerMove}
                    onPointerUp={endPointerDrag}
                    onPointerCancel={endPointerDrag}
                  />
                )}
              </div>
              {showHandles && activeDragKey === "image" && (
                <span className="dpb-fh-coords">
                  {Math.round(pos.image.x)}%, {Math.round(pos.image.y)}% • {imgSize}px
                </span>
              )}
            </div>
          )}

          {/* 3. DRAGGABLE MAIN HEADING */}
          {title && (
            <div
              className={`dpb-fh-item${
                showHandles && selectedKey === "title" ? " is-selected" : ""
              }${activeDragKey === "title" ? " is-dragging" : ""}`}
              style={{
                left: `${pos.title.x}%`,
                top: `${pos.title.y}%`,
                width: `${clamp(Number(pos.title.width) || 76, 20, 96)}%`,
                textAlign: pos.title.align || "center",
                order: orderIndexMap.title,
                zIndex: 4
              }}
              onPointerDown={(e) => startMoveDrag("title", e)}
              onPointerMove={handlePointerMove}
              onPointerUp={endPointerDrag}
              onPointerCancel={endPointerDrag}
            >
              <h1
                className="dpb-hero-title"
                style={{
                  margin: 0,
                  fontSize: `clamp(0.95rem, ${((32.5 * titleScale) / 920 * 100).toFixed(2)}cqw, ${(
                    2.05 * titleScale
                  ).toFixed(2)}rem)`
                }}
              >
                {title}
              </h1>
              {showHandles && activeDragKey === "title" && (
                <span className="dpb-fh-coords">
                  {Math.round(pos.title.x)}%, {Math.round(pos.title.y)}%
                </span>
              )}
            </div>
          )}

          {/* 4. DRAGGABLE SUBTITLE */}
          {sub && (
            <div
              className={`dpb-fh-item${
                showHandles && selectedKey === "subtitle" ? " is-selected" : ""
              }${activeDragKey === "subtitle" ? " is-dragging" : ""}`}
              style={{
                left: `${pos.subtitle.x}%`,
                top: `${pos.subtitle.y}%`,
                width: `${clamp(Number(pos.subtitle.width) || 74, 20, 96)}%`,
                textAlign: pos.subtitle.align || "center",
                order: orderIndexMap.subtitle,
                zIndex: 4
              }}
              onPointerDown={(e) => startMoveDrag("subtitle", e)}
              onPointerMove={handlePointerMove}
              onPointerUp={endPointerDrag}
              onPointerCancel={endPointerDrag}
            >
              <p
                className="dpb-hero-sub"
                style={{
                  margin: 0,
                  maxWidth: "100%",
                  fontSize: `clamp(0.7rem, ${((16 * subScale) / 920 * 100).toFixed(2)}cqw, ${(
                    1.0 * subScale
                  ).toFixed(2)}rem)`
                }}
              >
                {sub}
              </p>
              {showHandles && activeDragKey === "subtitle" && (
                <span className="dpb-fh-coords">
                  {Math.round(pos.subtitle.x)}%, {Math.round(pos.subtitle.y)}%
                </span>
              )}
            </div>
          )}

          {/* 5. DRAGGABLE ACTION BUTTONS */}
          {hasButtons && (
            <div
              className={`dpb-fh-item${
                showHandles && selectedKey === "buttons" ? " is-selected" : ""
              }${activeDragKey === "buttons" ? " is-dragging" : ""}`}
              style={{
                left: `${pos.buttons.x}%`,
                top: `${pos.buttons.y}%`,
                order: orderIndexMap.buttons,
                zIndex: 5
              }}
              onPointerDown={(e) => startMoveDrag("buttons", e)}
              onPointerMove={handlePointerMove}
              onPointerUp={endPointerDrag}
              onPointerCancel={endPointerDrag}
            >
              <div className="dpb-hero-btns" style={{ margin: 0, justifyContent: "center" }}>
                {pBtn && sec.primaryBtnUrl && (
                  <a
                    href={showHandles ? undefined : sec.primaryBtnUrl}
                    onClick={showHandles ? (e) => e.preventDefault() : undefined}
                    target={sec.primaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-primary"
                  >
                    {pBtn}
                  </a>
                )}
                {sBtn && sec.secondaryBtnUrl && (
                  <a
                    href={showHandles ? undefined : sec.secondaryBtnUrl}
                    onClick={showHandles ? (e) => e.preventDefault() : undefined}
                    target={sec.secondaryBtnUrl.startsWith("#") ? "_self" : "_blank"}
                    rel="noopener noreferrer"
                    className="dpb-btn dpb-btn-outline"
                  >
                    {sBtn}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* DRAGGABLE BOTTOM HEIGHT HANDLE IN EDIT MODE */}
        {showHandles && (
          <div
            className="dpb-fh-height-bar"
            onPointerDown={startHeightResize}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            title="Drag up or down to resize Hero banner height"
          >
            ↕ Drag edge to adjust Hero height ({heroH}px)
          </div>
        )}
      </section>
    </div>
  );
}
