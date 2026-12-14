import { useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import {
  formatPostItNumber,
  parsePostItSeq,
  POSTIT_LIMITS,
  uploadNewsAttachment
} from "./newspaperApi";

const POSTIT_COLORS = [
  { id: "yellow", name: "Warm Yellow", bg: "#FEF9C3", border: "#FDE047", accent: "#CA8A04" },
  { id: "mint", name: "Mint Green", bg: "#DCFCE7", border: "#86EFAC", accent: "#15803D" },
  { id: "sky", name: "Sky Blue", bg: "#E0F2FE", border: "#7DD3FC", accent: "#0369A1" },
  { id: "peach", name: "Soft Peach", bg: "#FFEDD5", border: "#FDBA74", accent: "#C2410C" },
  { id: "lavender", name: "Lavender", bg: "#F3E8FF", border: "#D8B4FE", accent: "#7E22CE" },
  { id: "rose", name: "Soft Rose", bg: "#FFE4E6", border: "#FDA4AF", accent: "#BE123C" }
];

const QUILL_MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    [{ align: [] }],
    ["blockquote", "clean"]
  ]
};

const QUILL_FORMATS = [
  "header",
  "bold",
  "italic",
  "underline",
  "strike",
  "color",
  "background",
  "list",
  "align",
  "blockquote"
];

const getColorMeta = (colorId) =>
  POSTIT_COLORS.find((c) => c.id === colorId) || POSTIT_COLORS[0];

const stripHtml = (html) => {
  if (!html) return "";
  if (typeof document !== "undefined") {
    const div = document.createElement("div");
    div.innerHTML = html;
    return (div.textContent || div.innerText || "").trim();
  }
  return String(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
};

const normalizeAttachments = (item) => {
  if (Array.isArray(item?.attachments)) return item.attachments;
  // Backward compatibility with earlier single-attachment items
  if (item?.attachmentUrl) {
    return [
      {
        id: `legacy_${item.id}`,
        kind: item.attachmentIsPdf ? "pdf" : "photo",
        url: item.attachmentUrl,
        previewUrl: item.attachmentUrl,
        openUrl: item.attachmentUrl,
        fileName: item.attachmentName || "Attachment"
      }
    ];
  }
  return [];
};

const EMPTY_NOTE = {
  id: "",
  postItSeq: 0,
  postItNumber: "",
  label: "",
  contentHtml: "",
  newsType: "current", // 'current' | 'future'
  color: "yellow",
  status: "new", // 'new' | 'ready' | 'used'
  isFrozen: false,
  frozenBy: "",
  frozenAt: "",
  attachments: []
};

export default function NewsDeskPanel({
  store,
  adminAuth,
  userRole,
  onSaveStore
}) {
  const currentUserEmail = String(adminAuth?.email || "").trim().toLowerCase();
  const canFreeze = userRole === "admin" || userRole === "editor";
  const teamMembers = useMemo(() => store?.editorialTeam || [], [store?.editorialTeam]);
  const newsItems = useMemo(() => store?.newsItems || [], [store?.newsItems]);

  const [boardScope, setBoardScope] = useState("all"); // 'all' | 'mine'
  const [typeFilter, setTypeFilter] = useState("all"); // 'all' | 'current' | 'future'
  const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'new' | 'ready' | 'used' | 'frozen'
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState("");

  // Post-it Editor Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [note, setNote] = useState(EMPTY_NOTE);
  const [uploadingKind, setUploadingKind] = useState("");
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  const photoInputRef = useRef(null);
  const pdfInputRef = useRef(null);
  const videoInputRef = useRef(null);

  const getDisplayName = (email) => {
    const clean = String(email || "").trim().toLowerCase();
    if (!clean) return "Editorial Member";
    const found = teamMembers.find((m) => String(m.email || "").toLowerCase() === clean);
    if (found?.name) return found.name;
    return clean.split("@")[0];
  };

  const getRoleLabel = (email, fallbackRole) => {
    const clean = String(email || "").trim().toLowerCase();
    if (clean === currentUserEmail) {
      if (userRole === "admin") return "Admin";
      if (userRole === "editor") return "Editor";
      return "Assistant Editor";
    }
    const found = teamMembers.find((m) => String(m.email || "").toLowerCase() === clean);
    if (found?.role === "admin") return "Admin";
    if (found?.role === "editor") return "Editor";
    if (found?.role === "assistant_editor") return "Assistant Editor";
    if (fallbackRole === "admin") return "Admin";
    if (fallbackRole === "editor") return "Editor";
    return "Assistant Editor";
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return newsItems.filter((item) => {
      const owner = String(item.createdBy || "").trim().toLowerCase();
      if (boardScope === "mine" && owner !== currentUserEmail) return false;
      if (typeFilter !== "all" && (item.newsType || "current") !== typeFilter) return false;
      if (statusFilter === "frozen") {
        if (!item.isFrozen) return false;
      } else if (statusFilter !== "all" && (item.status || "new") !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const label = String(item.label || item.headline || "").toLowerCase();
      const plain = stripHtml(item.contentHtml || item.content || "").toLowerCase();
      const num = String(item.postItNumber || "").toLowerCase();
      return label.includes(q) || plain.includes(q) || owner.includes(q) || num.includes(q);
    });
  }, [newsItems, boardScope, currentUserEmail, typeFilter, statusFilter, search]);

  // Group notes into per-user Post-it boards (current user's board ALWAYS shown first!)
  const userBoards = useMemo(() => {
    const map = new Map();

    // Always create the current signed-in user's own Post-it board first
    if (currentUserEmail) {
      map.set(currentUserEmail, {
        email: currentUserEmail,
        name: getDisplayName(currentUserEmail),
        roleLabel: getRoleLabel(currentUserEmail, userRole),
        isCurrentUser: true,
        notes: []
      });
    }

    // If viewing all boards, also include any configured team members who have notes (or are on the team)
    if (boardScope === "all") {
      teamMembers.forEach((m) => {
        const em = String(m.email || "").trim().toLowerCase();
        if (em && !map.has(em)) {
          map.set(em, {
            email: em,
            name: m.name || em.split("@")[0],
            roleLabel: getRoleLabel(em, m.role),
            isCurrentUser: em === currentUserEmail,
            notes: []
          });
        }
      });
    }

    filteredNotes.forEach((item) => {
      const em = String(item.createdBy || currentUserEmail || "editorial").trim().toLowerCase();
      if (!map.has(em)) {
        map.set(em, {
          email: em,
          name: getDisplayName(em),
          roleLabel: getRoleLabel(em, item.createdByRole),
          isCurrentUser: em === currentUserEmail,
          notes: []
        });
      }
      map.get(em).notes.push(item);
    });

    return Array.from(map.values());
  }, [filteredNotes, currentUserEmail, teamMembers, boardScope, userRole]);

  const counts = useMemo(() => {
    const attachments = note.attachments || [];
    return {
      photo: attachments.filter((a) => a.kind === "photo").length,
      pdf: attachments.filter((a) => a.kind === "pdf").length,
      video: attachments.filter((a) => a.kind === "video").length
    };
  }, [note.attachments]);

  const nextSeqPreview = useMemo(() => {
    let maxSeq = Math.max(0, (Number(store?.nextPostItSeq) || 1) - 1);
    newsItems.forEach((it) => {
      const s = Number(it?.postItSeq) || parsePostItSeq(it?.postItNumber);
      if (s > maxSeq) maxSeq = s;
    });
    return maxSeq + 1;
  }, [store?.nextPostItSeq, newsItems]);

  const openNewPostIt = (defaultColor = "yellow") => {
    setNote({
      ...EMPTY_NOTE,
      postItSeq: nextSeqPreview,
      postItNumber: formatPostItNumber(nextSeqPreview),
      color: defaultColor
    });
    setModalError("");
    setUploadProgressText("");
    setEditorOpen(true);
  };

  const openEditPostIt = (item) => {
    setNote({
      id: item.id,
      postItSeq: item.postItSeq || parsePostItSeq(item.postItNumber) || 0,
      postItNumber: item.postItNumber || "",
      label: item.label || item.headline || "",
      contentHtml: item.contentHtml || (item.content ? `<p>${item.content.replace(/\n/g, "<br/>")}</p>` : ""),
      newsType: item.newsType || "current",
      color: item.color || "yellow",
      status: item.status || "new",
      isFrozen: Boolean(item.isFrozen),
      frozenBy: item.frozenBy || "",
      frozenAt: item.frozenAt || "",
      attachments: normalizeAttachments(item)
    });
    setModalError("");
    setUploadProgressText("");
    setEditorOpen(true);
  };

  const isModalReadOnly = Boolean(note.isFrozen);

  const handleModalToggleFreeze = async () => {
    if (!canFreeze) return;
    const willFreeze = !note.isFrozen;
    const now = new Date().toISOString();
    setNote((prev) => ({
      ...prev,
      isFrozen: willFreeze,
      frozenBy: willFreeze ? currentUserEmail : "",
      frozenAt: willFreeze ? now : ""
    }));

    // If this Post-it already exists, persist freeze/unfreeze immediately
    if (note.id) {
      const nextNews = newsItems.map((n) =>
        n.id === note.id
          ? {
              ...n,
              isFrozen: willFreeze,
              frozenBy: willFreeze ? currentUserEmail : "",
              frozenAt: willFreeze ? now : "",
              updatedBy: currentUserEmail || "editorial",
              updatedAt: now
            }
          : n
      );
      await onSaveStore({ ...store, newsItems: nextNews });
    }
  };

  const handleAttachFiles = async (e, kind) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    setModalError("");
    const currentCount = (note.attachments || []).filter((a) => a.kind === kind).length;
    const maxAllowed = POSTIT_LIMITS[kind] || 2;
    const remaining = maxAllowed - currentCount;

    if (remaining <= 0) {
      setModalError(`Limit reached: maximum ${maxAllowed} ${kind}(s) allowed per Post-it.`);
      return;
    }

    const toUpload = files.slice(0, remaining);
    if (files.length > remaining) {
      setModalError(
        `Only ${remaining} more ${kind}(s) allowed (max ${maxAllowed} per Post-it). Uploading first ${remaining}.`
      );
    }

    setUploadingKind(kind);
    const newlyUploaded = [];

    try {
      for (let i = 0; i < toUpload.length; i++) {
        setUploadProgressText(
          `Uploading ${kind} ${i + 1} of ${toUpload.length} to Google Drive...`
        );
        const uploaded = await uploadNewsAttachment(toUpload[i], {
          kind,
          label: note.label || "postit"
        });
        newlyUploaded.push(uploaded);
      }
      setNote((prev) => ({
        ...prev,
        attachments: [...(prev.attachments || []), ...newlyUploaded]
      }));
    } catch (err) {
      setModalError(err?.message || `Failed to upload ${kind}.`);
    } finally {
      setUploadingKind("");
      setUploadProgressText("");
    }
  };

  const handleRemoveAttachment = (attId) => {
    setNote((prev) => ({
      ...prev,
      attachments: (prev.attachments || []).filter((a) => a.id !== attId)
    }));
  };

  const handleSavePostIt = async (e) => {
    e.preventDefault();
    setModalError("");

    if (note.isFrozen) {
      setModalError("This Post-it is frozen. Unfreeze it first to make edits.");
      return;
    }

    const cleanLabel = note.label.trim();
    if (!cleanLabel) {
      setModalError("Please enter a Post-it Label.");
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isEdit = Boolean(note.id);
      const existing = isEdit ? newsItems.find((n) => n.id === note.id) : null;
      if (existing?.isFrozen && !canFreeze) {
        setModalError("This Post-it is frozen by the Editor/Admin and cannot be edited.");
        setSaving(false);
        return;
      }
      const sanitizedHtml = DOMPurify.sanitize(note.contentHtml || "");
      const plainText = stripHtml(sanitizedHtml);

      const assignedSeq = isEdit
        ? existing?.postItSeq || parsePostItSeq(existing?.postItNumber) || nextSeqPreview
        : nextSeqPreview;
      const assignedNumber = isEdit
        ? existing?.postItNumber || formatPostItNumber(assignedSeq)
        : formatPostItNumber(assignedSeq);

      const nextFrozen = canFreeze ? Boolean(note.isFrozen) : Boolean(existing?.isFrozen);

      const record = {
        id: note.id || `postit_${Date.now()}`,
        postItSeq: assignedSeq,
        postItNumber: assignedNumber,
        label: cleanLabel,
        headline: cleanLabel,
        contentHtml: sanitizedHtml,
        content: plainText,
        newsType: note.newsType || "current",
        color: note.color || "yellow",
        status: note.status || "new",
        isFrozen: nextFrozen,
        frozenBy: nextFrozen ? existing?.frozenBy || currentUserEmail : "",
        frozenAt: nextFrozen ? existing?.frozenAt || now : "",
        attachments: note.attachments || [],
        createdBy: existing?.createdBy || currentUserEmail || "editorial",
        createdByRole: existing?.createdByRole || userRole || "assistant_editor",
        createdAt: existing?.createdAt || now,
        updatedBy: currentUserEmail || "editorial",
        updatedAt: now
      };

      const nextNews = isEdit
        ? newsItems.map((n) => (n.id === record.id ? record : n))
        : [record, ...newsItems];

      await onSaveStore({
        ...store,
        newsItems: nextNews,
        nextPostItSeq: Math.max(Number(store?.nextPostItSeq) || 1, assignedSeq + 1)
      });
      setEditorOpen(false);
      setNote(EMPTY_NOTE);
    } catch (err) {
      setModalError(err?.message || "Failed to save Post-it.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (item, nextStatus) => {
    if (item.isFrozen && !canFreeze) return;
    const nextNews = newsItems.map((n) =>
      n.id === item.id
        ? {
            ...n,
            status: nextStatus,
            updatedBy: currentUserEmail || "editorial",
            updatedAt: new Date().toISOString()
          }
        : n
    );
    await onSaveStore({ ...store, newsItems: nextNews });
  };

  const handleToggleFreeze = async (item) => {
    if (!canFreeze) return;
    const willFreeze = !item.isFrozen;
    const now = new Date().toISOString();
    const nextNews = newsItems.map((n) =>
      n.id === item.id
        ? {
            ...n,
            isFrozen: willFreeze,
            frozenBy: willFreeze ? currentUserEmail : "",
            frozenAt: willFreeze ? now : "",
            updatedBy: currentUserEmail || "editorial",
            updatedAt: now
          }
        : n
    );
    await onSaveStore({ ...store, newsItems: nextNews });
  };

  const handleDeleteNote = async (item) => {
    if (item.isFrozen && !canFreeze) return;
    const ok = window.confirm(`Delete Post-it "${item.label || item.headline}"?`);
    if (!ok) return;
    const nextNews = newsItems.filter((n) => n.id !== item.id);
    await onSaveStore({ ...store, newsItems: nextNews });
  };

  const handleCopyNote = async (item) => {
    const num = item.postItNumber ? `[${item.postItNumber}] ` : "";
    const label = `${num}${item.label || item.headline || ""}`.trim();
    const plain = stripHtml(item.contentHtml || item.content || "");
    const atts = normalizeAttachments(item);
    const attLinks = atts.map((a) => `- [${a.kind.toUpperCase()}] ${a.fileName}: ${a.openUrl || a.url}`).join("\n");
    const text = [label, "", plain, attLinks ? `\nAttachments:\n${attLinks}` : ""].join("\n").trim();

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(""), 2000);
    } catch {
      window.prompt("Copy Post-it content:", text);
    }
  };

  const handleExportBrief = () => {
    const list = filteredNotes.length > 0 ? filteredNotes : newsItems;
    if (list.length === 0) return;

    const blocks = list
      .map((item, idx) => {
        const atts = normalizeAttachments(item);
        const attHtml = atts.length
          ? `<div style="margin-top:8px;font-size:12px;"><strong>Attachments:</strong><ul>${atts
              .map(
                (a) =>
                  `<li>[${a.kind.toUpperCase()}] <a href="${a.openUrl || a.url}">${a.fileName}</a></li>`
              )
              .join("")}</ul></div>`
          : "";
        return `
          <div style="margin-bottom:20px;padding:14px;border:1px solid #cbd5e1;border-radius:8px;background:#fffef5;">
            <div style="font-size:12px;color:#475569;margin-bottom:4px;">
              <strong>${item.postItNumber || `#${idx + 1}`}</strong> • ${item.newsType === "future" ? "FUTURE NEWS" : "CURRENT NEWS"} • Status: ${String(item.status || "new").toUpperCase()} • By: ${getDisplayName(item.createdBy)}
            </div>
            <h3 style="margin:4px 0 8px;color:#102a36;">${item.label || item.headline || ""}</h3>
            <div>${DOMPurify.sanitize(item.contentHtml || item.content || "")}</div>
            ${attHtml}
          </div>`;
      })
      .join("");

    const docHtml = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Meghu Pushp Post-it Editorial Brief</title></head>
<body style="font-family:Segoe UI,Arial,sans-serif;max-width:860px;margin:24px auto;color:#1e293b;">
  <h1 style="margin-bottom:4px;color:#102a36;">Meghu Pushp — Post-it Editorial Canvas Brief</h1>
  <p style="margin-top:0;color:#64748b;font-size:13px;">Exported ${new Date().toLocaleString()} • ${list.length} Post-it note(s)</p>
  <hr/>
  ${blocks}
</body>
</html>`;

    const blob = new Blob([docHtml], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MeghuPushp_PostIt_Brief_${new Date().toISOString().slice(0, 10)}.doc`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const activeColor = getColorMeta(note.color);

  return (
    <div className="pi-workspace">
      {/* Top Canvas Toolbar */}
      <div className="pi-toolbar">
        <div className="pi-toolbar-left">
          <button
            type="button"
            className="mp-btn mp-btn-accent"
            onClick={() => openNewPostIt("yellow")}
          >
            ＋ New Post-it
          </button>

          <div className="pi-pill-group">
            <button
              type="button"
              className={`pi-pill${boardScope === "all" ? " is-active" : ""}`}
              onClick={() => setBoardScope("all")}
            >
              👥 All Team Boards
            </button>
            <button
              type="button"
              className={`pi-pill${boardScope === "mine" ? " is-active" : ""}`}
              onClick={() => setBoardScope("mine")}
            >
              📌 My Board
            </button>
          </div>

          <div className="pi-pill-group">
            <button
              type="button"
              className={`pi-pill${typeFilter === "all" ? " is-active" : ""}`}
              onClick={() => setTypeFilter("all")}
            >
              All
            </button>
            <button
              type="button"
              className={`pi-pill${typeFilter === "current" ? " is-active" : ""}`}
              onClick={() => setTypeFilter("current")}
            >
              🔴 Current
            </button>
            <button
              type="button"
              className={`pi-pill${typeFilter === "future" ? " is-active" : ""}`}
              onClick={() => setTypeFilter("future")}
            >
              📅 Future
            </button>
          </div>

          <select
            className="mp-select"
            style={{ width: "auto", padding: "6px 10px", fontSize: "0.82rem" }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="new">🆕 New</option>
            <option value="ready">✅ Ready</option>
            <option value="used">📰 Used</option>
            <option value="frozen">🔒 Frozen</option>
          </select>
        </div>

        <div className="pi-toolbar-right">
          <input
            type="text"
            className="mp-search-input"
            style={{ width: 210 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by #MP-001 or note..."
          />
          <button
            type="button"
            className="mp-btn mp-btn-outline"
            disabled={newsItems.length === 0}
            onClick={handleExportBrief}
          >
            📥 Export (.doc)
          </button>
        </div>
      </div>

      {/* Per-User Post-it Swimlane Sections */}
      <div className="pi-boards-stack">
        {userBoards.map((board) => (
          <section key={board.email} className="pi-user-section">
            <div className="pi-user-section-head">
              <div className="pi-user-identity">
                <span className="pi-user-avatar">
                  {(board.name || "E")[0].toUpperCase()}
                </span>
                <div>
                  <h3 className="pi-user-name">
                    {board.name}
                    {board.isCurrentUser ? " (My Post-it Board)" : ""}
                  </h3>
                  <span className="pi-user-meta">
                    {board.roleLabel} • {board.email} • {board.notes.length} Post-it
                    {board.notes.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              {board.isCurrentUser && (
                <button
                  type="button"
                  className="pi-add-inline-btn"
                  onClick={() => openNewPostIt("yellow")}
                  title="Add a new Post-it note to your board"
                >
                  ＋ Add Post-it
                </button>
              )}
            </div>

            <div className="pi-canvas-grid">
              {/* Big "+" Create Card on the user's own board */}
              {board.isCurrentUser && (
                <button
                  type="button"
                  className="pi-create-tile"
                  onClick={() => openNewPostIt("yellow")}
                >
                  <span className="pi-create-plus">＋</span>
                  <span className="pi-create-text">New Post-it Note</span>
                  <span className="pi-create-sub">
                    Rich text • Highlight • Up to 10 Photos, 2 PDFs, 2 Videos
                  </span>
                </button>
              )}

              {board.notes.length === 0 && !board.isCurrentUser && (
                <div className="pi-empty-board-hint">
                  No Post-it notes added by {board.name} yet.
                </div>
              )}

              {board.notes.map((item) => {
                const col = getColorMeta(item.color);
                const atts = normalizeAttachments(item);
                const photos = atts.filter((a) => a.kind === "photo");
                const pdfs = atts.filter((a) => a.kind === "pdf");
                const videos = atts.filter((a) => a.kind === "video");
                const safeHtml = DOMPurify.sanitize(
                  item.contentHtml || (item.content ? `<p>${item.content}</p>` : "")
                );

                return (
                  <article
                    key={item.id}
                    className={`pi-card${item.isFrozen ? " is-frozen" : ""}`}
                    style={{
                      backgroundColor: col.bg,
                      borderColor: item.isFrozen ? "#64748b" : col.border
                    }}
                  >
                    <div className="pi-card-top">
                      <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                        {item.postItNumber && (
                          <span className="pi-num-badge" title="Post-it Reference Number">
                            #{item.postItNumber}
                          </span>
                        )}
                        <span
                          className={`mp-nd-type ${
                            item.newsType === "future" ? "is-future" : "is-current"
                          }`}
                        >
                          {item.newsType === "future" ? "📅 Future" : "🔴 Current"}
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        {item.isFrozen && (
                          <span
                            className="pi-frozen-chip"
                            title={
                              item.frozenBy
                                ? `Frozen by ${item.frozenBy}`
                                : "Frozen for final edition"
                            }
                          >
                            🔒 Frozen
                          </span>
                        )}
                        <span className="pi-status-chip">
                          {item.status === "used"
                            ? "📰 Used"
                            : item.status === "ready"
                              ? "✅ Ready"
                              : "🆕 New"}
                        </span>
                      </div>
                    </div>

                    <h4
                      className="pi-card-label"
                      onClick={() => openEditPostIt(item)}
                      title="Click to open & edit Post-it"
                    >
                      {item.label || item.headline}
                    </h4>

                    {safeHtml && (
                      <div
                        className="pi-card-body"
                        onClick={() => openEditPostIt(item)}
                        dangerouslySetInnerHTML={{ __html: safeHtml }}
                      />
                    )}

                    {/* Compact Photo Thumbnails Preview */}
                    {photos.length > 0 && (
                      <div className="pi-photo-strip">
                        {photos.slice(0, 4).map((p) => (
                          <a
                            key={p.id}
                            href={p.openUrl || p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={p.fileName}
                          >
                            <img
                              src={p.previewUrl || p.url}
                              alt={p.fileName}
                              className="pi-photo-thumb"
                              loading="lazy"
                            />
                          </a>
                        ))}
                        {photos.length > 4 && (
                          <span className="pi-photo-more">+{photos.length - 4}</span>
                        )}
                      </div>
                    )}

                    {/* PDF & Video Chips */}
                    {(pdfs.length > 0 || videos.length > 0) && (
                      <div className="pi-file-chips">
                        {pdfs.map((f) => (
                          <a
                            key={f.id}
                            href={f.openUrl || f.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="pi-file-chip"
                            title={f.fileName}
                          >
                            📄 {f.fileName}
                          </a>
                        ))}
                        {videos.map((v) => (
                          <a
                            key={v.id}
                            href={v.openUrl || v.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="pi-file-chip is-video"
                            title={v.fileName}
                          >
                            🎬 {v.fileName}
                          </a>
                        ))}
                      </div>
                    )}

                    <div className="pi-card-footer">
                      <span className="pi-card-time">
                        {item.updatedAt
                          ? new Date(item.updatedAt).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short"
                            })
                          : ""}
                      </span>
                      <div className="pi-card-actions">
                        <button
                          type="button"
                          className="pi-icon-btn"
                          onClick={() => openEditPostIt(item)}
                          title={
                            item.isFrozen
                              ? "View Frozen Post-it (Read-Only)"
                              : "Edit / Format Post-it"
                          }
                        >
                          {item.isFrozen ? "👁️" : "✏️"}
                        </button>
                        <button
                          type="button"
                          className="pi-icon-btn"
                          onClick={() => handleCopyNote(item)}
                          title="Copy for Final Edition"
                        >
                          {copiedId === item.id ? "✅" : "📋"}
                        </button>
                        {canFreeze && (
                          <button
                            type="button"
                            className={`pi-icon-btn${item.isFrozen ? " is-frozen-btn" : ""}`}
                            onClick={() => handleToggleFreeze(item)}
                            title={
                              item.isFrozen
                                ? "Unfreeze Post-it (allow assistant editing)"
                                : "Freeze Post-it (lock from assistant edits)"
                            }
                          >
                            {item.isFrozen ? "🔓" : "🔒"}
                          </button>
                        )}
                        {(!item.isFrozen || canFreeze) && (
                          <>
                            <button
                              type="button"
                              className="pi-icon-btn"
                              onClick={() =>
                                handleQuickStatus(
                                  item,
                                  item.status === "ready" ? "used" : "ready"
                                )
                              }
                              title={
                                item.status === "ready"
                                  ? "Mark Used in Final Edition"
                                  : "Mark Ready for Final Edition"
                              }
                            >
                              {item.status === "ready" ? "📰" : "✔️"}
                            </button>
                            <button
                              type="button"
                              className="pi-icon-btn is-danger"
                              onClick={() => handleDeleteNote(item)}
                              title="Delete Post-it"
                            >
                              🗑️
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* POST-IT CANVAS MODAL (Create / Edit with Formatting, Highlighting & Multi-Media Attachments) */}
      {editorOpen && (
        <div className="mp-modal-backdrop" onClick={() => !saving && !uploadingKind && setEditorOpen(false)}>
          <div
            className="pi-canvas-modal"
            style={{
              backgroundColor: activeColor.bg,
              borderColor: activeColor.border
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSavePostIt} className="pi-modal-form">
              {/* Top Controls: Reference Number + Label + Close */}
              <div className="pi-modal-top">
                {note.postItNumber && (
                  <span className="pi-num-badge is-lg" title="Post-it Reference Number">
                    #{note.postItNumber}
                  </span>
                )}
                <input
                  type="text"
                  className="pi-label-input"
                  required
                  autoFocus={!isModalReadOnly}
                  disabled={isModalReadOnly}
                  value={note.label}
                  onChange={(e) => setNote((p) => ({ ...p, label: e.target.value }))}
                  placeholder="Enter Post-it Label (e.g., Rajkot Event / Current News)..."
                />
                <button
                  type="button"
                  className="pi-close-btn"
                  disabled={saving || Boolean(uploadingKind)}
                  onClick={() => setEditorOpen(false)}
                >
                  ✕
                </button>
              </div>

              {isModalReadOnly && (
                <div className="pi-frozen-banner">
                  🔒 <strong>Frozen for Final Edition:</strong> This Post-it was locked by{" "}
                  <strong>{note.frozenBy || "Editor / Admin"}</strong>. Editing is disabled
                  {canFreeze ? " until you click Unfreeze." : "."}
                </div>
              )}

              {/* Compact Quick Options Row */}
              <div className="pi-modal-options">
                <div className="pi-pill-group">
                  <button
                    type="button"
                    disabled={isModalReadOnly}
                    className={`pi-pill${note.newsType === "current" ? " is-active" : ""}`}
                    onClick={() => setNote((p) => ({ ...p, newsType: "current" }))}
                  >
                    🔴 Current News
                  </button>
                  <button
                    type="button"
                    disabled={isModalReadOnly}
                    className={`pi-pill${note.newsType === "future" ? " is-active" : ""}`}
                    onClick={() => setNote((p) => ({ ...p, newsType: "future" }))}
                  >
                    📅 Future News
                  </button>
                </div>

                <select
                  className="mp-select"
                  disabled={isModalReadOnly}
                  style={{ width: "auto", padding: "5px 10px", fontSize: "0.8rem" }}
                  value={note.status}
                  onChange={(e) => setNote((p) => ({ ...p, status: e.target.value }))}
                >
                  <option value="new">🆕 New</option>
                  <option value="ready">✅ Ready for Final Edition</option>
                  <option value="used">📰 Used in Edition</option>
                </select>

                {canFreeze && (
                  <button
                    type="button"
                    className={`mp-btn ${note.isFrozen ? "mp-btn-accent" : "mp-btn-outline"}`}
                    style={{ padding: "5px 11px", fontSize: "0.78rem" }}
                    onClick={handleModalToggleFreeze}
                  >
                    {note.isFrozen ? "🔓 Unfreeze to Edit" : "🔒 Freeze Post-it"}
                  </button>
                )}

                {!isModalReadOnly && (
                  <div className="pi-color-swatches" title="Choose Post-it Color">
                    {POSTIT_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`pi-swatch${note.color === c.id ? " is-selected" : ""}`}
                        style={{ backgroundColor: c.bg, borderColor: c.accent }}
                        onClick={() => setNote((p) => ({ ...p, color: c.id }))}
                        title={c.name}
                      />
                    ))}
                  </div>
                )}
              </div>

              {modalError && <div className="mp-alert is-error">{modalError}</div>}

              {/* Rich Formatting & Highlighting Canvas */}
              {isModalReadOnly ? (
                <div
                  className="pi-readonly-canvas"
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(note.contentHtml || "<p><em>No text content.</em></p>")
                  }}
                />
              ) : (
                <div className="pi-quill-wrap">
                  <ReactQuill
                    theme="snow"
                    value={note.contentHtml}
                    onChange={(val) => setNote((p) => ({ ...p, contentHtml: val }))}
                    modules={QUILL_MODULES}
                    formats={QUILL_FORMATS}
                    placeholder="Write, format, bold, highlight important points for the Final Edition..."
                  />
                </div>
              )}

              {/* Attachments Bar with Enforced Max Limits (10 Photos, 2 PDFs, 2 Videos) */}
              <div className="pi-attachments-box">
                {!isModalReadOnly && (
                  <div className="pi-attach-buttons">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      style={{ display: "none" }}
                      onChange={(e) => handleAttachFiles(e, "photo")}
                    />
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      disabled={counts.photo >= POSTIT_LIMITS.photo || Boolean(uploadingKind)}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      🖼️ Photos ({counts.photo}/{POSTIT_LIMITS.photo})
                    </button>

                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      multiple
                      style={{ display: "none" }}
                      onChange={(e) => handleAttachFiles(e, "pdf")}
                    />
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      disabled={counts.pdf >= POSTIT_LIMITS.pdf || Boolean(uploadingKind)}
                      onClick={() => pdfInputRef.current?.click()}
                    >
                      📄 PDFs ({counts.pdf}/{POSTIT_LIMITS.pdf})
                    </button>

                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/*"
                      multiple
                      style={{ display: "none" }}
                      onChange={(e) => handleAttachFiles(e, "video")}
                    />
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      disabled={counts.video >= POSTIT_LIMITS.video || Boolean(uploadingKind)}
                      onClick={() => videoInputRef.current?.click()}
                    >
                      🎬 Videos ({counts.video}/{POSTIT_LIMITS.video})
                    </button>

                    {uploadProgressText && (
                      <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#c2410c" }}>
                        ⏳ {uploadProgressText}
                      </span>
                    )}
                  </div>
                )}

                {(note.attachments || []).length > 0 ? (
                  <div className="pi-attached-list">
                    {(note.attachments || []).map((att) => (
                      <div key={att.id} className="pi-attached-item">
                        {att.kind === "photo" ? (
                          <img
                            src={att.previewUrl || att.url}
                            alt={att.fileName}
                            className="pi-attached-thumb"
                          />
                        ) : (
                          <span style={{ fontSize: "1.1rem" }}>
                            {att.kind === "pdf" ? "📄" : "🎬"}
                          </span>
                        )}
                        <a
                          href={att.openUrl || att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pi-attached-name"
                          title={att.fileName}
                        >
                          {att.fileName}
                        </a>
                        {!isModalReadOnly && (
                          <button
                            type="button"
                            className="pi-remove-att"
                            onClick={() => handleRemoveAttachment(att.id)}
                            title="Remove attachment"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  isModalReadOnly && (
                    <span style={{ fontSize: "0.82rem", color: "#64748b" }}>
                      No attachments on this Post-it.
                    </span>
                  )
                )}
              </div>

              {/* Modal Footer */}
              <div className="pi-modal-footer">
                <button
                  type="button"
                  className="mp-btn mp-btn-outline"
                  disabled={saving || Boolean(uploadingKind)}
                  onClick={() => setEditorOpen(false)}
                >
                  {isModalReadOnly ? "Close" : "Cancel"}
                </button>
                {!isModalReadOnly && (
                  <button
                    type="submit"
                    className="mp-btn mp-btn-accent"
                    disabled={saving || Boolean(uploadingKind)}
                  >
                    {saving ? "Saving Post-it..." : note.id ? "💾 Update Post-it" : "📌 Pin Post-it"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
