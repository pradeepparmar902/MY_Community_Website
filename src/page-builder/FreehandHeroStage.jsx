import React, { useEffect, useRef, useState } from "react";
import { normalizeMediaImageUrl } from "../components/portalLinksApi";
import { SECTION_THEMES } from "./pageBuilderApi";

export const FREEHAND_PRESETS = {
  centered_stack: {
    label: "⬌ Centered Stack",
    height: 330,
    pos: {
      badge: { x: 50, y: 14, align: "center", scale: 100 },
      image: { x: 50, y: 42, w: 124, h: 124, radius: 50, border: true, fit: "cover" },
      title: { x: 50, y: 69, align: "center", width: 82, scale: 100 },
      subtitle: { x: 50, y: 85, align: "center", width: 76, scale: 100 },
      buttons: { x: 50, y: 94, align: "center" }
    }
  },
  logo_left: {
    label: "⬅ Logo Left + Text Right",
    height: 290,
    pos: {
      badge: { x: 58, y: 20, align: "left", scale: 100 },
      image: { x: 15, y: 50, w: 132, h: 132, radius: 50, border: true, fit: "cover" },
      title: { x: 58, y: 47, align: "left", width: 66, scale: 100 },
      subtitle: { x: 58, y: 74, align: "left", width: 66, scale: 100 },
      buttons: { x: 58, y: 90, align: "left" }
    }
  },
  logo_right: {
    label: "➡ Text Left + Logo Right",
    height: 290,
    pos: {
      badge: { x: 42, y: 20, align: "left", scale: 100 },
      image: { x: 85, y: 50, w: 132, h: 132, radius: 50, border: true, fit: "cover" },
      title: { x: 42, y: 47, align: "left", width: 66, scale: 100 },
      subtitle: { x: 42, y: 74, align: "left", width: 66, scale: 100 },
      buttons: { x: 42, y: 90, align: "left" }
    }
  }
};

export function normalizeFreehandPos(rawPos, hasImage = true) {
  const base = hasImage
    ? FREEHAND_PRESETS.centered_stack.pos
    : {
        badge: { x: 50, y: 22, align: "center", scale: 100 },
        image: { x: 15, y: 50, w: 124, h: 124, radius: 50, border: true, fit: "cover" },
        title: { x: 50, y: 48, align: "center", width: 82, scale: 100 },
        subtitle: { x: 50, y: 74, align: "center", width: 76, scale: 100 },
        buttons: { x: 50, y: 90, align: "center" }
      };
  const src = rawPos && typeof rawPos === "object" ? rawPos : {};
  const rawImg = src.image || {};
  const legacySize = Number(rawImg.size) || 124;
  const legacyRadius =
    typeof rawImg.radius === "number"
      ? rawImg.radius
      : rawImg.shape === "rounded"
        ? 14
        : rawImg.shape === "clean"
          ? 0
          : 50;
  const legacyBorder =
    typeof rawImg.border === "boolean" ? rawImg.border : rawImg.shape !== "clean";
  const legacyFit = rawImg.fit || (rawImg.shape === "clean" ? "contain" : "cover");

  return {
    badge: { ...base.badge, ...(src.badge || {}) },
    image: {
      ...base.image,
      ...rawImg,
      w: Number(rawImg.w) || legacySize,
      h: Number(rawImg.h) || legacySize,
      radius: legacyRadius,
      border: legacyBorder,
      fit: legacyFit
    },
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

// 8-point resize handles (4 corners + 4 width/height midpoints)
const RESIZE_HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export default function FreehandHeroStage({
  sec,
  lang = "en",
  editable = false,
  onUpdate = null
}) {
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const [stageWidth, setStageWidth] = useState(920);
  const [selectedKey, setSelectedKey] = useState("image");
  const [activeDragKey, setActiveDragKey] = useState("");
  const [snapGuide, setSnapGuide] = useState({ x: false, y: false });
  const [cleanPreviewInEdit, setCleanPreviewInEdit] = useState(false);

  // Measure actual stage width via ResizeObserver so pixel scaling works in 100% of browsers without CSS cqw issues
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setStageWidth(w);
    };
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  const themeObj = SECTION_THEMES.find((t) => t.id === sec.theme) || SECTION_THEMES[0];
  const pick = (en, gu) => (lang === "gu" && String(gu || "").trim() ? gu : en || gu || "");

  const badge = pick(sec.badgeEn, sec.badgeGu);
  const title = pick(sec.titleEn, sec.titleGu);
  const sub = pick(sec.subtitleEn, sec.subtitleGu);
  const pBtn = pick(sec.primaryBtnTextEn, sec.primaryBtnTextGu);
  const sBtn = pick(sec.secondaryBtnTextEn, sec.secondaryBtnTextGu);
  const imgUrl = normalizeMediaImageUrl(sec.imageUrl);
  const hasButtons = Boolean((pBtn && sec.primaryBtnUrl) || (sBtn && sec.secondaryBtnUrl));

  const heroH = clamp(Number(sec.freehandHeight) || 330, 180, 640);
  const pos = normalizeFreehandPos(sec.freehandPos, Boolean(imgUrl));
  const bgCover = sec.freehandBgCover ? imgUrl : "";
  const showHandles = editable && !cleanPreviewInEdit;

  // Responsive scale factor relative to 880px desktop reference width
  const responsiveScale = clamp(stageWidth / 880, 0.42, 1);
  const renderedStageH =
    stageWidth >= 760
      ? heroH
      : Math.round(clamp(heroH * responsiveScale + 44, 175, heroH));

  const imgW = clamp(Number(pos.image?.w) || 124, 36, 760);
  const imgH = clamp(Number(pos.image?.h) || 124, 36, 560);
  const imgRadius = clamp(
    typeof pos.image?.radius === "number" ? pos.image.radius : 50,
    0,
    50
  );
  const imgBorder = pos.image?.border !== false;
  const imgFit = pos.image?.fit || "cover";

  const renderedImgW = Math.round(imgW * responsiveScale);
  const renderedImgH = Math.round(imgH * responsiveScale);

  const badgeScale = (Number(pos.badge?.scale) || 100) / 100;
  const titleScale = (Number(pos.title?.scale) || 100) / 100;
  const subScale = (Number(pos.subtitle?.scale) || 100) / 100;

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
    if (e.button && e.button !== 0) return;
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

  // 8-Handle Resize for Image (4 corners: nw, ne, se, sw + 4 sides: n, s, e, w)
  const startImageHandleResize = (dir, e) => {
    if (!showHandles || !onUpdate || !stageRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedKey("image");
    setActiveDragKey("image");
    const rect = stageRef.current.getBoundingClientRect();
    dragRef.current = {
      mode: "resize-image-8",
      dir,
      key: "image",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startW: imgW,
      startH: imgH,
      startX: Number(pos.image?.x) || 50,
      startY: Number(pos.image?.y) || 50,
      rectW: Math.max(1, rect.width),
      rectH: Math.max(1, rect.height),
      scale: responsiveScale
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Resize handles for Text Boxes (Left/Right width handles + 4 corner font-scale handles)
  const startTextHandleResize = (key, dir, e) => {
    if (!showHandles || !onUpdate || !stageRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedKey(key);
    setActiveDragKey(key);
    const rect = stageRef.current.getBoundingClientRect();
    const cur = pos[key] || {};
    dragRef.current = {
      mode: "resize-text",
      dir,
      key,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWidthPct: Number(cur.width) || 74,
      startScale: Number(cur.scale) || 100,
      startX: Number(cur.x) || 50,
      rectW: Math.max(1, rect.width)
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Pointer drag for resizing Hero Banner height via bottom edge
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
    } else if (d.mode === "resize-image-8") {
      const dx = (e.clientX - d.startClientX) / Math.max(0.35, d.scale);
      const dy = (e.clientY - d.startClientY) / Math.max(0.35, d.scale);

      let nextW = d.startW;
      let nextH = d.startH;
      let shiftXPx = 0;
      let shiftYPx = 0;

      if (d.dir.includes("e")) {
        nextW = clamp(Math.round(d.startW + dx), 36, 760);
        shiftXPx = (nextW - d.startW) / 2;
      } else if (d.dir.includes("w")) {
        nextW = clamp(Math.round(d.startW - dx), 36, 760);
        shiftXPx = -(nextW - d.startW) / 2;
      }

      if (d.dir.includes("s")) {
        nextH = clamp(Math.round(d.startH + dy), 36, 560);
        shiftYPx = (nextH - d.startH) / 2;
      } else if (d.dir.includes("n")) {
        nextH = clamp(Math.round(d.startH - dy), 36, 560);
        shiftYPx = -(nextH - d.startH) / 2;
      }

      // Hold Shift on a corner handle to lock aspect ratio
      if (e.shiftKey && d.dir.length === 2) {
        const ratio = d.startH / Math.max(1, d.startW);
        nextH = clamp(Math.round(nextW * ratio), 36, 560);
        shiftYPx = d.dir.includes("s")
          ? (nextH - d.startH) / 2
          : -(nextH - d.startH) / 2;
      }

      const nextX = clamp(
        d.startX + ((shiftXPx * d.scale) / d.rectW) * 100,
        2,
        98
      );
      const nextY = clamp(
        d.startY + ((shiftYPx * d.scale) / d.rectH) * 100,
        2,
        98
      );

      commitPos("image", {
        w: nextW,
        h: nextH,
        x: Math.round(nextX * 10) / 10,
        y: Math.round(nextY * 10) / 10
      });
    } else if (d.mode === "resize-text") {
      const dxPct = ((e.clientX - d.startClientX) / d.rectW) * 100;
      if (d.dir === "e" || d.dir === "w") {
        const signed = d.dir === "e" ? dxPct : -dxPct;
        const nextW = Math.round(clamp(d.startWidthPct + signed, 18, 96));
        const deltaPct = nextW - d.startWidthPct;
        const nextX = clamp(
          d.startX + (d.dir === "e" ? deltaPct / 2 : -deltaPct / 2),
          4,
          96
        );
        commitPos(d.key, {
          width: nextW,
          x: Math.round(nextX * 10) / 10
        });
      } else {
        // Corner drag scales text font size up or down smoothly
        const dy = e.clientY - d.startClientY;
        const signed = d.dir.includes("s") ? dy : -dy;
        const nextScale = Math.round(clamp(d.startScale + signed * 0.45, 55, 165));
        commitPos(d.key, { scale: nextScale });
      }
    } else if (d.mode === "resize-height") {
      const nextH = Math.round(clamp(d.startH + (e.clientY - d.startClientY), 180, 640));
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

  const mobileStackClass = sec.freehandMobileMode === "stack" ? " is-mobile-stack" : "";
  const selObj = pos[selectedKey] || {};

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
              ✋ Drag to Move • Drag Handles to Resize:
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
            <span style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: 700 }}>Presets:</span>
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
              {cleanPreviewInEdit ? "✋ Show Resize Handles" : "👁️ Clean View"}
            </button>
          </div>
        </div>
      )}

      {/* SELECTED ELEMENT WIDTH / HEIGHT / CORNER CONTROLS */}
      {showHandles && (
        <div className="dpb-fh-subbar">
          <strong style={{ fontSize: "0.76rem", color: "#0f2d3a" }}>
            {ELEMENT_LABELS[selectedKey] || "Element"}{" "}
            <span style={{ color: "#64748b", fontWeight: 600 }}>
              (X: {Math.round(Number(selObj.x) || 50)}%, Y: {Math.round(Number(selObj.y) || 50)}%)
            </span>
          </strong>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="dpb-mini-btn"
              onClick={() => commitPos(selectedKey, { x: 50 })}
              title="Center horizontally"
            >
              ⬌ Center X
            </button>

            {selectedKey === "image" && imgUrl && (
              <>
                <label className="dpb-fh-inline-ctrl">
                  Width: <strong>{imgW}px</strong>
                  <input
                    type="range"
                    min={40}
                    max={520}
                    value={imgW}
                    onChange={(e) => commitPos("image", { w: Number(e.target.value) })}
                  />
                </label>
                <label className="dpb-fh-inline-ctrl">
                  Height: <strong>{imgH}px</strong>
                  <input
                    type="range"
                    min={40}
                    max={440}
                    value={imgH}
                    onChange={(e) => commitPos("image", { h: Number(e.target.value) })}
                  />
                </label>
                <label className="dpb-fh-inline-ctrl">
                  Corner: <strong>{imgRadius}%</strong>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={imgRadius}
                    onChange={(e) => commitPos("image", { radius: Number(e.target.value) })}
                  />
                </label>
                <div style={{ display: "inline-flex", gap: 3 }}>
                  <button
                    type="button"
                    className="dpb-mini-btn"
                    style={imgRadius === 0 ? { background: "#0f2d3a", color: "#fff" } : undefined}
                    onClick={() => commitPos("image", { radius: 0 })}
                  >
                    ▢ Square
                  </button>
                  <button
                    type="button"
                    className="dpb-mini-btn"
                    style={imgRadius > 0 && imgRadius < 50 ? { background: "#0f2d3a", color: "#fff" } : undefined}
                    onClick={() => commitPos("image", { radius: 14 })}
                  >
                    ▢ Rounded
                  </button>
                  <button
                    type="button"
                    className="dpb-mini-btn"
                    style={imgRadius === 50 ? { background: "#0f2d3a", color: "#fff" } : undefined}
                    onClick={() => commitPos("image", { radius: 50 })}
                  >
                    ◯ Circle
                  </button>
                </div>
                <label className="dpb-fh-inline-ctrl" style={{ cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={imgBorder}
                    onChange={(e) => commitPos("image", { border: e.target.checked })}
                  />
                  Border Ring
                </label>
                <select
                  className="dpb-select"
                  style={{ padding: "3px 7px", fontSize: "0.74rem", width: "auto" }}
                  value={imgFit}
                  onChange={(e) => commitPos("image", { fit: e.target.value })}
                >
                  <option value="cover">Fill Box (Crop)</option>
                  <option value="contain">Show Full Image</option>
                </select>
              </>
            )}

            {(selectedKey === "title" || selectedKey === "subtitle") && (
              <>
                <label className="dpb-fh-inline-ctrl">
                  Width: <strong>{selObj.width || 74}%</strong>
                  <input
                    type="range"
                    min={18}
                    max={96}
                    value={selObj.width || 74}
                    onChange={(e) => commitPos(selectedKey, { width: Number(e.target.value) })}
                  />
                </label>
                <label className="dpb-fh-inline-ctrl">
                  Font Size: <strong>{selObj.scale || 100}%</strong>
                  <input
                    type="range"
                    min={55}
                    max={165}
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
                  min={70}
                  max={155}
                  value={selObj.scale || 100}
                  onChange={(e) => commitPos("badge", { scale: Number(e.target.value) })}
                />
              </label>
            )}

            <label className="dpb-fh-inline-ctrl">
              Hero Height: <strong>{heroH}px</strong>
              <input
                type="range"
                min={180}
                max={580}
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
            height: `${renderedStageH}px`,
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
                  fontSize: `${Math.max(0.56, 0.74 * badgeScale * Math.max(0.75, responsiveScale)).toFixed(2)}rem`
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

          {/* 2. DRAGGABLE LOGO / HERO IMAGE WITH 8 RESIZE HANDLES (4 CORNERS + 4 WIDTH/HEIGHT SIDES) */}
          {imgUrl && !sec.freehandBgCover && (
            <div
              className={`dpb-fh-item is-image-item${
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
              onDragStart={(e) => e.preventDefault()}
            >
              <div
                className="dpb-fh-logo"
                style={{
                  width: `${renderedImgW}px`,
                  height: `${renderedImgH}px`
                }}
              >
                <div
                  className="dpb-fh-logo-frame"
                  style={{
                    borderRadius: `${imgRadius}%`,
                    border: imgBorder ? "3px solid rgba(255, 255, 255, 0.88)" : "none",
                    boxShadow: imgBorder ? "0 10px 26px rgba(0, 0, 0, 0.28)" : "none"
                  }}
                >
                  <img
                    src={imgUrl}
                    alt={title || "Hero"}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    style={{
                      objectFit: imgFit,
                      objectPosition: imgFit === "contain" ? "center" : "top center"
                    }}
                  />
                </div>

                {/* 8 RESIZE HANDLES: 4 CORNERS (NW, NE, SE, SW) + 4 SIDES (N, S, E, W) */}
                {showHandles && selectedKey === "image" &&
                  RESIZE_HANDLES.map((dir) => (
                    <span
                      key={dir}
                      className={`dpb-fh-handle handle-${dir}`}
                      title={
                        dir.length === 2
                          ? "Drag corner to resize Width & Height (hold Shift to lock ratio)"
                          : dir === "e" || dir === "w"
                            ? "Drag side to increase/decrease Width"
                            : "Drag top/bottom to increase/decrease Height"
                      }
                      onPointerDown={(e) => startImageHandleResize(dir, e)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={endPointerDrag}
                      onPointerCancel={endPointerDrag}
                    />
                  ))}
              </div>
              {showHandles && activeDragKey === "image" && (
                <span className="dpb-fh-coords">
                  {imgW}×{imgH}px • Corner {imgRadius}%
                </span>
              )}
            </div>
          )}

          {/* 3. DRAGGABLE MAIN HEADING WITH WIDTH & CORNER FONT HANDLES */}
          {title && (
            <div
              className={`dpb-fh-item${
                showHandles && selectedKey === "title" ? " is-selected" : ""
              }${activeDragKey === "title" ? " is-dragging" : ""}`}
              style={{
                left: `${pos.title.x}%`,
                top: `${pos.title.y}%`,
                width: `${clamp(Number(pos.title.width) || 76, 18, 96)}%`,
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
                  fontSize: `${Math.max(0.95, 2.05 * titleScale * Math.max(0.62, responsiveScale)).toFixed(2)}rem`
                }}
              >
                {title}
              </h1>
              {showHandles && selectedKey === "title" &&
                ["nw", "ne", "e", "se", "sw", "w"].map((dir) => (
                  <span
                    key={dir}
                    className={`dpb-fh-handle handle-${dir}`}
                    title={
                      dir === "e" || dir === "w"
                        ? "Drag to adjust Heading width"
                        : "Drag corner to scale Heading font size"
                    }
                    onPointerDown={(e) => startTextHandleResize("title", dir, e)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={endPointerDrag}
                    onPointerCancel={endPointerDrag}
                  />
                ))}
              {showHandles && activeDragKey === "title" && (
                <span className="dpb-fh-coords">
                  W: {pos.title.width || 76}% • Size: {pos.title.scale || 100}%
                </span>
              )}
            </div>
          )}

          {/* 4. DRAGGABLE SUBTITLE WITH WIDTH & CORNER FONT HANDLES */}
          {sub && (
            <div
              className={`dpb-fh-item${
                showHandles && selectedKey === "subtitle" ? " is-selected" : ""
              }${activeDragKey === "subtitle" ? " is-dragging" : ""}`}
              style={{
                left: `${pos.subtitle.x}%`,
                top: `${pos.subtitle.y}%`,
                width: `${clamp(Number(pos.subtitle.width) || 74, 18, 96)}%`,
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
                  fontSize: `${Math.max(0.7, 1.0 * subScale * Math.max(0.72, responsiveScale)).toFixed(2)}rem`
                }}
              >
                {sub}
              </p>
              {showHandles && selectedKey === "subtitle" &&
                ["nw", "ne", "e", "se", "sw", "w"].map((dir) => (
                  <span
                    key={dir}
                    className={`dpb-fh-handle handle-${dir}`}
                    title={
                      dir === "e" || dir === "w"
                        ? "Drag to adjust Subtitle box width"
                        : "Drag corner to scale Subtitle font size"
                    }
                    onPointerDown={(e) => startTextHandleResize("subtitle", dir, e)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={endPointerDrag}
                    onPointerCancel={endPointerDrag}
                  />
                ))}
              {showHandles && activeDragKey === "subtitle" && (
                <span className="dpb-fh-coords">
                  W: {pos.subtitle.width || 74}% • Size: {pos.subtitle.scale || 100}%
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
