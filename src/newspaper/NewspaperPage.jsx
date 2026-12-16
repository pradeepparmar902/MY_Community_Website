import { useEffect, useMemo, useRef, useState } from "react";
import { fbFetchAllUsers } from "../CharitableTrust";
import "./newspaper.css";
import NewsDeskPanel from "./NewsDeskPanel";
import ReaderAnalyticsPanel from "./ReaderAnalyticsPanel";
import PortalTeamView from "../components/PortalTeamView";
import PortalGalleryView from "../components/PortalGalleryView";
import PortalLinkSettings from "../components/PortalLinkSettings";
import { usePortalLinks } from "../components/usePortalLinks";
import { fetchMainSiteConfig, syncUserPermissionInAccessControl } from "../components/portalLinksApi";
import { getStoredAccessRoles } from "../matrimony/matrimonyApi";
import {
  canPublishFinalEdition,
  DEFAULT_NEWSPAPER_DATA,
  ensureNewspaperDriveFolder,
  formatEditionDate,
  getEditionShareUrl,
  getNewspaperAdminAuth,
  getNewspaperStorageInfo,
  getNewspaperUserRole,
  getPdfDownloadUrl,
  getPdfOpenUrl,
  getPdfPreviewUrl,
  hasNewspaperAdminAccess,
  loadNewspaperData,
  saveNewspaperData,
  signInNewspaperAdmin,
  signOutNewspaperAdmin,
  trackEditionOpen,
  translateEnglishToGujarati,
  uploadNewspaperPdf,
  uploadNewspaperThumbnail
} from "./newspaperApi";

const EMPTY_FORM = {
  id: "",
  subject: "",
  subjectGu: "",
  date: new Date().toISOString().slice(0, 10),
  editionNo: "",
  summary: "",
  pdfUrl: "",
  fileName: "",
  fileId: "",
  thumbnailUrl: "",
  thumbnailFileId: "",
  thumbnailName: "",
  storageProvider: "gdrive",
  status: "published"
};

const getEditionIdFromUrl = () => {
  if (typeof window === "undefined") return "";
  const searchParams = new URLSearchParams(window.location.search);
  const fromQuery = searchParams.get("edition");
  if (fromQuery) return fromQuery;
  const hash = window.location.hash || "";
  const qIndex = hash.indexOf("?");
  if (qIndex === -1) return "";
  const hashParams = new URLSearchParams(hash.slice(qIndex + 1));
  return hashParams.get("edition") || "";
};

export default function NewspaperPage({ lang = "en", onBack }) {
  const [store, setStore] = useState(DEFAULT_NEWSPAPER_DATA);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("reader"); // 'reader' | 'admin'
  const {
    mainConfig,
    setMainConfig,
    linkConfig,
    portalView,
    setPortalView
  } = usePortalLinks("newspaper");
  const [selectedEditionId, setSelectedEditionId] = useState("");
  const [loadedPdfUrl, setLoadedPdfUrl] = useState("");
  const [pdfSwitching, setPdfSwitching] = useState(false);
  const [editionsPanelOpen, setEditionsPanelOpen] = useState(() => !getEditionIdFromUrl());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileEditionDropOpen, setMobileEditionDropOpen] = useState(false);
  const [mobileEditionSearch, setMobileEditionSearch] = useState("");
  const [showSummary, setShowSummary] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedYear, setSelectedYear] = useState("all");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const viewerWrapRef = useRef(null);

  // Admin auth state
  const [adminAuth, setAdminAuth] = useState(() => getNewspaperAdminAuth());
  const [adminTab, setAdminTab] = useState("newsdesk"); // 'newsdesk' | 'editions' | 'team'
  const [teamEmail, setTeamEmail] = useState("");
  const [teamName, setTeamName] = useState("");
  const [teamRole, setTeamRole] = useState("assistant_editor");
  const [registeredUsers, setRegisteredUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  // Admin form state
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedThumbFile, setSelectedThumbFile] = useState(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState("");
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [translatingGu, setTranslatingGu] = useState(false);
  const [guManuallyEdited, setGuManuallyEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [draggedEditionId, setDraggedEditionId] = useState("");
  const [dragOverEditionId, setDragOverEditionId] = useState("");
  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const [storageInfo, setStorageInfo] = useState(() => getNewspaperStorageInfo());
  const [driveFolderReady, setDriveFolderReady] = useState({
    checked: false,
    ok: false,
    rootFolderName: "",
    rootFolderUrl: ""
  });

  const userRole = getNewspaperUserRole(
    adminAuth?.email,
    store?.editorialTeam,
    mainConfig?.access?.roles
  );
  const isAdmin = Boolean(userRole);
  const canPublish = canPublishFinalEdition(userRole);
  const isMasterAdmin = userRole === "admin";

  // Keep adminAuth synced when user signs in/out via the Left Side Panel
  useEffect(() => {
    const syncAuth = () => setAdminAuth(getNewspaperAdminAuth());
    window.addEventListener("storage", syncAuth);
    return () => window.removeEventListener("storage", syncAuth);
  }, []);

  const handleSaveFullStore = async (nextStorePayload) => {
    const res = await saveNewspaperData(nextStorePayload, adminAuth?.idToken || "");
    setStore(res.data);
    return res;
  };

  const loadRegisteredUsers = async (forceRefresh = false) => {
    if (!adminAuth?.idToken) return;
    setLoadingUsers(true);
    try {
      const [list, freshMain] = await Promise.all([
        fbFetchAllUsers(adminAuth.idToken).catch(() => []),
        forceRefresh ? fetchMainSiteConfig(true).catch(() => null) : Promise.resolve(mainConfig)
      ]);
      if (freshMain && forceRefresh) setMainConfig(freshMain);
      const map = new Map();
      const addEntry = (emailRaw, nameRaw = "") => {
        const email = String(emailRaw || "").trim().toLowerCase();
        if (!email || !email.includes("@")) return;
        const cleanName = String(nameRaw || "").trim();
        if (!map.has(email)) {
          map.set(email, { email, name: cleanName });
        } else if (cleanName && !map.get(email).name) {
          map.get(email).name = cleanName;
        }
      };

      // 1. Registered community user profiles (/api.php/users)
      (Array.isArray(list) ? list : []).forEach((u) => {
        addEntry(u?.email, u?.name || u?.fullName || "");
      });

      // 2. Registered staff / admin accounts from Main Admin -> Access Control
      const roles = Array.isArray(freshMain?.access?.roles)
        ? freshMain.access.roles
        : Array.isArray(mainConfig?.access?.roles)
          ? mainConfig.access.roles
          : getStoredAccessRoles();
      (roles || []).forEach((r) => {
        addEntry(r?.email, r?.name || r?.label || "");
      });

      // 3. Currently signed-in admin/editor email
      if (adminAuth?.email) {
        addEntry(adminAuth.email, adminAuth?.name || "");
      }

      setRegisteredUsers(
        Array.from(map.values()).sort((a, b) =>
          (a.name || a.email).localeCompare(b.name || b.email)
        )
      );
    } catch {
      // ignore
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (viewMode === "admin" && adminTab === "team" && canPublish && adminAuth?.idToken) {
      loadRegisteredUsers(false);
    }
  }, [viewMode, adminTab, canPublish, adminAuth?.idToken, mainConfig]);

  const filteredRegisteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return registeredUsers;
    return registeredUsers.filter(
      (u) =>
        u.email.includes(q) ||
        (u.name && u.name.toLowerCase().includes(q))
    );
  }, [registeredUsers, userSearch]);

  // Combined editorial team (2-way synced with Main Admin -> Access Control)
  const combinedEditorialTeam = useMemo(() => {
    const byEmail = new Map();
    const accessRoles = Array.isArray(mainConfig?.access?.roles) ? mainConfig.access.roles : [];
    accessRoles.forEach((r) => {
      const em = String(r?.email || "").trim().toLowerCase();
      if (!em) return;
      const perms = Array.isArray(r?.permissions) ? r.permissions : [];
      if (perms.includes("newspaper") || perms.includes("all")) {
        byEmail.set(em, {
          email: em,
          name: String(r?.name || "").trim() || em.split("@")[0],
          role: "editor",
          inAccessControl: true
        });
      } else if (perms.includes("newspaper_assistant")) {
        byEmail.set(em, {
          email: em,
          name: String(r?.name || "").trim() || em.split("@")[0],
          role: "assistant_editor",
          inAccessControl: true
        });
      }
    });
    (store.editorialTeam || []).forEach((m) => {
      const em = String(m?.email || "").trim().toLowerCase();
      if (!em) return;
      if (byEmail.has(em)) {
        const cur = byEmail.get(em);
        byEmail.set(em, {
          ...cur,
          name: m.name || cur.name,
          role: m.role || cur.role
        });
      } else {
        byEmail.set(em, {
          email: em,
          name: m.name || em.split("@")[0],
          role: m.role || "assistant_editor",
          inAccessControl: false
        });
      }
    });
    return Array.from(byEmail.values()).sort((a, b) => a.email.localeCompare(b.email));
  }, [mainConfig?.access?.roles, store.editorialTeam]);

  const handleAddTeamMember = async (e) => {
    e.preventDefault();
    const cleanEmail = teamEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setFeedback({ type: "error", message: "Please select a registered user email from the dropdown." });
      return;
    }
    const regMatch = registeredUsers.find((u) => u.email === cleanEmail);
    if (!regMatch) {
      setFeedback({
        type: "error",
        message: "Only registered email addresses can be granted Editorial / Assistant Editor access."
      });
      return;
    }
    const effectiveRole = isMasterAdmin ? teamRole : "assistant_editor";
    const existing = store.editorialTeam || [];
    const filtered = existing.filter((m) => String(m.email || "").toLowerCase() !== cleanEmail);
    const nextTeam = [
      ...filtered,
      {
        email: cleanEmail,
        name: teamName.trim() || regMatch.name || cleanEmail.split("@")[0],
        role: effectiveRole,
        addedAt: new Date().toISOString()
      }
    ];
    const addPerms = effectiveRole === "assistant_editor" ? ["newspaper_assistant"] : ["newspaper"];
    const remPerms = effectiveRole === "assistant_editor" ? ["newspaper"] : ["newspaper_assistant"];
    const [, updatedMain] = await Promise.all([
      handleSaveFullStore({ ...store, editorialTeam: nextTeam }),
      syncUserPermissionInAccessControl({
        email: cleanEmail,
        addPermissions: addPerms,
        removePermissions: remPerms,
        idToken: adminAuth?.idToken
      }).catch((err) => {
        console.warn("Access Control sync warning:", err);
        return null;
      })
    ]);
    if (updatedMain) setMainConfig(updatedMain);
    setTeamName("");
    setTeamEmail("");
    setUserSearch("");
    setFeedback({
      type: "success",
      message: `Access granted to ${cleanEmail} (${effectiveRole === "assistant_editor" ? "Assistant Editor" : effectiveRole}) and synced with Main Access Control!`
    });
  };

  const handleRemoveTeamMember = async (emailToRemove) => {
    const clean = String(emailToRemove || "").trim().toLowerCase();
    const nextTeam = (store.editorialTeam || []).filter(
      (m) => String(m.email || "").toLowerCase() !== clean
    );
    const [, updatedMain] = await Promise.all([
      handleSaveFullStore({ ...store, editorialTeam: nextTeam }),
      syncUserPermissionInAccessControl({
        email: clean,
        removePermissions: ["newspaper", "newspaper_assistant"],
        idToken: adminAuth?.idToken
      }).catch((err) => {
        console.warn("Access Control remove sync warning:", err);
        return null;
      })
    ]);
    if (updatedMain) setMainConfig(updatedMain);
  };

  useEffect(() => {
    if (viewMode !== "admin" || !isAdmin || driveFolderReady.checked) return;
    let active = true;
    ensureNewspaperDriveFolder().then((res) => {
      if (!active) return;
      setStorageInfo(getNewspaperStorageInfo());
      setDriveFolderReady({
        checked: true,
        ok: Boolean(res?.ok),
        rootFolderName: res?.rootFolderName || "",
        rootFolderUrl: res?.rootFolderUrl || ""
      });
    });
    return () => {
      active = false;
    };
  }, [viewMode, isAdmin, driveFolderReady.checked]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      const { data } = await loadNewspaperData(adminAuth?.idToken || "");
      if (!active) return;
      setStore(data);
      setStorageInfo(getNewspaperStorageInfo());

      const published = (data.editions || []).filter((e) => e.status !== "draft");
      const urlEditionId = getEditionIdFromUrl();
      const matched = published.find((e) => e.id === urlEditionId);
      setSelectedEditionId(matched?.id || published[0]?.id || "");
      setLoading(false);
    };
    init();
    return () => {
      active = false;
    };
  }, [adminAuth?.idToken]);

  const publishedEditions = useMemo(
    () => (store.editions || []).filter((e) => e.status !== "draft"),
    [store.editions]
  );

  const availableYears = useMemo(() => {
    const years = new Set();
    publishedEditions.forEach((ed) => {
      const yr = String(ed.date || "").slice(0, 4);
      if (/^\d{4}$/.test(yr)) years.add(yr);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [publishedEditions]);

  const filteredEditions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publishedEditions.filter((ed) => {
      if (selectedYear !== "all" && !String(ed.date || "").startsWith(selectedYear)) {
        return false;
      }
      if (!q) return true;
      return (
        String(ed.subject || "").toLowerCase().includes(q) ||
        String(ed.subjectGu || "").toLowerCase().includes(q) ||
        String(ed.editionNo || "").toLowerCase().includes(q) ||
        String(ed.date || "").toLowerCase().includes(q) ||
        String(ed.summary || "").toLowerCase().includes(q)
      );
    });
  }, [publishedEditions, search, selectedYear]);

  const activeEdition = useMemo(() => {
    return (
      filteredEditions.find((e) => e.id === selectedEditionId) ||
      publishedEditions.find((e) => e.id === selectedEditionId) ||
      filteredEditions[0] ||
      null
    );
  }, [filteredEditions, publishedEditions, selectedEditionId]);

  const activeEditionIndex = useMemo(() => {
    if (!activeEdition) return -1;
    return publishedEditions.findIndex((e) => e.id === activeEdition.id);
  }, [publishedEditions, activeEdition]);

  // Chronological edition numbering: latest (index 0) is N/N (e.g., 11/11), oldest is 1/N.
  // "Prev Edition" goes to older edition (11/11 -> 10/11, index + 1).
  // "Next Edition" goes to newer edition (10/11 -> 11/11, index - 1).
  const chronologicalNumber =
    activeEditionIndex >= 0 ? publishedEditions.length - activeEditionIndex : 0;
  const prevEdition =
    activeEditionIndex >= 0 && activeEditionIndex < publishedEditions.length - 1
      ? publishedEditions[activeEditionIndex + 1]
      : null;
  const nextEdition = activeEditionIndex > 0 ? publishedEditions[activeEditionIndex - 1] : null;

  const mobilePickerEditions = useMemo(() => {
    const q = mobileEditionSearch.trim().toLowerCase();
    if (!q) return publishedEditions;
    return publishedEditions.filter(
      (ed) =>
        String(ed.subject || "").toLowerCase().includes(q) ||
        String(ed.subjectGu || "").toLowerCase().includes(q) ||
        String(ed.date || "").toLowerCase().includes(q) ||
        String(ed.editionNo || "").toLowerCase().includes(q)
    );
  }, [publishedEditions, mobileEditionSearch]);

  // Debounce heavy Google Drive PDF iframe switching so rapid Prev/Next taps on mobile Safari never stack iframes or hang
  const targetPdfUrl = activeEdition?.pdfUrl ? getPdfPreviewUrl(activeEdition.pdfUrl) : "";
  useEffect(() => {
    if (viewMode !== "reader" || !targetPdfUrl) {
      setLoadedPdfUrl("");
      setPdfSwitching(false);
      return;
    }
    if (loadedPdfUrl === targetPdfUrl) {
      setPdfSwitching(false);
      return;
    }
    setPdfSwitching(true);
    const delay = loadedPdfUrl ? 320 : 0;
    const timer = setTimeout(() => {
      setLoadedPdfUrl(targetPdfUrl);
    }, delay);
    return () => clearTimeout(timer);
  }, [viewMode, targetPdfUrl]);

  // Automatically track edition opens after reader settles on an edition for 1.5s (prevents request storms on rapid Prev/Next)
  useEffect(() => {
    if (viewMode !== "reader" || loading || !activeEdition?.id) return;
    const edToTrack = activeEdition;
    const timer = setTimeout(() => {
      trackEditionOpen(edToTrack, { lang });
    }, 1500);
    return () => clearTimeout(timer);
  }, [viewMode, loading, activeEdition?.id]);

  const handleSelectEdition = (edition) => {
    setSelectedEditionId(edition.id);
    if (typeof window !== "undefined") {
      const shareUrl = getEditionShareUrl(edition.id);
      if (shareUrl && window.location.href !== shareUrl) {
        window.history.replaceState({}, "", shareUrl);
      }
    }
  };

  const handleOpenAdmin = () => {
    if (isAdmin) {
      setViewMode((prev) => (prev === "admin" ? "reader" : "admin"));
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
      const auth = await signInNewspaperAdmin(loginEmail, loginPass);
      const role = getNewspaperUserRole(auth.email, store?.editorialTeam);
      if (!role) {
        signOutNewspaperAdmin();
        setLoginError(
          "This account does not have Editor, Assistant Editor, or Admin permission for Meghu Pushp."
        );
        setLoginBusy(false);
        return;
      }
      setAdminAuth(auth);
      setShowLoginModal(false);
      setLoginPass("");
      setAdminTab(canPublishFinalEdition(role) ? "newsdesk" : "newsdesk");
      setViewMode("admin");
    } catch (err) {
      setLoginError(err?.message || "Invalid admin email or password.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminLogout = () => {
    signOutNewspaperAdmin();
    setAdminAuth(null);
    setViewMode("reader");
  };

  const handleAutoTranslateSubject = async (sourceText = null, force = false) => {
    const textToTranslate = String(sourceText !== null ? sourceText : form.subject || "").trim();
    if (!textToTranslate) return;
    if (!force && guManuallyEdited && form.subjectGu.trim()) return;

    setTranslatingGu(true);
    try {
      const gu = await translateEnglishToGujarati(textToTranslate);
      if (gu) {
        setForm((prev) => ({ ...prev, subjectGu: gu }));
        if (force) setGuManuallyEdited(false);
      }
    } catch {
      // Silently allow manual Gujarati entry if offline
    } finally {
      setTranslatingGu(false);
    }
  };

  const handlePdfFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setFeedback({ type: "", message: "" });

    // Auto-fill subject from file name if empty, and auto-translate to Gujarati
    if (!form.subject.trim()) {
      const cleanName = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();
      setForm((prev) => ({ ...prev, subject: cleanName }));
      handleAutoTranslateSubject(cleanName, false);
    }
  };

  const handleThumbFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedThumbFile(file);
    setFeedback({ type: "", message: "" });
    try {
      const preview = URL.createObjectURL(file);
      setThumbPreviewUrl(preview);
    } catch {}
  };

  const handleUploadSelectedPdf = async () => {
    if (!selectedFile) {
      setFeedback({ type: "error", message: "Please choose a PDF file first." });
      return null;
    }
    setUploadingPdf(true);
    setFeedback({ type: "", message: "" });
    try {
      const uploaded = await uploadNewspaperPdf(selectedFile, {
        date: form.date,
        subject: form.subject
      });
      setForm((prev) => ({
        ...prev,
        pdfUrl: uploaded.pdfUrl,
        fileName: uploaded.fileName,
        fileId: uploaded.fileId,
        storageProvider: uploaded.storageProvider
      }));
      setSelectedFile(null);
      setFeedback({
        type: "success",
        message:
          uploaded.storageProvider === "gdrive"
            ? `PDF uploaded to Google Drive folder "${uploaded.folderName}". Now click Save & Publish.`
            : "PDF uploaded to server storage. Now click Save & Publish."
      });
      return uploaded;
    } catch (err) {
      setFeedback({ type: "error", message: err?.message || "PDF upload failed." });
      return null;
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleSaveEdition = async (e) => {
    e.preventDefault();
    setFeedback({ type: "", message: "" });

    if (!form.subject.trim()) {
      setFeedback({ type: "error", message: "Please enter the Edition Subject Line / Title." });
      return;
    }
    if (!form.date) {
      setFeedback({ type: "error", message: "Please select the Edition Date." });
      return;
    }

    let pdfUrl = form.pdfUrl.trim();
    let fileName = form.fileName;
    let fileId = form.fileId;
    let storageProvider = form.storageProvider;
    let thumbnailUrl = form.thumbnailUrl || "";
    let thumbnailFileId = form.thumbnailFileId || "";
    let thumbnailName = form.thumbnailName || "";

    // Always upload the newly selected PDF file to Google Drive (both for new editions and when replacing a PDF)
    if (selectedFile) {
      const uploaded = await handleUploadSelectedPdf();
      if (!uploaded) return;
      pdfUrl = uploaded.pdfUrl;
      fileName = uploaded.fileName;
      fileId = uploaded.fileId;
      storageProvider = uploaded.storageProvider;
    }

    if (!pdfUrl) {
      setFeedback({
        type: "error",
        message: "Please select a Newspaper PDF file to upload."
      });
      return;
    }

    // Upload thumbnail image if selected
    if (selectedThumbFile) {
      setUploadingThumb(true);
      try {
        const uploadedThumb = await uploadNewspaperThumbnail(selectedThumbFile, {
          date: form.date,
          subject: form.subject
        });
        thumbnailUrl = uploadedThumb.thumbnailUrl;
        thumbnailFileId = uploadedThumb.thumbnailFileId;
        thumbnailName = uploadedThumb.thumbnailName;
      } catch (err) {
        setFeedback({ type: "error", message: err?.message || "Thumbnail upload failed." });
        setUploadingThumb(false);
        return;
      } finally {
        setUploadingThumb(false);
      }
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isEdit = Boolean(form.id);
      const editionRecord = {
        id: form.id || `mp_${Date.now()}`,
        subject: form.subject.trim(),
        subjectGu: form.subjectGu.trim(),
        date: form.date,
        editionNo: form.editionNo.trim(),
        summary: form.summary.trim(),
        pdfUrl,
        fileName: fileName || "",
        fileId: fileId || "",
        thumbnailUrl,
        thumbnailFileId,
        thumbnailName,
        storageProvider: storageProvider || "gdrive",
        status: form.status || "published",
        createdAt: isEdit
          ? store.editions.find((x) => x.id === form.id)?.createdAt || now
          : now,
        updatedAt: now
      };

      const nextEditions = isEdit
        ? store.editions.map((ed) => (ed.id === editionRecord.id ? { ...ed, ...editionRecord } : ed))
        : [editionRecord, ...store.editions].map((ed, idx) => ({ ...ed, sortOrder: idx }));

      const res = await saveNewspaperData(
        { ...store, editions: nextEditions },
        adminAuth?.idToken || ""
      );
      setStore(res.data);
      if (editionRecord.status === "published") {
        setSelectedEditionId(editionRecord.id);
      }
      setForm(EMPTY_FORM);
      setGuManuallyEdited(false);
      setSelectedFile(null);
      setSelectedThumbFile(null);
      setThumbPreviewUrl("");
      setFeedback({
        type: "success",
        message: res.ok
          ? isEdit
            ? "Edition updated and synced successfully!"
            : "New Meghu Pushp edition published successfully!"
          : "Saved locally, but remote sync failed. Please check your storage connection."
      });
    } catch (err) {
      setFeedback({ type: "error", message: err?.message || "Failed to save edition." });
    } finally {
      setSaving(false);
    }
  };

  const handleEditEdition = (ed) => {
    setForm({
      id: ed.id,
      subject: ed.subject || "",
      subjectGu: ed.subjectGu || "",
      date: ed.date || new Date().toISOString().slice(0, 10),
      editionNo: ed.editionNo || "",
      summary: ed.summary || "",
      pdfUrl: ed.pdfUrl || "",
      fileName: ed.fileName || "",
      fileId: ed.fileId || "",
      thumbnailUrl: ed.thumbnailUrl || "",
      thumbnailFileId: ed.thumbnailFileId || "",
      thumbnailName: ed.thumbnailName || "",
      storageProvider: ed.storageProvider || "gdrive",
      status: ed.status || "published"
    });
    setSelectedFile(null);
    setSelectedThumbFile(null);
    setThumbPreviewUrl("");
    setGuManuallyEdited(Boolean(ed.subjectGu));
    setFeedback({ type: "", message: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleStatus = async (ed) => {
    const nextStatus = ed.status === "draft" ? "published" : "draft";
    const nextEditions = store.editions.map((item) =>
      item.id === ed.id ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() } : item
    );
    const res = await saveNewspaperData(
      { ...store, editions: nextEditions },
      adminAuth?.idToken || ""
    );
    setStore(res.data);
  };

  const handleDeleteEdition = async (ed) => {
    const confirmed = window.confirm(
      `Delete edition "${ed.subject}" (${ed.date}) from Meghu Pushp list?`
    );
    if (!confirmed) return;
    const nextEditions = store.editions
      .filter((item) => item.id !== ed.id)
      .map((item, idx) => ({ ...item, sortOrder: idx }));
    const res = await saveNewspaperData(
      { ...store, editions: nextEditions },
      adminAuth?.idToken || ""
    );
    setStore(res.data);
    if (selectedEditionId === ed.id) {
      const firstPub = (res.data.editions || []).find((x) => x.status !== "draft");
      setSelectedEditionId(firstPub?.id || "");
    }
  };

  const persistEditionOrder = async (orderedList) => {
    const withOrder = orderedList.map((ed, idx) => ({ ...ed, sortOrder: idx }));
    setStore((prev) => ({ ...prev, editions: withOrder }));
    const res = await saveNewspaperData(
      { ...store, editions: withOrder },
      adminAuth?.idToken || ""
    );
    setStore(res.data);
  };

  const handleMoveEdition = async (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= store.editions.length) return;
    const list = [...store.editions];
    const [moved] = list.splice(index, 1);
    list.splice(targetIdx, 0, moved);
    await persistEditionOrder(list);
  };

  const handleEditionDrop = async (targetEditionId) => {
    if (!draggedEditionId || draggedEditionId === targetEditionId) {
      setDraggedEditionId("");
      setDragOverEditionId("");
      return;
    }
    const list = [...store.editions];
    const fromIdx = list.findIndex((e) => e.id === draggedEditionId);
    const toIdx = list.findIndex((e) => e.id === targetEditionId);
    setDraggedEditionId("");
    setDragOverEditionId("");
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    await persistEditionOrder(list);
  };

  const handleWhatsAppShare = (ed) => {
    if (!ed) return;
    const shareUrl = getEditionShareUrl(ed.id);
    const title = lang === "gu" && ed.subjectGu ? ed.subjectGu : ed.subject;
    const issuePart = ed.editionNo ? ` • ${ed.editionNo}` : "";
    const datePart = formatEditionDate(ed.date, lang);

    // Format summary for WhatsApp (convert markdown **bold** -> WhatsApp *bold*, include up to 12 points cleanly)
    const rawSummary = String(ed.summary || "").trim();
    let formattedSummary = "";
    if (rawSummary) {
      const lines = rawSummary
        .split(/\r?\n/)
        .map((l) => l.replace(/\*\*(.*?)\*\*/g, "*$1*").trim())
        .filter(Boolean);
      const maxLines = 14;
      formattedSummary =
        lines.length > maxLines
          ? `${lines.slice(0, maxLines).join("\n")}\n...`
          : lines.join("\n");
    }

    const parts = [
      `*Meghu Pushp* (${datePart}${issuePart})`,
      title,
      formattedSummary ? `\n${formattedSummary}` : "",
      `\nRead full edition:\n${shareUrl}`
    ].filter(Boolean);

    const text = parts.join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const handleCopyShareLink = async (ed) => {
    if (!ed) return;
    const shareUrl = getEditionShareUrl(ed.id);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(ed.id);
      setTimeout(() => setCopiedId(""), 2200);
    } catch {
      window.prompt("Copy this Meghu Pushp edition link:", shareUrl);
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const handleToggleFullscreen = async () => {
    if (isFullscreen) {
      setIsFullscreen(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch {}
      }
      return;
    }
    setIsFullscreen(true);
    const el = viewerWrapRef.current;
    if (el && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
      } catch {
        // Fallback to CSS fixed full-screen overlay (already active via isFullscreen state)
      }
    }
  };

  const getEditionTitle = (ed) => (lang === "gu" && ed?.subjectGu ? ed.subjectGu : ed?.subject || "");

  return (
    <div className={`mp-page${viewMode === "reader" && portalView === "main" ? " is-reader-mode" : ""}`}>
      {/* Slim Native-Style Mobile Reader Header (Row 1: Edition Dropdown + Share/Download/Menu | Row 2: Prev / Next Edition) */}
      {viewMode === "reader" && portalView === "main" && (
        <div className="mp-mobile-slimbar">
          <div className="mp-slim-row1">
            {/* Clickable Edition Name -> opens full scrollable Editions dropdown */}
            <button
              type="button"
              className={`mp-slim-edition-btn${mobileEditionDropOpen ? " is-open" : ""}`}
              onClick={() => {
                setMobileMenuOpen(false);
                setMobileEditionDropOpen((prev) => !prev);
              }}
              title={activeEdition ? getEditionTitle(activeEdition) : "Select Edition"}
            >
              <span className="mp-slim-edition-text">
                {activeEdition
                  ? getEditionTitle(activeEdition)
                  : lang === "en"
                    ? "Select Meghu Pushp Edition"
                    : "મેઘુ પુષ્પ અંક પસંદ કરો"}
              </span>
              <span className="mp-slim-caret">{mobileEditionDropOpen ? "▲" : "▾"}</span>
            </button>

            <div className="mp-slim-actions">
              {activeEdition && (
                <>
                  {/* Crisp WhatsApp Share Button */}
                  <button
                    type="button"
                    className="mp-slim-wa-btn"
                    onClick={() => {
                      setMobileEditionDropOpen(false);
                      setMobileMenuOpen(false);
                      handleWhatsAppShare(activeEdition);
                    }}
                    title="Share on WhatsApp"
                    aria-label="Share on WhatsApp"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm5.8 14.08c-.24.68-1.42 1.3-1.97 1.38-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.01 2.1 1.33 2.4 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.08.12.08.72-.17 1.4z" />
                    </svg>
                    <span>{lang === "en" ? "Share" : "શેર"}</span>
                  </button>

                  {/* Crisp Download PDF Icon */}
                  <a
                    href={getPdfDownloadUrl(activeEdition.pdfUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mp-slim-icon-btn"
                    title="Download PDF"
                    aria-label="Download PDF"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                  </a>
                </>
              )}
              <button
                type="button"
                className="mp-slim-icon-btn"
                onClick={() => {
                  setMobileEditionDropOpen(false);
                  setMobileMenuOpen((prev) => !prev);
                }}
                title="More options"
                aria-label="More options"
              >
                {mobileMenuOpen ? "✕" : "⋮"}
              </button>
            </div>
          </div>

          {/* Row 2: Ultra-compact Previous / Next Edition Strip */}
          {publishedEditions.length > 1 && activeEdition && (
            <div className="mp-slim-row2">
              <button
                type="button"
                className="mp-slim-nav-btn"
                disabled={!prevEdition}
                onClick={() => {
                  if (!prevEdition) return;
                  setMobileEditionDropOpen(false);
                  setMobileMenuOpen(false);
                  handleSelectEdition(prevEdition);
                }}
              >
                ‹ {lang === "en" ? "Prev Edition" : "અગાઉનો અંક"}
              </button>

              <button
                type="button"
                className="mp-slim-nav-center"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setMobileEditionDropOpen((prev) => !prev);
                }}
              >
                {chronologicalNumber > 0
                  ? `${chronologicalNumber} / ${publishedEditions.length} • ${formatEditionDate(activeEdition.date, lang)}`
                  : formatEditionDate(activeEdition.date, lang)}
              </button>

              <button
                type="button"
                className="mp-slim-nav-btn"
                disabled={!nextEdition}
                onClick={() => {
                  if (!nextEdition) return;
                  setMobileEditionDropOpen(false);
                  setMobileMenuOpen(false);
                  handleSelectEdition(nextEdition);
                }}
              >
                {lang === "en" ? "Next Edition" : "આગળનો અંક"} ›
              </button>
            </div>
          )}

          {/* Scrollable Edition Dropdown Overlay when Edition Name is tapped */}
          {mobileEditionDropOpen && (
            <div className="mp-slim-editions-drop">
              <div className="mp-slim-editions-drop-head">
                <input
                  type="text"
                  className="mp-search-input"
                  value={mobileEditionSearch}
                  onChange={(e) => setMobileEditionSearch(e.target.value)}
                  placeholder={
                    lang === "en" ? "Search Meghu Pushp edition..." : "અંક શોધો..."
                  }
                />
                <button
                  type="button"
                  className="mp-slim-icon-btn"
                  onClick={() => setMobileEditionDropOpen(false)}
                  aria-label="Close editions dropdown"
                >
                  ✕
                </button>
              </div>
              <div className="mp-slim-editions-scroll">
                {mobilePickerEditions.map((ed, idx) => {
                  const isCur = activeEdition?.id === ed.id;
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      className={`mp-slim-ed-option${isCur ? " is-active" : ""}`}
                      onClick={() => {
                        handleSelectEdition(ed);
                        setMobileEditionDropOpen(false);
                        setMobileEditionSearch("");
                      }}
                    >
                      {ed.thumbnailUrl && (
                        <img
                          src={ed.thumbnailUrl}
                          alt={getEditionTitle(ed)}
                          className="mp-slim-ed-thumb"
                          loading="lazy"
                        />
                      )}
                      <div className="mp-slim-ed-info">
                        <div className="mp-slim-ed-name">{getEditionTitle(ed)}</div>
                        <div className="mp-slim-ed-meta">
                          <span>📅 {formatEditionDate(ed.date, lang)}</span>
                          {idx === 0 && !mobileEditionSearch.trim() && (
                            <span className="mp-edition-latest">
                              {lang === "en" ? "LATEST" : "નવું"}
                            </span>
                          )}
                        </div>
                      </div>
                      {isCur && <span style={{ color: "#c2410c", fontWeight: 800 }}>✓</span>}
                    </button>
                  );
                })}
                {mobilePickerEditions.length === 0 && (
                  <div style={{ padding: 14, fontSize: "0.84rem", color: "#64748b", textAlign: "center" }}>
                    {lang === "en" ? "No matching edition found." : "કોઈ અંક મળ્યો નથી."}
                  </div>
                )}
              </div>
            </div>
          )}

          {mobileMenuOpen && (
            <div className="mp-slim-dropdown">
              {activeEdition && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleToggleFullscreen();
                    }}
                  >
                    ⛶ {lang === "en" ? "Full Screen" : "મોટી સ્ક્રીન"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleCopyShareLink(activeEdition);
                    }}
                  >
                    {copiedId === activeEdition.id
                      ? "✅ Link Copied"
                      : lang === "en"
                        ? "🔗 Copy Edition Link"
                        : "🔗 લિંક કોપી કરો"}
                  </button>
                </>
              )}
              {linkConfig.showTeam && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPortalView("team");
                  }}
                >
                  👥 {lang === "en" ? "Our Team" : "અમારી ટીમ"}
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
                  🖼️ {lang === "en" ? "Photo Gallery" : "ફોટો ગેલેરી"}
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
                  ⚙️ {lang === "en" ? "Editorial / Admin" : "એડિટોરિયલ / એડમિન"}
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
                  🚪 {lang === "en" ? "Logout" : "લોગઆઉટ"}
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
                  🏠 {lang === "en" ? "Back to Home" : "મુખ્ય પેજ"}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Desktop Top Bar (also shown on mobile when in Editorial / Admin mode) */}
      <header className="mp-topbar">
        <div className="mp-topbar-left">
          <div className="mp-topbar-icon">📰</div>
          <div>
            <h1 className="mp-topbar-title">
              {lang === "en" ? "Meghu Pushp — Community Newspaper" : "મેઘુ પુષ્પ — સમાજનું અખબાર"}
            </h1>
            <p className="mp-topbar-sub">
              {lang === "en"
                ? `${publishedEditions.length} Published Edition${publishedEditions.length === 1 ? "" : "s"}`
                : `કુલ ${publishedEditions.length} પ્રકાશિત અંકો`}
            </p>
          </div>
        </div>

        <div className="mp-topbar-actions">
          {viewMode === "reader" && (linkConfig.showTeam || linkConfig.showGallery) && (
            <div className="px-view-tabs" role="tablist" aria-label="Meghu Pushp Sections">
              <button
                type="button"
                className={`px-view-tab${portalView === "main" ? " is-active" : ""}`}
                onClick={() => setPortalView("main")}
              >
                📰 {lang === "en" ? "Editions" : "અંકો"}
              </button>
              {linkConfig.showTeam && (
                <button
                  type="button"
                  className={`px-view-tab${portalView === "team" ? " is-active" : ""}`}
                  onClick={() => setPortalView("team")}
                >
                  👥 {lang === "en" ? "Our Team" : "અમારી ટીમ"}
                </button>
              )}
              {linkConfig.showGallery && (
                <button
                  type="button"
                  className={`px-view-tab${portalView === "gallery" ? " is-active" : ""}`}
                  onClick={() => setPortalView("gallery")}
                >
                  🖼️ {lang === "en" ? "Gallery" : "ગેલેરી"}
                </button>
              )}
            </div>
          )}

          {viewMode === "reader" && portalView === "main" && (
            <button
              type="button"
              className="mp-btn mp-btn-ghost"
              onClick={() => setEditionsPanelOpen((prev) => !prev)}
              title={editionsPanelOpen ? "Hide Editions List" : "Show Editions List"}
            >
              {editionsPanelOpen
                ? lang === "en"
                  ? "« Hide Editions"
                  : "« યાદી છુપાવો"
                : lang === "en"
                  ? "📚 Editions List »"
                  : "📚 અંકોની યાદી »"}
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              className={`mp-btn ${viewMode === "admin" ? "mp-btn-accent" : "mp-btn-ghost"}`}
              onClick={handleOpenAdmin}
            >
              {viewMode === "admin"
                ? lang === "en"
                  ? "📖 Reader View"
                  : "📖 વાંચન વિભાગ"
                : lang === "en"
                  ? "⚙️ Editorial / Admin"
                  : "⚙️ એડિટોરિયલ / એડમિન"}
            </button>
          )}

          {isAdmin && (
            <button type="button" className="mp-btn mp-btn-ghost" onClick={handleAdminLogout}>
              {lang === "en" ? "Logout" : "લોગઆઉટ"}
            </button>
          )}

          {onBack && (
            <button type="button" className="mp-btn mp-btn-ghost" onClick={onBack}>
              ← {lang === "en" ? "Home" : "મુખ્ય પેજ"}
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
          portalLabel={lang === "en" ? "Meghu Pushp" : "મેઘુ પુષ્પ"}
        />
      )}

      {/* LINKED PHOTO & VIDEO GALLERY VIEW */}
      {viewMode === "reader" && portalView === "gallery" && (
        <PortalGalleryView
          mainConfig={mainConfig}
          galleryTags={linkConfig.galleryTags}
          title={linkConfig.galleryTitle}
          lang={lang}
          portalLabel={lang === "en" ? "Meghu Pushp" : "મેઘુ પુષ્પ"}
        />
      )}

      {/* READER VIEW: Left Edition-Wise Submenu + Right PDF Content Area */}
      {viewMode === "reader" && portalView === "main" && (
        <div className={`mp-reader-shell${editionsPanelOpen ? "" : " is-editions-collapsed"}`}>
          {/* Left Submenu: Edition-wise List (collapsible for distraction-free reading) */}
          {editionsPanelOpen && (
          <aside className="mp-edition-panel" aria-label="Meghu Pushp Editions">
            <div className="mp-edition-panel-head">
              <div className="mp-edition-panel-title">
                <span>{lang === "en" ? "Editions List" : "અંકોની યાદી"}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className="mp-count-pill">{filteredEditions.length}</span>
                  <button
                    type="button"
                    className="mp-panel-collapse-btn"
                    onClick={() => setEditionsPanelOpen(false)}
                    title={lang === "en" ? "Collapse Editions List" : "યાદી બંધ કરો"}
                    aria-label="Collapse Editions List"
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
                  lang === "en" ? "Search subject, date, issue..." : "વિષય, તારીખ કે અંક શોધો..."
                }
              />

              {availableYears.length > 0 && (
                <div className="mp-year-row">
                  <button
                    type="button"
                    className={`mp-year-chip${selectedYear === "all" ? " is-active" : ""}`}
                    onClick={() => setSelectedYear("all")}
                  >
                    {lang === "en" ? "All" : "તમામ"}
                  </button>
                  {availableYears.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      className={`mp-year-chip${selectedYear === yr ? " is-active" : ""}`}
                      onClick={() => setSelectedYear(yr)}
                    >
                      {yr}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mp-edition-list">
              {loading ? (
                <div style={{ padding: 16, fontSize: "0.86rem", color: "#64748b" }}>
                  {lang === "en" ? "Loading editions..." : "અંકો લોડ થઈ રહ્યા છે..."}
                </div>
              ) : filteredEditions.length === 0 ? (
                <div style={{ padding: 16, fontSize: "0.86rem", color: "#64748b" }}>
                  {lang === "en"
                    ? "No published editions yet."
                    : "હજુ સુધી કોઈ અંક પ્રકાશિત થયો નથી."}
                </div>
              ) : (
                filteredEditions.map((ed, idx) => {
                  const isActive = activeEdition?.id === ed.id;
                  const isNewest = idx === 0 && selectedYear === "all" && !search.trim();
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      className={`mp-edition-item${isActive ? " is-active" : ""}`}
                      onClick={() => handleSelectEdition(ed)}
                    >
                      <div className="mp-edition-row">
                        {ed.thumbnailUrl && (
                          <img
                            src={ed.thumbnailUrl}
                            alt={getEditionTitle(ed)}
                            className="mp-edition-thumb"
                            loading="lazy"
                          />
                        )}
                        <div className="mp-edition-body">
                          <div className="mp-edition-meta">
                            <span>📅 {formatEditionDate(ed.date, lang)}</span>
                            {isNewest && (
                              <span className="mp-edition-latest">
                                {lang === "en" ? "LATEST" : "નવું"}
                              </span>
                            )}
                          </div>
                          <div className="mp-edition-subject">{getEditionTitle(ed)}</div>
                          {ed.editionNo && <div className="mp-edition-issue">{ed.editionNo}</div>}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
          )}

          {/* Right / Main Area: Selected Edition PDF Viewer */}
          <main className="mp-viewer-area">
            {loading ? (
              <div className="mp-empty-state">
                <h2>{lang === "en" ? "Loading Meghu Pushp..." : "મેઘુ પુષ્પ લોડ થઈ રહ્યું છે..."}</h2>
              </div>
            ) : activeEdition ? (
              <>
                <div className="mp-viewer-card">
                  <div style={{ minWidth: 220, flex: 1 }}>
                    <h2 className="mp-viewer-title">{getEditionTitle(activeEdition)}</h2>
                    <div className="mp-viewer-meta">
                      <span>📅 {formatEditionDate(activeEdition.date, lang)}</span>
                      {activeEdition.editionNo && <span>• {activeEdition.editionNo}</span>}
                      {activeEdition.summary && (
                        <button
                          type="button"
                          className="mp-summary-toggle-btn"
                          onClick={() => setShowSummary((prev) => !prev)}
                        >
                          {showSummary
                            ? lang === "en"
                              ? "▲ Hide Highlights"
                              : "▲ મુખ્ય સમાચાર છુપાવો"
                            : lang === "en"
                              ? "📋 Show Highlights ▾"
                              : "📋 મુખ્ય સમાચાર જુઓ ▾"}
                        </button>
                      )}
                    </div>
                    {activeEdition.summary && showSummary && (
                      <p className="mp-viewer-summary">
                        {String(activeEdition.summary).replace(/\*{1,2}/g, "")}
                      </p>
                    )}
                  </div>

                  <div className="mp-viewer-actions">
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      onClick={handleToggleFullscreen}
                    >
                      ⛶ {lang === "en" ? "Full Screen" : "મોટી સ્ક્રીન"}
                    </button>
                    <a
                      href={getPdfDownloadUrl(activeEdition.pdfUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mp-btn mp-btn-outline"
                    >
                      ⬇ {lang === "en" ? "Download PDF" : "PDF ડાઉનલોડ"}
                    </a>
                    <button
                      type="button"
                      className="mp-btn mp-btn-whatsapp"
                      onClick={() => handleWhatsAppShare(activeEdition)}
                    >
                      💬 {lang === "en" ? "WhatsApp" : "શેર કરો"}
                    </button>
                    <button
                      type="button"
                      className="mp-btn mp-btn-outline"
                      onClick={() => handleCopyShareLink(activeEdition)}
                    >
                      {copiedId === activeEdition.id
                        ? lang === "en"
                          ? "✅ Copied"
                          : "✅ કોપી થયું"
                        : lang === "en"
                          ? "🔗 Copy Link"
                          : "🔗 લિંક કોપી"}
                    </button>
                  </div>
                </div>

                <div
                  ref={viewerWrapRef}
                  className={`mp-pdf-frame-wrap${isFullscreen ? " is-fullscreen" : ""}`}
                  style={{ position: "relative" }}
                >
                  {isFullscreen && (
                    <div className="mp-fullscreen-bar">
                      <span className="mp-fullscreen-bar-title">
                        📰 {getEditionTitle(activeEdition)} ({formatEditionDate(activeEdition.date, lang)})
                      </span>
                      <button
                        type="button"
                        className="mp-btn mp-btn-ghost"
                        onClick={handleToggleFullscreen}
                      >
                        ✕ {lang === "en" ? "Exit Full Screen" : "બહાર નીકળો"}
                      </button>
                    </div>
                  )}
                  {pdfSwitching && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        zIndex: 5,
                        background: "rgba(255, 251, 244, 0.88)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        color: "#102a36",
                        fontWeight: 700,
                        fontSize: "0.95rem",
                        pointerEvents: "none"
                      }}
                    >
                      <span>📰 {getEditionTitle(activeEdition)}</span>
                      <span style={{ fontSize: "0.82rem", color: "#c2410c" }}>
                        {lang === "en" ? "Loading edition..." : "અંક લોડ થઈ રહ્યો છે..."}
                      </span>
                    </div>
                  )}
                  {loadedPdfUrl && (
                    <iframe
                      src={loadedPdfUrl}
                      title={getEditionTitle(activeEdition)}
                      className="mp-pdf-iframe"
                      allow="autoplay; fullscreen"
                      allowFullScreen
                      onLoad={() => setPdfSwitching(false)}
                    />
                  )}
                </div>
              </>
            ) : (
              <div className="mp-empty-state">
                <div style={{ fontSize: "2.4rem" }}>📰</div>
                <h2>
                  {lang === "en"
                    ? "No Meghu Pushp Editions Published Yet"
                    : "મેઘુ પુષ્પનો કોઈ અંક હજુ અપલોડ થયો નથી"}
                </h2>
                <p style={{ maxWidth: 460, margin: 0, fontSize: "0.9rem" }}>
                  {lang === "en"
                    ? "Admins can click 'Admin Upload' above to upload a Newspaper PDF to Google Drive with subject line and date."
                    : "એડમિન ઉપરના 'એડમિન અપલોડ' બટન પર ક્લિક કરીને અખબારની PDF Google Drive માં અપલોડ કરી શકે છે."}
                </p>
                <button type="button" className="mp-btn mp-btn-accent" onClick={handleOpenAdmin}>
                  ⚙️ {lang === "en" ? "Upload First Edition" : "પ્રથમ અંક અપલોડ કરો"}
                </button>
              </div>
            )}
          </main>
        </div>
      )}

      {/* ADMIN & EDITORIAL SECTION: News Desk + Final Edition PDF Upload + Editorial Team */}
      {viewMode === "admin" && isAdmin && (
        <div className="mp-admin-wrap">
          <div className={`mp-status-banner ${storageInfo.hasGDriveUrl ? "is-ok" : "is-warn"}`}>
            <span>
              {storageInfo.hasGDriveUrl ? (
                <>
                  ☁️ <strong>Google Drive Folder Ready:</strong>{" "}
                  <code>
                    {driveFolderReady.rootFolderName
                      ? `${driveFolderReady.rootFolderName} / ${storageInfo.folderName}`
                      : storageInfo.folderName}
                  </code>
                  {(driveFolderReady.rootFolderUrl || storageInfo.gdriveRootUrl) && (
                    <>
                      {" "}
                      <a
                        href={driveFolderReady.rootFolderUrl || storageInfo.gdriveRootUrl}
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
                <>
                  ⚠️ <strong>Google Drive Script URL not detected yet.</strong> Save your Google
                  Drive Web App URL in Main Admin → Storage Routing so files auto-store in{" "}
                  <code>{storageInfo.folderName}</code>.
                </>
              )}
            </span>
            <span style={{ fontSize: "0.78rem", opacity: 0.9 }}>
              Signed in as: <strong>{adminAuth?.email}</strong> (
              <strong>
                {userRole === "admin"
                  ? "Admin"
                  : userRole === "editor"
                    ? "Editor"
                    : "Assistant Editor"}
              </strong>
              )
            </span>
          </div>

          {/* Editorial Sub-Navigation Tabs */}
          <div className="mp-subtabs">
            <button
              type="button"
              className={`mp-subtab${adminTab === "newsdesk" ? " is-active" : ""}`}
              onClick={() => setAdminTab("newsdesk")}
            >
              📝 News Desk — Current &amp; Future News ({(store.newsItems || []).length})
            </button>
            {canPublish && (
              <button
                type="button"
                className={`mp-subtab${adminTab === "editions" ? " is-active" : ""}`}
                onClick={() => setAdminTab("editions")}
              >
                📤 Final Editions — PDF Upload ({(store.editions || []).length})
              </button>
            )}
            <button
              type="button"
              className={`mp-subtab${adminTab === "tracker" ? " is-active" : ""}`}
              onClick={() => setAdminTab("tracker")}
            >
              📊 Reader Tracker
            </button>
            {canPublish && (
              <button
                type="button"
                className={`mp-subtab${adminTab === "team" ? " is-active" : ""}`}
                onClick={() => setAdminTab("team")}
              >
                👥 Editorial Team Access ({combinedEditorialTeam.length})
              </button>
            )}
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
              portalId="newspaper"
              portalLabel="Meghu Pushp"
              mainConfig={mainConfig}
              idToken={adminAuth?.idToken}
              onSaved={(updatedMain) => setMainConfig(updatedMain)}
            />
          )}

          {/* TAB 1: NEWS DESK (Admin, Editor & Assistant Editor) */}
          {adminTab === "newsdesk" && (
            <NewsDeskPanel
              store={store}
              adminAuth={adminAuth}
              userRole={userRole}
              onSaveStore={handleSaveFullStore}
              editions={store.editions || []}
            />
          )}

          {/* TAB: READER TRACKER (Admin, Editor & Assistant Editor) */}
          {adminTab === "tracker" && (
            <ReaderAnalyticsPanel
              adminAuth={adminAuth}
              editions={store.editions || []}
            />
          )}

          {/* TAB 2: FINAL EDITIONS PDF UPLOAD (Admin & Editor) */}
          {adminTab === "editions" && canPublish && (
            <>
              <section className="mp-card">
            <h2>
              {form.id
                ? "✏️ Edit Meghu Pushp Edition"
                : "➕ Upload New Meghu Pushp Edition (PDF → Google Drive)"}
            </h2>

            {feedback.message && (
              <div
                className={`mp-alert ${feedback.type === "error" ? "is-error" : "is-success"}`}
                style={{ marginBottom: 14 }}
              >
                {feedback.message}
              </div>
            )}

            <form onSubmit={handleSaveEdition} className="mp-form-grid">
              <div className="mp-field">
                <label>Subject Line / Edition Title (English) *</label>
                <input
                  type="text"
                  className="mp-input"
                  required
                  value={form.subject}
                  onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                  onBlur={() => {
                    if (form.subject.trim() && !form.subjectGu.trim()) {
                      handleAutoTranslateSubject(form.subject, false);
                    }
                  }}
                  placeholder="e.g., Meghu Pushp — December 2026 Special Issue"
                />
              </div>

              <div className="mp-field">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <label style={{ margin: 0 }}>Subject Line / Title (Gujarati — Editable)</label>
                  <button
                    type="button"
                    className="mp-btn mp-btn-outline"
                    style={{ padding: "3px 9px", fontSize: "0.74rem" }}
                    disabled={!form.subject.trim() || translatingGu}
                    onClick={() => handleAutoTranslateSubject(form.subject, true)}
                    title="Auto-translate English Subject Line into Gujarati"
                  >
                    {translatingGu ? "⏳ Translating..." : "🌐 Auto-Translate to ગુજરાતી"}
                  </button>
                </div>
                <input
                  type="text"
                  className="mp-input"
                  value={form.subjectGu}
                  onChange={(e) => {
                    setGuManuallyEdited(true);
                    setForm((p) => ({ ...p, subjectGu: e.target.value }));
                  }}
                  placeholder="દા.ત. મેઘુ પુષ્પ — ડિસેમ્બર ૨૦૨૬ વિશેષ અંક"
                />
              </div>

              <div className="mp-field">
                <label>Publication Date *</label>
                <input
                  type="date"
                  className="mp-input"
                  required
                  value={form.date}
                  onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                />
              </div>

              <div className="mp-field">
                <label>Edition / Issue Number (Optional)</label>
                <input
                  type="text"
                  className="mp-input"
                  value={form.editionNo}
                  onChange={(e) => setForm((p) => ({ ...p, editionNo: e.target.value }))}
                  placeholder="e.g., Vol. 4 • Issue 12"
                />
              </div>

              <div className="mp-field is-full">
                <label>Short Summary / Highlights (Optional)</label>
                <textarea
                  rows={2}
                  className="mp-textarea"
                  value={form.summary}
                  onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
                  placeholder="Key headlines or highlights included in this edition..."
                />
              </div>

              <div className="mp-field is-full">
                <label>
                  Newspaper PDF File * (Auto-stored in Google Drive →{" "}
                  <code>{storageInfo.folderName}</code>)
                </label>
                <div className="mp-upload-box">
                  <div className="mp-upload-row">
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handlePdfFileSelect}
                    />
                    {selectedFile && (
                      <span style={{ fontSize: "0.84rem", fontWeight: 600, color: "#15803d" }}>
                        📄 {selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                        — will upload to Google Drive when you click Save &amp; Publish
                      </span>
                    )}
                  </div>

                  {!selectedFile && form.pdfUrl && (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 10,
                        fontSize: "0.84rem",
                        color: "#166534",
                        fontWeight: 600
                      }}
                    >
                      <span>✅ Attached PDF: {form.fileName || "Uploaded Edition PDF"}</span>
                      <a
                        href={getPdfOpenUrl(form.pdfUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mp-btn mp-btn-outline"
                        style={{ padding: "4px 10px", fontSize: "0.78rem" }}
                      >
                        👁️ Preview PDF ↗
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="mp-field is-full">
                <label>
                  Edition Thumbnail Image (Shown in WhatsApp Link Preview &amp; Edition List — Stored
                  in Google Drive → <code>{storageInfo.folderName}</code>)
                </label>
                <div className="mp-upload-box">
                  <div className="mp-upload-row">
                    {(thumbPreviewUrl || form.thumbnailUrl) && (
                      <img
                        src={thumbPreviewUrl || form.thumbnailUrl}
                        alt="Edition Thumbnail Preview"
                        className="mp-thumb-preview"
                      />
                    )}
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/*"
                        onChange={handleThumbFileSelect}
                      />
                      <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
                        Recommended: Front page cover image (JPG/PNG). When shared on WhatsApp,
                        readers see this thumbnail and tapping it opens this exact Meghu Pushp
                        edition directly.
                      </span>
                      {selectedThumbFile && (
                        <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "#15803d" }}>
                          🖼️ {selectedThumbFile.name} — will upload to Google Drive on Save &amp;
                          Publish
                        </span>
                      )}
                    </div>
                  </div>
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
                  <option value="draft">Draft (Hidden from Visitors)</option>
                </select>
              </div>

              <div
                className="mp-field"
                style={{ justifyContent: "flex-end", flexDirection: "row", alignItems: "flex-end", gap: 10 }}
              >
                {form.id && (
                  <button
                    type="button"
                    className="mp-btn mp-btn-outline"
                    onClick={() => {
                      setForm(EMPTY_FORM);
                      setSelectedFile(null);
                      setFeedback({ type: "", message: "" });
                    }}
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="mp-btn mp-btn-accent"
                  disabled={saving || uploadingPdf || uploadingThumb}
                >
                  {uploadingPdf
                    ? "⏳ Uploading PDF to Google Drive..."
                    : uploadingThumb
                      ? "⏳ Uploading Thumbnail to Google Drive..."
                      : saving
                        ? "Saving..."
                        : form.id
                          ? "💾 Update Edition"
                          : "🚀 Save & Publish Edition"}
                </button>
              </div>
            </form>
          </section>

          <section className="mp-card">
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 14 }}>
              <h2 style={{ margin: 0 }}>📚 Manage All Editions ({store.editions.length})</h2>
              <span style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: 600 }}>
                ↕️ Drag rows (⋮⋮) or use ↑ ↓ arrows to reorder editions on the frontend
              </span>
            </div>
            {store.editions.length === 0 ? (
              <p style={{ color: "#64748b", fontSize: "0.88rem", margin: 0 }}>
                No editions uploaded yet. Use the form above to publish your first Meghu Pushp edition.
              </p>
            ) : (
              <div className="mp-admin-table-wrap">
                <table className="mp-admin-table">
                  <thead>
                    <tr>
                      <th style={{ width: 76 }}>Order</th>
                      <th>Cover</th>
                      <th>Date</th>
                      <th>Subject Line</th>
                      <th>Issue No.</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.editions.map((ed, idx) => (
                      <tr
                        key={ed.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedEditionId(ed.id);
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/plain", ed.id);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (dragOverEditionId !== ed.id) setDragOverEditionId(ed.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverEditionId === ed.id) setDragOverEditionId("");
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleEditionDrop(ed.id);
                        }}
                        onDragEnd={() => {
                          setDraggedEditionId("");
                          setDragOverEditionId("");
                        }}
                        className={`mp-drag-row${draggedEditionId === ed.id ? " is-dragging" : ""}${dragOverEditionId === ed.id && draggedEditionId !== ed.id ? " is-drag-over" : ""}`}
                      >
                        <td>
                          <div className="mp-order-cell">
                            <span className="mp-drag-handle" title="Drag to reorder">
                              ⋮⋮
                            </span>
                            <div className="mp-order-arrows">
                              <button
                                type="button"
                                className="mp-order-btn"
                                disabled={idx === 0}
                                onClick={() => handleMoveEdition(idx, -1)}
                                title="Move Up"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                className="mp-order-btn"
                                disabled={idx === store.editions.length - 1}
                                onClick={() => handleMoveEdition(idx, 1)}
                                title="Move Down"
                              >
                                ↓
                              </button>
                            </div>
                          </div>
                        </td>
                        <td>
                          {ed.thumbnailUrl ? (
                            <img
                              src={ed.thumbnailUrl}
                              alt={ed.subject}
                              className="mp-table-thumb"
                              loading="lazy"
                            />
                          ) : (
                            <span style={{ fontSize: "1.2rem" }}>📰</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{formatEditionDate(ed.date, "en")}</td>
                        <td>
                          <strong>{ed.subject}</strong>
                          {ed.subjectGu && (
                            <div style={{ fontSize: "0.78rem", color: "#64748b" }}>{ed.subjectGu}</div>
                          )}
                        </td>
                        <td>{ed.editionNo || "—"}</td>
                        <td>
                          <span
                            className={`mp-badge ${ed.status === "draft" ? "is-draft" : "is-published"}`}
                          >
                            {ed.status === "draft" ? "Draft" : "Published"}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                            <button
                              type="button"
                              className="mp-btn mp-btn-whatsapp"
                              onClick={() => handleWhatsAppShare(ed)}
                              title="Share on WhatsApp with thumbnail preview"
                            >
                              💬 WhatsApp
                            </button>
                            <button
                              type="button"
                              className="mp-btn mp-btn-outline"
                              onClick={() => handleCopyShareLink(ed)}
                            >
                              {copiedId === ed.id ? "✅ Copied" : "🔗 Copy"}
                            </button>
                            <button
                              type="button"
                              className="mp-btn mp-btn-outline"
                              onClick={() => {
                                handleSelectEdition(ed);
                                setViewMode("reader");
                              }}
                            >
                              👁️ View
                            </button>
                            <button
                              type="button"
                              className="mp-btn mp-btn-outline"
                              onClick={() => handleEditEdition(ed)}
                            >
                              ✏️ Edit
                            </button>
                            <button
                              type="button"
                              className="mp-btn mp-btn-outline"
                              onClick={() => handleToggleStatus(ed)}
                            >
                              {ed.status === "draft" ? "Publish" : "Unpublish"}
                            </button>
                            <button
                              type="button"
                              className="mp-btn mp-btn-danger"
                              onClick={() => handleDeleteEdition(ed)}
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

          {/* TAB 3: EDITORIAL TEAM ACCESS (Admin & Editor — Registered Emails Only) */}
          {adminTab === "team" && canPublish && (
            <section className="mp-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
                <h2 style={{ margin: 0 }}>👥 Editorial Team Access (Editor &amp; Assistant Editor)</h2>
                <button
                  type="button"
                  className="mp-btn mp-btn-outline"
                  style={{ padding: "5px 11px", fontSize: "0.78rem" }}
                  onClick={() => loadRegisteredUsers(true)}
                  disabled={loadingUsers}
                >
                  {loadingUsers ? "⏳ Loading..." : `🔄 Refresh Registered Users (${registeredUsers.length})`}
                </button>
              </div>
              <p style={{ margin: "0 0 14px", fontSize: "0.86rem", color: "#475569" }}>
                Select a <strong>registered user email</strong> below to grant{" "}
                <strong>Assistant Editor</strong> {isMasterAdmin ? "or Editor " : ""}access. Only
                registered accounts can be added — unregistered emails are blocked.
              </p>

              <form onSubmit={handleAddTeamMember} className="mp-form-grid" style={{ marginBottom: 18 }}>
                <div className="mp-field">
                  <label>Search Registered User (Optional)</label>
                  <input
                    type="text"
                    className="mp-input"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="🔍 Filter by name or email..."
                  />
                </div>
                <div className="mp-field">
                  <label>Select Registered Email Address *</label>
                  <select
                    className="mp-select"
                    required
                    value={teamEmail}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTeamEmail(val);
                      const found = registeredUsers.find((u) => u.email === val);
                      if (found?.name) setTeamName(found.name);
                    }}
                    disabled={loadingUsers}
                  >
                    <option value="">
                      {loadingUsers
                        ? "Loading registered users..."
                        : filteredRegisteredUsers.length === 0
                          ? "No matching registered users"
                          : `-- Select registered email (${filteredRegisteredUsers.length}) --`}
                    </option>
                    {filteredRegisteredUsers.map((u) => (
                      <option key={u.email} value={u.email}>
                        {u.name ? `${u.name} (${u.email})` : u.email}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mp-field">
                  <label>Display Name</label>
                  <input
                    type="text"
                    className="mp-input"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Auto-filled from registered profile"
                  />
                </div>
                <div className="mp-field">
                  <label>Editorial Role</label>
                  <select
                    className="mp-select"
                    value={isMasterAdmin ? teamRole : "assistant_editor"}
                    onChange={(e) => setTeamRole(e.target.value)}
                    disabled={!isMasterAdmin}
                  >
                    <option value="assistant_editor">Assistant Editor (News Desk Only)</option>
                    {isMasterAdmin && (
                      <>
                        <option value="editor">Editor (News Desk + Publish Final PDF Editions)</option>
                        <option value="admin">Admin (Full Access)</option>
                      </>
                    )}
                  </select>
                </div>
                <div className="mp-field" style={{ justifyContent: "flex-end", gridColumn: "1 / -1" }}>
                  <button
                    type="submit"
                    className="mp-btn mp-btn-accent"
                    disabled={!teamEmail || loadingUsers}
                  >
                    ➕ Add / Update Team Member
                  </button>
                </div>
              </form>

              {combinedEditorialTeam.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: "0.86rem", margin: 0 }}>
                  No extra editorial team members added yet. Master Admins always have full access.
                </p>
              ) : (
                <div className="mp-admin-table-wrap">
                  <table className="mp-admin-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {combinedEditorialTeam.map((m) => (
                        <tr key={m.email}>
                          <td><strong>{m.name}</strong></td>
                          <td>{m.email}</td>
                          <td>
                            <span className="mp-badge is-published">
                              {m.role === "admin"
                                ? "Admin"
                                : m.role === "editor"
                                  ? "Editor"
                                  : "Assistant Editor"}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="mp-btn mp-btn-danger"
                              onClick={() => handleRemoveTeamMember(m.email)}
                            >
                              Remove
                            </button>
                          </td>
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
              <h3>🔐 Meghu Pushp Editorial / Admin Login</h3>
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
                  placeholder="admin@..."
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
                  placeholder="••••••••"
                />
              </div>
              <button type="submit" className="mp-btn mp-btn-accent" disabled={loginBusy}>
                {loginBusy ? "Signing in..." : "Sign In to Admin Upload"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
