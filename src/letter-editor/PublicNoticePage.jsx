import React, { useEffect, useState } from "react";
import DOMPurify from "dompurify";
import { normalizeMediaImageUrl } from "../components/portalLinksApi";
import {
  buildWhatsAppFormattedText,
  getLetterFieldLabels,
  loadLetterEditorStore,
  openWhatsAppWithText,
  printOfficialLetterPdf,
  trackLetterOpen
} from "./letterEditorApi";
import "./letterEditor.css";

/**
 * Clean, mobile-friendly READ-ONLY public viewer for shared WhatsApp notices & official letters
 * (`?page=notice&id=<letterId>`). Never exposes the Admin Editor or other drafts.
 * Automatically tracks open rates for the Admin Open Tracker dashboard.
 */
export default function PublicNoticePage({ lang = "en", onBack }) {
  const [letter, setLetter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const noticeId = (() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return (sp.get("id") || "").trim();
    } catch {
      return "";
    }
  })();

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    loadLetterEditorStore()
      .then((store) => {
        if (!mounted) return;
        const found = (store.letters || []).find((l) => l.id === noticeId);
        if (found) {
          setLetter(found);
          setNotFound(false);
          trackLetterOpen(found);
        } else {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (mounted) setNotFound(true);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [noticeId]);

  const lbl = getLetterFieldLabels(letter?.letterLang || lang || "en");
  const headerImg = normalizeMediaImageUrl(letter?.waHeaderUrl || "");
  const lhImg = normalizeMediaImageUrl(letter?.letterheadUrl || "");
  const sigImg = normalizeMediaImageUrl(letter?.signatureUrl || "");

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", paddingBottom: 48 }}>
      {/* Slim Top Reader Bar */}
      <header
        style={{
          background: "linear-gradient(135deg, #0f2d3a 0%, #164e63 100%)",
          color: "#fff",
          padding: "10px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: "1.3rem" }}>📢</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: "0.96rem" }}>
              {letter?.subject || letter?.title || (lang === "gu" ? "સમાજ સૂચના / પત્ર" : "Community Notice")}
            </div>
            <div style={{ fontSize: "0.72rem", opacity: 0.8 }}>
              Mumbai Meghwal Panchayat (CWC)
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {letter && (
            <>
              <button
                type="button"
                className="le-btn le-btn-whatsapp"
                style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                onClick={() => openWhatsAppWithText(buildWhatsAppFormattedText(letter))}
              >
                💬 Share
              </button>
              <button
                type="button"
                className="le-btn le-btn-ghost"
                style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                onClick={() => printOfficialLetterPdf(letter)}
              >
                🖨️ Print / PDF
              </button>
            </>
          )}
          {onBack && (
            <button
              type="button"
              className="le-btn le-btn-ghost"
              style={{ padding: "6px 12px", fontSize: "0.78rem" }}
              onClick={onBack}
            >
              ← {lang === "gu" ? "મુખ્ય પેજ" : "Home"}
            </button>
          )}
        </div>
      </header>

      <div style={{ maxWidth: 820, margin: "18px auto", padding: "0 12px" }}>
        {loading ? (
          <div className="le-card" style={{ textAlign: "center", padding: 48, color: "#64748b" }}>
            Loading notice...
          </div>
        ) : notFound || !letter ? (
          <div className="le-card" style={{ textAlign: "center", padding: 48 }}>
            <div style={{ fontSize: "2.4rem", marginBottom: 8 }}>📄</div>
            <h2 style={{ margin: "0 0 6px", color: "#0f2d3a" }}>Notice Not Found</h2>
            <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
              This notice link may have expired or been removed by the admin.
            </p>
            {onBack && (
              <button type="button" className="le-btn le-btn-primary" onClick={onBack}>
                ← Go to Home Page
              </button>
            )}
          </div>
        ) : (
          <article
            style={{
              background: "#fff",
              borderRadius: 16,
              overflow: "hidden",
              border: "1px solid #e2e8f0",
              boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)",
              fontFamily: letter.fontFamily || "'Noto Sans Gujarati', 'DM Sans', sans-serif",
              lineHeight: letter.lineHeight || "1.65"
            }}
          >
            {/* WhatsApp Header / Thumbnail Banner */}
            {headerImg && (
              <div style={{ width: "100%", background: "#0f172a" }}>
                <img
                  src={headerImg}
                  alt={letter.subject || "Notice Header"}
                  style={{
                    width: "100%",
                    maxHeight: 360,
                    objectFit: "contain",
                    display: "block",
                    margin: "0 auto"
                  }}
                />
              </div>
            )}

            {/* If no separate WhatsApp header image, show top letterhead banner if available */}
            {!headerImg && lhImg && (
              <div style={{ padding: "14px 18px 0", textAlign: "center" }}>
                <img
                  src={lhImg}
                  alt="Letterhead"
                  style={{
                    maxWidth: "100%",
                    maxHeight: 220,
                    objectFit: "contain",
                    display: "block",
                    margin: "0 auto"
                  }}
                />
              </div>
            )}

            <div style={{ padding: "22px 24px 28px" }}>
              {letter.orgHeading && (
                <div
                  style={{
                    textAlign: "center",
                    fontSize: "1.15rem",
                    fontWeight: 800,
                    color: "#7a1c1c",
                    marginBottom: 10
                  }}
                >
                  {letter.orgHeading}
                </div>
              )}

              {(letter.refNo || letter.date) && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    color: "#475569",
                    marginBottom: 14,
                    flexWrap: "wrap",
                    gap: 8
                  }}
                >
                  <span>{letter.refNo ? `${lbl.ref} ${letter.refNo}` : ""}</span>
                  <span>{letter.date ? `${lbl.date} ${letter.date}` : ""}</span>
                </div>
              )}

              {letter.recipient && (
                <div style={{ marginBottom: 12, fontSize: "0.95rem", whiteSpace: "pre-wrap" }}>
                  {letter.recipient}
                </div>
              )}

              {letter.subject && (
                <h1
                  style={{
                    margin: "8px 0 16px",
                    fontSize: "1.18rem",
                    textAlign: letter.subjectAlign || "left",
                    fontWeight: letter.subjectBold !== false ? 800 : 400,
                    fontStyle: letter.subjectItalic ? "italic" : "normal",
                    textDecoration: letter.subjectUnderline ? "underline" : "none",
                    color: "#0f172a"
                  }}
                >
                  <span
                    style={
                      letter.subjectHighlight
                        ? {
                            background: letter.subjectHighlight,
                            padding: "2px 6px",
                            borderRadius: 4
                          }
                        : undefined
                    }
                  >
                    {lbl.subject} {letter.subject}
                  </span>
                </h1>
              )}

              <div
                className="le-a4-body"
                style={{ fontSize: "0.98rem", color: "#1e293b" }}
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(letter.bodyHtml || "")
                }}
              />

              {(sigImg || letter.signatoryName || letter.signatoryRole) && (
                <div
                  style={{
                    marginTop: 28,
                    paddingTop: 14,
                    borderTop: "1px dashed #e2e8f0",
                    display: "flex",
                    justifyContent: "flex-end"
                  }}
                >
                  <div style={{ textAlign: "center", minWidth: 180 }}>
                    {sigImg && (
                      <img
                        src={sigImg}
                        alt="Signature"
                        style={{
                          maxHeight: 70,
                          maxWidth: 170,
                          objectFit: "contain",
                          display: "block",
                          margin: "0 auto 6px"
                        }}
                      />
                    )}
                    {letter.signatoryName && (
                      <div style={{ fontWeight: 800, fontSize: "0.95rem", color: "#0f172a" }}>
                        {letter.signatoryName}
                      </div>
                    )}
                    {letter.signatoryRole && (
                      <div style={{ fontSize: "0.82rem", color: "#475569" }}>
                        {letter.signatoryRole}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
