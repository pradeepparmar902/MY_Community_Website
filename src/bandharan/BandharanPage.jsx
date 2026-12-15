import { useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import "../newspaper/newspaper.css";
import "./bandharan.css";
import PortalTeamView from "../components/PortalTeamView";
import PortalGalleryView from "../components/PortalGalleryView";
import PortalLinkSettings from "../components/PortalLinkSettings";
import { usePortalLinks } from "../components/usePortalLinks";
import {
  DEFAULT_BANDHARAN_DATA,
  DEFAULT_VIBHAGS,
  ensureBandharanDriveFolder,
  exportBandharanViewsExcel,
  getBandharanAdminAuth,
  getBandharanShareUrl,
  getBandharanStorageInfo,
  hasBandharanAdminAccess,
  importDocxOrTxtToHtml,
  loadBandharanData,
  loadBandharanViews,
  saveBandharanData,
  signInBandharanAdmin,
  signOutBandharanAdmin,
  trackBandharanOpen,
  translateBandharanText,
  uploadBandharanImage
} from "./bandharanApi";

const QUILL_MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    [{ indent: "-1" }, { indent: "+1" }],
    [{ align: [] }],
    ["blockquote", "link", "clean"]
  ]
};

const MAX_INDENT_LEVEL = 8;

const EMPTY_SECTION = {
  id: "",
  vibhagId: "vibhag_0",
  ruleNo: "",
  bookPage: "",
  titleGu: "",
  titleEn: "",
  effectiveDate: "",
  contentHtml: "",
  status: "published"
};

const getSectionIdFromUrl = () => {
  if (typeof window === "undefined") return "";
  const sp = new URLSearchParams(window.location.search);
  const fromQuery = sp.get("section");
  if (fromQuery) return fromQuery;
  const hash = window.location.hash || "";
  const qIdx = hash.indexOf("?");
  if (qIdx === -1) return "";
  return new URLSearchParams(hash.slice(qIdx + 1)).get("section") || "";
};

const stripHtml = (html) => {
  if (!html) return "";
  if (typeof document !== "undefined") {
    const d = document.createElement("div");
    d.innerHTML = html;
    return (d.textContent || d.innerText || "").trim();
  }
  return String(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
};

const htmlToWhatsAppText = (html) => {
  if (!html || typeof document === "undefined") return stripHtml(html);
  const container = document.createElement("div");
  container.innerHTML = DOMPurify.sanitize(html);

  const lines = [];
  const walk = (node, listCtx = null) => {
    if (node.nodeType === 3) {
      return node.textContent || "";
    }
    if (node.nodeType !== 1) return "";

    const tag = node.tagName.toLowerCase();
    if (tag === "br") return "\n";

    if (tag === "ol" || tag === "ul") {
      let idx = 1;
      Array.from(node.children).forEach((li) => {
        const liText = walk(li, { type: tag, index: idx }).trim();
        if (liText) {
          lines.push(tag === "ol" ? `${idx}. ${liText}` : `• ${liText}`);
          idx += 1;
        }
      });
      lines.push("");
      return "";
    }

    if (tag === "tr") {
      const cells = Array.from(node.children)
        .map((c) => walk(c).replace(/\s+/g, " ").trim())
        .filter(Boolean);
      if (cells.length) lines.push(cells.join(" | "));
      return "";
    }

    if (["p", "div", "h1", "h2", "h3", "h4", "blockquote"].includes(tag)) {
      const hasBlockChild = Array.from(node.children).some((c) =>
        ["p", "div", "ol", "ul", "table", "h1", "h2", "h3", "blockquote"].includes(
          c.tagName.toLowerCase()
        )
      );
      if (hasBlockChild) {
        Array.from(node.childNodes).forEach((ch) => {
          const t = walk(ch);
          if (t && t.trim()) lines.push(t.trim());
        });
        return "";
      }
      const txt = Array.from(node.childNodes).map((ch) => walk(ch)).join("").trim();
      if (txt) {
        lines.push(["h1", "h2", "h3"].includes(tag) ? `*${txt}*` : txt);
      }
      return "";
    }

    if (tag === "table" || tag === "tbody" || tag === "thead") {
      Array.from(node.children).forEach((ch) => walk(ch));
      lines.push("");
      return "";
    }

    const inner = Array.from(node.childNodes).map((ch) => walk(ch, listCtx)).join("");
    if (tag === "strong" || tag === "b") {
      const trimmed = inner.trim();
      return trimmed ? `*${trimmed}*` : inner;
    }
    return inner;
  };

  Array.from(container.childNodes).forEach((ch) => {
    const t = walk(ch);
    if (t && t.trim()) lines.push(t.trim());
  });

  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

export default function BandharanPage({ lang = "en", onBack }) {
  const [store, setStore] = useState(DEFAULT_BANDHARAN_DATA);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("reader"); // 'reader' | 'admin'
  const {
    mainConfig,
    setMainConfig,
    linkConfig,
    portalView,
    setPortalView
  } = usePortalLinks("bandharan");
  const [adminTab, setAdminTab] = useState("editor"); // 'editor' | 'vibhags' | 'tracker'

  // Reader states
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [selectedEmptyVibhagId, setSelectedEmptyVibhagId] = useState("");
  const [indexOpen, setIndexOpen] = useState(() => !getSectionIdFromUrl());
  const [expandedVibhags, setExpandedVibhags] = useState(() =>
    Object.fromEntries(DEFAULT_VIBHAGS.map((v) => [v.id, true]))
  );
  const [search, setSearch] = useState("");
  const [fontScale, setFontScale] = useState(1);
  const [copiedId, setCopiedId] = useState("");
  const [mobileDropOpen, setMobileDropOpen] = useState(false);
  const [mobileDropSearch, setMobileDropSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Admin auth
  const [adminAuth, setAdminAuth] = useState(() => getBandharanAdminAuth());
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  // Admin editor states
  const [form, setForm] = useState(EMPTY_SECTION);
  const [saving, setSaving] = useState(false);
  const [importingFile, setImportingFile] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const [draggedId, setDraggedId] = useState("");
  const [dragOverId, setDragOverId] = useState("");
  const [storageInfo, setStorageInfo] = useState(() => getBandharanStorageInfo());
  const [driveReady, setDriveReady] = useState({ checked: false, rootFolderName: "", rootFolderUrl: "" });

  // Vibhag manager state
  const [newVibhagGu, setNewVibhagGu] = useState("");
  const [newVibhagEn, setNewVibhagEn] = useState("");

  // Reader tracker state
  const [views, setViews] = useState([]);
  const [viewsLoading, setViewsLoading] = useState(false);

  const docInputRef = useRef(null);
  const imgInputRef = useRef(null);
  const quillRef = useRef(null);
  const rulerRef = useRef(null);
  const lastSelectionRef = useRef(null);
  const [activeIndent, setActiveIndent] = useState(0);
  const [draggingRuler, setDraggingRuler] = useState(false);

  const applyParagraphIndent = (level) => {
    const clamped = Math.max(0, Math.min(MAX_INDENT_LEVEL, Math.round(level)));
    setActiveIndent(clamped);
    const editor = quillRef.current?.getEditor?.();
    if (!editor) return;
    const range = editor.getSelection() || lastSelectionRef.current || { index: 0, length: 0 };
    if (range) {
      editor.setSelection(range.index, range.length, "silent");
      editor.format("indent", clamped === 0 ? false : clamped, "user");
    }
  };

  const syncIndentFromSelection = (range) => {
    if (range) lastSelectionRef.current = range;
    const editor = quillRef.current?.getEditor?.();
    if (!editor || !range) return;
    const fmt = editor.getFormat(range);
    setActiveIndent(Number(fmt?.indent) || 0);
  };

  const updateIndentFromPointerX = (clientX) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const ratio = relX / Math.max(1, rect.width);
    const level = Math.round(ratio * MAX_INDENT_LEVEL);
    applyParagraphIndent(level);
  };

  useEffect(() => {
    if (!draggingRuler) return;
    const onMove = (e) => {
      const cx = e.touches ? e.touches[0]?.clientX : e.clientX;
      if (typeof cx === "number") updateIndentFromPointerX(cx);
    };
    const onUp = () => setDraggingRuler(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
    };
  }, [draggingRuler]);

  const isAdmin = Boolean(
    adminAuth?.email && hasBandharanAdminAccess(adminAuth.email, mainConfig?.access?.roles)
  );

  // Keep adminAuth synced when user signs in/out via the Left Side Panel
  useEffect(() => {
    const syncAuth = () => setAdminAuth(getBandharanAdminAuth());
    window.addEventListener("storage", syncAuth);
    return () => window.removeEventListener("storage", syncAuth);
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      const { data } = await loadBandharanData(adminAuth?.idToken || "");
      if (!active) return;
      setStore(data);
      setStorageInfo(getBandharanStorageInfo());
      const vMap = {};
      (data.vibhags || []).forEach((v) => {
        vMap[v.id] = true;
      });
      setExpandedVibhags(vMap);

      const published = (data.sections || []).filter((s) => s.status !== "draft");
      const urlSecId = getSectionIdFromUrl();
      const matched = published.find((s) => s.id === urlSecId);
      setSelectedSectionId(matched?.id || published[0]?.id || "");
      setLoading(false);
    };
    init();
    return () => {
      active = false;
    };
  }, [adminAuth?.idToken]);

  useEffect(() => {
    if (viewMode !== "admin" || !isAdmin || driveReady.checked) return;
    let active = true;
    ensureBandharanDriveFolder().then((res) => {
      if (!active) return;
      setStorageInfo(getBandharanStorageInfo());
      setDriveReady({
        checked: true,
        rootFolderName: res?.rootFolderName || "",
        rootFolderUrl: res?.rootFolderUrl || ""
      });
    });
    return () => {
      active = false;
    };
  }, [viewMode, isAdmin, driveReady.checked]);

  useEffect(() => {
    if (viewMode !== "admin" || adminTab !== "tracker") return;
    setViewsLoading(true);
    loadBandharanViews(adminAuth?.idToken || "").then((list) => {
      setViews(list);
      setViewsLoading(false);
    });
  }, [viewMode, adminTab, adminAuth?.idToken]);

  const vibhags = useMemo(
    () => (Array.isArray(store.vibhags) && store.vibhags.length > 0 ? store.vibhags : DEFAULT_VIBHAGS),
    [store.vibhags]
  );

  const publishedSections = useMemo(
    () => (store.sections || []).filter((s) => s.status !== "draft"),
    [store.sections]
  );

  const getSectionTitle = (sec) => {
    if (!sec) return "";
    if (lang === "gu") return sec.titleGu || sec.titleEn || "";
    return sec.titleEn || sec.titleGu || "";
  };

  const getVibhagTitle = (vibhagId) => {
    const v = vibhags.find((x) => x.id === vibhagId);
    if (!v) return "";
    return lang === "gu" ? v.titleGu || v.titleEn : v.titleEn || v.titleGu;
  };

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return publishedSections;
    return publishedSections.filter((s) => {
      const plain = stripHtml(s.contentHtml || "").toLowerCase();
      return (
        String(s.ruleNo || "").toLowerCase().includes(q) ||
        String(s.titleGu || "").toLowerCase().includes(q) ||
        String(s.titleEn || "").toLowerCase().includes(q) ||
        String(s.bookPage || "").toLowerCase().includes(q) ||
        plain.includes(q)
      );
    });
  }, [publishedSections, search]);

  const activeSection = useMemo(() => {
    return (
      filteredSections.find((s) => s.id === selectedSectionId) ||
      publishedSections.find((s) => s.id === selectedSectionId) ||
      filteredSections[0] ||
      null
    );
  }, [filteredSections, publishedSections, selectedSectionId]);

  const activeIndex = useMemo(() => {
    if (!activeSection) return -1;
    return publishedSections.findIndex((s) => s.id === activeSection.id);
  }, [publishedSections, activeSection]);

  // Book order: 1/N -> 2/N -> 3/N
  const prevSection = activeIndex > 0 ? publishedSections[activeIndex - 1] : null;
  const nextSection =
    activeIndex >= 0 && activeIndex < publishedSections.length - 1
      ? publishedSections[activeIndex + 1]
      : null;

  // Debounced reader view tracking (1.5s)
  useEffect(() => {
    if (viewMode !== "reader" || loading || !activeSection?.id) return;
    const sec = activeSection;
    const t = setTimeout(() => {
      trackBandharanOpen(sec, { lang });
    }, 1500);
    return () => clearTimeout(t);
  }, [viewMode, loading, activeSection?.id]);

  const handleSelectSection = (sec) => {
    setSelectedEmptyVibhagId("");
    setSelectedSectionId(sec.id);
    setMobileDropOpen(false);
    setMobileMenuOpen(false);
    if (typeof window !== "undefined") {
      const url = getBandharanShareUrl(sec.id);
      if (url && window.location.href !== url) {
        window.history.replaceState({}, "", url);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleWhatsAppShare = (sec) => {
    if (!sec) return;
    const shareUrl = getBandharanShareUrl(sec.id);
    const vibhagName = getVibhagTitle(sec.vibhagId);
    const title = sec.titleGu || sec.titleEn || "Bandharan Rule";
    const ruleLabel = sec.ruleNo ? `નિયમ ક્રમાંક ${sec.ruleNo} — ` : "";
    const bodyText = htmlToWhatsAppText(sec.contentHtml || "");

    const header = [
      `*મુંબઈ મેઘવાળ – વણકર જ્ઞાતિ બંધારણ*`,
      vibhagName ? `_${vibhagName}_` : "",
      `*${ruleLabel}${title}*`
    ]
      .filter(Boolean)
      .join("\n");

    const footer = `\n\nRead online:\n${shareUrl}`;

    // Gujarati UTF-8 characters encode to 9 URL chars each; allow up to 30,000 encoded chars (~3,500 Gujarati chars)
    let finalBody = bodyText;
    const maxEncodedLen = 30000;
    const buildMsg = (b) => `${header}${b ? `\n\n${b}` : ""}${footer}`;
    let fullText = buildMsg(finalBody);

    if (encodeURIComponent(fullText).length > maxEncodedLen && finalBody.length > 200) {
      let cut = finalBody.length;
      while (cut > 200 && encodeURIComponent(buildMsg(`${finalBody.slice(0, cut)}...`)).length > maxEncodedLen) {
        cut -= 150;
      }
      finalBody = `${finalBody.slice(0, Math.max(200, cut)).trim()}...`;
      fullText = buildMsg(finalBody);
    }

    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(fullText)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleCopyLink = async (sec) => {
    if (!sec) return;
    const url = getBandharanShareUrl(sec.id);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(sec.id);
      setTimeout(() => setCopiedId(""), 2000);
    } catch {
      window.prompt("Copy Bandharan section link:", url);
    }
  };

  const handleOpenAdmin = () => {
    if (isAdmin) {
      setViewMode((p) => (p === "admin" ? "reader" : "admin"));
      setFeedback({ type: "", message: "" });
    } else {
      setLoginError("");
      setShowLoginModal(true);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    setLoginBusy(true);
    try {
      const auth = await signInBandharanAdmin(loginEmail, loginPass);
      if (!hasBandharanAdminAccess(auth.email)) {
        signOutBandharanAdmin();
        setLoginError("This account does not have Bandharan Admin permission.");
        setLoginBusy(false);
        return;
      }
      setAdminAuth(auth);
      setShowLoginModal(false);
      setLoginPass("");
      setViewMode("admin");
    } catch (err) {
      setLoginError(err?.message || "Invalid email or password.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminLogout = () => {
    signOutBandharanAdmin();
    setAdminAuth(null);
    setViewMode("reader");
  };

  const handleImportWordOrTxt = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportingFile(true);
    setFeedback({ type: "", message: "" });
    try {
      const { html, suggestedTitle } = await importDocxOrTxtToHtml(file);
      setForm((prev) => ({
        ...prev,
        titleGu: prev.titleGu || suggestedTitle,
        contentHtml: prev.contentHtml ? `${prev.contentHtml}${html}` : html
      }));
      setFeedback({
        type: "success",
        message: `Imported "${file.name}". You can now format, underline, highlight, or add boxes below!`
      });
    } catch (err) {
      setFeedback({ type: "error", message: err?.message || "Failed to import file." });
    } finally {
      setImportingFile(false);
    }
  };

  const handleInsertImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingImg(true);
    setFeedback({ type: "", message: "" });
    try {
      const up = await uploadBandharanImage(file, form.titleEn || form.titleGu || "bandharan");
      const imgTag = `<p><img src="${up.imageUrl}" alt="${up.fileName}" /></p>`;
      setForm((prev) => ({
        ...prev,
        contentHtml: `${prev.contentHtml || ""}${imgTag}`
      }));
      setFeedback({
        type: "success",
        message: `Image uploaded to Google Drive (${storageInfo.folderName}) and inserted into the webpage!`
      });
    } catch (err) {
      setFeedback({ type: "error", message: err?.message || "Image upload failed." });
    } finally {
      setUploadingImg(false);
    }
  };

  const insertBoxTemplate = (kind) => {
    let snippet = "";
    if (kind === "samagri") {
      snippet = `<div class="bd-box-samagri"><p><strong>પ્રસંગે લાગનારી સામગ્રી / Checklist</strong></p><ol><li>વસ્તુ ૧</li><li>વસ્તુ ૨</li><li>વસ્તુ ૩</li><li>વસ્તુ ૪</li></ol></div><p><br/></p>`;
    } else if (kind === "rule") {
      snippet = `<div class="bd-box-rule"><p><strong>⚖️ મહત્વનો નિયમ (Important Rule):</strong> અહીં ખાસ નિયમ અથવા સૂચના લખો...</p></div><p><br/></p>`;
    } else if (kind === "note") {
      snippet = `<div class="bd-box-note"><p><strong>📝 નોંધ / સુધારો (Note / Amendment):</strong> અહીં સુધારાની વિગત લખો...</p></div><p><br/></p>`;
    } else if (kind === "table") {
      snippet = `<table class="bd-rule-table"><tbody><tr><th>ક્રમ</th><th>વિગત</th><th>રકમ (₹)</th></tr><tr><td>૧</td><td>વિગત ૧</td><td>₹ ૨૫૧/-</td></tr><tr><td>૨</td><td>વિગત ૨</td><td>₹ ૫૦૧/-</td></tr></tbody></table><p><br/></p>`;
    }
    setForm((prev) => ({
      ...prev,
      contentHtml: `${prev.contentHtml || ""}${snippet}`
    }));
  };

  const handleAutoTranslate = async (direction) => {
    setTranslating(true);
    try {
      if (direction === "enToGu" && form.titleEn.trim()) {
        const gu = await translateBandharanText(form.titleEn, "gu");
        if (gu) setForm((p) => ({ ...p, titleGu: gu }));
      } else if (direction === "guToEn" && form.titleGu.trim()) {
        const en = await translateBandharanText(form.titleGu, "en");
        if (en) setForm((p) => ({ ...p, titleEn: en }));
      }
    } catch {
      // Allow manual typing
    } finally {
      setTranslating(false);
    }
  };

  const handleSaveSection = async (e) => {
    e.preventDefault();
    setFeedback({ type: "", message: "" });
    if (!form.titleGu.trim() && !form.titleEn.trim()) {
      setFeedback({ type: "error", message: "Please enter a Section Title (Gujarati or English)." });
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isEdit = Boolean(form.id);
      const existing = isEdit ? store.sections.find((s) => s.id === form.id) : null;
      const sanitizedHtml = DOMPurify.sanitize(form.contentHtml || "", {
        ADD_ATTR: ["class", "style", "target", "rel"]
      });

      const record = {
        id: form.id || `bd_${Date.now()}`,
        vibhagId: form.vibhagId || vibhags[0]?.id || "vibhag_0",
        ruleNo: form.ruleNo.trim(),
        bookPage: form.bookPage.trim(),
        titleGu: form.titleGu.trim(),
        titleEn: form.titleEn.trim(),
        effectiveDate: form.effectiveDate || "",
        contentHtml: sanitizedHtml,
        status: form.status || "published",
        sortOrder: isEdit
          ? typeof existing?.sortOrder === "number"
            ? existing.sortOrder
            : store.sections.length
          : store.sections.length,
        createdAt: existing?.createdAt || now,
        updatedAt: now
      };

      const nextSections = isEdit
        ? store.sections.map((s) => (s.id === record.id ? record : s))
        : [...store.sections, record];

      const res = await saveBandharanData(
        { ...store, sections: nextSections },
        adminAuth?.idToken || ""
      );
      setStore(res.data);
      if (record.status === "published") setSelectedSectionId(record.id);
      setForm({ ...EMPTY_SECTION, vibhagId: record.vibhagId });
      setFeedback({
        type: "success",
        message: res.ok
          ? isEdit
            ? "Bandharan section updated successfully!"
            : "New Bandharan section published successfully!"
          : "Saved locally, but remote sync failed."
      });
    } catch (err) {
      setFeedback({ type: "error", message: err?.message || "Save failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleEditSection = (sec) => {
    setForm({
      id: sec.id,
      vibhagId: sec.vibhagId || vibhags[0]?.id || "vibhag_0",
      ruleNo: sec.ruleNo || "",
      bookPage: sec.bookPage || "",
      titleGu: sec.titleGu || "",
      titleEn: sec.titleEn || "",
      effectiveDate: sec.effectiveDate || "",
      contentHtml: sec.contentHtml || "",
      status: sec.status || "published"
    });
    setAdminTab("editor");
    setFeedback({ type: "", message: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteSection = async (sec) => {
    if (!window.confirm(`Delete section "${sec.titleGu || sec.titleEn}"?`)) return;
    const nextSections = store.sections
      .filter((s) => s.id !== sec.id)
      .map((s, idx) => ({ ...s, sortOrder: idx }));
    const res = await saveBandharanData({ ...store, sections: nextSections }, adminAuth?.idToken || "");
    setStore(res.data);
  };

  const persistSectionOrder = async (ordered) => {
    const withOrder = ordered.map((s, idx) => ({ ...s, sortOrder: idx }));
    setStore((prev) => ({ ...prev, sections: withOrder }));
    const res = await saveBandharanData({ ...store, sections: withOrder }, adminAuth?.idToken || "");
    setStore(res.data);
  };

  const handleMoveSection = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= store.sections.length) return;
    const list = [...store.sections];
    const [moved] = list.splice(idx, 1);
    list.splice(target, 0, moved);
    await persistSectionOrder(list);
  };

  const handleDropSection = async (targetId) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId("");
      setDragOverId("");
      return;
    }
    const list = [...store.sections];
    const from = list.findIndex((s) => s.id === draggedId);
    const to = list.findIndex((s) => s.id === targetId);
    setDraggedId("");
    setDragOverId("");
    if (from === -1 || to === -1) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    await persistSectionOrder(list);
  };

  const handleAddVibhag = async (e) => {
    e.preventDefault();
    if (!newVibhagGu.trim() && !newVibhagEn.trim()) return;
    const nextV = [
      ...vibhags,
      {
        id: `vibhag_${Date.now()}`,
        order: vibhags.length,
        titleGu: newVibhagGu.trim() || newVibhagEn.trim(),
        titleEn: newVibhagEn.trim() || newVibhagGu.trim()
      }
    ];
    const res = await saveBandharanData({ ...store, vibhags: nextV }, adminAuth?.idToken || "");
    setStore(res.data);
    setNewVibhagGu("");
    setNewVibhagEn("");
  };

  const handleDeleteVibhag = async (vId) => {
    if (!window.confirm("Remove this Vibhag chapter heading?")) return;
    const nextV = vibhags.filter((v) => v.id !== vId);
    const res = await saveBandharanData({ ...store, vibhags: nextV }, adminAuth?.idToken || "");
    setStore(res.data);
  };

  const mobileDropFiltered = useMemo(() => {
    const q = mobileDropSearch.trim().toLowerCase();
    if (!q) return publishedSections;
    return publishedSections.filter(
      (s) =>
        String(s.ruleNo || "").toLowerCase().includes(q) ||
        String(s.titleGu || "").toLowerCase().includes(q) ||
        String(s.titleEn || "").toLowerCase().includes(q)
    );
  }, [publishedSections, mobileDropSearch]);

  const safeActiveHtml = useMemo(() => {
    if (!activeSection?.contentHtml) return "";
    return DOMPurify.sanitize(activeSection.contentHtml, {
      ADD_ATTR: ["class", "style", "target", "rel"]
    });
  }, [activeSection?.contentHtml]);

  return (
    <div className={`bd-page${viewMode === "reader" && portalView === "main" ? " is-reader-mode" : ""}`}>
      {/* MOBILE 2-ROW NATIVE-STYLE READER BAR (Same smooth UX as Meghu Pushp!) */}
      {viewMode === "reader" && portalView === "main" && (
        <div className="bd-mobile-bar">
          <div className="mp-slim-row1">
            <button
              type="button"
              className={`mp-slim-edition-btn${mobileDropOpen ? " is-open" : ""}`}
              onClick={() => {
                setMobileMenuOpen(false);
                setMobileDropOpen((p) => !p);
              }}
            >
              <span className="mp-slim-edition-text">
                {activeSection
                  ? `${activeSection.ruleNo ? `${activeSection.ruleNo}. ` : ""}${getSectionTitle(activeSection)}`
                  : lang === "gu"
                    ? "બંધારણ અનુક્રમણિકા"
                    : "Bandharan Index"}
              </span>
              <span className="mp-slim-caret">{mobileDropOpen ? "▲" : "▾"}</span>
            </button>

            <div className="mp-slim-actions">
              {activeSection && (
                <button
                  type="button"
                  className="mp-slim-wa-btn"
                  onClick={() => handleWhatsAppShare(activeSection)}
                  title="Share on WhatsApp"
                >
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm5.8 14.08c-.24.68-1.42 1.3-1.97 1.38-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.01 2.1 1.33 2.4 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.08.12.08.72-.17 1.4z" />
                  </svg>
                  <span>{lang === "gu" ? "શેર" : "Share"}</span>
                </button>
              )}
              <button
                type="button"
                className="mp-slim-icon-btn"
                onClick={() => setFontScale((s) => (s >= 1.3 ? 1 : Number((s + 0.15).toFixed(2))))}
                title="Adjust Font Size"
              >
                A+
              </button>
              <button
                type="button"
                className="mp-slim-icon-btn"
                onClick={() => {
                  setMobileDropOpen(false);
                  setMobileMenuOpen((p) => !p);
                }}
              >
                {mobileMenuOpen ? "✕" : "⋮"}
              </button>
            </div>
          </div>

          {publishedSections.length > 1 && activeSection && (
            <div className="mp-slim-row2">
              <button
                type="button"
                className="mp-slim-nav-btn"
                disabled={!prevSection}
                onClick={() => prevSection && handleSelectSection(prevSection)}
              >
                ‹ {lang === "gu" ? "અગાઉનો નિયમ" : "Prev Rule"}
              </button>
              <button
                type="button"
                className="mp-slim-nav-center"
                onClick={() => setMobileDropOpen((p) => !p)}
              >
                {activeIndex + 1} / {publishedSections.length}
                {activeSection.bookPage ? ` • પા. ${activeSection.bookPage}` : ""}
              </button>
              <button
                type="button"
                className="mp-slim-nav-btn"
                disabled={!nextSection}
                onClick={() => nextSection && handleSelectSection(nextSection)}
              >
                {lang === "gu" ? "આગળનો નિયમ" : "Next Rule"} ›
              </button>
            </div>
          )}

          {/* Mobile Searchable Rule Index Dropdown */}
          {mobileDropOpen && (
            <div className="mp-slim-editions-drop">
              <div className="mp-slim-editions-drop-head">
                <input
                  type="text"
                  className="mp-search-input"
                  value={mobileDropSearch}
                  onChange={(e) => setMobileDropSearch(e.target.value)}
                  placeholder={lang === "gu" ? "નિયમ નંબર અથવા વિષય શોધો..." : "Search rule no. or topic..."}
                />
                <button
                  type="button"
                  className="mp-slim-icon-btn"
                  onClick={() => setMobileDropOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div className="mp-slim-editions-scroll">
                {mobileDropFiltered.map((sec) => {
                  const isCur = activeSection?.id === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      className={`mp-slim-ed-option${isCur ? " is-active" : ""}`}
                      onClick={() => handleSelectSection(sec)}
                    >
                      {sec.ruleNo && <span className="bd-rule-num">{sec.ruleNo}</span>}
                      <div className="mp-slim-ed-info">
                        <div className="mp-slim-ed-name">{getSectionTitle(sec)}</div>
                        <div className="mp-slim-ed-meta">
                          <span>{getVibhagTitle(sec.vibhagId)}</span>
                        </div>
                      </div>
                      {isCur && <span style={{ color: "#9b1c31", fontWeight: 800 }}>✓</span>}
                    </button>
                  );
                })}
                {mobileDropFiltered.length === 0 && (
                  <div style={{ padding: 14, textAlign: "center", fontSize: "0.84rem", color: "#64748b" }}>
                    {lang === "gu" ? "કોઈ નિયમ મળ્યો નથી." : "No matching rule found."}
                  </div>
                )}
              </div>
            </div>
          )}

          {mobileMenuOpen && (
            <div className="mp-slim-dropdown">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  window.print();
                }}
              >
                🖨️ {lang === "gu" ? "પ્રિન્ટ / PDF" : "Print / Save PDF"}
              </button>
              {activeSection && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleCopyLink(activeSection);
                  }}
                >
                  {copiedId === activeSection.id ? "✅ Link Copied" : "🔗 Copy Rule Link"}
                </button>
              )}
              {linkConfig.showTeam && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPortalView("team");
                  }}
                >
                  👥 {lang === "gu" ? "અમારી ટીમ" : "Our Team"}
                </button>
              )}
              {linkConfig.showGallery && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPortalView("gallery");
                  }}
                >
                  🖼️ {lang === "gu" ? "ફોટો ગેલેરી" : "Photo Gallery"}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleOpenAdmin();
                  }}
                >
                  ⚙️ {lang === "gu" ? "એડમિન / અપલોડ" : "Admin / Upload"}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleAdminLogout();
                  }}
                >
                  🚪 Logout
                </button>
              )}
              {onBack && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onBack();
                  }}
                >
                  🏠 {lang === "gu" ? "મુખ્ય પેજ" : "Home"}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* DESKTOP TOP BAR (Also shown on mobile in Admin mode) */}
      <header className="bd-topbar">
        <div className="bd-topbar-left">
          <div className="bd-topbar-icon">📜</div>
          <div>
            <h1 className="bd-topbar-title">
              {lang === "gu"
                ? "મુંબઈ મેઘવાળ – વણકર જ્ઞાતિ બંધારણ"
                : "Bandharan — Social Rule Book"}
            </h1>
            <p className="bd-topbar-sub">
              {lang === "gu"
                ? `${publishedSections.length} નિયમો • ${vibhags.length} વિભાગ`
                : `${publishedSections.length} Published Rules • ${vibhags.length} Chapters`}
            </p>
          </div>
        </div>

        <div className="bd-topbar-actions">
          {viewMode === "reader" && (linkConfig.showTeam || linkConfig.showGallery) && (
            <div className="px-view-tabs" role="tablist" aria-label="Bandharan Sections">
              <button
                type="button"
                className={`px-view-tab${portalView === "main" ? " is-active" : ""}`}
                onClick={() => setPortalView("main")}
              >
                📜 {lang === "gu" ? "નિયમો" : "Rules"}
              </button>
              {linkConfig.showTeam && (
                <button
                  type="button"
                  className={`px-view-tab${portalView === "team" ? " is-active" : ""}`}
                  onClick={() => setPortalView("team")}
                >
                  👥 {lang === "gu" ? "અમારી ટીમ" : "Our Team"}
                </button>
              )}
              {linkConfig.showGallery && (
                <button
                  type="button"
                  className={`px-view-tab${portalView === "gallery" ? " is-active" : ""}`}
                  onClick={() => setPortalView("gallery")}
                >
                  🖼️ {lang === "gu" ? "ગેલેરી" : "Gallery"}
                </button>
              )}
            </div>
          )}

          {viewMode === "reader" && portalView === "main" && (
            <button
              type="button"
              className="mp-btn mp-btn-ghost"
              onClick={() => setIndexOpen((p) => !p)}
            >
              {indexOpen
                ? lang === "gu"
                  ? "« અનુક્રમણિકા છુપાવો"
                  : "« Hide Index"
                : lang === "gu"
                  ? "📑 અનુક્રમણિકા »"
                  : "📑 Show Index »"}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              className={`mp-btn ${viewMode === "admin" ? "mp-btn-accent" : "mp-btn-ghost"}`}
              onClick={handleOpenAdmin}
            >
              {viewMode === "admin"
                ? lang === "gu"
                  ? "📖 વાંચન વિભાગ"
                  : "📖 Reader View"
                : lang === "gu"
                  ? "⚙️ એડમિન / અપલોડ"
                  : "⚙️ Admin / Upload"}
            </button>
          )}
          {isAdmin && (
            <button type="button" className="mp-btn mp-btn-ghost" onClick={handleAdminLogout}>
              Logout
            </button>
          )}
          {onBack && (
            <button type="button" className="mp-btn mp-btn-ghost" onClick={onBack}>
              ← {lang === "gu" ? "મુખ્ય પેજ" : "Home"}
            </button>
          )}
        </div>
      </header>

      {/* LINKED OUR TEAM VIEW */}
      {viewMode === "reader" && portalView === "team" && (
        <PortalTeamView
          mainConfig={mainConfig}
          committeeName={linkConfig.teamCommittee}
          title={linkConfig.teamTitle}
          lang={lang}
          portalLabel={lang === "gu" ? "બંધારણ" : "Bandharan"}
        />
      )}

      {/* LINKED PHOTO & VIDEO GALLERY VIEW */}
      {viewMode === "reader" && portalView === "gallery" && (
        <PortalGalleryView
          mainConfig={mainConfig}
          galleryTags={linkConfig.galleryTags}
          title={linkConfig.galleryTitle}
          lang={lang}
          portalLabel={lang === "gu" ? "બંધારણ" : "Bandharan"}
        />
      )}

      {/* READER VIEW */}
      {viewMode === "reader" && portalView === "main" && (
        <div className={`bd-reader-shell${indexOpen ? "" : " is-index-collapsed"}`}>
          {indexOpen && (
            <aside className="bd-index-panel" aria-label="Bandharan Index">
              <div className="bd-index-head">
                <div className="bd-index-title-row">
                  <span>📑 {lang === "gu" ? "અનુક્રમણિકા (Index)" : "Bandharan Index"}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="mp-count-pill">{filteredSections.length}</span>
                    <button
                      type="button"
                      className="mp-panel-collapse-btn"
                      onClick={() => setIndexOpen(false)}
                      title="Collapse Index"
                    >
                      «
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  className="mp-search-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    lang === "gu"
                      ? "નિયમ ક્રમાંક અથવા શબ્દ શોધો (દા.ત. છઠ્ઠી, મામેરું)..."
                      : "Search rule no., keyword (e.g. Chhatthi, Mameru)..."
                  }
                />
              </div>

              <div className="bd-index-scroll">
                {vibhags.map((v) => {
                  const itemsInVibhag = filteredSections.filter((s) => s.vibhagId === v.id);
                  if (search.trim() && itemsInVibhag.length === 0) return null;
                  const isExp = expandedVibhags[v.id] !== false;
                  return (
                    <div key={v.id} className="bd-vibhag-group">
                      <button
                        type="button"
                        className="bd-vibhag-header"
                        style={
                          selectedEmptyVibhagId === v.id
                            ? { background: "#fce7ec", boxShadow: "inset 3px 0 0 #9b1c31" }
                            : undefined
                        }
                        onClick={() => {
                          if (itemsInVibhag.length === 0) {
                            setSelectedEmptyVibhagId(v.id);
                            setExpandedVibhags((prev) => ({ ...prev, [v.id]: true }));
                            return;
                          }
                          const viewingThisVibhag =
                            !selectedEmptyVibhagId && activeSection?.vibhagId === v.id;
                          if (!viewingThisVibhag) {
                            setSelectedEmptyVibhagId("");
                            setExpandedVibhags((prev) => ({ ...prev, [v.id]: true }));
                            handleSelectSection(itemsInVibhag[0]);
                          } else {
                            setExpandedVibhags((prev) => ({ ...prev, [v.id]: !isExp }));
                          }
                        }}
                      >
                        <span>{lang === "gu" ? v.titleGu : v.titleEn || v.titleGu}</span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                          <span className="bd-vibhag-count">{itemsInVibhag.length}</span>
                          <span style={{ fontSize: "0.7rem", color: "#9b1c31" }}>
                            {isExp ? "▾" : "▸"}
                          </span>
                        </span>
                      </button>

                      {isExp && (
                        <div className="bd-rule-list">
                          {itemsInVibhag.length === 0 ? (
                            <div style={{ padding: "6px 9px", fontSize: "0.76rem", color: "#94a3b8" }}>
                              {lang === "gu" ? "હજુ નિયમ ઉમેરાયા નથી" : "No rules added yet"}
                            </div>
                          ) : (
                            itemsInVibhag.map((sec) => (
                              <button
                                key={sec.id}
                                type="button"
                                className={`bd-rule-item${activeSection?.id === sec.id ? " is-active" : ""}`}
                                onClick={() => handleSelectSection(sec)}
                              >
                                {sec.ruleNo && <span className="bd-rule-num">{sec.ruleNo}</span>}
                                <span>{getSectionTitle(sec)}</span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Right Heritage Book Webpage Reader */}
          <main className="bd-reader-main">
            {loading ? (
              <div className="mp-empty-state">
                <h2>{lang === "gu" ? "બંધારણ લોડ થઈ રહ્યું છે..." : "Loading Bandharan..."}</h2>
              </div>
            ) : selectedEmptyVibhagId ? (
              <article className="bd-book-sheet">
                <header className="bd-sheet-header">
                  <div className="bd-vibhag-banner">
                    {getVibhagTitle(selectedEmptyVibhagId)}
                  </div>
                  <h2 className="bd-rule-heading" style={{ fontSize: "1.2rem", color: "#64748b", marginTop: 6 }}>
                    {lang === "gu"
                      ? "આ વિભાગની માહિતી હજુ અપડેટ થઈ નથી."
                      : "Information not updated yet."}
                  </h2>
                </header>
                <div className="bd-webpage-body" style={{ textAlign: "center", padding: "36px 24px" }}>
                  <div style={{ fontSize: "2.4rem", marginBottom: 10 }}>📜</div>
                  <p style={{ color: "#475569", maxWidth: 460, margin: "0 auto 18px" }}>
                    {lang === "gu"
                      ? "આ વિભાગના નિયમો અને વિગતો ટૂંક સમયમાં ઉમેરવામાં આવશે."
                      : "Rules and details for this Bandharan section have not been uploaded yet and will be available soon."}
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      className="mp-btn mp-btn-accent"
                      onClick={() => {
                        setForm({ ...EMPTY_SECTION, vibhagId: selectedEmptyVibhagId });
                        setAdminTab("editor");
                        setViewMode("admin");
                        setSelectedEmptyVibhagId("");
                      }}
                    >
                      ➕ {lang === "gu" ? "આ વિભાગમાં માહિતી ઉમેરો" : "Add Content for This Vibhag"}
                    </button>
                  )}
                </div>
              </article>
            ) : activeSection ? (
              <article className="bd-book-sheet">
                <div className="bd-sheet-toolbar">
                  <div className="bd-font-group">
                    <button
                      type="button"
                      className="bd-font-btn"
                      onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))))}
                    >
                      A−
                    </button>
                    <button
                      type="button"
                      className="bd-font-btn"
                      onClick={() => setFontScale(1)}
                    >
                      A
                    </button>
                    <button
                      type="button"
                      className="bd-font-btn"
                      onClick={() => setFontScale((s) => Math.min(1.45, Number((s + 0.1).toFixed(2))))}
                    >
                      A+
                    </button>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      onClick={() => window.print()}
                    >
                      🖨️ {lang === "gu" ? "પ્રિન્ટ / PDF" : "Print / PDF"}
                    </button>
                    <button
                      type="button"
                      className="mp-btn mp-btn-whatsapp"
                      onClick={() => handleWhatsAppShare(activeSection)}
                    >
                      💬 {lang === "gu" ? "WhatsApp શેર" : "WhatsApp"}
                    </button>
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      onClick={() => handleCopyLink(activeSection)}
                    >
                      {copiedId === activeSection.id ? "✅ Copied" : "🔗 Copy Link"}
                    </button>
                  </div>
                </div>

                <header className="bd-sheet-header">
                  {getVibhagTitle(activeSection.vibhagId) && (
                    <div className="bd-vibhag-banner">
                      {getVibhagTitle(activeSection.vibhagId)}
                    </div>
                  )}
                  <h2 className="bd-rule-heading">{getSectionTitle(activeSection)}</h2>
                  <div className="bd-rule-meta">
                    {activeSection.ruleNo && (
                      <span className="bd-rule-badge">
                        {lang === "gu"
                          ? `નિયમ ક્રમાંક ${activeSection.ruleNo}`
                          : `Rule #${activeSection.ruleNo}`}
                      </span>
                    )}
                    {activeSection.bookPage && (
                      <span>
                        📖 {lang === "gu" ? `પાના નં. ${activeSection.bookPage}` : `Page ${activeSection.bookPage}`}
                      </span>
                    )}
                    {activeSection.effectiveDate && <span>📅 {activeSection.effectiveDate}</span>}
                  </div>
                </header>

                <div
                  className="bd-webpage-body"
                  style={{ fontSize: `${fontScale}rem` }}
                  dangerouslySetInnerHTML={{
                    __html:
                      safeActiveHtml ||
                      `<p style="color:#64748b;">${lang === "gu" ? "આ વિભાગની વિગતો હજુ ઉમેરાઈ નથી." : "No content added to this section yet."}</p>`
                  }}
                />

                {publishedSections.length > 1 && (
                  <footer className="bd-sheet-footer">
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      disabled={!prevSection}
                      onClick={() => prevSection && handleSelectSection(prevSection)}
                    >
                      ‹ {lang === "gu" ? "અગાઉનો નિયમ" : "Previous Rule"}
                    </button>
                    <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#881337" }}>
                      {activeIndex + 1} / {publishedSections.length}
                    </span>
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      disabled={!nextSection}
                      onClick={() => nextSection && handleSelectSection(nextSection)}
                    >
                      {lang === "gu" ? "આગળનો નિયમ" : "Next Rule"} ›
                    </button>
                  </footer>
                )}
              </article>
            ) : (
              <div className="mp-empty-state" style={{ maxWidth: 640, marginTop: 24 }}>
                <div style={{ fontSize: "2.4rem" }}>📜</div>
                <h2>
                  {lang === "gu"
                    ? "મુંબઈ મેઘવાળ – વણકર જ્ઞાતિ બંધારણ"
                    : "Bandharan — Social Rule Book"}
                </h2>
                <p style={{ margin: 0, fontSize: "0.9rem" }}>
                  {lang === "gu"
                    ? "તમામ ૧૨ વિભાગ તૈયાર છે. એડમિન Word (.docx), Text (.txt) અથવા Image અપલોડ કરીને નિયમો પ્રકાશિત કરી શકે છે."
                    : "All 12 Bandharan Vibhags are ready. Admins can click 'Admin / Upload' to import Word (.docx), Text (.txt), or Images and format each rule as a webpage."}
                </p>
                {isAdmin && (
                  <button type="button" className="mp-btn mp-btn-accent" onClick={handleOpenAdmin}>
                    ⚙️ {lang === "gu" ? "પ્રથમ નિયમ ઉમેરો" : "Add First Bandharan Section"}
                  </button>
                )}
              </div>
            )}
          </main>
        </div>
      )}

      {/* ADMIN SECTION */}
      {viewMode === "admin" && isAdmin && (
        <div className="mp-admin-wrap">
          <div className={`mp-status-banner ${storageInfo.hasGDriveUrl ? "is-ok" : "is-warn"}`}>
            <span>
              {storageInfo.hasGDriveUrl ? (
                <>
                  ☁️ <strong>Google Drive Folder Ready:</strong>{" "}
                  <code>
                    {driveReady.rootFolderName
                      ? `${driveReady.rootFolderName} / ${storageInfo.folderName}`
                      : storageInfo.folderName}
                  </code>
                  {(driveReady.rootFolderUrl || storageInfo.gdriveRootUrl) && (
                    <>
                      {" "}
                      <a
                        href={driveReady.rootFolderUrl || storageInfo.gdriveRootUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "inherit", fontWeight: 700, textDecoration: "underline" }}
                      >
                        Open Drive Folder ↗
                      </a>
                    </>
                  )}
                </>
              ) : (
                <>⚠️ Google Drive Script URL not detected yet in Storage Routing.</>
              )}
            </span>
            <span style={{ fontSize: "0.78rem" }}>
              Signed in as: <strong>{adminAuth?.email}</strong>
            </span>
          </div>

          <div className="mp-subtabs">
            <button
              type="button"
              className={`mp-subtab${adminTab === "editor" ? " is-active" : ""}`}
              onClick={() => setAdminTab("editor")}
            >
              📝 Sections &amp; Webpage Editor ({store.sections.length})
            </button>
            <button
              type="button"
              className={`mp-subtab${adminTab === "vibhags" ? " is-active" : ""}`}
              onClick={() => setAdminTab("vibhags")}
            >
              📂 Manage Vibhags / Chapters ({vibhags.length})
            </button>
            <button
              type="button"
              className={`mp-subtab${adminTab === "tracker" ? " is-active" : ""}`}
              onClick={() => setAdminTab("tracker")}
            >
              📊 Reader Tracker
            </button>
            <button
              type="button"
              className={`mp-subtab${adminTab === "links" ? " is-active" : ""}`}
              onClick={() => setAdminTab("links")}
            >
              🔗 Link Our Team &amp; Gallery
            </button>
          </div>

          {/* TAB: LINK OUR TEAM & PHOTO GALLERY */}
          {adminTab === "links" && (
            <PortalLinkSettings
              portalId="bandharan"
              portalLabel="Bandharan"
              mainConfig={mainConfig}
              idToken={adminAuth?.idToken}
              onSaved={(updatedMain) => setMainConfig(updatedMain)}
            />
          )}

          {/* TAB 1: SECTION WEBPAGE EDITOR + MANAGE LIST */}
          {adminTab === "editor" && (
            <>
              <section className="mp-card">
                <h2>
                  {form.id
                    ? "✏️ Edit Bandharan Section Webpage"
                    : "➕ Add New Bandharan Section / Rule Webpage"}
                </h2>

                {feedback.message && (
                  <div
                    className={`mp-alert ${feedback.type === "error" ? "is-error" : "is-success"}`}
                    style={{ marginBottom: 14 }}
                  >
                    {feedback.message}
                  </div>
                )}

                <form onSubmit={handleSaveSection} className="mp-form-grid">
                  <div className="mp-field is-full">
                    <label>Select Vibhag (Chapter / Part) *</label>
                    <select
                      className="mp-select"
                      value={form.vibhagId}
                      onChange={(e) => setForm((p) => ({ ...p, vibhagId: e.target.value }))}
                    >
                      {vibhags.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.titleGu} ({v.titleEn})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mp-field">
                    <label>Rule No. / નિયમ ક્રમાંક (e.g., 5 or ૫)</label>
                    <input
                      type="text"
                      className="mp-input"
                      value={form.ruleNo}
                      onChange={(e) => setForm((p) => ({ ...p, ruleNo: e.target.value }))}
                      placeholder="e.g., 5"
                    />
                  </div>

                  <div className="mp-field">
                    <label>Book Page No. / પાના ક્રમાંક (Optional)</label>
                    <input
                      type="text"
                      className="mp-input"
                      value={form.bookPage}
                      onChange={(e) => setForm((p) => ({ ...p, bookPage: e.target.value }))}
                      placeholder="e.g., 13"
                    />
                  </div>

                  <div className="mp-field">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <label style={{ margin: 0 }}>Section Title (Gujarati) *</label>
                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        style={{ padding: "2px 8px", fontSize: "0.72rem" }}
                        disabled={!form.titleEn.trim() || translating}
                        onClick={() => handleAutoTranslate("enToGu")}
                      >
                        🌐 EN → ગુજરાતી
                      </button>
                    </div>
                    <input
                      type="text"
                      className="mp-input"
                      value={form.titleGu}
                      onChange={(e) => setForm((p) => ({ ...p, titleGu: e.target.value }))}
                      placeholder="દા.ત. જન્મ, છઠ્ઠી, નામકરણ અને સુવાવડ"
                    />
                  </div>

                  <div className="mp-field">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <label style={{ margin: 0 }}>Section Title (English — Optional)</label>
                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        style={{ padding: "2px 8px", fontSize: "0.72rem" }}
                        disabled={!form.titleGu.trim() || translating}
                        onClick={() => handleAutoTranslate("guToEn")}
                      >
                        🌐 ગુજરાતી → EN
                      </button>
                    </div>
                    <input
                      type="text"
                      className="mp-input"
                      value={form.titleEn}
                      onChange={(e) => setForm((p) => ({ ...p, titleEn: e.target.value }))}
                      placeholder="e.g., Birth, Chhatthi, Naming & Postnatal Customs"
                    />
                  </div>

                  {/* Upload / Import Word, Text, Image + Insert Box Templates */}
                  <div className="mp-field is-full">
                    <label>Import File or Insert Formatted Box / Image into Webpage</label>
                    <div className="bd-template-bar">
                      <input
                        ref={docInputRef}
                        type="file"
                        accept=".docx,.txt,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        style={{ display: "none" }}
                        onChange={handleImportWordOrTxt}
                      />
                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        disabled={importingFile}
                        onClick={() => docInputRef.current?.click()}
                      >
                        {importingFile ? "⏳ Importing..." : "📄 Upload Word (.docx) / Text (.txt)"}
                      </button>

                      <input
                        ref={imgInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={handleInsertImage}
                      />
                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        disabled={uploadingImg}
                        onClick={() => imgInputRef.current?.click()}
                      >
                        {uploadingImg ? "⏳ Uploading Image..." : "🖼️ Insert Image (Drive)"}
                      </button>

                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        onClick={() => insertBoxTemplate("samagri")}
                      >
                        📦 + Samagri / Checklist Box
                      </button>
                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        onClick={() => insertBoxTemplate("rule")}
                      >
                        ⚖️ + Rule Highlight Box
                      </button>
                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        onClick={() => insertBoxTemplate("note")}
                      >
                        📝 + Amendment Note Box
                      </button>
                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        onClick={() => insertBoxTemplate("table")}
                      >
                        📊 + Rate / Dakshina Table
                      </button>
                    </div>
                  </div>

                  {/* Rich Webpage Content Editor with MS Word-Style Draggable Paragraph Indent Ruler */}
                  <div className="mp-field is-full">
                    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <label style={{ margin: 0 }}>
                        Webpage Content (Format, Bold, Underline, Highlight, Lists, Boxes)
                      </label>
                      <span style={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>
                        📏 Drag ruler slider (▼) left ↔ right to shift selected paragraph(s)
                      </span>
                    </div>
                    <div className="bd-quill-wrap">
                      {/* MS Word-Style Interactive Horizontal Ruler */}
                      <div className="bd-word-ruler-bar">
                        <span className="bd-ruler-badge" title="Current Paragraph Indent Level">
                          Indent: {activeIndent}
                        </span>
                        <div
                          ref={rulerRef}
                          className="bd-ruler-track"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setDraggingRuler(true);
                            updateIndentFromPointerX(e.clientX);
                          }}
                          onTouchStart={(e) => {
                            setDraggingRuler(true);
                            if (e.touches?.[0]) updateIndentFromPointerX(e.touches[0].clientX);
                          }}
                          title="Click or drag left/right to move paragraph indent like MS Word"
                        >
                          {Array.from({ length: MAX_INDENT_LEVEL + 1 }).map((_, lvl) => (
                            <span
                              key={lvl}
                              className="bd-ruler-tick"
                              style={{ left: `${(lvl / MAX_INDENT_LEVEL) * 100}%` }}
                            >
                              {lvl}
                            </span>
                          ))}
                          <div
                            className={`bd-ruler-handle${draggingRuler ? " is-dragging" : ""}`}
                            style={{ left: `${(activeIndent / MAX_INDENT_LEVEL) * 100}%` }}
                            title="Drag left or right to push paragraph"
                          >
                            ▼
                          </div>
                        </div>
                        <div className="bd-ruler-nudges">
                          <button
                            type="button"
                            className="bd-ruler-nudge-btn"
                            disabled={activeIndent <= 0}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyParagraphIndent(activeIndent - 1);
                            }}
                            title="Push Paragraph Left"
                          >
                            ⇤
                          </button>
                          <button
                            type="button"
                            className="bd-ruler-nudge-btn"
                            disabled={activeIndent >= MAX_INDENT_LEVEL}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyParagraphIndent(activeIndent + 1);
                            }}
                            title="Push Paragraph Right"
                          >
                            ⇥
                          </button>
                        </div>
                      </div>

                      <ReactQuill
                        ref={quillRef}
                        theme="snow"
                        value={form.contentHtml}
                        onChange={(val) => setForm((p) => ({ ...p, contentHtml: val }))}
                        onChangeSelection={(range) => syncIndentFromSelection(range)}
                        modules={QUILL_MODULES}
                        placeholder="Upload a Word (.docx) / Text (.txt) file above, or type/paste your Bandharan rule clauses here and format with bold, underline, highlighter, or boxes..."
                      />
                    </div>
                  </div>

                  <div className="mp-field">
                    <label>Publish Status</label>
                    <select
                      className="mp-select"
                      value={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                    >
                      <option value="published">Published (Visible on Frontend)</option>
                      <option value="draft">Draft (Hidden)</option>
                    </select>
                  </div>

                  <div
                    className="mp-field"
                    style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "flex-end", gap: 10 }}
                  >
                    {form.id && (
                      <button
                        type="button"
                        className="mp-btn mp-btn-outline"
                        onClick={() => {
                          setForm(EMPTY_SECTION);
                          setFeedback({ type: "", message: "" });
                        }}
                      >
                        Cancel Edit
                      </button>
                    )}
                    <button type="submit" className="mp-btn mp-btn-accent" disabled={saving}>
                      {saving
                        ? "Saving..."
                        : form.id
                          ? "💾 Update Bandharan Section"
                          : "🚀 Save & Publish Section"}
                    </button>
                  </div>
                </form>
              </section>

              {/* Manage Sections Table with Drag-and-Drop Reordering */}
              <section className="mp-card">
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginBottom: 14 }}>
                  <h2 style={{ margin: 0 }}>📚 Manage Bandharan Sections ({store.sections.length})</h2>
                  <span style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: 600 }}>
                    ↕️ Drag rows (⋮⋮) or use ↑ ↓ arrows to reorder rules
                  </span>
                </div>

                {store.sections.length === 0 ? (
                  <p style={{ color: "#64748b", fontSize: "0.88rem", margin: 0 }}>
                    No Bandharan sections uploaded yet. Use the form above to add your first rule webpage.
                  </p>
                ) : (
                  <div className="mp-admin-table-wrap">
                    <table className="mp-admin-table">
                      <thead>
                        <tr>
                          <th style={{ width: 76 }}>Order</th>
                          <th>Rule No.</th>
                          <th>Vibhag &amp; Title</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {store.sections.map((sec, idx) => (
                          <tr
                            key={sec.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedId(sec.id);
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOverId !== sec.id) setDragOverId(sec.id);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              handleDropSection(sec.id);
                            }}
                            onDragEnd={() => {
                              setDraggedId("");
                              setDragOverId("");
                            }}
                            className={`mp-drag-row${draggedId === sec.id ? " is-dragging" : ""}${dragOverId === sec.id && draggedId !== sec.id ? " is-drag-over" : ""}`}
                          >
                            <td>
                              <div className="mp-order-cell">
                                <span className="mp-drag-handle">⋮⋮</span>
                                <div className="mp-order-arrows">
                                  <button
                                    type="button"
                                    className="mp-order-btn"
                                    disabled={idx === 0}
                                    onClick={() => handleMoveSection(idx, -1)}
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    className="mp-order-btn"
                                    disabled={idx === store.sections.length - 1}
                                    onClick={() => handleMoveSection(idx, 1)}
                                  >
                                    ↓
                                  </button>
                                </div>
                              </div>
                            </td>
                            <td>
                              {sec.ruleNo ? <span className="bd-rule-num">{sec.ruleNo}</span> : "—"}
                            </td>
                            <td>
                              <strong>{sec.titleGu || sec.titleEn}</strong>
                              <div style={{ fontSize: "0.75rem", color: "#64748b" }}>
                                {getVibhagTitle(sec.vibhagId)}
                              </div>
                            </td>
                            <td>
                              <span className={`mp-badge ${sec.status === "draft" ? "is-draft" : "is-published"}`}>
                                {sec.status === "draft" ? "Draft" : "Published"}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                <button
                                  type="button"
                                  className="mp-btn mp-btn-whatsapp"
                                  onClick={() => handleWhatsAppShare(sec)}
                                >
                                  💬 Share
                                </button>
                                <button
                                  type="button"
                                  className="mp-btn mp-btn-outline"
                                  onClick={() => {
                                    handleSelectSection(sec);
                                    setViewMode("reader");
                                  }}
                                >
                                  👁️ View
                                </button>
                                <button
                                  type="button"
                                  className="mp-btn mp-btn-outline"
                                  onClick={() => handleEditSection(sec)}
                                >
                                  ✏️ Edit
                                </button>
                                <button
                                  type="button"
                                  className="mp-btn mp-btn-danger"
                                  onClick={() => handleDeleteSection(sec)}
                                >
                                  🗑️
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* TAB 2: MANAGE VIBHAGS */}
          {adminTab === "vibhags" && (
            <section className="mp-card">
              <h2>📂 Manage Bandharan Vibhags (Chapters)</h2>
              <form onSubmit={handleAddVibhag} className="mp-form-grid" style={{ marginBottom: 18 }}>
                <div className="mp-field">
                  <label>Vibhag Name (Gujarati) *</label>
                  <input
                    type="text"
                    className="mp-input"
                    required
                    value={newVibhagGu}
                    onChange={(e) => setNewVibhagGu(e.target.value)}
                    placeholder="દા.ત. વિભાગ ૧૨ — નવા નિયમો"
                  />
                </div>
                <div className="mp-field">
                  <label>Vibhag Name (English — Optional)</label>
                  <input
                    type="text"
                    className="mp-input"
                    value={newVibhagEn}
                    onChange={(e) => setNewVibhagEn(e.target.value)}
                    placeholder="e.g., Part 12 — New Amendments"
                  />
                </div>
                <div className="mp-field is-full" style={{ alignItems: "flex-end" }}>
                  <button type="submit" className="mp-btn mp-btn-accent">
                    ➕ Add Vibhag Chapter
                  </button>
                </div>
              </form>

              <div className="mp-admin-table-wrap">
                <table className="mp-admin-table">
                  <thead>
                    <tr>
                      <th>Gujarati Title</th>
                      <th>English Title</th>
                      <th>Rules</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vibhags.map((v) => (
                      <tr key={v.id}>
                        <td><strong>{v.titleGu}</strong></td>
                        <td>{v.titleEn}</td>
                        <td>
                          <span className="mp-count-pill">
                            {store.sections.filter((s) => s.vibhagId === v.id).length}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="mp-btn mp-btn-danger"
                            onClick={() => handleDeleteVibhag(v.id)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 3: READER TRACKER */}
          {adminTab === "tracker" && (
            <section className="mp-card">
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10, marginBottom: 14 }}>
                <h2 style={{ margin: 0 }}>📊 Bandharan Reader Tracker ({views.length})</h2>
                <button
                  type="button"
                  className="mp-btn mp-btn-accent"
                  disabled={views.length === 0}
                  onClick={() => exportBandharanViewsExcel(views)}
                >
                  📥 Export Excel (.xlsx)
                </button>
              </div>
              {viewsLoading ? (
                <p style={{ color: "#64748b" }}>Loading views...</p>
              ) : views.length === 0 ? (
                <p style={{ color: "#64748b", margin: 0 }}>
                  No Bandharan views recorded yet. Views appear automatically when members read rules.
                </p>
              ) : (
                <div className="mp-admin-table-wrap">
                  <table className="mp-admin-table">
                    <thead>
                      <tr>
                        <th>Date &amp; Time</th>
                        <th>Rule / Section</th>
                        <th>Reader / Mobile / Email</th>
                        <th>Location</th>
                        <th>Device</th>
                      </tr>
                    </thead>
                    <tbody>
                      {views.map((v) => (
                        <tr key={v.id}>
                          <td style={{ whiteSpace: "nowrap", fontSize: "0.8rem" }}>
                            {v.openedAt ? new Date(v.openedAt).toLocaleString("en-IN") : "—"}
                          </td>
                          <td>
                            {v.ruleNo && <span className="bd-rule-num" style={{ marginRight: 6 }}>{v.ruleNo}</span>}
                            <strong>{v.sectionTitle}</strong>
                          </td>
                          <td>
                            <strong>{v.readerName}</strong>
                            {v.mobile && <div style={{ fontSize: "0.76rem" }}>📞 {v.mobile}</div>}
                            {v.email && <div style={{ fontSize: "0.76rem", color: "#475569" }}>✉️ {v.email}</div>}
                          </td>
                          <td style={{ fontSize: "0.8rem" }}>📍 {v.location}</td>
                          <td style={{ fontSize: "0.8rem" }}>{v.deviceType} • {v.os}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Admin Login Modal */}
      {showLoginModal && (
        <div className="mp-modal-backdrop" onClick={() => setShowLoginModal(false)}>
          <div className="mp-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mp-modal-head">
              <h3>🔐 Bandharan Admin Login</h3>
              <button
                type="button"
                className="mp-btn mp-btn-outline"
                style={{ padding: "4px 10px" }}
                onClick={() => setShowLoginModal(false)}
              >
                ✕
              </button>
            </div>
            {loginError && <div className="mp-alert is-error">{loginError}</div>}
            <form onSubmit={handleAdminLogin} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="mp-field">
                <label>Admin Email</label>
                <input
                  type="email"
                  className="mp-input"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </div>
              <div className="mp-field">
                <label>Password</label>
                <input
                  type="password"
                  className="mp-input"
                  required
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                />
              </div>
              <button type="submit" className="mp-btn mp-btn-accent" disabled={loginBusy}>
                {loginBusy ? "Signing in..." : "Sign In"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
