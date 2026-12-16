import React, { useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import "./letterEditor.css";
import PortalTeamView from "../components/PortalTeamView";
import PortalGalleryView from "../components/PortalGalleryView";
import PortalLinkSettings from "../components/PortalLinkSettings";
import { usePortalLinks } from "../components/usePortalLinks";
import {
  fetchMainSiteConfig,
  normalizeMediaImageUrl,
  syncUserPermissionInAccessControl
} from "../components/portalLinksApi";
import {
  buildWhatsAppFormattedText,
  canUserViewLetter,
  checkLetterEditorAccess,
  copyLetterPageImageToClipboard,
  DEFAULT_LETTER_STORE,
  downloadBlobAsFile,
  exportLetterViewsExcel,
  getEligibleLetterShareUsers,
  getLetterEditorAuth,
  getLetterFieldLabels,
  getLetterOwnerEmail,
  getNoticeShareUrl,
  importWordOrTextToHtml,
  isLetterOwner,
  LETTER_CATEGORIES,
  loadLetterEditorStore,
  loadLetterViews,
  normalizeEmail,
  openWhatsAppWithText,
  PAGE_BORDERS,
  paginateLetterContent,
  printOfficialLetterPdf,
  renderLetterPageToPngBlob,
  saveLetterEditorStore,
  shareLetterBlobNative,
  signInLetterEditorAdmin,
  signOutLetterEditorAdmin,
  translateTextEnToGu
} from "./letterEditorApi";

const QUILL_MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    [{ size: ["small", false, "large", "huge"] }],
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    [{ align: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    [{ indent: "-1" }, { indent: "+1" }],
    ["blockquote", "link", "clean"]
  ]
};

const FONT_OPTIONS = [
  { value: "'Noto Sans Gujarati', 'DM Sans', sans-serif", label: "Noto Sans Gujarati (Default)" },
  { value: "'Playfair Display', Georgia, serif", label: "Playfair / Formal Serif" },
  { value: "Georgia, 'Times New Roman', serif", label: "Georgia / Times Classic" },
  { value: "Arial, Helvetica, sans-serif", label: "Arial / Clean Sans" }
];

const EMOJI_GROUPS = [
  {
    label: "Official & Notices",
    emojis: ["📌", "📢", "📣", "📋", "✅", "⭐", "🔔", "📅", "🕒", "📍", "📞", "✉️", "🔗", "📄", "🏛️", "📰", "⚠️", "❗"]
  },
  {
    label: "Greetings & Festive",
    emojis: ["🙏", "💐", "🌸", "🌺", "🎉", "🎊", "🪔", "🕉️", "🤝", "❤️", "✨", "🌟", "🙌", "👏", "🕊️", "🎁", "🥇", "🏆"]
  },
  {
    label: "Numbers & Arrows",
    emojis: ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟", "➡️", "▶️", "🔹", "🔸", "▪️", "✔️", "❌", "👉"]
  },
  {
    label: "Community & Education",
    emojis: ["👥", "👨‍👩‍👧‍👦", "🎓", "📚", "💼", "💍", "🪪", "🏥", "🩺", "🌳", "🍽️", "🚌", "📸", "🎥", "💬", "📱", "💻", "🇮🇳"]
  }
];

const createEmptyLetter = (defaultLang = "en") => ({
  id: "",
  title: "",
  letterLang: defaultLang === "gu" ? "gu" : "en",
  category: "Official Letter",
  status: "draft",
  orgHeading: "મુંબઈ મેઘવાળ પંચાયત (સેન્ટ્રલ વર્કિંગ કમિટી)",
  refNo: "",
  date: new Date().toISOString().slice(0, 10),
  recipient: "",
  subject: "",
  subjectAlign: "left",
  subjectIndent: 0,
  subjectBold: true,
  subjectItalic: false,
  subjectUnderline: false,
  subjectHighlight: "",
  bodyHtml: "<p></p>",
  waHeaderUrl: "",
  includeTrackableLink: true,
  letterheadUrl: "",
  letterheadMode: "fullpage",
  letterheadHeight: 145,
  letterheadPadTop: 255,
  letterheadPadX: 56,
  letterheadPadBottom: 80,
  repeatLetterheadOnAllPages: false,
  verticalAlign: "top",
  signatureUrl: "",
  signatoryName: "",
  signatoryRole: "",
  pageBorder: "heritage",
  fontFamily: "'Noto Sans Gujarati', 'DM Sans', sans-serif",
  lineHeight: "1.65",
  updatedAt: "",
  updatedBy: "",
  createdBy: "",
  sharedWith: []
});

export default function LetterEditorPage({ lang = "en", onBack }) {
  const [auth, setAuth] = useState(() => getLetterEditorAuth());
  const [store, setStore] = useState(DEFAULT_LETTER_STORE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState(null);

  // Login form state (admin-only page)
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Active workspace view: editor | team | gallery | links | access
  const [activeView, setActiveView] = useState("editor");
  const { mainConfig, setMainConfig, linkConfig } = usePortalLinks("letter-editor");

  // Draft Library & Editor state
  const [draft, setDraft] = useState(() => createEmptyLetter(lang));
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [indentLevel, setIndentLevel] = useState(0);
  const [translating, setTranslating] = useState(false);
  const isMobileViewport = () => typeof window !== "undefined" && window.innerWidth < 768;
  const [showLibrary, setShowLibrary] = useState(() => !isMobileViewport());
  const [mobileToolsOpen, setMobileToolsOpen] = useState(() => !isMobileViewport());
  const [mobileMetaOpen, setMobileMetaOpen] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [previewMode, setPreviewMode] = useState("a4"); // 'a4' | 'whatsapp'
  const [previewZoom, setPreviewZoom] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 520 ? 0.4 : 0.5
  );
  const [showGuideLines, setShowGuideLines] = useState(true);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState("letters"); // 'letters' | 'templates' | 'letterheads'
  const [templateSearch, setTemplateSearch] = useState("");

  // Modals: Media Library Picker + WhatsApp Preview
  const [mediaPickerTarget, setMediaPickerTarget] = useState(null); // null | 'letterhead' | 'signature' | 'inline'
  const [mediaSearch, setMediaSearch] = useState("");
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waDraftText, setWaDraftText] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [waCopied, setWaCopied] = useState(false);
  const [copyingImgPage, setCopyingImgPage] = useState(null);
  const [copiedImgPage, setCopiedImgPage] = useState(null);
  const [imgCopyMsg, setImgCopyMsg] = useState("");
  const [sharePreviewOpen, setSharePreviewOpen] = useState(false);
  const [sharePreviewLoading, setSharePreviewLoading] = useState(false);
  const [sharePreviewPages, setSharePreviewPages] = useState([]); // [{ pageNo, blob, dataUrl }]

  // Super Admin access manager
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminName, setNewAdminName] = useState("");

  // Per-item Share Access modal (share specific Letter OR Template with another Letter Editor user)
  const [shareAccessTarget, setShareAccessTarget] = useState(null); // { type: 'letter' | 'template', id: string } | null
  const [shareTargetEmail, setShareTargetEmail] = useState("");

  // Open Rate Tracker state
  const [viewsList, setViewsList] = useState([]);
  const [viewsLoading, setViewsLoading] = useState(false);
  const [trackerLetterFilter, setTrackerLetterFilter] = useState("ALL");

  const quillRef = useRef(null);
  const fileImportRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    loadLetterEditorStore().then((data) => {
      if (!mounted) return;
      setStore(data);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const access = useMemo(
    () => checkLetterEditorAccess(auth, store.allowedAdmins),
    [auth, store.allowedAdmins]
  );

  const currentUserEmail = useMemo(() => normalizeEmail(auth?.email), [auth?.email]);

  // Only letters created by the signed-in user OR explicitly shared with them
  const visibleLetters = useMemo(() => {
    const list = Array.isArray(store.letters) ? store.letters : [];
    if (!currentUserEmail) return [];
    return list.filter((item) =>
      canUserViewLetter(item, currentUserEmail, access.isSuperAdmin)
    );
  }, [store.letters, currentUserEmail, access.isSuperAdmin]);

  // Ensure active draft always belongs to / is shared with the currently signed-in user
  useEffect(() => {
    if (loading || !access.allowed) return;
    setDraft((prev) => {
      if (prev?.id) {
        const stillVisible = visibleLetters.find((x) => x.id === prev.id);
        if (stillVisible) return prev;
        return visibleLetters[0] || createEmptyLetter(lang);
      }
      // On initial load (empty untouched draft), open first visible letter if any
      if (!prev.title && !prev.subject && (!prev.bodyHtml || prev.bodyHtml === "<p></p>")) {
        return visibleLetters[0] || prev;
      }
      return prev;
    });
  }, [loading, access.allowed, currentUserEmail, visibleLetters, lang]);

  // Users who have Letter & WhatsApp Editor access (eligible for Share dropdown)
  const eligibleShareUsers = useMemo(
    () =>
      getEligibleLetterShareUsers(
        mainConfig,
        store.allowedAdmins,
        currentUserEmail,
        store.letters
      ),
    [mainConfig, store.allowedAdmins, currentUserEmail, store.letters]
  );

  const shareAccessItem = useMemo(() => {
    if (!shareAccessTarget?.id) return null;
    if (shareAccessTarget.type === "template") {
      return (store.contentTemplates || []).find((x) => x.id === shareAccessTarget.id) || null;
    }
    return (store.letters || []).find((x) => x.id === shareAccessTarget.id) || null;
  }, [store.letters, store.contentTemplates, shareAccessTarget]);

  const mediaItems = useMemo(() => {
    const raw = Array.isArray(mainConfig?.mediaLibrary) ? mainConfig.mediaLibrary : [];
    const q = mediaSearch.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((m) =>
      [m.name, m.category, m.tag, m.title]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [mainConfig?.mediaLibrary, mediaSearch]);

  const filteredLetters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleLetters.filter((item) => {
      if (categoryFilter !== "All" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return [item.title, item.subject, item.refNo, item.recipient, item.category]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [visibleLetters, searchQuery, categoryFilter]);

  const notify = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const handleRefreshAll = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const [latestStore, latestMain] = await Promise.all([
        loadLetterEditorStore(auth?.idToken || ""),
        fetchMainSiteConfig(true)
      ]);
      if (latestStore) setStore(latestStore);
      if (latestMain) {
        setMainConfig(latestMain);
        if (Array.isArray(latestMain?.access?.roles)) {
          window.__MMP_ACCESS_ROLES__ = latestMain.access.roles;
          try {
            localStorage.setItem("trustAccessRoles", JSON.stringify(latestMain.access.roles));
          } catch {}
        }
      }
      notify("ok", "Refreshed latest letters & access permissions!");
    } catch (err) {
      notify("err", err?.message || "Failed to refresh.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const signed = await signInLetterEditorAdmin(loginEmail.trim(), loginPass);
      setAuth(signed);
      window.dispatchEvent(new Event("storage"));
    } catch (err) {
      setLoginError(err?.message || "Invalid admin credentials.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = () => {
    signOutLetterEditorAdmin();
    setAuth(null);
    window.dispatchEvent(new Event("storage"));
  };

  const handleSaveLetter = async () => {
    if (!draft.title.trim() && !draft.subject.trim()) {
      notify("err", "Please enter a Letter Title or Subject before saving.");
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const existing = Array.isArray(store.letters) ? store.letters : [];
      const existsIdx = draft.id ? existing.findIndex((x) => x.id === draft.id) : -1;
      const prevItem = existsIdx >= 0 ? existing[existsIdx] : null;

      const savedItem = {
        ...draft,
        id: draft.id || `ltr_${Date.now()}`,
        title: draft.title.trim() || draft.subject.trim(),
        createdBy:
          normalizeEmail(draft.createdBy) ||
          normalizeEmail(prevItem?.createdBy) ||
          normalizeEmail(prevItem?.updatedBy) ||
          currentUserEmail ||
          "admin",
        sharedWith: Array.isArray(draft.sharedWith)
          ? draft.sharedWith.map(normalizeEmail).filter(Boolean)
          : Array.isArray(prevItem?.sharedWith)
          ? prevItem.sharedWith.map(normalizeEmail).filter(Boolean)
          : [],
        updatedAt: now,
        updatedBy: currentUserEmail || auth?.email || "admin"
      };
      const nextLetters =
        existsIdx >= 0
          ? existing.map((x, i) => (i === existsIdx ? savedItem : x))
          : [savedItem, ...existing];

      const nextStore = await saveLetterEditorStore(
        { ...store, letters: nextLetters },
        auth?.idToken
      );
      setStore(nextStore);
      setDraft(savedItem);
      notify("ok", "Letter saved to your private library!");
    } catch (err) {
      notify("err", err?.message || "Failed to save letter.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLetter = async (id) => {
    const target = (store.letters || []).find((x) => x.id === id);
    if (!target) return;
    if (!isLetterOwner(target, currentUserEmail, access.isSuperAdmin)) {
      notify("err", "Only the creator of this letter can delete it.");
      return;
    }
    if (!window.confirm("Delete this letter from the library?")) return;
    setSaving(true);
    try {
      const nextLetters = (store.letters || []).filter((x) => x.id !== id);
      const nextStore = await saveLetterEditorStore(
        { ...store, letters: nextLetters },
        auth?.idToken
      );
      setStore(nextStore);
      if (shareAccessTarget?.type === "letter" && shareAccessTarget?.id === id) {
        setShareAccessTarget(null);
      }
      if (draft.id === id) {
        const nextVisible = nextLetters.filter((x) =>
          canUserViewLetter(x, currentUserEmail, access.isSuperAdmin)
        );
        setDraft(nextVisible[0] || createEmptyLetter(lang));
      }
      notify("ok", "Letter deleted.");
    } catch (err) {
      notify("err", err?.message || "Delete failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleLeaveSharedLetter = async (id) => {
    const target = (store.letters || []).find((x) => x.id === id);
    if (!target) return;
    if (!window.confirm("Remove this shared letter from your list?")) return;
    setSaving(true);
    try {
      const nextLetters = (store.letters || []).map((x) =>
        x.id === id
          ? {
              ...x,
              sharedWith: (Array.isArray(x.sharedWith) ? x.sharedWith : []).filter(
                (e) => normalizeEmail(e) !== currentUserEmail
              )
            }
          : x
      );
      const nextStore = await saveLetterEditorStore(
        { ...store, letters: nextLetters },
        auth?.idToken
      );
      setStore(nextStore);
      if (draft.id === id) {
        const nextVisible = nextLetters.filter((x) =>
          canUserViewLetter(x, currentUserEmail, access.isSuperAdmin)
        );
        setDraft(nextVisible[0] || createEmptyLetter(lang));
      }
      notify("ok", "Removed from your shared letters.");
    } catch (err) {
      notify("err", err?.message || "Failed to remove shared letter.");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenShareAccess = (itemObj, type = "letter") => {
    if (!itemObj?.id) {
      notify(
        "err",
        type === "template"
          ? "Please save this template first before sharing it."
          : "Please save this letter first before sharing it with another user."
      );
      return;
    }
    if (!isLetterOwner(itemObj, currentUserEmail, access.isSuperAdmin)) {
      notify(
        "err",
        `Only the creator of this ${type === "template" ? "template" : "letter"} can manage sharing access.`
      );
      return;
    }
    setShareAccessTarget({ type, id: itemObj.id });
    setShareTargetEmail("");
  };

  const handleShareItemWithUser = async (type, itemId, targetEmail) => {
    const clean = normalizeEmail(targetEmail);
    if (!clean) return;
    const isEligible = eligibleShareUsers.some((u) => u.email === clean);
    if (!isEligible) {
      notify("err", "Selected user does not have Letter & WhatsApp Editor access.");
      return;
    }
    setSaving(true);
    try {
      const storeKey = type === "template" ? "contentTemplates" : "letters";
      const nextList = (store[storeKey] || []).map((x) => {
        if (x.id !== itemId) return x;
        const prev = Array.isArray(x.sharedWith) ? x.sharedWith.map(normalizeEmail) : [];
        if (prev.includes(clean)) return x;
        return {
          ...x,
          createdBy: getLetterOwnerEmail(x) || currentUserEmail,
          sharedWith: [...prev, clean]
        };
      });
      const nextStore = await saveLetterEditorStore(
        { ...store, [storeKey]: nextList },
        auth?.idToken
      );
      setStore(nextStore);
      if (type === "letter" && draft.id === itemId) {
        const updated = nextList.find((x) => x.id === itemId);
        if (updated) setDraft(updated);
      }
      setShareTargetEmail("");
      notify("ok", `Shared ${type === "template" ? "template" : "letter"} with ${clean}`);
    } catch (err) {
      notify("err", err?.message || "Failed to share.");
    } finally {
      setSaving(false);
    }
  };

  const handleUnshareItemWithUser = async (type, itemId, targetEmail) => {
    const clean = normalizeEmail(targetEmail);
    setSaving(true);
    try {
      const storeKey = type === "template" ? "contentTemplates" : "letters";
      const nextList = (store[storeKey] || []).map((x) => {
        if (x.id !== itemId) return x;
        return {
          ...x,
          sharedWith: (Array.isArray(x.sharedWith) ? x.sharedWith : []).filter(
            (e) => normalizeEmail(e) !== clean
          )
        };
      });
      const nextStore = await saveLetterEditorStore(
        { ...store, [storeKey]: nextList },
        auth?.idToken
      );
      setStore(nextStore);
      if (type === "letter" && draft.id === itemId) {
        const updated = nextList.find((x) => x.id === itemId);
        if (updated) setDraft(updated);
      }
      notify("ok", `Removed access for ${clean}`);
    } catch (err) {
      notify("err", err?.message || "Failed to revoke access.");
    } finally {
      setSaving(false);
    }
  };

  const handleLeaveSharedTemplate = async (tplId) => {
    if (!window.confirm("Remove this shared template from your list?")) return;
    setSaving(true);
    try {
      const nextTpls = (store.contentTemplates || []).map((t) =>
        t.id === tplId
          ? {
              ...t,
              sharedWith: (Array.isArray(t.sharedWith) ? t.sharedWith : []).filter(
                (e) => normalizeEmail(e) !== currentUserEmail
              )
            }
          : t
      );
      const nextStore = await saveLetterEditorStore(
        { ...store, contentTemplates: nextTpls },
        auth?.idToken
      );
      setStore(nextStore);
      notify("ok", "Removed from your shared templates.");
    } catch (err) {
      notify("err", err?.message || "Failed to remove shared template.");
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateLetter = (item) => {
    setDraft({
      ...item,
      id: "",
      title: `${item.title || item.subject || "Letter"} (Copy)`,
      status: "draft",
      date: new Date().toISOString().slice(0, 10),
      createdBy: currentUserEmail,
      sharedWith: []
    });
    notify("ok", "Duplicated as new draft — click Save Draft when ready.");
  };

  // Fix Microsoft Edge "Smart Link" paste: when pasting a copied URL from the address bar,
  // paste the actual visible URL (https://...) instead of the hidden page title!
  useEffect(() => {
    const quill = quillRef.current?.getEditor?.();
    const root = quill?.root;
    if (!quill || !root) return;

    const handlePaste = (e) => {
      const plain = (e.clipboardData?.getData("text/plain") || "").trim();
      if (/^https?:\/\/\S+$/i.test(plain)) {
        e.preventDefault();
        e.stopPropagation();
        const range = quill.getSelection(true);
        const idx = range ? range.index : quill.getLength();
        if (range && range.length > 0) {
          quill.deleteText(idx, range.length, "user");
        }
        quill.insertText(idx, plain, { link: plain }, "user");
        quill.setSelection(idx + plain.length, 0, "silent");
      }
    };

    root.addEventListener("paste", handlePaste, true);
    return () => root.removeEventListener("paste", handlePaste, true);
  }, [activeView, access.allowed]);

  // Insert rich HTML blocks into Quill editor
  const insertSnippet = (htmlSnippet) => {
    const quill = quillRef.current?.getEditor?.();
    if (!quill) {
      setDraft((prev) => ({ ...prev, bodyHtml: `${prev.bodyHtml || ""}${htmlSnippet}` }));
      return;
    }
    const range = quill.getSelection(true);
    const index = range ? range.index : quill.getLength();
    quill.clipboard.dangerouslyPasteHTML(index, htmlSnippet);
    quill.setSelection(index + 1, 0);
  };

  // Insert emoji cleanly at current Quill cursor position
  const insertEmoji = (emoji) => {
    const quill = quillRef.current?.getEditor?.();
    if (!quill) {
      setDraft((prev) => ({ ...prev, bodyHtml: `${prev.bodyHtml || ""}${emoji}` }));
      setEmojiOpen(false);
      return;
    }
    quill.focus();
    const range = quill.getSelection(true);
    const index = range ? range.index : quill.getLength();
    quill.insertText(index, emoji);
    quill.setSelection(index + emoji.length, 0);
    setEmojiOpen(false);
  };

  // Start a new letter (automatically inherits Default Letterhead Preset if one is set!)
  const handleStartNewLetter = () => {
    const defaultTpl = (store.letterheadTemplates || []).find((t) => t.isDefault);
    const base = createEmptyLetter();
    if (defaultTpl) {
      setDraft({
        ...base,
        letterheadUrl: defaultTpl.letterheadUrl || "",
        letterheadMode: defaultTpl.letterheadMode || "fullpage",
        letterheadHeight: defaultTpl.letterheadHeight ?? 145,
        letterheadPadTop: defaultTpl.letterheadPadTop ?? 255,
        letterheadPadX: defaultTpl.letterheadPadX ?? 56,
        letterheadPadBottom: defaultTpl.letterheadPadBottom ?? 80,
        verticalAlign: defaultTpl.verticalAlign || "top",
        pageBorder: defaultTpl.pageBorder || "heritage",
        fontFamily: defaultTpl.fontFamily || base.fontFamily,
        lineHeight: defaultTpl.lineHeight || base.lineHeight,
        orgHeading: defaultTpl.orgHeading ?? "",
        signatureUrl: defaultTpl.signatureUrl || "",
        signatoryName: defaultTpl.signatoryName || "",
        signatoryRole: defaultTpl.signatoryRole || ""
      });
      notify("ok", `New letter started with default preset: "${defaultTpl.name}"`);
    } else {
      setDraft(base);
    }
  };

  // Save current letterhead + all alignment & formatting into the Sub-Library
  const handleSaveAsLetterheadTemplate = async () => {
    const defaultName =
      draft.title?.trim() ||
      (draft.letterheadUrl ? "Official Letterhead Preset" : "Formatting Preset");
    const name = window.prompt(
      "Enter a name for this Letterhead & Alignment Preset (e.g. MMP CWC Letterhead):",
      defaultName
    );
    if (!name || !name.trim()) return;

    setSaving(true);
    try {
      const existing = Array.isArray(store.letterheadTemplates) ? store.letterheadTemplates : [];
      const tpl = {
        id: `tpl_${Date.now()}`,
        name: name.trim(),
        isDefault: existing.length === 0,
        letterheadUrl: draft.letterheadUrl || "",
        letterheadMode: draft.letterheadMode || "fullpage",
        letterheadHeight: draft.letterheadHeight ?? 145,
        letterheadPadTop: draft.letterheadPadTop ?? 255,
        letterheadPadX: draft.letterheadPadX ?? 56,
        letterheadPadBottom: draft.letterheadPadBottom ?? 80,
        repeatLetterheadOnAllPages: Boolean(draft.repeatLetterheadOnAllPages),
        verticalAlign: draft.verticalAlign || "top",
        pageBorder: draft.pageBorder || "heritage",
        fontFamily: draft.fontFamily || "'Noto Sans Gujarati', 'DM Sans', sans-serif",
        lineHeight: draft.lineHeight || "1.65",
        orgHeading: draft.orgHeading ?? "",
        signatureUrl: draft.signatureUrl || "",
        signatoryName: draft.signatoryName || "",
        signatoryRole: draft.signatoryRole || "",
        savedAt: new Date().toISOString()
      };
      const nextStore = await saveLetterEditorStore(
        { ...store, letterheadTemplates: [tpl, ...existing] },
        auth?.idToken
      );
      setStore(nextStore);
      notify("ok", `Preset "${tpl.name}" saved! Apply it in 1 click on any letter.`);
    } catch (err) {
      notify("err", err?.message || "Failed to save letterhead preset.");
    } finally {
      setSaving(false);
    }
  };

  const handleApplyLetterheadTemplate = (tpl) => {
    setDraft((prev) => ({
      ...prev,
      letterheadUrl: tpl.letterheadUrl || "",
      letterheadMode: tpl.letterheadMode || "fullpage",
      letterheadHeight: tpl.letterheadHeight ?? 145,
      letterheadPadTop: tpl.letterheadPadTop ?? 255,
      letterheadPadX: tpl.letterheadPadX ?? 56,
      letterheadPadBottom: tpl.letterheadPadBottom ?? 80,
      repeatLetterheadOnAllPages: Boolean(tpl.repeatLetterheadOnAllPages),
      verticalAlign: tpl.verticalAlign || "top",
      pageBorder: tpl.pageBorder || prev.pageBorder,
      fontFamily: tpl.fontFamily || prev.fontFamily,
      lineHeight: tpl.lineHeight || prev.lineHeight,
      orgHeading: tpl.orgHeading ?? "",
      signatureUrl: tpl.signatureUrl || prev.signatureUrl,
      signatoryName: tpl.signatoryName || prev.signatoryName,
      signatoryRole: tpl.signatoryRole || prev.signatoryRole
    }));
    setShowLivePreview(true);
    notify("ok", `Applied preset "${tpl.name}" (all letterhead margins & formatting loaded!)`);
  };

  const handleSetDefaultTemplate = async (tplId) => {
    setSaving(true);
    try {
      const nextTpls = (store.letterheadTemplates || []).map((t) => ({
        ...t,
        isDefault: t.id === tplId
      }));
      const nextStore = await saveLetterEditorStore(
        { ...store, letterheadTemplates: nextTpls },
        auth?.idToken
      );
      setStore(nextStore);
      notify("ok", "Default letterhead preset updated for all new letters.");
    } catch (err) {
      notify("err", err?.message || "Failed to set default preset.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async (tplId) => {
    if (!window.confirm("Remove this letterhead preset from the sub-library?")) return;
    setSaving(true);
    try {
      const nextTpls = (store.letterheadTemplates || []).filter((t) => t.id !== tplId);
      const nextStore = await saveLetterEditorStore(
        { ...store, letterheadTemplates: nextTpls },
        auth?.idToken
      );
      setStore(nextStore);
      notify("ok", "Letterhead preset removed.");
    } catch (err) {
      notify("err", err?.message || "Failed to remove preset.");
    } finally {
      setSaving(false);
    }
  };

  // ── SEPARATE LETTER / WHATSAPP CONTENT TEMPLATES (e.g. Meeting Invite, Notice, Greeting) ──
  const handleSaveAsContentTemplate = async () => {
    if (!draft.subject?.trim() && (!draft.bodyHtml || draft.bodyHtml === "<p></p>")) {
      notify("err", "Please write a Subject or Message Body before saving as a template.");
      return;
    }
    const suggested = draft.title?.trim() || draft.subject?.trim() || "Meeting Invite Template";
    const name = window.prompt(
      "Enter Template Name (stored separately in WhatsApp & Letter Templates):",
      suggested
    );
    if (!name || !name.trim()) return;

    setSaving(true);
    try {
      const existing = Array.isArray(store.contentTemplates) ? store.contentTemplates : [];
      const newTpl = {
        id: `ctpl_${Date.now()}`,
        name: name.trim(),
        category: draft.category || "WhatsApp Broadcast",
        recipient: draft.recipient || "",
        subject: draft.subject || "",
        bodyHtml: draft.bodyHtml || "<p></p>",
        orgHeading: draft.orgHeading ?? "",
        signatoryName: draft.signatoryName || "",
        signatoryRole: draft.signatoryRole || "",
        savedAt: new Date().toISOString(),
        savedBy: currentUserEmail || auth?.email || "admin",
        createdBy: currentUserEmail || auth?.email || "admin",
        sharedWith: []
      };
      const nextStore = await saveLetterEditorStore(
        { ...store, contentTemplates: [newTpl, ...existing] },
        auth?.idToken
      );
      setStore(nextStore);
      setLibraryTab("templates");
      notify("ok", `Template "${newTpl.name}" saved separately! Your Final Letters list is untouched.`);
    } catch (err) {
      notify("err", err?.message || "Failed to save template.");
    } finally {
      setSaving(false);
    }
  };

  // Use a content template -> loads as a FRESH new letter (id: "") so editing NEVER overwrites the template!
  const handleUseContentTemplate = (tpl) => {
    const isWaTemplate =
      String(tpl.category || "").toLowerCase().includes("whatsapp") ||
      String(tpl.name || "").toLowerCase().includes("whatsapp");
    setDraft((prev) => ({
      ...prev,
      id: "", // Fresh unsaved final letter
      status: "draft",
      date: new Date().toISOString().slice(0, 10),
      title: `${tpl.name} (${new Date().toISOString().slice(0, 10)})`,
      category: tpl.category || prev.category,
      recipient: tpl.recipient ?? prev.recipient,
      subject: tpl.subject || "",
      bodyHtml: tpl.bodyHtml || "<p></p>",
      signatoryName: tpl.signatoryName || prev.signatoryName,
      signatoryRole: tpl.signatoryRole || prev.signatoryRole
    }));
    setShowLivePreview(true);
    setPreviewMode(isWaTemplate ? "whatsapp" : "a4");
    notify(
      "ok",
      `Loaded template "${tpl.name}" as a new ${isWaTemplate ? "WhatsApp message" : "letter"}!`
    );
  };

  const handleDeleteContentTemplate = async (tplId) => {
    const target = (store.contentTemplates || []).find((t) => t.id === tplId);
    if (!target) return;
    if (!isLetterOwner(target, currentUserEmail, access.isSuperAdmin)) {
      notify("err", "Only the creator of this template can delete it.");
      return;
    }
    if (!window.confirm("Delete this Letter / WhatsApp template?")) return;
    setSaving(true);
    try {
      const nextTpls = (store.contentTemplates || []).filter((t) => t.id !== tplId);
      const nextStore = await saveLetterEditorStore(
        { ...store, contentTemplates: nextTpls },
        auth?.idToken
      );
      setStore(nextStore);
      if (shareAccessTarget?.type === "template" && shareAccessTarget?.id === tplId) {
        setShareAccessTarget(null);
      }
      notify("ok", "Template deleted.");
    } catch (err) {
      notify("err", err?.message || "Failed to delete template.");
    } finally {
      setSaving(false);
    }
  };

  const visibleContentTemplates = useMemo(() => {
    const list = Array.isArray(store.contentTemplates) ? store.contentTemplates : [];
    if (!currentUserEmail) return [];
    return list.filter((t) =>
      canUserViewLetter(t, currentUserEmail, access.isSuperAdmin)
    );
  }, [store.contentTemplates, currentUserEmail, access.isSuperAdmin]);

  const filteredContentTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    if (!q) return visibleContentTemplates;
    return visibleContentTemplates.filter((t) =>
      [t.name, t.subject, t.category]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [visibleContentTemplates, templateSearch]);

  // Auto-paginate letter into Page 1, Page 2, Page 3... for both Live Preview and PDF!
  const paginatedPages = useMemo(() => {
    const safeHtml = DOMPurify.sanitize(draft.bodyHtml || "");
    return paginateLetterContent(draft, safeHtml);
  }, [
    draft.bodyHtml,
    draft.letterheadUrl,
    draft.letterheadMode,
    draft.letterheadHeight,
    draft.letterheadPadTop,
    draft.letterheadPadX,
    draft.letterheadPadBottom,
    draft.repeatLetterheadOnAllPages,
    draft.orgHeading,
    draft.refNo,
    draft.date,
    draft.recipient,
    draft.subject,
    draft.signatureUrl,
    draft.signatoryName,
    draft.signatoryRole,
    draft.fontFamily,
    draft.lineHeight
  ]);

  // MS Word-style draggable paragraph indent ruler (0 - 8)
  const applyParagraphIndent = (nextLevel) => {
    const lvl = Math.max(0, Math.min(8, Number(nextLevel) || 0));
    setIndentLevel(lvl);
    const quill = quillRef.current?.getEditor?.();
    if (!quill) return;
    quill.focus();
    quill.format("indent", lvl === 0 ? false : lvl);
  };

  const handleSelectMediaAsset = (asset) => {
    const url = asset?.url || "";
    if (!url) return;
    if (mediaPickerTarget === "letterhead") {
      setDraft((prev) => ({
        ...prev,
        letterheadUrl: url,
        letterheadMode: prev.letterheadMode || "fullpage",
        letterheadPadTop: prev.letterheadPadTop ?? 255,
        letterheadPadX: prev.letterheadPadX ?? 56,
        letterheadPadBottom: prev.letterheadPadBottom ?? 80,
        verticalAlign: prev.verticalAlign || "top",
        // Clear default text heading if letterhead image already has the trust header printed
        orgHeading:
          prev.orgHeading === "મુંબઈ મેઘવાળ પંચાયત (સેન્ટ્રલ વર્કિંગ કમિટી)" ? "" : prev.orgHeading
      }));
      setShowLivePreview(true);
      notify("ok", `Letterhead applied as Full A4 Background: ${asset.name || "Media item"}`);
    } else if (mediaPickerTarget === "signature") {
      setDraft((prev) => ({ ...prev, signatureUrl: url }));
      notify("ok", `Signature/Stamp imported: ${asset.name || "Media item"}`);
    } else if (mediaPickerTarget === "waHeader") {
      const now = new Date().toISOString();
      const updatedDraft = {
        ...draft,
        waHeaderUrl: url,
        includeTrackableLink: true,
        updatedAt: now
      };
      setDraft(updatedDraft);
      setPreviewMode("whatsapp");
      setShowLivePreview(true);
      // Auto-save immediately if this letter is already in the library so WhatsApp crawler sees the new header right away!
      if (updatedDraft.id && auth?.idToken) {
        const nextLetters = (store.letters || []).map((x) =>
          x.id === updatedDraft.id ? updatedDraft : x
        );
        saveLetterEditorStore({ ...store, letters: nextLetters }, auth.idToken)
          .then((savedStore) => {
            setStore(savedStore);
            notify("ok", `WhatsApp Header updated & saved: ${asset.name || "Media item"}`);
          })
          .catch(() => {
            notify("ok", `WhatsApp Header set — click Save Final Letter to sync.`);
          });
      } else {
        notify("ok", `WhatsApp Header set: ${asset.name || "Media item"} — click Save Final Letter.`);
      }
    } else if (mediaPickerTarget === "inline") {
      const normalized = normalizeMediaImageUrl(url);
      insertSnippet(`<p><img src="${normalized}" alt="${asset.name || "Image"}" /></p><p><br></p>`);
      notify("ok", "Image inserted into letter body.");
    }
    setMediaPickerTarget(null);
  };

  const handleWordFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const html = await importWordOrTextToHtml(file);
      setDraft((prev) => ({
        ...prev,
        title: prev.title || file.name.replace(/\.(docx|txt)$/i, ""),
        bodyHtml: prev.bodyHtml && prev.bodyHtml !== "<p></p>" ? `${prev.bodyHtml}${html}` : html
      }));
      notify("ok", `Imported "${file.name}" into editor.`);
    } catch (err) {
      notify("err", err?.message || "Import failed.");
    } finally {
      e.target.value = "";
    }
  };

  const handleTranslateSubject = async () => {
    if (!draft.subject.trim()) return;
    setTranslating(true);
    try {
      const gu = await translateTextEnToGu(draft.subject);
      if (gu) setDraft((prev) => ({ ...prev, subject: gu, letterLang: "gu" }));
    } finally {
      setTranslating(false);
    }
  };

  const handleOpenWhatsAppModal = () => {
    const formatted = buildWhatsAppFormattedText(draft);
    setWaDraftText(formatted);
    setWaCopied(false);
    setWaModalOpen(true);
  };

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(waDraftText);
      setWaCopied(true);
      setTimeout(() => setWaCopied(false), 2500);
    } catch {
      alert("Copy failed — please select and copy the text manually.");
    }
  };

  const handleCopyLetterImage = async (pageIdx = 0) => {
    const pg = paginatedPages[pageIdx] || paginatedPages[0];
    if (!pg) return;
    setCopyingImgPage(pg.pageNo);
    setImgCopyMsg("");
    try {
      const res = await copyLetterPageImageToClipboard(draft, pg, paginatedPages.length);
      if (res.copied) {
        const msg = `✅ Page ${pg.pageNo} Letter Image copied! Go to WhatsApp & press Ctrl+V to paste.`;
        setCopiedImgPage(pg.pageNo);
        setTimeout(() => setCopiedImgPage(null), 3500);
        setImgCopyMsg(msg);
        notify("ok", msg);
      } else {
        const msg = `⬇️ Page ${pg.pageNo} downloaded as PNG (browser blocked clipboard image). Attach it in WhatsApp.`;
        setImgCopyMsg(msg);
        notify("ok", msg);
      }
      setTimeout(() => setImgCopyMsg(""), 5000);
    } catch (err) {
      const errMsg = err?.message || "Could not copy letter image.";
      setImgCopyMsg(`⚠️ ${errMsg}`);
      notify("err", errMsg);
    } finally {
      setCopyingImgPage(null);
    }
  };

  const handleDownloadLetterPng = async (pageIdx = 0) => {
    const pg = paginatedPages[pageIdx] || paginatedPages[0];
    if (!pg) return;
    setCopyingImgPage(pg.pageNo);
    try {
      const blob = await renderLetterPageToPngBlob(draft, pg, paginatedPages.length);
      const safeTitle = (draft.title || draft.subject || "Letter").replace(/[^\w\s-]/g, "_").slice(0, 40);
      downloadBlobAsFile(blob, `${safeTitle}_Page${pg.pageNo}.png`);
      notify("ok", `Downloaded Page ${pg.pageNo} as PNG image!`);
    } catch (err) {
      notify("err", err?.message || "PNG download failed.");
    } finally {
      setCopyingImgPage(null);
    }
  };

  // Open dedicated Share Preview Sheet right from the Live A4 Preview panel
  const handleOpenPreviewShare = async () => {
    setSharePreviewOpen(true);
    setSharePreviewLoading(true);
    setImgCopyMsg("");
    // Revoke any old preview URLs
    sharePreviewPages.forEach((p) => {
      if (p.dataUrl) URL.revokeObjectURL(p.dataUrl);
    });
    setSharePreviewPages([]);
    try {
      const rendered = [];
      for (let i = 0; i < paginatedPages.length; i += 1) {
        const pg = paginatedPages[i];
        const blob = await renderLetterPageToPngBlob(draft, pg, paginatedPages.length);
        const dataUrl = URL.createObjectURL(blob);
        rendered.push({ pageNo: pg.pageNo, blob, dataUrl });
      }
      setSharePreviewPages(rendered);
    } catch (err) {
      setImgCopyMsg(`⚠️ ${err?.message || "Could not render letter image."}`);
    } finally {
      setSharePreviewLoading(false);
    }
  };

  const handleCopyRenderedBlob = async (item) => {
    setImgCopyMsg("");
    try {
      if (navigator.clipboard && typeof window.ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": item.blob })]);
        setCopiedImgPage(item.pageNo);
        setImgCopyMsg(`✅ Page ${item.pageNo} copied! Go to WhatsApp & press Ctrl+V.`);
        setTimeout(() => setCopiedImgPage(null), 3500);
        return;
      }
      throw new Error("Clipboard image blocked");
    } catch {
      setImgCopyMsg(
        "ℹ️ Browser blocked automatic copy. Simply Right-Click the letter image below → 'Copy image', then press Ctrl+V in WhatsApp!"
      );
    }
  };

  const handleNativeShareBlob = async (item) => {
    try {
      const shared = await shareLetterBlobNative(item.blob, draft, item.pageNo);
      if (!shared) {
        setImgCopyMsg("ℹ️ Direct OS share not supported in this browser — use Copy Image or Download PNG.");
      }
    } catch {
      // user cancelled share dialog
    }
  };

  // Combined list of admins with Letter & WhatsApp access (2-way synced with Main Admin -> Access Control)
  const combinedLetterAdmins = useMemo(() => {
    const byEmail = new Map();
    // 1. From Main Admin -> Access Control (`letter_editor` or `all`)
    const accessRoles = Array.isArray(mainConfig?.access?.roles) ? mainConfig.access.roles : [];
    accessRoles.forEach((r) => {
      const em = normalizeEmail(r?.email);
      if (!em) return;
      const perms = Array.isArray(r?.permissions) ? r.permissions : [];
      if (perms.includes("letter_editor") || perms.includes("all")) {
        byEmail.set(em, {
          email: em,
          name: String(r?.name || "").trim() || em.split("@")[0],
          inAccessControl: true,
          inLocalStore: false
        });
      }
    });
    // 2. From Letter Editor's own allowedAdmins
    (store.allowedAdmins || []).forEach((adm) => {
      const em = normalizeEmail(typeof adm === "string" ? adm : adm?.email);
      if (!em) return;
      const nm = typeof adm === "string" ? em.split("@")[0] : adm?.name || em.split("@")[0];
      if (byEmail.has(em)) {
        const cur = byEmail.get(em);
        byEmail.set(em, {
          ...cur,
          name: nm && nm !== em.split("@")[0] ? nm : cur.name,
          inLocalStore: true
        });
      } else {
        byEmail.set(em, {
          email: em,
          name: nm,
          inAccessControl: false,
          inLocalStore: true
        });
      }
    });
    return Array.from(byEmail.values()).sort((a, b) => a.email.localeCompare(b.email));
  }, [mainConfig?.access?.roles, store.allowedAdmins]);

  // Super Admin: Grant or Revoke Admin Access to Letter Editor (2-way synced with Main Admin -> Access Control)
  const handleGrantAdmin = async (e) => {
    e.preventDefault();
    const email = newAdminEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      notify("err", "Please enter a valid admin email address.");
      return;
    }
    const existing = Array.isArray(store.allowedAdmins) ? store.allowedAdmins : [];
    const alreadyInLocal = existing.some((x) => String(x?.email || x).toLowerCase() === email);
    setSaving(true);
    try {
      const nextAllowed = alreadyInLocal
        ? existing
        : [
            ...existing,
            {
              email,
              name: newAdminName.trim() || email.split("@")[0],
              grantedAt: new Date().toISOString(),
              grantedBy: auth?.email || "super-admin"
            }
          ];
      const [nextStore, updatedMain] = await Promise.all([
        saveLetterEditorStore({ ...store, allowedAdmins: nextAllowed }, auth?.idToken),
        syncUserPermissionInAccessControl({
          email,
          addPermissions: ["letter_editor"],
          idToken: auth?.idToken
        }).catch((err) => {
          console.warn("Access Control sync warning:", err);
          return null;
        })
      ]);
      setStore(nextStore);
      if (updatedMain) setMainConfig(updatedMain);
      setNewAdminEmail("");
      setNewAdminName("");
      notify("ok", `Access granted to ${email} and synced with Main Access Control!`);
    } catch (err) {
      notify("err", err?.message || "Failed to update access.");
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeAdmin = async (emailToRemove) => {
    const clean = String(emailToRemove || "").trim().toLowerCase();
    if (!window.confirm(`Revoke Letter Editor access for ${clean} (also updates Main Access Control)?`)) {
      return;
    }
    setSaving(true);
    try {
      const nextAllowed = (store.allowedAdmins || []).filter(
        (x) => String(x?.email || x).toLowerCase() !== clean
      );
      const [nextStore, updatedMain] = await Promise.all([
        saveLetterEditorStore({ ...store, allowedAdmins: nextAllowed }, auth?.idToken),
        syncUserPermissionInAccessControl({
          email: clean,
          removePermissions: ["letter_editor"],
          idToken: auth?.idToken
        }).catch((err) => {
          console.warn("Access Control revoke sync warning:", err);
          return null;
        })
      ]);
      setStore(nextStore);
      if (updatedMain) setMainConfig(updatedMain);
      notify("ok", `Access revoked for ${clean} and synced with Main Access Control!`);
    } catch (err) {
      notify("err", err?.message || "Failed to revoke access.");
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (activeView !== "tracker" || !access.allowed) return;
    let mounted = true;
    setViewsLoading(true);
    loadLetterViews(auth?.idToken)
      .then((list) => {
        if (mounted) setViewsList(list);
      })
      .finally(() => {
        if (mounted) setViewsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeView, access.allowed, auth?.idToken]);

  const activeLetterLang = draft.letterLang || lang || "en";
  const fieldLabels = useMemo(() => getLetterFieldLabels(activeLetterLang), [activeLetterLang]);

  return (
    <div className="le-page">
      {/* TOP HEADER BAR */}
      <header className="le-topbar">
        <div className="le-topbar-left">
          <div className="le-topbar-icon">✉️</div>
          <div>
            <h1 className="le-topbar-title">
              {lang === "gu"
                ? "લેટર અને WhatsApp એડિટર (એડમિન)"
                : "Letter & WhatsApp Editor (Admin Only)"}
            </h1>
            <p className="le-topbar-sub">
              {access.allowed
                ? `${visibleLetters.length} My Letters • Signed in as ${auth?.email} (${
                    access.isSuperAdmin ? "Super Admin" : "Authorized Admin"
                  })`
                : "Restricted Admin Tool — No Public Access"}
            </p>
          </div>
        </div>

        <div className="le-topbar-actions">
          {access.allowed && (
            <div className="px-view-tabs" role="tablist" aria-label="Letter Editor Views">
              <button
                type="button"
                className={`px-view-tab${activeView === "editor" ? " is-active" : ""}`}
                onClick={() => setActiveView("editor")}
              >
                📝 Editor &amp; Library
              </button>
              <button
                type="button"
                className={`px-view-tab${activeView === "tracker" ? " is-active" : ""}`}
                onClick={() => setActiveView("tracker")}
              >
                📊 Open Tracker
              </button>
              {linkConfig.showTeam && (
                <button
                  type="button"
                  className={`px-view-tab${activeView === "team" ? " is-active" : ""}`}
                  onClick={() => setActiveView("team")}
                >
                  👥 Our Team
                </button>
              )}
              {linkConfig.showGallery && (
                <button
                  type="button"
                  className={`px-view-tab${activeView === "gallery" ? " is-active" : ""}`}
                  onClick={() => setActiveView("gallery")}
                >
                  🖼️ Gallery
                </button>
              )}
              <button
                type="button"
                className={`px-view-tab${activeView === "links" ? " is-active" : ""}`}
                onClick={() => setActiveView("links")}
              >
                🔗 Team &amp; Gallery
              </button>
              {access.isSuperAdmin && (
                <button
                  type="button"
                  className={`px-view-tab${activeView === "access" ? " is-active" : ""}`}
                  onClick={() => setActiveView("access")}
                >
                  🔐 Admin Access ({combinedLetterAdmins.length})
                </button>
              )}
            </div>
          )}

          {auth?.idToken && (
            <>
              <button
                type="button"
                className="le-btn le-btn-ghost"
                onClick={handleRefreshAll}
                disabled={refreshing}
                title="Refresh shared letters & access permissions"
              >
                {refreshing ? "⏳ Refreshing..." : "🔄 Refresh"}
              </button>
              <button type="button" className="le-btn le-btn-ghost" onClick={handleLogout}>
                Logout
              </button>
            </>
          )}
          {onBack && (
            <button type="button" className="le-btn le-btn-ghost" onClick={onBack}>
              ← {lang === "gu" ? "મુખ્ય પેજ" : "Home"}
            </button>
          )}
        </div>
      </header>

      {/* GATE 1: NOT LOGGED IN */}
      {!auth?.idToken && (
        <div className="le-gate-wrap">
          <form className="le-gate-card" onSubmit={handleLoginSubmit}>
            <h2>🔐 Admin Login Required</h2>
            <p>
              The <strong>Letter &amp; WhatsApp Editor</strong> is an internal admin-only workspace.
              Please sign in with your Super Admin or authorized Admin account.
            </p>
            {loginError && <div className="le-toast err">{loginError}</div>}
            <div className="le-field" style={{ marginBottom: 12 }}>
              <label>Admin Email</label>
              <input
                type="email"
                className="le-input"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
                placeholder="admin@example.com"
              />
            </div>
            <div className="le-field" style={{ marginBottom: 16 }}>
              <label>Password</label>
              <input
                type="password"
                className="le-input"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                required
                placeholder="Enter password"
              />
            </div>
            <button
              type="submit"
              className="le-btn le-btn-primary"
              style={{ width: "100%", justifyContent: "center", padding: "10px 14px" }}
              disabled={loginBusy}
            >
              {loginBusy ? "Signing in..." : "Sign In to Letter Editor"}
            </button>
          </form>
        </div>
      )}

      {/* GATE 2: LOGGED IN BUT NOT AUTHORIZED BY SUPER ADMIN */}
      {auth?.idToken && !access.allowed && (
        <div className="le-gate-wrap">
          <div className="le-gate-card" style={{ textAlign: "center" }}>
            <div style={{ fontSize: "2.6rem", marginBottom: 8 }}>🚫</div>
            <h2>Access Restricted</h2>
            <p>
              Your account (<strong>{auth.email}</strong>) does not have permission to open the{" "}
              <strong>Letter &amp; WhatsApp Editor</strong>. Please ask the{" "}
              <strong>Main Super Admin</strong> to grant you access via{" "}
              <em>Access Control</em> or the <em>Letter Editor → Admin Access</em> tab.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              {onBack && (
                <button type="button" className="le-btn le-btn-outline" onClick={onBack}>
                  ← Return Home
                </button>
              )}
              <button type="button" className="le-btn le-btn-danger" onClick={handleLogout}>
                Switch Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AUTHORIZED ADMIN CONTENT */}
      {access.allowed && (
        <>
          {activeView === "tracker" && (() => {
            const visibleIds = new Set(visibleLetters.map((l) => l.id));
            const scopedViews = viewsList.filter((v) => visibleIds.has(v.letterId));
            const filteredViews =
              trackerLetterFilter === "ALL"
                ? scopedViews
                : scopedViews.filter((v) => v.letterId === trackerLetterFilter);
            const uniqueReaders = new Set(
              filteredViews.map((v) => v.memberMobile || v.memberEmail || v.location || v.id)
            ).size;
            const countsByLetter = new Map();
            scopedViews.forEach((v) => {
              countsByLetter.set(v.letterId, (countsByLetter.get(v.letterId) || 0) + 1);
            });

            return (
              <div style={{ maxWidth: 1120, margin: "18px auto", padding: "0 16px 48px" }}>
                <div className="le-card">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      flexWrap: "wrap",
                      marginBottom: 16
                    }}
                  >
                    <div>
                      <h2 style={{ margin: 0, fontSize: "1.15rem", color: "#0f2d3a" }}>
                        📊 WhatsApp &amp; Letter Open Rate Tracker
                      </h2>
                      <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "#64748b" }}>
                        Tracks every community member who clicks your shared WhatsApp notice link.
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <select
                        className="le-select"
                        style={{ width: "auto", minWidth: 220 }}
                        value={trackerLetterFilter}
                        onChange={(e) => setTrackerLetterFilter(e.target.value)}
                      >
                        <option value="ALL">All My Messages ({scopedViews.length} opens)</option>
                        {visibleLetters.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.title || l.subject || l.id} ({countsByLetter.get(l.id) || 0} opens)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="le-btn le-btn-primary"
                        onClick={() => exportLetterViewsExcel(filteredViews, visibleLetters)}
                      >
                        📥 Export Excel
                      </button>
                    </div>
                  </div>

                  {/* KPI Cards */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                      gap: 12,
                      marginBottom: 18
                    }}
                  >
                    <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 12, padding: 14 }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#9a3412" }}>TOTAL OPENS</div>
                      <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#c2410c" }}>{filteredViews.length}</div>
                    </div>
                    <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: 14 }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#166534" }}>UNIQUE READERS</div>
                      <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#15803d" }}>{uniqueReaders}</div>
                    </div>
                    <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 12, padding: 14 }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#1e40af" }}>SAVED MESSAGES</div>
                      <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#1d4ed8" }}>{(store.letters || []).length}</div>
                    </div>
                  </div>

                  {viewsLoading ? (
                    <div style={{ padding: 32, textAlign: "center", color: "#64748b" }}>
                      Loading open tracker logs...
                    </div>
                  ) : filteredViews.length === 0 ? (
                    <div style={{ padding: 32, textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: 10 }}>
                      No opens recorded yet. Save a letter, enable <strong>Include Trackable Link</strong> in WhatsApp Preview, and share it!
                    </div>
                  ) : (
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                        <thead>
                          <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                            <th style={{ padding: "9px 10px", borderBottom: "1px solid #cbd5e1" }}>Message / Notice</th>
                            <th style={{ padding: "9px 10px", borderBottom: "1px solid #cbd5e1" }}>Reader</th>
                            <th style={{ padding: "9px 10px", borderBottom: "1px solid #cbd5e1" }}>Mobile / Email</th>
                            <th style={{ padding: "9px 10px", borderBottom: "1px solid #cbd5e1" }}>Opened At</th>
                            <th style={{ padding: "9px 10px", borderBottom: "1px solid #cbd5e1" }}>Device</th>
                            <th style={{ padding: "9px 10px", borderBottom: "1px solid #cbd5e1" }}>Location</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredViews.slice(0, 200).map((v) => (
                            <tr key={v.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                              <td style={{ padding: "8px 10px", fontWeight: 700 }}>{v.letterTitle || v.letterId}</td>
                              <td style={{ padding: "8px 10px" }}>{v.memberName || "Guest Reader"}</td>
                              <td style={{ padding: "8px 10px", color: "#475569" }}>
                                {v.memberMobile || v.memberEmail || "—"}
                              </td>
                              <td style={{ padding: "8px 10px", whiteSpace: "nowrap" }}>
                                {v.openedAt ? new Date(v.openedAt).toLocaleString() : "—"}
                              </td>
                              <td style={{ padding: "8px 10px" }}>{v.device || "—"}</td>
                              <td style={{ padding: "8px 10px" }}>{v.location || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {activeView === "team" && (
            <PortalTeamView
              mainConfig={mainConfig}
              committeeName={linkConfig.teamCommittee}
              title={linkConfig.teamTitle}
              lang={lang}
              portalLabel="Letter & WhatsApp Editor"
            />
          )}

          {activeView === "gallery" && (
            <PortalGalleryView
              mainConfig={mainConfig}
              galleryTags={linkConfig.galleryTags}
              title={linkConfig.galleryTitle}
              lang={lang}
              portalLabel="Letter & WhatsApp Editor"
            />
          )}

          {activeView === "links" && (
            <div style={{ maxWidth: 1120, margin: "0 auto", padding: "10px 16px 40px" }}>
              <PortalLinkSettings
                portalId="letter-editor"
                portalLabel="Letter & WhatsApp Editor"
                mainConfig={mainConfig}
                idToken={auth?.idToken}
                onSaved={(updatedMain) => setMainConfig(updatedMain)}
              />
            </div>
          )}

          {activeView === "access" && access.isSuperAdmin && (
            <div style={{ maxWidth: 820, margin: "20px auto", padding: "0 16px 48px" }}>
              <div className="le-card">
                <h2 style={{ margin: "0 0 6px", fontSize: "1.15rem", color: "#0f2d3a" }}>
                  🔐 Super Admin — Delegate Letter &amp; WhatsApp Editor Access
                </h2>
                <p style={{ margin: "0 0 16px", fontSize: "0.85rem", color: "#64748b" }}>
                  Only the Main Super Admin and admins listed here (or granted{" "}
                  <code>letter_editor</code> in Main Admin → Access Control) can see and open this
                  page. Public visitors never see it.
                </p>

                {toast && <div className={`le-toast ${toast.type}`}>{toast.text}</div>}

                <form
                  onSubmit={handleGrantAdmin}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr auto",
                    gap: 10,
                    marginBottom: 18
                  }}
                >
                  <input
                    type="text"
                    className="le-input"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Admin Name (e.g. Secretary)"
                  />
                  <input
                    type="email"
                    className="le-input"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="Admin Email (required)"
                    required
                  />
                  <button type="submit" className="le-btn le-btn-primary" disabled={saving}>
                    + Grant Access
                  </button>
                </form>

                {combinedLetterAdmins.length === 0 ? (
                  <div
                    style={{
                      padding: 20,
                      textAlign: "center",
                      color: "#64748b",
                      background: "#f8fafc",
                      borderRadius: 10,
                      fontSize: "0.86rem"
                    }}
                  >
                    No additional admins added yet. Currently only Main Super Admin has access.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {combinedLetterAdmins.map((adm) => {
                      const email = adm.email;
                      const name = adm.name || adm.email;
                      return (
                        <div
                          key={email}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 10,
                            padding: "10px 14px",
                            border: "1px solid #e2e8f0",
                            borderRadius: 10,
                            background: "#fff"
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, fontSize: "0.9rem", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span>{name}</span>
                              <span
                                style={{
                                  fontSize: "0.68rem",
                                  fontWeight: 700,
                                  padding: "2px 7px",
                                  borderRadius: 999,
                                  background: adm.inAccessControl ? "#dcfce7" : "#fef3c7",
                                  color: adm.inAccessControl ? "#166534" : "#92400e"
                                }}
                              >
                                {adm.inAccessControl ? "✓ Synced with Access Control" : "Local Grant Only"}
                              </span>
                            </div>
                            <div style={{ fontSize: "0.78rem", color: "#64748b" }}>{email}</div>
                          </div>
                          <button
                            type="button"
                            className="le-btn le-btn-danger"
                            onClick={() => handleRevokeAdmin(email)}
                            disabled={saving}
                          >
                            Revoke
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MAIN WORKSPACE: LIBRARY + MS WORD LETTER & WHATSAPP EDITOR + LIVE FINAL A4 PREVIEW */}
          {activeView === "editor" && (
            <div
              className={`le-workspace${!showLibrary ? " no-library" : ""}${
                !showLivePreview ? " no-preview" : ""
              }`}
            >
              {/* LEFT SIDEBAR: 3 SEPARATE LIBRARIES (FINAL LETTERS | WHATSAPP/LETTER TEMPLATES | LETTERHEAD PRESETS) */}
              {showLibrary && (
              <aside className="le-library">
                {/* MOBILE FULL-SCREEN DRAWER HEADER (hidden on desktop) */}
                <div className="le-library-mob-bar">
                  <strong>📚 Stored Files &amp; Templates</strong>
                  <button
                    type="button"
                    className="le-btn le-btn-ghost"
                    style={{ padding: "5px 12px", fontSize: "0.78rem" }}
                    onClick={() => setShowLibrary(false)}
                  >
                    ✕ Close
                  </button>
                </div>

                {/* 3-TAB SEGMENTED LIBRARY SWITCHER */}
                <div className="le-seg-tabs">
                  <button
                    type="button"
                    className={`le-seg-tab${libraryTab === "letters" ? " is-active is-letters" : ""}`}
                    onClick={() => setLibraryTab("letters")}
                  >
                    📚 Letters <span>{visibleLetters.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`le-seg-tab${libraryTab === "templates" ? " is-active is-templates" : ""}`}
                    onClick={() => setLibraryTab("templates")}
                  >
                    📋 Tpl <span>{visibleContentTemplates.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`le-seg-tab${libraryTab === "letterheads" ? " is-active is-lh" : ""}`}
                    onClick={() => setLibraryTab("letterheads")}
                  >
                    ⭐ LH <span>{(store.letterheadTemplates || []).length}</span>
                  </button>
                </div>

                {/* TAB 1: LETTERHEAD & ALIGNMENT PRESETS */}
                {libraryTab === "letterheads" && (
                  <>
                    <div className="le-library-head" style={{ background: "#fffaf5" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                        <strong style={{ fontSize: "0.84rem", color: "#9a3412" }}>
                          ⭐ Letterhead Templates
                        </strong>
                        <button
                          type="button"
                          className="le-mini-btn"
                          style={{ background: "#fff", borderColor: "#e8650a", color: "#c2410c", padding: "4px 8px", fontSize: "0.71rem" }}
                          onClick={handleSaveAsLetterheadTemplate}
                          disabled={saving}
                        >
                          + Save Current
                        </button>
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#78716c", lineHeight: 1.4 }}>
                        Click any preset to apply its letterhead image, Top/Bottom/Side margins &amp; font in 1 click.
                      </div>
                    </div>

                    <div className="le-library-list">
                      {(store.letterheadTemplates || []).length === 0 ? (
                        <div style={{ padding: 18, textAlign: "center", color: "#64748b", fontSize: "0.8rem" }}>
                          No letterhead presets saved yet. Import a letterhead, adjust margins once, then click <strong>+ Save Current</strong>!
                        </div>
                      ) : (
                        (store.letterheadTemplates || []).map((tpl) => (
                          <div
                            key={tpl.id}
                            className="le-tpl-card"
                            onClick={() => {
                              handleApplyLetterheadTemplate(tpl);
                              if (isMobileViewport()) setShowLibrary(false);
                            }}
                            title="Click to apply this letterhead + alignment & formatting"
                          >
                            {tpl.letterheadUrl ? (
                              <img
                                src={normalizeMediaImageUrl(tpl.letterheadUrl)}
                                alt={tpl.name}
                                className="le-tpl-thumb"
                              />
                            ) : (
                              <div
                                className="le-tpl-thumb"
                                style={{ display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1rem" }}
                              >
                                📄
                              </div>
                            )}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {tpl.isDefault ? "⭐ " : ""}
                                {tpl.name}
                              </div>
                              <div style={{ fontSize: "0.68rem", color: "#64748b" }}>
                                Top {tpl.letterheadPadTop ?? 255} • Bot {tpl.letterheadPadBottom ?? 80} • Side {tpl.letterheadPadX ?? 56}
                              </div>
                            </div>
                            <div style={{ display: "flex", gap: 3 }} onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className="le-mini-btn"
                                style={{ padding: "2px 5px", fontSize: "0.7rem" }}
                                onClick={() => handleSetDefaultTemplate(tpl.id)}
                                title={tpl.isDefault ? "Default for new letters" : "Set as default for new letters"}
                              >
                                {tpl.isDefault ? "⭐" : "☆"}
                              </button>
                              <button
                                type="button"
                                className="le-mini-btn"
                                style={{ padding: "2px 5px", fontSize: "0.7rem", color: "#b91c1c" }}
                                onClick={() => handleDeleteTemplate(tpl.id)}
                                title="Delete preset"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {/* TAB 2: WHATSAPP & LETTER CONTENT TEMPLATES (STORED SEPARATELY FROM FINAL LETTERS) */}
                {libraryTab === "templates" && (
                  <>
                    <div className="le-library-head" style={{ background: "#eef2ff" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                        <strong style={{ fontSize: "0.84rem", color: "#312e81" }}>
                          📋 WhatsApp &amp; Letter Templates
                        </strong>
                        <button
                          type="button"
                          className="le-mini-btn"
                          style={{ background: "#4338ca", color: "#fff", borderColor: "#4338ca", padding: "4px 8px", fontSize: "0.71rem" }}
                          onClick={handleSaveAsContentTemplate}
                          disabled={saving}
                        >
                          + Save Current
                        </button>
                      </div>
                      <input
                        type="text"
                        className="le-input"
                        value={templateSearch}
                        onChange={(e) => setTemplateSearch(e.target.value)}
                        placeholder="🔍 Search templates (e.g. Meeting)..."
                      />
                      <div style={{ fontSize: "0.71rem", color: "#4338ca", lineHeight: 1.35 }}>
                        Selecting a template opens a <strong>fresh letter</strong> so you can edit details &amp; save as Final Letter without changing the template.
                      </div>
                    </div>

                    <div className="le-library-list">
                      {filteredContentTemplates.length === 0 ? (
                        <div style={{ padding: 18, textAlign: "center", color: "#64748b", fontSize: "0.8rem" }}>
                          No WhatsApp or Letter templates saved yet. Draft a reusable message (e.g. Meeting Invite) and click <strong>📋 Save as Template</strong>!
                        </div>
                      ) : (
                        filteredContentTemplates.map((tpl) => {
                          const ownedByMe = isLetterOwner(tpl, currentUserEmail, access.isSuperAdmin);
                          const ownerEmail = getLetterOwnerEmail(tpl);
                          const sharedCount = Array.isArray(tpl.sharedWith) ? tpl.sharedWith.length : 0;
                          return (
                          <div
                            key={tpl.id}
                            className="le-draft-item"
                            style={{ borderColor: "#c7d2fe", background: "#fafaff" }}
                            onClick={() => {
                              handleUseContentTemplate(tpl);
                              if (isMobileViewport()) setShowLibrary(false);
                            }}
                          >
                            <div className="le-draft-title">📋 {tpl.name}</div>
                            {tpl.subject && (
                              <div style={{ fontSize: "0.73rem", color: "#475569", marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {tpl.subject}
                              </div>
                            )}
                            <div className="le-draft-meta">
                              <span className="le-chip" style={{ background: "#e0e7ff", color: "#3730a3" }}>
                                {tpl.category || "Template"}
                              </span>
                              {ownedByMe ? (
                                <span
                                  className="le-chip"
                                  style={
                                    sharedCount > 0
                                      ? { background: "#e0f2fe", color: "#0369a1" }
                                      : { background: "#f1f5f9", color: "#475569" }
                                  }
                                >
                                  {sharedCount > 0 ? `👥 Shared (${sharedCount})` : "🔒 Private"}
                                </span>
                              ) : (
                                <span
                                  className="le-chip"
                                  style={{ background: "#fef3c7", color: "#92400e" }}
                                  title={`Shared by ${ownerEmail}`}
                                >
                                  📩 Shared by {ownerEmail.split("@")[0] || "owner"}
                                </span>
                              )}
                            </div>
                            <div
                              className="le-draft-actions"
                              style={{ display: "flex", gap: 6, marginTop: 7, flexWrap: "wrap" }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                className="le-mini-btn"
                                style={{ background: "#4338ca", color: "#fff", borderColor: "#4338ca" }}
                                onClick={() => {
                                  handleUseContentTemplate(tpl);
                                  if (isMobileViewport()) setShowLibrary(false);
                                }}
                              >
                                ✨ Use Template
                              </button>
                              {ownedByMe && (
                                <button
                                  type="button"
                                  className="le-mini-btn"
                                  style={
                                    sharedCount > 0
                                      ? { borderColor: "#0284c7", color: "#0369a1", background: "#e0f2fe" }
                                      : { borderColor: "#cbd5e1", color: "#0f2d3a" }
                                  }
                                  onClick={() => handleOpenShareAccess(tpl, "template")}
                                  title="Share this WhatsApp / Letter template with another authorized user"
                                >
                                  👥{sharedCount > 0 ? ` ${sharedCount}` : " Share"}
                                </button>
                              )}
                              {ownedByMe ? (
                                <button
                                  type="button"
                                  className="le-mini-btn"
                                  style={{ color: "#b91c1c" }}
                                  onClick={() => handleDeleteContentTemplate(tpl.id)}
                                  title="Delete template"
                                >
                                  🗑️
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="le-mini-btn"
                                  style={{ color: "#b91c1c" }}
                                  onClick={() => handleLeaveSharedTemplate(tpl.id)}
                                  title="Remove this shared template from my list"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </div>
                          );
                        })
                      )}
                    </div>
                  </>
                )}

                {/* TAB 3: SAVED FINAL LETTERS & WHATSAPP DRAFTS */}
                {libraryTab === "letters" && (
                  <>
                    <div className="le-library-head">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8
                        }}
                      >
                        <strong style={{ fontSize: "0.88rem", color: "#0f2d3a" }}>
                          📚 My Letters ({visibleLetters.length})
                        </strong>
                        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={{ padding: "5px 7px", fontSize: "0.74rem" }}
                            onClick={handleRefreshAll}
                            disabled={refreshing}
                            title="Refresh shared letters"
                          >
                            {refreshing ? "⏳" : "🔄"}
                          </button>
                          <button
                            type="button"
                            className="le-btn le-btn-primary"
                            style={{ padding: "5px 10px", fontSize: "0.74rem" }}
                            onClick={() => {
                              handleStartNewLetter();
                              if (isMobileViewport()) setShowLibrary(false);
                            }}
                          >
                            + New Letter
                          </button>
                        </div>
                      </div>

                      <div className="le-library-filters">
                        <input
                          type="text"
                          className="le-input"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="🔍 Search letters / subjects..."
                        />

                        <select
                          className="le-select"
                          value={categoryFilter}
                          onChange={(e) => setCategoryFilter(e.target.value)}
                        >
                          <option value="All">All Categories</option>
                          {LETTER_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="le-library-list">
                      {loading ? (
                        <div style={{ padding: 20, textAlign: "center", color: "#64748b" }}>
                          Loading library...
                        </div>
                      ) : filteredLetters.length === 0 ? (
                        <div
                          style={{
                            padding: 20,
                            textAlign: "center",
                            color: "#64748b",
                            fontSize: "0.82rem"
                          }}
                        >
                          No saved letters yet. Draft your first official letter or pick a template from{" "}
                          <strong>📋 Templates</strong>!
                        </div>
                      ) : (
                        filteredLetters.map((item) => {
                          const ownedByMe = isLetterOwner(item, currentUserEmail, access.isSuperAdmin);
                          const ownerEmail = getLetterOwnerEmail(item);
                          const sharedCount = Array.isArray(item.sharedWith) ? item.sharedWith.length : 0;
                          return (
                          <div
                            key={item.id}
                            className={`le-draft-item${draft.id === item.id ? " is-active" : ""}`}
                            onClick={() => {
                              setDraft(item);
                              if (String(item.category || "").toLowerCase().includes("whatsapp")) {
                                setPreviewMode("whatsapp");
                              } else {
                                setPreviewMode("a4");
                              }
                              if (isMobileViewport()) setShowLibrary(false);
                            }}
                          >
                            <div className="le-draft-row-top">
                              <div className="le-draft-title">
                                {item.title || item.subject || "Untitled Letter"}
                              </div>
                              <div
                                className="le-draft-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {ownedByMe && (
                                  <button
                                    type="button"
                                    className="le-mini-btn"
                                    style={
                                      sharedCount > 0
                                        ? { borderColor: "#0284c7", color: "#0369a1", background: "#e0f2fe" }
                                        : { borderColor: "#cbd5e1", color: "#0f2d3a" }
                                    }
                                    onClick={() => handleOpenShareAccess(item)}
                                    title="Share this letter with another authorized Letter Editor user"
                                  >
                                    👥{sharedCount > 0 ? ` ${sharedCount}` : ""}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="le-mini-btn"
                                  onClick={() => handleDuplicateLetter(item)}
                                  title="Duplicate to my letters"
                                >
                                  📄
                                </button>
                                {ownedByMe ? (
                                  <button
                                    type="button"
                                    className="le-mini-btn"
                                    style={{ color: "#b91c1c" }}
                                    onClick={() => handleDeleteLetter(item.id)}
                                    title="Delete"
                                  >
                                    🗑️
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="le-mini-btn"
                                    style={{ color: "#b91c1c" }}
                                    onClick={() => handleLeaveSharedLetter(item.id)}
                                    title="Remove this shared letter from my list"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="le-draft-meta">
                              <span className="le-chip">{item.category || "General"}</span>
                              <span
                                className={`le-chip ${
                                  item.status === "final" ? "is-final" : "is-draft"
                                }`}
                              >
                                {item.status === "final" ? "Final" : "Draft"}
                              </span>
                              {ownedByMe ? (
                                <span
                                  className="le-chip"
                                  style={
                                    sharedCount > 0
                                      ? { background: "#e0f2fe", color: "#0369a1" }
                                      : { background: "#f1f5f9", color: "#475569" }
                                  }
                                >
                                  {sharedCount > 0 ? `👥 Shared (${sharedCount})` : "🔒 Private"}
                                </span>
                              ) : (
                                <span
                                  className="le-chip"
                                  style={{ background: "#fef3c7", color: "#92400e" }}
                                  title={`Shared by ${ownerEmail}`}
                                >
                                  📩 Shared by {ownerEmail.split("@")[0] || "owner"}
                                </span>
                              )}
                              <span>{item.date || ""}</span>
                            </div>
                          </div>
                          );
                        })
                      )}
                    </div>
                  </>
                )}
              </aside>
              )}

              {/* RIGHT MAIN EDITOR COLUMN */}
              <main className="le-editor-col">
                {toast && <div className={`le-toast ${toast.type}`}>{toast.text}</div>}

                {/* TOP ACTION COMMAND BAR (Clean 2-Tier SaaS Toolbar) */}
                <div className="le-card le-cmd-card">
                  {/* Mobile-only compact 1-row quick bar */}
                  <div className="le-mob-quickbar">
                    <button
                      type="button"
                      className="le-btn le-btn-outline"
                      onClick={() => setShowLibrary((p) => !p)}
                    >
                      {showLibrary ? "📚 Hide" : `📚 Library (${visibleLetters.length})`}
                    </button>
                    <button
                      type="button"
                      className="le-btn le-btn-primary"
                      onClick={handleSaveLetter}
                      disabled={saving}
                    >
                      {saving ? "..." : "💾 Save"}
                    </button>
                    <button
                      type="button"
                      className="le-btn le-btn-whatsapp"
                      onClick={handleOpenWhatsAppModal}
                    >
                      💬 Share
                    </button>
                    <button
                      type="button"
                      className="le-btn le-btn-outline"
                      onClick={() => setMobileToolsOpen((p) => !p)}
                    >
                      {mobileToolsOpen ? "▲ Less" : "⚙️ Tools ▾"}
                    </button>
                  </div>

                  {mobileToolsOpen && (
                  <div className="le-cmd-wrap">
                    {/* Row 1: Primary Actions */}
                    <div className="le-cmd-primary">
                      <button
                        type="button"
                        className="le-cmd-btn is-subtle"
                        onClick={() => setShowLibrary((p) => !p)}
                        title="Toggle Letter Library sidebar"
                      >
                        {showLibrary ? "« Library" : "📚 Library"}
                      </button>
                      <button
                        type="button"
                        className="le-cmd-btn is-primary"
                        onClick={handleSaveLetter}
                        disabled={saving}
                        title="Save this as a Final Letter / WhatsApp message in your Saved Letters library"
                      >
                        {saving ? "Saving..." : "💾 Save"}
                      </button>
                      <button
                        type="button"
                        className="le-cmd-btn is-whatsapp"
                        onClick={handleOpenWhatsAppModal}
                        title="Open WhatsApp Preview & Share"
                      >
                        💬 WhatsApp
                      </button>
                      <button
                        type="button"
                        className="le-cmd-btn is-outline"
                        onClick={() => printOfficialLetterPdf(draft, paginatedPages)}
                        title="Generate printable A4 PDF"
                      >
                        📄 PDF ({paginatedPages.length}p)
                      </button>
                      <button
                        type="button"
                        className={`le-cmd-btn ${showLivePreview ? "is-slate" : "is-outline"}`}
                        style={{ marginLeft: "auto" }}
                        onClick={() => setShowLivePreview((p) => !p)}
                        title="Toggle right-side Live Preview panel"
                      >
                        👁️ {showLivePreview ? "Preview: ON" : "Preview"}
                      </button>
                    </div>

                    {/* Row 2: Secondary Utilities */}
                    <div className="le-cmd-secondary">
                      <button
                        type="button"
                        className="le-util-btn"
                        onClick={handleSaveAsContentTemplate}
                        disabled={saving}
                        title="Save as a reusable WhatsApp / Letter Template (stored separately from Final Letters)"
                      >
                        📋 Save Template
                      </button>
                      <button
                        type="button"
                        className={`le-util-btn${Array.isArray(draft.sharedWith) && draft.sharedWith.length > 0 ? " is-shared" : ""}`}
                        onClick={() => handleOpenShareAccess(draft)}
                        disabled={saving || !isLetterOwner(draft, currentUserEmail, access.isSuperAdmin)}
                        title="Share this specific letter with another user who has Letter & WhatsApp access"
                      >
                        👥 Share Access
                        {Array.isArray(draft.sharedWith) && draft.sharedWith.length > 0
                          ? ` (${draft.sharedWith.length})`
                          : ""}
                      </button>
                      <button
                        type="button"
                        className="le-util-btn"
                        onClick={() => setMediaPickerTarget("letterhead")}
                        title="Import letterhead image from Media Library"
                      >
                        🖼️ Letterhead
                      </button>
                      <button
                        type="button"
                        className="le-util-btn"
                        onClick={() => fileImportRef.current?.click()}
                        title="Import Word (.docx) or Text (.txt) document"
                      >
                        📥 Import Word/.txt
                      </button>
                      <input
                        ref={fileImportRef}
                        type="file"
                        accept=".docx,.txt"
                        style={{ display: "none" }}
                        onChange={handleWordFileImport}
                      />
                    </div>
                  </div>
                  )}
                </div>

                {/* DOCUMENT METADATA & PAGE LAYOUT SETTINGS (Collapsible on Mobile) */}
                <div className="le-card">
                  <button
                    type="button"
                    className="le-collapse-toggle"
                    onClick={() => setMobileMetaOpen((p) => !p)}
                  >
                    <span>
                      ⚙️ Document Settings:{" "}
                      <strong>{draft.title || draft.subject || "Untitled"}</strong> •{" "}
                      {draft.category} • {activeLetterLang === "gu" ? "ગુજરાતી" : "English"}
                    </span>
                    <span>{mobileMetaOpen ? "▲ Collapse" : "▼ Expand"}</span>
                  </button>
                  {mobileMetaOpen && (
                  <div className="le-form-grid">
                    <div className="le-field">
                      <label>Document Title (Library Name)</label>
                      <input
                        type="text"
                        className="le-input"
                        value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        placeholder="e.g. AGM Invitation Letter 2026"
                      />
                    </div>

                    <div className="le-field">
                      <label>Category</label>
                      <select
                        className="le-select"
                        value={draft.category}
                        onChange={(e) => {
                          const cat = e.target.value;
                          setDraft({ ...draft, category: cat });
                          if (cat.toLowerCase().includes("whatsapp")) {
                            setPreviewMode("whatsapp");
                          } else if (previewMode === "whatsapp") {
                            setPreviewMode("a4");
                          }
                        }}
                      >
                        {LETTER_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="le-field">
                      <label>Letter Language (Labels)</label>
                      <select
                        className="le-select"
                        value={activeLetterLang}
                        onChange={(e) => setDraft({ ...draft, letterLang: e.target.value })}
                      >
                        <option value="en">English (Ref No / Date / Subject)</option>
                        <option value="gu">ગુજરાતી (જા.નં. / તા. / વિષય)</option>
                      </select>
                    </div>

                    <div className="le-field">
                      <label>Status</label>
                      <select
                        className="le-select"
                        value={draft.status}
                        onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                      >
                        <option value="draft">Draft</option>
                        <option value="final">Final / Approved</option>
                      </select>
                    </div>

                    <div className="le-field">
                      <label>Page Border Style</label>
                      <select
                        className="le-select"
                        value={draft.pageBorder}
                        onChange={(e) => setDraft({ ...draft, pageBorder: e.target.value })}
                      >
                        {PAGE_BORDERS.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="le-field">
                      <label>Font Style</label>
                      <select
                        className="le-select"
                        value={draft.fontFamily}
                        onChange={(e) => setDraft({ ...draft, fontFamily: e.target.value })}
                      >
                        {FONT_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="le-field">
                      <label>Line Spacing</label>
                      <select
                        className="le-select"
                        value={draft.lineHeight}
                        onChange={(e) => setDraft({ ...draft, lineHeight: e.target.value })}
                      >
                        <option value="1.35">Compact (1.35)</option>
                        <option value="1.65">Standard (1.65)</option>
                        <option value="1.9">Relaxed (1.9)</option>
                        <option value="2.15">Double (2.15)</option>
                      </select>
                    </div>
                  </div>
                  )}
                </div>

                {/* A4 LETTER PAPER CANVAS WITH FULL MS WORD TOOLBAR */}
                <div className="le-paper-stage">
                  <div
                    className={`le-paper-sheet border-${draft.pageBorder || "none"}`}
                    style={{
                      fontFamily: draft.fontFamily,
                      lineHeight: draft.lineHeight
                    }}
                  >
                    {/* LETTERHEAD SLOT & ALIGNMENT CONTROLS */}
                    <div className="le-letterhead-preview">
                      {draft.letterheadUrl ? (
                        <div className="le-lh-controls">
                          <span style={{ fontWeight: 800, color: "#0f2d3a" }}>📄 Letterhead Active:</span>
                          <select
                            className="le-select"
                            style={{ width: "auto", padding: "5px 8px", fontSize: "0.78rem" }}
                            value={draft.letterheadMode || "fullpage"}
                            onChange={(e) => setDraft({ ...draft, letterheadMode: e.target.value })}
                          >
                            <option value="fullpage">Full A4 Letterhead (Text ON Letterhead)</option>
                            <option value="banner">Top Banner Only (Text Below)</option>
                          </select>

                          {(draft.letterheadMode || "fullpage") === "fullpage" ? (
                            <>
                              <label className="le-lh-slider">
                                Top Start:
                                <input
                                  type="range"
                                  min={40}
                                  max={460}
                                  value={draft.letterheadPadTop ?? 255}
                                  onChange={(e) =>
                                    setDraft({ ...draft, letterheadPadTop: Number(e.target.value) })
                                  }
                                />
                                <span>{draft.letterheadPadTop ?? 255}px</span>
                              </label>
                              <label className="le-lh-slider">
                                Side Margin:
                                <input
                                  type="range"
                                  min={20}
                                  max={140}
                                  value={draft.letterheadPadX ?? 56}
                                  onChange={(e) =>
                                    setDraft({ ...draft, letterheadPadX: Number(e.target.value) })
                                  }
                                />
                                <span>{draft.letterheadPadX ?? 56}px</span>
                              </label>
                              <label className="le-lh-slider">
                                Bottom:
                                <input
                                  type="range"
                                  min={20}
                                  max={280}
                                  value={draft.letterheadPadBottom ?? 80}
                                  onChange={(e) =>
                                    setDraft({ ...draft, letterheadPadBottom: Number(e.target.value) })
                                  }
                                />
                                <span>{draft.letterheadPadBottom ?? 80}px</span>
                              </label>
                            </>
                          ) : (
                            <label className="le-lh-slider">
                              Banner Height:
                              <input
                                type="range"
                                min={70}
                                max={240}
                                value={draft.letterheadHeight || 145}
                                onChange={(e) =>
                                  setDraft({ ...draft, letterheadHeight: Number(e.target.value) })
                                }
                              />
                              <span>{draft.letterheadHeight || 145}px</span>
                            </label>
                          )}

                          <button
                            type="button"
                            className="le-mini-btn"
                            style={{ background: "#fff7ed", borderColor: "#e8650a", color: "#c2410c" }}
                            onClick={handleSaveAsLetterheadTemplate}
                            disabled={saving}
                          >
                            ⭐ Save as Preset
                          </button>
                          <button
                            type="button"
                            className="le-mini-btn"
                            onClick={() => setMediaPickerTarget("letterhead")}
                          >
                            Change
                          </button>
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={{ color: "#b91c1c" }}
                            onClick={() => setDraft({ ...draft, letterheadUrl: "" })}
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="le-mini-btn"
                          onClick={() => setMediaPickerTarget("letterhead")}
                        >
                          🖼️ + Pick Letterhead / Header Image from Media Library
                        </button>
                      )}
                    </div>

                    {/* OPTIONAL TEXT HEADING */}
                    <div style={{ marginBottom: 10 }}>
                      <input
                        type="text"
                        className="le-input"
                        style={{
                          textAlign: "center",
                          fontWeight: 800,
                          fontSize: "1.02rem",
                          color: "#7a1c1c",
                          borderStyle: "dashed"
                        }}
                        value={draft.orgHeading}
                        onChange={(e) => setDraft({ ...draft, orgHeading: e.target.value })}
                        placeholder="Organization / Trust Heading (optional if letterhead image has it)"
                      />
                    </div>

                    {/* EXTRA MS WORD INSERT TOOLS (BORDER LINE, BOXES, NUMBERED SECTION, TABLE, INLINE IMAGE) */}
                    <div className="le-word-bar">
                      <span style={{ fontSize: "0.74rem", fontWeight: 800, color: "#475569" }}>
                        Insert:
                      </span>
                      <button
                        type="button"
                        className="le-mini-btn"
                        onClick={() => insertSnippet("<hr/><p><br></p>")}
                      >
                        ➖ Border Line
                      </button>
                      <button
                        type="button"
                        className="le-mini-btn"
                        onClick={() =>
                          insertSnippet(
                            '<blockquote><strong>📌 ખાસ નોંધ / Important Notice:</strong> અહીં મહત્વની માહિતી લખો...</blockquote><p><br></p>'
                          )
                        }
                      >
                        ✨ Highlight Box
                      </button>
                      <button
                        type="button"
                        className="le-mini-btn"
                        onClick={() =>
                          insertSnippet(
                            "<ol><li>મુદ્દો ૧ / Point 1</li><li>મુદ્દો ૨ / Point 2</li><li>મુદ્દો ૩ / Point 3</li></ol><p><br></p>"
                          )
                        }
                      >
                        🔢 Numbered Section
                      </button>
                      <button
                        type="button"
                        className="le-mini-btn"
                        onClick={() =>
                          insertSnippet(
                            "<p><strong>વિગત કોષ્ટક / Details:</strong></p><p>૧. તારીખ / Date: __________</p><p>૨. સમય / Time: __________</p><p>૩. સ્થળ / Venue: __________</p><p><br></p>"
                          )
                        }
                      >
                        📋 Event / Venue Block
                      </button>
                      <button
                        type="button"
                        className="le-mini-btn"
                        onClick={() => setMediaPickerTarget("inline")}
                      >
                        🖼️ Inline Image (Media Library)
                      </button>

                      {/* EMOJI PICKER BUTTON + POPOVER */}
                      <div className="le-emoji-wrap">
                        <button
                          type="button"
                          className="le-mini-btn"
                          style={
                            emojiOpen
                              ? { background: "#fff7ed", borderColor: "#e8650a", color: "#c2410c" }
                              : undefined
                          }
                          onClick={() => setEmojiOpen((o) => !o)}
                        >
                          😊 Emoji ▾
                        </button>
                        {emojiOpen && (
                          <div className="le-emoji-popover">
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginBottom: 4
                              }}
                            >
                              <strong style={{ fontSize: "0.78rem", color: "#0f2d3a" }}>
                                Insert Emoji at Cursor
                              </strong>
                              <button
                                type="button"
                                className="le-mini-btn"
                                style={{ padding: "2px 6px", fontSize: "0.7rem" }}
                                onClick={() => setEmojiOpen(false)}
                              >
                                ✕
                              </button>
                            </div>
                            {EMOJI_GROUPS.map((grp) => (
                              <div key={grp.label}>
                                <div className="le-emoji-cat">{grp.label}</div>
                                <div className="le-emoji-grid">
                                  {grp.emojis.map((em) => (
                                    <button
                                      key={em}
                                      type="button"
                                      className="le-emoji-btn"
                                      onClick={() => insertEmoji(em)}
                                      title={`Insert ${em}`}
                                    >
                                      {em}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* MS WORD DRAGGABLE HORIZONTAL PARAGRAPH INDENT RULER */}
                    <div className="le-ruler-bar">
                      <span>📏 Paragraph Indent Ruler (MS Word):</span>
                      <button
                        type="button"
                        className="le-mini-btn"
                        onClick={() => applyParagraphIndent(indentLevel - 1)}
                      >
                        ⇤ Left
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        value={indentLevel}
                        onChange={(e) => applyParagraphIndent(e.target.value)}
                        style={{ flex: 1, minWidth: 120, accentColor: "#e8650a" }}
                      />
                      <button
                        type="button"
                        className="le-mini-btn"
                        onClick={() => applyParagraphIndent(indentLevel + 1)}
                      >
                        Right ⇥
                      </button>
                      <span style={{ minWidth: 48, textAlign: "right" }}>Lvl {indentLevel}</span>
                    </div>

                    {/* REF NO & DATE ROW */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 10,
                        marginBottom: 10
                      }}
                    >
                      <div className="le-field">
                        <label>{fieldLabels.ref}</label>
                        <input
                          type="text"
                          className="le-input"
                          value={draft.refNo}
                          onChange={(e) => setDraft({ ...draft, refNo: e.target.value })}
                          placeholder="e.g. MMP/2026/042"
                        />
                      </div>
                      <div className="le-field">
                        <label>{fieldLabels.date}</label>
                        <input
                          type="date"
                          className="le-input"
                          value={draft.date}
                          onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* RECIPIENT (TO) */}
                    <div className="le-field" style={{ marginBottom: 10 }}>
                      <label>{fieldLabels.to}</label>
                      <textarea
                        rows={2}
                        className="le-textarea"
                        value={draft.recipient}
                        onChange={(e) => setDraft({ ...draft, recipient: e.target.value })}
                        placeholder={
                          activeLetterLang === "gu"
                            ? "પ્રતિ,\nતમામ સમાજ બંધુઓ / સમિતિ સભ્યશ્રીઓ..."
                            : "To,\nAll Committee Members..."
                        }
                      />
                    </div>

                    {/* SUBJECT + ALIGNMENT, SLIDE & FORMATTING BAR + AUTO-TRANSLATE */}
                    <div className="le-field" style={{ marginBottom: 12 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 6,
                          flexWrap: "wrap",
                          marginBottom: 5
                        }}
                      >
                        <label style={{ margin: 0 }}>{fieldLabels.subject}</label>

                        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                          {/* Alignment buttons */}
                          {["left", "center", "right"].map((al) => (
                            <button
                              key={al}
                              type="button"
                              className="le-mini-btn"
                              style={
                                (draft.subjectAlign || "left") === al
                                  ? { background: "#0f2d3a", color: "#fff", borderColor: "#0f2d3a", padding: "3px 7px" }
                                  : { padding: "3px 7px" }
                              }
                              onClick={() => setDraft({ ...draft, subjectAlign: al })}
                              title={`Align Subject ${al}`}
                            >
                              {al === "left" ? "⬅" : al === "center" ? "⬌" : "➡"}
                            </button>
                          ))}

                          {/* Bold / Italic / Underline */}
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={
                              draft.subjectBold !== false
                                ? { background: "#e8650a", color: "#fff", borderColor: "#e8650a", padding: "3px 8px", fontWeight: 900 }
                                : { padding: "3px 8px", fontWeight: 900 }
                            }
                            onClick={() => setDraft({ ...draft, subjectBold: draft.subjectBold === false })}
                            title="Bold Subject"
                          >
                            B
                          </button>
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={
                              draft.subjectItalic
                                ? { background: "#e8650a", color: "#fff", borderColor: "#e8650a", padding: "3px 8px", fontStyle: "italic" }
                                : { padding: "3px 8px", fontStyle: "italic" }
                            }
                            onClick={() => setDraft({ ...draft, subjectItalic: !draft.subjectItalic })}
                            title="Italic Subject"
                          >
                            I
                          </button>
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={
                              draft.subjectUnderline
                                ? { background: "#e8650a", color: "#fff", borderColor: "#e8650a", padding: "3px 8px", textDecoration: "underline" }
                                : { padding: "3px 8px", textDecoration: "underline" }
                            }
                            onClick={() => setDraft({ ...draft, subjectUnderline: !draft.subjectUnderline })}
                            title="Underline Subject"
                          >
                            U
                          </button>
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={
                              draft.subjectHighlight
                                ? { background: "#fef08a", color: "#1f2937", borderColor: "#eab308", padding: "3px 7px" }
                                : { padding: "3px 7px" }
                            }
                            onClick={() =>
                              setDraft({
                                ...draft,
                                subjectHighlight: draft.subjectHighlight ? "" : "#fef08a"
                              })
                            }
                            title="Toggle Highlight on Subject"
                          >
                            🖍️
                          </button>

                          {/* Slide Right Indent */}
                          {(draft.subjectAlign || "left") === "left" && (
                            <label
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                color: "#475569",
                                margin: "0 2px"
                              }}
                              title="Slide Subject rightwards"
                            >
                              <span>Slide:</span>
                              <input
                                type="range"
                                min={0}
                                max={240}
                                value={Number(draft.subjectIndent || 0)}
                                onChange={(e) =>
                                  setDraft({ ...draft, subjectIndent: Number(e.target.value) })
                                }
                                style={{ width: 64, accentColor: "#e8650a" }}
                              />
                            </label>
                          )}

                          <button
                            type="button"
                            className="le-mini-btn"
                            onClick={handleTranslateSubject}
                            disabled={translating || !draft.subject.trim()}
                          >
                            {translating ? "..." : "🌐 EN → ગુજ"}
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        className="le-input"
                        style={{
                          textAlign: draft.subjectAlign || "left",
                          paddingLeft:
                            (draft.subjectAlign || "left") === "left" && draft.subjectIndent
                              ? `${10 + Number(draft.subjectIndent)}px`
                              : undefined,
                          fontWeight: draft.subjectBold !== false ? 700 : 400,
                          fontStyle: draft.subjectItalic ? "italic" : "normal",
                          textDecoration: draft.subjectUnderline ? "underline" : "none",
                          background: draft.subjectHighlight || "#fff"
                        }}
                        value={draft.subject}
                        onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                        placeholder={
                          activeLetterLang === "gu"
                            ? "પત્ર અથવા WhatsApp નો વિષય લખો..."
                            : "Enter letter / WhatsApp subject..."
                        }
                      />
                    </div>

                    {/* RICH TEXT MS WORD-STYLE EDITOR */}
                    <div className="le-quill-wrap">
                      <ReactQuill
                        ref={quillRef}
                        theme="snow"
                        value={draft.bodyHtml}
                        onChange={(val) => setDraft((prev) => ({ ...prev, bodyHtml: val }))}
                        modules={QUILL_MODULES}
                        placeholder="Start drafting your official letter or WhatsApp announcement here..."
                      />
                    </div>

                    {/* SIGNATURE / STAMP BLOCK */}
                    <div
                      style={{
                        marginTop: 18,
                        paddingTop: 14,
                        borderTop: "1px dashed #cbd5e1",
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr 1fr",
                        gap: 10,
                        alignItems: "end"
                      }}
                    >
                      <div className="le-field">
                        <label>Signature / Stamp Image</label>
                        {draft.signatureUrl ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <img
                              src={normalizeMediaImageUrl(draft.signatureUrl)}
                              alt="Signature"
                              style={{ maxHeight: 48, maxWidth: 110, objectFit: "contain" }}
                            />
                            <button
                              type="button"
                              className="le-mini-btn"
                              style={{ color: "#b91c1c" }}
                              onClick={() => setDraft({ ...draft, signatureUrl: "" })}
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="le-mini-btn"
                            onClick={() => setMediaPickerTarget("signature")}
                          >
                            ✍️ Pick from Media Library
                          </button>
                        )}
                      </div>

                      <div className="le-field">
                        <label>Signatory Name</label>
                        <input
                          type="text"
                          className="le-input"
                          value={draft.signatoryName}
                          onChange={(e) => setDraft({ ...draft, signatoryName: e.target.value })}
                          placeholder="e.g. શ્રી પ્રમુખ / મંત્રી"
                        />
                      </div>

                      <div className="le-field">
                        <label>Designation / Committee</label>
                        <input
                          type="text"
                          className="le-input"
                          value={draft.signatoryRole}
                          onChange={(e) => setDraft({ ...draft, signatoryRole: e.target.value })}
                          placeholder="e.g. મુંબઈ મેઘવાળ પંચાયત"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </main>

              {/* RIGHT-SIDE LIVE FINAL A4 PREVIEW PANEL (AUTOMATIC MULTI-PAGE A4 PAGINATION) */}
              {showLivePreview && (() => {
                const lhUrl = normalizeMediaImageUrl(draft.letterheadUrl || "");
                const sigUrl = normalizeMediaImageUrl(draft.signatureUrl || "");
                const isFullPageBg = Boolean(lhUrl && (draft.letterheadMode || "fullpage") === "fullpage");
                const repeatLh = Boolean(draft.repeatLetterheadOnAllPages);
                const padTop = Number(draft.letterheadPadTop ?? 255);
                const padX = Number(draft.letterheadPadX ?? 56);
                const padBottom = Number(draft.letterheadPadBottom ?? 80);
                const contPadTop = isFullPageBg && repeatLh ? padTop : 64;
                const vAlign = draft.verticalAlign || "top";

                const liveWaText = previewMode === "whatsapp" ? buildWhatsAppFormattedText(draft) : "";

                // Render WhatsApp markdown (*bold*, _italic_, ~strike~) cleanly inside the live WhatsApp bubble
                const renderWaBubbleHtml = (txt) =>
                  DOMPurify.sanitize(
                    String(txt || "")
                      .replace(/&/g, "&amp;")
                      .replace(/</g, "&lt;")
                      .replace(/>/g, "&gt;")
                      .replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>")
                      .replace(/_([^_\n]+)_/g, "<em>$1</em>")
                      .replace(/~([^~\n]+)~/g, "<s>$1</s>")
                      .replace(/\n/g, "<br/>")
                  );

                return (
                  <aside className="le-preview-panel" aria-label="Live Final Preview">
                    <div
                      className="le-preview-head"
                      style={
                        previewMode === "whatsapp"
                          ? { background: "linear-gradient(135deg, #075e54 0%, #128c7e 100%)" }
                          : undefined
                      }
                    >
                      {/* Mode Switcher: A4 Letter vs Live WhatsApp */}
                      <div style={{ display: "inline-flex", background: "rgba(255,255,255,0.16)", borderRadius: 8, padding: 2, gap: 2 }}>
                        <button
                          type="button"
                          onClick={() => setPreviewMode("a4")}
                          style={{
                            border: "none",
                            borderRadius: 6,
                            padding: "4px 8px",
                            fontSize: "0.73rem",
                            fontWeight: 800,
                            cursor: "pointer",
                            background: previewMode === "a4" ? "#fff" : "transparent",
                            color: previewMode === "a4" ? "#0f2d3a" : "#fff"
                          }}
                        >
                          📄 A4 ({paginatedPages.length}p)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode("whatsapp")}
                          style={{
                            border: "none",
                            borderRadius: 6,
                            padding: "4px 8px",
                            fontSize: "0.73rem",
                            fontWeight: 800,
                            cursor: "pointer",
                            background: previewMode === "whatsapp" ? "#fff" : "transparent",
                            color: previewMode === "whatsapp" ? "#075e54" : "#fff"
                          }}
                        >
                          💬 WhatsApp
                        </button>
                      </div>

                      {previewMode === "a4" ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                          <button
                            type="button"
                            className="le-mini-btn"
                            onClick={() => setPreviewZoom((z) => Math.max(0.35, Number((z - 0.05).toFixed(2))))}
                            title="Zoom Out"
                          >
                            −
                          </button>
                          <span style={{ fontSize: "0.7rem", minWidth: 32, textAlign: "center" }}>
                            {Math.round(previewZoom * 100)}%
                          </span>
                          <button
                            type="button"
                            className="le-mini-btn"
                            onClick={() => setPreviewZoom((z) => Math.min(0.85, Number((z + 0.05).toFixed(2))))}
                            title="Zoom In"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={{ background: "#25d366", color: "#fff", borderColor: "#25d366" }}
                            onClick={handleOpenPreviewShare}
                            title="Share this letter image / PDF / text directly to WhatsApp"
                          >
                            📤 Share
                          </button>
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={{ background: "#e8650a", color: "#fff", borderColor: "#e8650a" }}
                            onClick={() => printOfficialLetterPdf(draft, paginatedPages)}
                          >
                            🖨️ PDF
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            className="le-mini-btn"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(liveWaText);
                                setWaCopied(true);
                                setTimeout(() => setWaCopied(false), 2500);
                              } catch {}
                            }}
                          >
                            {waCopied ? "✅ Copied" : "📋 Copy"}
                          </button>
                          <button
                            type="button"
                            className="le-mini-btn"
                            style={{ background: "#25d366", color: "#fff", borderColor: "#25d366" }}
                            onClick={() => openWhatsAppWithText(liveWaText, waPhone)}
                          >
                            💬 Send
                          </button>
                        </div>
                      )}
                    </div>

                    {/* LIVE WHATSAPP CHAT PREVIEW MODE */}
                    {previewMode === "whatsapp" ? (
                      <div
                        style={{
                          flex: 1,
                          display: "flex",
                          flexDirection: "column",
                          background: "#efeae2",
                          overflowY: "auto"
                        }}
                      >
                        <div
                          style={{
                            padding: "8px 12px",
                            background: "#f0fdf4",
                            borderBottom: "1px solid #bbf7d0",
                            display: "flex",
                            flexDirection: "column",
                            gap: 7,
                            fontSize: "0.75rem"
                          }}
                        >
                          {/* WhatsApp Header / Thumbnail Picker + Trackable Link Toggle */}
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="le-mini-btn"
                              style={{ background: "#fff", borderColor: "#16a34a", color: "#15803d" }}
                              onClick={() => setMediaPickerTarget("waHeader")}
                            >
                              {draft.waHeaderUrl ? "🖼️ Change WA Header" : "🖼️ + Add WA Header / Thumbnail"}
                            </button>
                            {draft.waHeaderUrl && (
                              <button
                                type="button"
                                className="le-mini-btn"
                                style={{ color: "#b91c1c" }}
                                onClick={() => setDraft({ ...draft, waHeaderUrl: "" })}
                              >
                                Remove
                              </button>
                            )}
                            <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "#166534", cursor: "pointer" }}>
                              <input
                                type="checkbox"
                                checked={draft.includeTrackableLink !== false}
                                onChange={(e) =>
                                  setDraft({ ...draft, includeTrackableLink: e.target.checked })
                                }
                              />
                              Track Opens Link
                            </label>
                          </div>

                          {draft.includeTrackableLink !== false && !draft.id && (
                            <div style={{ fontSize: "0.71rem", color: "#9a3412", fontWeight: 600 }}>
                              ℹ️ Click <strong>Save Final Letter / WhatsApp</strong> first to activate the clickable trackable link!
                            </div>
                          )}

                          <input
                            type="text"
                            className="le-input"
                            style={{ padding: "5px 8px", fontSize: "0.78rem" }}
                            value={waPhone}
                            onChange={(e) => setWaPhone(e.target.value)}
                            placeholder="Optional mobile (9198XXXXXXXX) or leave blank for groups"
                          />
                        </div>

                        <div style={{ padding: "16px 14px", flex: 1 }}>
                          <div
                            style={{
                              textAlign: "center",
                              marginBottom: 12
                            }}
                          >
                            <span
                              style={{
                                background: "rgba(255,255,255,0.85)",
                                color: "#475569",
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                padding: "3px 10px",
                                borderRadius: 999,
                                boxShadow: "0 1px 2px rgba(0,0,0,0.08)"
                              }}
                            >
                              TODAY • LIVE WHATSAPP PREVIEW
                            </span>
                          </div>

                          <div
                            style={{
                              background: "#d9fdd3",
                              color: "#111b21",
                              borderRadius: "10px 2px 10px 10px",
                              padding: "10px 13px 8px",
                              fontSize: "0.88rem",
                              lineHeight: 1.5,
                              wordBreak: "break-word",
                              boxShadow: "0 1px 2px rgba(0,0,0,0.14)",
                              maxWidth: "94%",
                              marginLeft: "auto"
                            }}
                          >
                            {/* Live WhatsApp Clickable Header Thumbnail Preview Card */}
                            {draft.waHeaderUrl && (
                              <div
                                style={{
                                  marginBottom: 8,
                                  borderRadius: 7,
                                  overflow: "hidden",
                                  background: "rgba(255,255,255,0.75)",
                                  border: "1px solid rgba(0,0,0,0.08)"
                                }}
                              >
                                <img
                                  src={normalizeMediaImageUrl(draft.waHeaderUrl)}
                                  alt="WhatsApp Header"
                                  style={{
                                    width: "100%",
                                    maxHeight: 165,
                                    objectFit: "cover",
                                    display: "block"
                                  }}
                                />
                                <div style={{ padding: "6px 8px" }}>
                                  <div style={{ fontWeight: 800, fontSize: "0.78rem", color: "#0f172a" }}>
                                    {draft.subject || draft.title || "Mumbai Meghwal Panchayat Notice"}
                                  </div>
                                  <div style={{ fontSize: "0.68rem", color: "#64748b" }}>
                                    {draft.id ? getNoticeShareUrl(draft.id) : "mmp-cwc.com (Save to generate link)"}
                                  </div>
                                </div>
                              </div>
                            )}

                            {liveWaText ? (
                              <div
                                dangerouslySetInnerHTML={{ __html: renderWaBubbleHtml(liveWaText) }}
                              />
                            ) : (
                              <span style={{ color: "#64748b", fontStyle: "italic" }}>
                                Start typing your WhatsApp message in the editor...
                              </span>
                            )}
                            <div
                              style={{
                                textAlign: "right",
                                fontSize: "0.66rem",
                                color: "#54656f",
                                marginTop: 6
                              }}
                            >
                              {liveWaText.length} chars • ✓✓
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            padding: "10px 12px",
                            background: "#f0f2f5",
                            borderTop: "1px solid #d1d7db",
                            display: "flex",
                            gap: 8,
                            justifyContent: "space-between",
                            alignItems: "center"
                          }}
                        >
                          <button
                            type="button"
                            className="le-btn le-btn-outline"
                            style={{ flex: 1, justifyContent: "center", padding: "8px 10px" }}
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(liveWaText);
                                setWaCopied(true);
                                setTimeout(() => setWaCopied(false), 2500);
                              } catch {}
                            }}
                          >
                            {waCopied ? "✅ Copied!" : "📋 Copy Text"}
                          </button>
                          <button
                            type="button"
                            className="le-btn le-btn-whatsapp"
                            style={{ flex: 1, justifyContent: "center", padding: "8px 10px" }}
                            onClick={() => openWhatsAppWithText(liveWaText, waPhone)}
                          >
                            💬 Open in WhatsApp
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                    {/* LIVE CONTENT START / BOTTOM / SIDE ALIGNMENT CONTROLS */}
                    <div
                      style={{
                        padding: "8px 12px",
                        background: "#fffaf5",
                        borderBottom: "1px solid #fed7aa",
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                        fontSize: "0.74rem"
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                        <strong style={{ color: "#9a3412" }}>📐 Position (Top / Bottom)</strong>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          {isFullPageBg && (
                            <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer", fontWeight: 700, color: "#475569" }}>
                              <input
                                type="checkbox"
                                checked={repeatLh}
                                onChange={(e) =>
                                  setDraft({ ...draft, repeatLetterheadOnAllPages: e.target.checked })
                                }
                              />
                              LH on P2+
                            </label>
                          )}
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer", fontWeight: 700, color: "#475569" }}>
                            <input
                              type="checkbox"
                              checked={showGuideLines}
                              onChange={(e) => setShowGuideLines(e.target.checked)}
                            />
                            Guide
                          </label>
                        </div>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 700, minWidth: 0 }}>
                          <span>Top:</span>
                          <input
                            type="range"
                            min={40}
                            max={460}
                            value={padTop}
                            onChange={(e) =>
                              setDraft({ ...draft, letterheadPadTop: Number(e.target.value) })
                            }
                            style={{ flex: 1, minWidth: 0, accentColor: "#e8650a" }}
                          />
                          <span style={{ minWidth: 28, textAlign: "right", flexShrink: 0 }}>{padTop}</span>
                        </label>

                        <label style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 700, minWidth: 0 }}>
                          <span>Bot:</span>
                          <input
                            type="range"
                            min={20}
                            max={280}
                            value={padBottom}
                            onChange={(e) =>
                              setDraft({ ...draft, letterheadPadBottom: Number(e.target.value) })
                            }
                            style={{ flex: 1, minWidth: 0, accentColor: "#e8650a" }}
                          />
                          <span style={{ minWidth: 28, textAlign: "right", flexShrink: 0 }}>{padBottom}</span>
                        </label>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 700, flex: 1 }}>
                          <span>Sides:</span>
                          <input
                            type="range"
                            min={20}
                            max={140}
                            value={padX}
                            onChange={(e) =>
                              setDraft({ ...draft, letterheadPadX: Number(e.target.value) })
                            }
                            style={{ flex: 1, minWidth: 50, accentColor: "#e8650a" }}
                          />
                          <span style={{ minWidth: 28, textAlign: "right" }}>{padX}</span>
                        </label>

                        <select
                          className="le-select"
                          style={{ width: "auto", padding: "3px 6px", fontSize: "0.73rem" }}
                          value={vAlign}
                          onChange={(e) => setDraft({ ...draft, verticalAlign: e.target.value })}
                          title="Vertical alignment of letter content & signature"
                        >
                          <option value="top">Align: Top (Standard)</option>
                          <option value="spread">Align: Signature at Bottom</option>
                          <option value="center">Align: Middle</option>
                        </select>
                      </div>
                    </div>

                    <div className="le-preview-scroll">
                      {paginatedPages.map((pg, idx) => {
                        const isFirst = idx === 0;
                        const showBgOnThisPage = isFullPageBg && (isFirst || repeatLh);
                        const pageTopPad = isFirst ? padTop : contPadTop;

                        return (
                          <div key={`a4_pg_${pg.pageNo}`} style={{ width: "100%", flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
                            {paginatedPages.length > 1 && (
                              <div
                                style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 800,
                                  color: "#334155",
                                  background: "#e2e8f0",
                                  padding: "2px 10px",
                                  borderRadius: 999,
                                  marginBottom: 6
                                }}
                              >
                                Page {pg.pageNo} of {paginatedPages.length}
                              </div>
                            )}

                            <div
                              className="le-a4-scale-box"
                              style={{ height: `${Math.round(1123 * previewZoom) + 8}px` }}
                            >
                              <div
                                className="le-a4-sheet"
                                style={{
                                  height: 1123,
                                  transform: `scale(${previewZoom})`,
                                  fontFamily: draft.fontFamily,
                                  lineHeight: draft.lineHeight
                                }}
                              >
                                {showBgOnThisPage && (
                                  <img className="le-a4-bg-img" src={lhUrl} alt="Letterhead Background" />
                                )}

                                <div
                                  className={`le-a4-content${
                                    !isFullPageBg ? ` border-${draft.pageBorder || "none"}` : ""
                                  }`}
                                  style={{
                                    height: 1123,
                                    padding: isFullPageBg
                                      ? `${pageTopPad}px ${padX}px ${padBottom}px`
                                      : "48px 52px",
                                    justifyContent:
                                      vAlign === "center"
                                        ? "center"
                                        : vAlign === "spread"
                                        ? "space-between"
                                        : "flex-start"
                                  }}
                                >
                                  {showGuideLines && isFullPageBg && (
                                    <div
                                      style={{
                                        position: "absolute",
                                        top: pageTopPad,
                                        bottom: padBottom,
                                        left: padX,
                                        right: padX,
                                        border: "1.5px dashed rgba(232, 101, 10, 0.55)",
                                        pointerEvents: "none",
                                        zIndex: 5
                                      }}
                                    />
                                  )}
                                  {isFirst && !isFullPageBg && lhUrl && (
                                    <img
                                      src={lhUrl}
                                      alt="Letterhead Banner"
                                      style={{
                                        maxWidth: "100%",
                                        maxHeight: draft.letterheadHeight || 145,
                                        objectFit: "contain",
                                        display: "block",
                                        margin: "0 auto 12px"
                                      }}
                                    />
                                  )}

                                  {isFirst && draft.orgHeading && (
                                    <div
                                      style={{
                                        textAlign: "center",
                                        fontSize: 20,
                                        fontWeight: 800,
                                        color: "#7a1c1c",
                                        marginBottom: 10
                                      }}
                                    >
                                      {draft.orgHeading}
                                    </div>
                                  )}

                                  {isFirst && (draft.refNo || draft.date) && (
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        fontSize: 13.5,
                                        fontWeight: 600,
                                        marginBottom: 14
                                      }}
                                    >
                                      <span>{draft.refNo ? `${fieldLabels.ref} ${draft.refNo}` : ""}</span>
                                      <span>{draft.date ? `${fieldLabels.date} ${draft.date}` : ""}</span>
                                    </div>
                                  )}

                                  {isFirst && draft.recipient && (
                                    <div
                                      style={{
                                        marginBottom: 12,
                                        fontSize: 14.5,
                                        whiteSpace: "pre-wrap"
                                      }}
                                    >
                                      {draft.recipient}
                                    </div>
                                  )}

                                  {isFirst && draft.subject && (
                                    <div
                                      style={{
                                        margin: "10px 0 14px",
                                        fontSize: 15,
                                        textAlign: draft.subjectAlign || "left",
                                        paddingLeft:
                                          (draft.subjectAlign || "left") === "left" &&
                                          Number(draft.subjectIndent || 0) > 0
                                            ? Number(draft.subjectIndent)
                                            : undefined
                                      }}
                                    >
                                      <span
                                        style={{
                                          fontWeight: draft.subjectBold !== false ? 700 : 400,
                                          fontStyle: draft.subjectItalic ? "italic" : "normal",
                                          textDecoration: draft.subjectUnderline ? "underline" : "none",
                                          ...(draft.subjectHighlight
                                            ? {
                                                background: draft.subjectHighlight,
                                                padding: "2px 6px",
                                                borderRadius: 3
                                              }
                                            : {})
                                        }}
                                      >
                                        {fieldLabels.subject} {draft.subject}
                                      </span>
                                    </div>
                                  )}

                                  {!isFirst && !repeatLh && draft.subject && (
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        fontSize: 12,
                                        fontWeight: 700,
                                        color: "#64748b",
                                        paddingBottom: 6,
                                        marginBottom: 14,
                                        borderBottom: "1px solid #e2e8f0"
                                      }}
                                    >
                                      <span>{draft.subject}</span>
                                      <span>
                                        {fieldLabels.pageOf(pg.pageNo, paginatedPages.length)}
                                      </span>
                                    </div>
                                  )}

                                  <div
                                    className="le-a4-body"
                                    style={{ flex: vAlign === "spread" ? 1 : "0 0 auto", fontSize: 14.5 }}
                                    dangerouslySetInnerHTML={{ __html: pg.bodyHtml || "" }}
                                  />

                                  {pg.showSignature &&
                                    (sigUrl || draft.signatoryName || draft.signatoryRole) && (
                                      <div
                                        style={{
                                          marginTop: 24,
                                          display: "flex",
                                          justifyContent: "flex-end"
                                        }}
                                      >
                                        <div style={{ textAlign: "center", minWidth: 190 }}>
                                          {sigUrl && (
                                            <img
                                              src={sigUrl}
                                              alt="Signature"
                                              style={{
                                                maxHeight: 75,
                                                maxWidth: 180,
                                                objectFit: "contain",
                                                display: "block",
                                                margin: "0 auto 6px"
                                              }}
                                            />
                                          )}
                                          {draft.signatoryName && (
                                            <div style={{ fontWeight: 800, fontSize: 14.5 }}>
                                              {draft.signatoryName}
                                            </div>
                                          )}
                                          {draft.signatoryRole && (
                                            <div style={{ fontSize: 13, color: "#4b5563" }}>
                                              {draft.signatoryRole}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    )}

                                  {paginatedPages.length > 1 && (
                                    <div
                                      style={{
                                        position: "absolute",
                                        bottom: 18,
                                        right: 32,
                                        fontSize: 11,
                                        fontWeight: 700,
                                        color: "#64748b"
                                      }}
                                    >
                                      Page {pg.pageNo} of {paginatedPages.length}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                      </>
                    )}
                  </aside>
                );
              })()}
            </div>
          )}
        </>
      )}

      {/* MEDIA LIBRARY PICKER MODAL (ZERO DUPLICATE STORAGE — READS MAIN C.mediaLibrary) */}
      {mediaPickerTarget && (
        <div className="le-modal-backdrop" onClick={() => setMediaPickerTarget(null)}>
          <div className="le-modal" onClick={(e) => e.stopPropagation()}>
            <div className="le-modal-head">
              <strong>
                📁 Import from Main Media Library (
                {mediaPickerTarget === "letterhead"
                  ? "Select Letterhead"
                  : mediaPickerTarget === "waHeader"
                  ? "Select WhatsApp Header / Thumbnail"
                  : mediaPickerTarget === "signature"
                  ? "Select Signature / Stamp"
                  : "Insert Inline Image"}
                )
              </strong>
              <button
                type="button"
                className="le-mini-btn"
                onClick={() => setMediaPickerTarget(null)}
              >
                ✕ Close
              </button>
            </div>
            <div className="le-modal-body">
              <input
                type="text"
                className="le-input"
                value={mediaSearch}
                onChange={(e) => setMediaSearch(e.target.value)}
                placeholder="🔍 Search Media Library by name or category..."
              />
              {mediaItems.length === 0 ? (
                <div style={{ padding: 36, textAlign: "center", color: "#64748b" }}>
                  No items found in Main Media Library. Upload letterheads, stamps, or images in{" "}
                  <strong>Main Admin → 📁 Media Library</strong> and they will appear here
                  instantly.
                </div>
              ) : (
                <div className="le-media-grid">
                  {mediaItems.map((asset) => (
                    <div
                      key={asset.id || asset.url}
                      className="le-media-card"
                      onClick={() => handleSelectMediaAsset(asset)}
                    >
                      <img
                        src={normalizeMediaImageUrl(asset.url)}
                        alt={asset.name || "Media"}
                        loading="lazy"
                      />
                      <div className="le-media-card-name">{asset.name || "Untitled Asset"}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LETTER PREVIEW SHARE MODAL (COPY IMAGE / RIGHT-CLICK COPY / NATIVE SHARE / DOWNLOAD PNG / WHATSAPP) */}
      {sharePreviewOpen && (
        <div
          className="le-modal-backdrop"
          onClick={() => setSharePreviewOpen(false)}
        >
          <div
            className="le-modal"
            style={{ maxWidth: 680 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="le-modal-head">
              <strong>📤 Share Official Letter ({paginatedPages.length} {paginatedPages.length === 1 ? "Page" : "Pages"})</strong>
              <button
                type="button"
                className="le-mini-btn"
                onClick={() => setSharePreviewOpen(false)}
              >
                ✕ Close
              </button>
            </div>
            <div className="le-modal-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {imgCopyMsg && (
                <div
                  style={{
                    padding: "9px 12px",
                    borderRadius: 9,
                    background: imgCopyMsg.startsWith("✅") ? "#dcfce7" : "#eff6ff",
                    color: imgCopyMsg.startsWith("✅") ? "#166534" : "#1e40af",
                    fontSize: "0.82rem",
                    fontWeight: 700
                  }}
                >
                  {imgCopyMsg}
                </div>
              )}

              {sharePreviewLoading ? (
                <div style={{ padding: 40, textAlign: "center", color: "#64748b", fontWeight: 700 }}>
                  Generating crisp A4 letter image...
                </div>
              ) : (
                sharePreviewPages.map((item) => (
                  <div
                    key={`sp_${item.pageNo}`}
                    style={{
                      border: "1.5px solid #cbd5e1",
                      borderRadius: 12,
                      padding: 12,
                      background: "#f8fafc",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap"
                      }}
                    >
                      <strong style={{ fontSize: "0.85rem", color: "#0f2d3a" }}>
                        📄 Page {item.pageNo} of {sharePreviewPages.length}
                      </strong>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="le-btn le-btn-whatsapp"
                          style={{ padding: "6px 11px", fontSize: "0.78rem" }}
                          onClick={() => handleCopyRenderedBlob(item)}
                        >
                          {copiedImgPage === item.pageNo
                            ? "✅ Copied! Press Ctrl+V"
                            : "📸 Copy Image (Ctrl+V)"}
                        </button>
                        <button
                          type="button"
                          className="le-btn le-btn-primary"
                          style={{ padding: "6px 11px", fontSize: "0.78rem" }}
                          onClick={() => handleNativeShareBlob(item)}
                        >
                          📱 Share via App
                        </button>
                        <button
                          type="button"
                          className="le-btn le-btn-outline"
                          style={{ padding: "6px 10px", fontSize: "0.78rem" }}
                          onClick={() => {
                            const safeTitle = (draft.title || draft.subject || "Letter")
                              .replace(/[^\w\s-]/g, "_")
                              .slice(0, 40);
                            downloadBlobAsFile(item.blob, `${safeTitle}_Page${item.pageNo}.png`);
                          }}
                        >
                          ⬇️ Download PNG
                        </button>
                      </div>
                    </div>

                    <div
                      style={{
                        background: "#e2e8f0",
                        padding: 10,
                        borderRadius: 9,
                        textAlign: "center"
                      }}
                    >
                      <img
                        src={item.dataUrl}
                        alt={`Letter Page ${item.pageNo}`}
                        style={{
                          maxWidth: "100%",
                          maxHeight: 460,
                          borderRadius: 4,
                          boxShadow: "0 6px 20px rgba(0,0,0,0.18)",
                          background: "#fff"
                        }}
                      />
                      <div style={{ fontSize: "0.73rem", color: "#475569", marginTop: 6 }}>
                        💡 Tip: You can also <strong>Right-Click this letter → Copy image</strong> (or drag it directly into WhatsApp)!
                      </div>
                    </div>
                  </div>
                ))
              )}

              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", borderTop: "1px solid #e2e8f0", paddingTop: 10 }}>
                <button
                  type="button"
                  className="le-btn le-btn-outline"
                  onClick={() => printOfficialLetterPdf(draft, paginatedPages)}
                >
                  🖨️ Save as PDF
                </button>
                <button
                  type="button"
                  className="le-btn le-btn-whatsapp"
                  onClick={() => {
                    setSharePreviewOpen(false);
                    handleOpenWhatsAppModal();
                  }}
                >
                  💬 Share Formatted Text on WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP PREVIEW & SHARE MODAL */}
      {waModalOpen && (
        <div className="le-modal-backdrop" onClick={() => setWaModalOpen(false)}>
          <div className="le-modal" onClick={(e) => e.stopPropagation()}>
            <div className="le-modal-head">
              <strong>💬 WhatsApp Message Preview &amp; Send</strong>
              <button
                type="button"
                className="le-mini-btn"
                onClick={() => setWaModalOpen(false)}
              >
                ✕ Close
              </button>
            </div>
            <div className="le-modal-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  background: "#f0fdf4",
                  border: "1.5px solid #86efac",
                  borderRadius: 11,
                  padding: "12px 14px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8
                }}
              >
                <div style={{ fontWeight: 800, fontSize: "0.86rem", color: "#166534" }}>
                  📸 Paste Official Letterhead Image in WhatsApp (Ctrl+V)
                </div>
                <div style={{ fontSize: "0.78rem", color: "#15803d" }}>
                  Click <strong>Copy Letter Image</strong> below, then click in your WhatsApp chat box and press <strong>Ctrl+V</strong> to send the full letterhead image!
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {paginatedPages.map((pg, idx) => (
                    <React.Fragment key={`wa_img_${pg.pageNo}`}>
                      <button
                        type="button"
                        className="le-btn le-btn-whatsapp"
                        style={{ padding: "6px 12px", fontSize: "0.79rem" }}
                        onClick={() => handleCopyLetterImage(idx)}
                        disabled={copyingImgPage !== null}
                      >
                        {copyingImgPage === pg.pageNo
                          ? "Copying..."
                          : paginatedPages.length > 1
                          ? `📸 Copy Page ${pg.pageNo} Image (Ctrl+V)`
                          : "📸 Copy Letter Image (Ctrl+V)"}
                      </button>
                      <button
                        type="button"
                        className="le-btn le-btn-outline"
                        style={{ padding: "6px 10px", fontSize: "0.78rem" }}
                        onClick={() => handleDownloadLetterPng(idx)}
                        disabled={copyingImgPage !== null}
                      >
                        ⬇️ PNG{paginatedPages.length > 1 ? ` P${pg.pageNo}` : ""}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
                {imgCopyMsg && (
                  <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#166534" }}>
                    {imgCopyMsg}
                  </div>
                )}
              </div>

              <div className="le-field">
                <label>Optional: Send Text to Specific Mobile Number (with country code, e.g. 919820012345 — leave blank to pick any group/contact in WhatsApp)</label>
                <input
                  type="text"
                  className="le-input"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="9198XXXXXXXX (optional)"
                />
              </div>

              <div className="le-field">
                <label>
                  Editable WhatsApp Text ({waDraftText.length} characters) — supports *bold*, _italic_, lists &amp; dividers
                </label>
                <textarea
                  rows={8}
                  className="le-textarea"
                  value={waDraftText}
                  onChange={(e) => setWaDraftText(e.target.value)}
                />
              </div>

              <div>
                <div style={{ fontSize: "0.76rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                  Live WhatsApp Bubble Preview:
                </div>
                <div className="le-wa-preview-bg">
                  <div className="le-wa-bubble">{waDraftText || "(Empty message)"}</div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
                <button type="button" className="le-btn le-btn-outline" onClick={handleCopyWhatsApp}>
                  {waCopied ? "✅ Copied!" : "📋 Copy Message Text"}
                </button>
                <button
                  type="button"
                  className="le-btn le-btn-whatsapp"
                  onClick={() => openWhatsAppWithText(waDraftText, waPhone)}
                >
                  💬 Open &amp; Send in WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 4: SHARE SPECIFIC LETTER OR TEMPLATE WITH AUTHORIZED LETTER EDITOR USERS */}
      {shareAccessItem && shareAccessTarget && (
        <div
          className="le-modal-backdrop"
          onClick={() => setShareAccessTarget(null)}
        >
          <div
            className="le-modal"
            style={{ maxWidth: 540 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="le-modal-head">
              <h3>
                {shareAccessTarget.type === "template"
                  ? "👥 Share Template Access"
                  : "👥 Share Letter Access"}
              </h3>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <button
                  type="button"
                  className="le-btn le-btn-outline"
                  style={{ padding: "5px 10px", fontSize: "0.76rem" }}
                  onClick={handleRefreshAll}
                  disabled={refreshing}
                  title="Refresh authorized user list"
                >
                  {refreshing ? "⏳" : "🔄 Refresh"}
                </button>
                <button
                  type="button"
                  className="le-btn le-btn-outline"
                  style={{ padding: "5px 12px", fontSize: "0.78rem" }}
                  onClick={() => setShareAccessTarget(null)}
                >
                  ✕ Close
                </button>
              </div>
            </div>
            <div className="le-modal-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: "10px 12px"
                }}
              >
                <div style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: 700, textTransform: "uppercase" }}>
                  {shareAccessTarget.type === "template"
                    ? "Selected WhatsApp / Letter Template"
                    : "Selected Letter / WhatsApp Draft"}
                </div>
                <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0f2d3a", marginTop: 2 }}>
                  {shareAccessItem.name || shareAccessItem.title || shareAccessItem.subject || "Untitled"}
                </div>
                <div style={{ fontSize: "0.75rem", color: "#475569", marginTop: 3 }}>
                  Owner: <strong>{getLetterOwnerEmail(shareAccessItem) || currentUserEmail}</strong> • Only you and users listed below can see this{" "}
                  {shareAccessTarget.type === "template" ? "template" : "letter"}.
                </div>
              </div>

              {(() => {
                const alreadyShared = (
                  Array.isArray(shareAccessItem.sharedWith) ? shareAccessItem.sharedWith : []
                ).map(normalizeEmail);
                const availableUsers = eligibleShareUsers.filter(
                  (u) => !alreadyShared.includes(u.email)
                );

                return (
                  <>
                    <div className="le-field">
                      <label>
                        Select Authorized User (Only users with Letter &amp; WhatsApp access appear here)
                      </label>
                      {availableUsers.length === 0 ? (
                        <div
                          style={{
                            padding: "10px 12px",
                            background: "#fffbeb",
                            border: "1px solid #fde68a",
                            borderRadius: 9,
                            fontSize: "0.8rem",
                            color: "#92400e"
                          }}
                        >
                          {eligibleShareUsers.length === 0
                            ? "No other users currently have Letter & WhatsApp Editor access. Super Admin can add authorized users in the 🔐 Access tab or Main Admin → Access Control."
                            : `This ${shareAccessTarget.type === "template" ? "template" : "letter"} is already shared with all eligible Letter & WhatsApp users.`}
                        </div>
                      ) : (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <select
                            className="le-select"
                            style={{ flex: "1 1 240px" }}
                            value={shareTargetEmail}
                            onChange={(e) => setShareTargetEmail(e.target.value)}
                          >
                            <option value="">-- Choose user email --</option>
                            {availableUsers.map((u) => (
                              <option key={u.email} value={u.email}>
                                {u.name !== u.email ? `${u.name} (${u.email})` : u.email} — {u.roleLabel}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="le-btn le-btn-primary"
                            disabled={!shareTargetEmail || saving}
                            onClick={() =>
                              handleShareItemWithUser(
                                shareAccessTarget.type,
                                shareAccessItem.id,
                                shareTargetEmail
                              )
                            }
                          >
                            {saving ? "Sharing..." : "+ Grant Access"}
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 8 }}>
                        Currently Shared With ({alreadyShared.length})
                      </div>
                      {alreadyShared.length === 0 ? (
                        <div
                          style={{
                            padding: "12px",
                            textAlign: "center",
                            background: "#f8fafc",
                            borderRadius: 9,
                            border: "1px dashed #cbd5e1",
                            color: "#64748b",
                            fontSize: "0.82rem"
                          }}
                        >
                          🔒 Private — Not shared with anyone yet.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {alreadyShared.map((email) => {
                            const info = eligibleShareUsers.find((u) => u.email === email);
                            return (
                              <div
                                key={email}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  gap: 8,
                                  padding: "8px 12px",
                                  border: "1px solid #bae6fd",
                                  background: "#f0f9ff",
                                  borderRadius: 9
                                }}
                              >
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: "0.84rem", fontWeight: 700, color: "#0f2d3a" }}>
                                    {info?.name && info.name !== email ? info.name : email}
                                  </div>
                                  <div style={{ fontSize: "0.74rem", color: "#0369a1" }}>{email}</div>
                                </div>
                                <button
                                  type="button"
                                  className="le-btn le-btn-danger"
                                  style={{ padding: "4px 10px", fontSize: "0.74rem" }}
                                  disabled={saving}
                                  onClick={() =>
                                    handleUnshareItemWithUser(
                                      shareAccessTarget.type,
                                      shareAccessItem.id,
                                      email
                                    )
                                  }
                                >
                                  ✕ Revoke
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: 6, borderTop: "1px solid #f1f5f9" }}>
                      <button
                        type="button"
                        className="le-btn le-btn-outline"
                        onClick={() => setShareAccessTarget(null)}
                      >
                        Cancel / Close
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
