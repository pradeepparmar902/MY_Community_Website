import { useEffect, useMemo, useState } from "react";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import "./pageBuilder.css";
import DynamicPageRenderer from "./DynamicPageRenderer";
import FreehandHeroStage, {
  createExtraHeroImageItem,
  FREEHAND_PRESETS
} from "./FreehandHeroStage";
import PortalLinkSettings from "../components/PortalLinkSettings";
import {
  fetchMainSiteConfig,
  normalizeMediaImageUrl,
  syncUserPermissionInAccessControl
} from "../components/portalLinksApi";
import { fbFetchAllUsers } from "../CharitableTrust";
import {
  getStoredAccessRoles,
  getStoredAdminAuth,
  signInMatrimonyAdmin,
  signOutMatrimonyAdmin
} from "../matrimony/matrimonyApi";
import {
  canUserEditSpecificDynamicPage,
  canUserManagePageBuilder,
  createDefaultSection,
  createEmptyDynamicPage,
  getPermissionIdForPage,
  loadDynamicPagesStore,
  PAGE_ICONS,
  saveDynamicPagesStore,
  SECTION_THEMES,
  SECTION_TYPES,
  slugifyPageName,
  translateBuilderTextEnToGu,
  uploadDynamicPageAsset
} from "./pageBuilderApi";

const QUILL_MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    [{ align: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    ["blockquote", "link", "clean"]
  ]
};

export default function DynamicPageBuilder({
  initialPageId = "",
  lang = "en",
  onBack = null
}) {
  const [auth, setAuth] = useState(() => getStoredAdminAuth());
  const [mainConfig, setMainConfig] = useState(null);
  const [store, setStore] = useState({ pages: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [uploadingKey, setUploadingKey] = useState("");
  const [translatingKey, setTranslatingKey] = useState("");
  const [toast, setToast] = useState(null);

  // Login gate
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState("");

  // Active page & studio tab
  const [selectedPageId, setSelectedPageId] = useState(initialPageId || "education");
  const [studioTab, setStudioTab] = useState("sections"); // 'sections' | 'preview' | 'settings' | 'links' | 'access'
  const [previewLang, setPreviewLang] = useState(lang);
  const [openSecId, setOpenSecId] = useState("");
  const [showAddPalette, setShowAddPalette] = useState(false);
  const [showPagesList, setShowPagesList] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 960 : true
  );

  // New page modal
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newTitleEn, setNewTitleEn] = useState("");
  const [newTitleGu, setNewTitleGu] = useState("");
  const [newIcon, setNewIcon] = useState("📄");

  // Media Library picker callback: (url) => void
  const [mediaPickerCb, setMediaPickerCb] = useState(null);
  const [mediaSearch, setMediaSearch] = useState("");

  // Registered users for 2-way Access Control delegation
  const [registeredUsers, setRegisteredUsers] = useState([]);
  const [delegateEmail, setDelegateEmail] = useState("");

  const notify = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4200);
  };

  useEffect(() => {
    const syncAuth = () => setAuth(getStoredAdminAuth());
    window.addEventListener("storage", syncAuth);
    window.addEventListener("trust-auth-changed", syncAuth);
    return () => {
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("trust-auth-changed", syncAuth);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      loadDynamicPagesStore(auth?.idToken || ""),
      fetchMainSiteConfig()
    ]).then(([pagesData, mainCfg]) => {
      if (!mounted) return;
      const visObj =
        mainCfg?.portalVisibility && typeof mainCfg.portalVisibility === "object"
          ? mainCfg.portalVisibility
          : {};
      const syncedPages = (pagesData?.pages || []).map((pg) => {
        const modKey = pg.isBuiltin
          ? pg.id
          : `p/${String(pg.slug || "").trim().toLowerCase()}`;
        if (typeof visObj[modKey] === "boolean") {
          return { ...pg, showInSidebar: visObj[modKey] };
        }
        return pg;
      });
      setStore({ ...pagesData, pages: syncedPages });
      setMainConfig(mainCfg);
      const list = pagesData?.pages || [];
      if (initialPageId && list.some((p) => p.id === initialPageId)) {
        setSelectedPageId(initialPageId);
      } else if (list.length > 0 && !list.some((p) => p.id === selectedPageId)) {
        setSelectedPageId(list[0].id);
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [auth?.idToken, initialPageId]);

  const isFullBuilderAdmin = useMemo(
    () => canUserManagePageBuilder(auth, mainConfig),
    [auth, mainConfig]
  );

  const editablePages = useMemo(() => {
    const list = Array.isArray(store?.pages) ? store.pages : [];
    if (isFullBuilderAdmin) return list;
    return list.filter((p) => canUserEditSpecificDynamicPage(p, auth, mainConfig));
  }, [store?.pages, isFullBuilderAdmin, auth, mainConfig]);

  useEffect(() => {
    if (!loading && editablePages.length > 0 && !editablePages.some((p) => p.id === selectedPageId)) {
      setSelectedPageId(editablePages[0].id);
    }
  }, [loading, editablePages, selectedPageId]);

  const activePage = useMemo(
    () => editablePages.find((p) => p.id === selectedPageId) || null,
    [editablePages, selectedPageId]
  );

  // Load registered users for Page Admin Access tab
  useEffect(() => {
    if (studioTab !== "access" || !auth?.idToken) return;
    let active = true;
    fbFetchAllUsers(auth.idToken)
      .catch(() => [])
      .then((list) => {
        if (!active) return;
        const map = new Map();
        const add = (em, nm = "") => {
          const clean = String(em || "").trim().toLowerCase();
          if (!clean || !clean.includes("@")) return;
          if (!map.has(clean)) map.set(clean, { email: clean, name: String(nm || "").trim() });
        };
        (list || []).forEach((u) => add(u?.email, u?.name || u?.fullName));
        const roles = Array.isArray(mainConfig?.access?.roles)
          ? mainConfig.access.roles
          : getStoredAccessRoles();
        (roles || []).forEach((r) => add(r?.email, r?.name || r?.label));
        setRegisteredUsers(
          Array.from(map.values()).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email))
        );
      });
    return () => {
      active = false;
    };
  }, [studioTab, auth?.idToken, mainConfig]);

  const updateActivePage = (updater) => {
    if (!activePage) return;
    setIsDirty(true);
    setStore((prev) => ({
      ...prev,
      pages: (prev.pages || []).map((p) => {
        if (p.id !== activePage.id) return p;
        const next = typeof updater === "function" ? updater(p) : { ...p, ...updater };
        return { ...next, updatedAt: new Date().toISOString() };
      })
    }));
  };

  const updateSection = (secId, patch) => {
    updateActivePage((p) => ({
      ...p,
      sections: (p.sections || []).map((s) =>
        s.id === secId ? (typeof patch === "function" ? patch(s) : { ...s, ...patch }) : s
      )
    }));
  };

  const handleSaveAll = async (overrideStore = null) => {
    setSaving(true);
    try {
      const target = overrideStore || store;
      const saved = await saveDynamicPagesStore(target, auth?.idToken || "");
      setStore(saved);
      setIsDirty(false);
      notify("ok", "✅ Saved & published! Changes are now live on the website.");
      return true;
    } catch (err) {
      notify("err", err?.message || "Failed to save pages.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNewPage = async (e) => {
    e.preventDefault();
    if (!newTitleEn.trim()) return;
    const gu = newTitleGu.trim() || (await translateBuilderTextEnToGu(newTitleEn.trim()));
    const created = createEmptyDynamicPage({
      titleEn: newTitleEn.trim(),
      titleGu: gu,
      icon: newIcon,
      order: (store.pages || []).length + 1
    });
    // Ensure unique slug
    let slug = created.slug;
    const existingSlugs = new Set((store.pages || []).map((p) => p.slug));
    if (existingSlugs.has(slug)) {
      slug = `${slug}-${Date.now().toString().slice(-3)}`;
    }
    const finalPage = {
      ...created,
      slug,
      permissionId: `dynpage_${slug.replace(/-/g, "_")}`
    };
    const nextStore = {
      ...store,
      pages: [...(store.pages || []), finalPage]
    };
    setStore(nextStore);
    setSelectedPageId(finalPage.id);
    setStudioTab("sections");
    setNewPageOpen(false);
    setNewTitleEn("");
    setNewTitleGu("");
    await handleSaveAll(nextStore);
  };

  const handleMovePage = (pageId, dir) => {
    const list = [...(store.pages || [])];
    const idx = list.findIndex((p) => p.id === pageId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    const tmp = list[idx];
    list[idx] = list[swapIdx];
    list[swapIdx] = tmp;
    const reordered = list.map((p, i) => ({ ...p, order: i + 1 }));
    setIsDirty(true);
    setStore({ ...store, pages: reordered });
  };

  const handleDeletePage = async (page) => {
    if (!page || page.isBuiltin) {
      notify("err", "Built-in community pages cannot be deleted (you can hide them from the sidebar instead).");
      return;
    }
    if (!window.confirm(`Delete page "${page.titleEn}" permanently?`)) return;
    const nextPages = (store.pages || []).filter((p) => p.id !== page.id);
    const nextStore = { ...store, pages: nextPages };
    setStore(nextStore);
    if (selectedPageId === page.id && nextPages[0]) {
      setSelectedPageId(nextPages[0].id);
    }
    await handleSaveAll(nextStore);
  };

  const handleAddSection = (type) => {
    const sec = createDefaultSection(type);
    updateActivePage((p) => ({
      ...p,
      sections: [...(p.sections || []), sec]
    }));
    setOpenSecId(sec.id);
    setShowAddPalette(false);
  };

  const handleMoveSection = (secId, dir) => {
    updateActivePage((p) => {
      const arr = [...(p.sections || [])];
      const idx = arr.findIndex((s) => s.id === secId);
      const swap = idx + dir;
      if (idx < 0 || swap < 0 || swap >= arr.length) return p;
      const t = arr[idx];
      arr[idx] = arr[swap];
      arr[swap] = t;
      return { ...p, sections: arr };
    });
  };

  const handleDuplicateSection = (sec) => {
    const copy = JSON.parse(JSON.stringify(sec));
    copy.id = `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    updateActivePage((p) => {
      const arr = [...(p.sections || [])];
      const idx = arr.findIndex((s) => s.id === sec.id);
      arr.splice(idx + 1, 0, copy);
      return { ...p, sections: arr };
    });
    setOpenSecId(copy.id);
  };

  const handleDeleteSection = (secId) => {
    if (!window.confirm("Remove this section from the page?")) return;
    updateActivePage((p) => ({
      ...p,
      sections: (p.sections || []).filter((s) => s.id !== secId)
    }));
  };

  const handleDirectUpload = async (file, key, kind, onUrl) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const url = await uploadDynamicPageAsset(file, auth?.idToken || "", kind);
      onUrl(url);
      if (kind === "image") {
        fetchMainSiteConfig().then((cfg) => setMainConfig(cfg));
      }
      notify("ok", kind === "image" ? "Image uploaded & saved to Media Library!" : "PDF uploaded to Google Drive!");
    } catch (err) {
      notify("err", err?.message || "Upload failed.");
    } finally {
      setUploadingKey("");
    }
  };

  const handleAutoTranslateSection = async (sec) => {
    setTranslatingKey(sec.id);
    try {
      const patch = {};
      if (sec.badgeEn && !sec.badgeGu) patch.badgeGu = await translateBuilderTextEnToGu(sec.badgeEn);
      if (sec.titleEn) patch.titleGu = await translateBuilderTextEnToGu(sec.titleEn);
      if (sec.subtitleEn) patch.subtitleGu = await translateBuilderTextEnToGu(sec.subtitleEn);
      if (sec.headingEn) patch.headingGu = await translateBuilderTextEnToGu(sec.headingEn);
      if (sec.subheadingEn) patch.subheadingGu = await translateBuilderTextEnToGu(sec.subheadingEn);
      if (sec.bodyEn) patch.bodyGu = await translateBuilderTextEnToGu(sec.bodyEn);
      if (sec.captionEn) patch.captionGu = await translateBuilderTextEnToGu(sec.captionEn);
      if (sec.primaryBtnTextEn) patch.primaryBtnTextGu = await translateBuilderTextEnToGu(sec.primaryBtnTextEn);
      if (sec.secondaryBtnTextEn) patch.secondaryBtnTextGu = await translateBuilderTextEnToGu(sec.secondaryBtnTextEn);
      if (sec.btnTextEn) patch.btnTextGu = await translateBuilderTextEnToGu(sec.btnTextEn);
      if (Array.isArray(sec.items)) {
        patch.items = await Promise.all(
          sec.items.map(async (it) => ({
            ...it,
            titleGu: it.titleEn ? await translateBuilderTextEnToGu(it.titleEn) : it.titleGu,
            descGu: it.descEn ? await translateBuilderTextEnToGu(it.descEn) : it.descGu,
            labelGu: it.labelEn ? await translateBuilderTextEnToGu(it.labelEn) : it.labelGu,
            bulletsGu: Array.isArray(it.bulletsEn)
              ? await Promise.all(it.bulletsEn.map((b) => translateBuilderTextEnToGu(b)))
              : it.bulletsGu
          }))
        );
      }
      updateSection(sec.id, patch);
      notify("ok", "Translated section fields from English → ગુજરાતી!");
    } catch {
      notify("err", "Translation could not complete.");
    } finally {
      setTranslatingKey("");
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginErr("");
    try {
      const signed = await signInMatrimonyAdmin(loginEmail.trim(), loginPass);
      setAuth(signed);
      window.dispatchEvent(new Event("trust-auth-changed"));
      window.dispatchEvent(new Event("storage"));
    } catch (err) {
      setLoginErr(err?.message || "Invalid admin credentials.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleGrantPageAdmin = async (e) => {
    e.preventDefault();
    if (!activePage || !delegateEmail) return;
    const clean = delegateEmail.trim().toLowerCase();
    const permId = getPermissionIdForPage(activePage);
    setSaving(true);
    try {
      const prevAdmins = Array.isArray(activePage.allowedAdmins) ? activePage.allowedAdmins : [];
      const nextAdmins = prevAdmins.some((x) => String(x?.email || x).toLowerCase() === clean)
        ? prevAdmins
        : [...prevAdmins, { email: clean, grantedAt: new Date().toISOString() }];

      const nextPages = (store.pages || []).map((p) =>
        p.id === activePage.id ? { ...p, allowedAdmins: nextAdmins } : p
      );
      const nextStore = { ...store, pages: nextPages };

      const [savedStore, updatedMain] = await Promise.all([
        saveDynamicPagesStore(nextStore, auth?.idToken || ""),
        syncUserPermissionInAccessControl({
          email: clean,
          addPermissions: [permId],
          idToken: auth?.idToken || ""
        }).catch(() => null)
      ]);
      setStore(savedStore);
      if (updatedMain) setMainConfig(updatedMain);
      setDelegateEmail("");
      notify("ok", `Granted ${activePage.titleEn} admin access to ${clean} (synced with Access Control)!`);
    } catch (err) {
      notify("err", err?.message || "Failed to grant access.");
    } finally {
      setSaving(false);
    }
  };

  const handleRevokePageAdmin = async (emailToRemove) => {
    if (!activePage) return;
    const clean = String(emailToRemove || "").trim().toLowerCase();
    const permId = getPermissionIdForPage(activePage);
    if (!window.confirm(`Revoke ${activePage.titleEn} access for ${clean}?`)) return;
    setSaving(true);
    try {
      const nextAdmins = (activePage.allowedAdmins || []).filter(
        (x) => String(x?.email || x).toLowerCase() !== clean
      );
      const nextPages = (store.pages || []).map((p) =>
        p.id === activePage.id ? { ...p, allowedAdmins: nextAdmins } : p
      );
      const nextStore = { ...store, pages: nextPages };
      const [savedStore, updatedMain] = await Promise.all([
        saveDynamicPagesStore(nextStore, auth?.idToken || ""),
        syncUserPermissionInAccessControl({
          email: clean,
          removePermissions: [permId],
          idToken: auth?.idToken || ""
        }).catch(() => null)
      ]);
      setStore(savedStore);
      if (updatedMain) setMainConfig(updatedMain);
      notify("ok", `Revoked access for ${clean} (synced with Access Control).`);
    } catch (err) {
      notify("err", err?.message || "Failed to revoke access.");
    } finally {
      setSaving(false);
    }
  };

  const mediaLibraryItems = useMemo(() => {
    const raw = Array.isArray(mainConfig?.mediaLibrary) ? mainConfig.mediaLibrary : [];
    const q = mediaSearch.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((m) =>
      [m.name, m.category, m.title].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
    );
  }, [mainConfig?.mediaLibrary, mediaSearch]);

  const appendHeroImageUrl = (secId, url, onAddedCb = null) => {
    if (!url) return;
    let selectedAddedKey = "image";
    updateSection(secId, (prevSec) => {
      if (!prevSec.imageUrl) {
        selectedAddedKey = "image";
        return {
          ...prevSec,
          layout: "freehand",
          imageUrl: url
        };
      }
      const existing = Array.isArray(prevSec.extraImages) ? prevSec.extraImages : [];
      const newItem = createExtraHeroImageItem(url, existing.length + 1);
      selectedAddedKey = `extra:${newItem.id}`;
      return {
        ...prevSec,
        layout: "freehand",
        extraImages: [...existing, newItem]
      };
    });
    if (typeof onAddedCb === "function") {
      setTimeout(() => onAddedCb(selectedAddedKey), 0);
    }
  };

  const openMediaPickerForExtraHeroImage = (sec, onAddedCb = null) => {
    if (!sec) return;
    setMediaPickerCb(() => (pickedUrl) => {
      appendHeroImageUrl(sec.id, pickedUrl, onAddedCb);
    });
  };

  // Helper UI widget for picking from Media Library OR Direct Upload
  const renderImageControl = (currentUrl, uploadKey, onUrlChange) => {
    const isEmbeddedDataUrl = String(currentUrl || "").startsWith("data:image/");
    return (
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        {currentUrl && (
          <img
            src={normalizeMediaImageUrl(currentUrl)}
            alt="Preview"
            style={{ width: 48, height: 48, borderRadius: 10, objectFit: "cover", border: "1.5px solid #cbd5e1", background: "#f8fafc" }}
          />
        )}
        {isEmbeddedDataUrl ? (
          <div
            className="dpb-input"
            style={{
              flex: "1 1 180px",
              background: "#f0fdf4",
              borderColor: "#86efac",
              color: "#166534",
              fontWeight: 700,
              display: "flex",
              alignItems: "center"
            }}
          >
            ✅ Image attached from Media Library
          </div>
        ) : (
          <input
            type="text"
            className="dpb-input"
            style={{ flex: "1 1 180px" }}
            value={currentUrl || ""}
            onChange={(e) => onUrlChange(e.target.value)}
            placeholder="Image URL or choose from Media Library / Upload..."
          />
        )}
        <button
          type="button"
          className="dpb-mini-btn"
          style={{ background: "#ccfbf1", borderColor: "#14b8a6", color: "#0f766e", padding: "6px 10px" }}
          onClick={() => setMediaPickerCb(() => onUrlChange)}
        >
          📁 Media Library
        </button>
        <label
          className="dpb-mini-btn"
          style={{ background: "#eff6ff", borderColor: "#93c5fd", color: "#1d4ed8", padding: "6px 10px" }}
        >
          {uploadingKey === uploadKey ? "⏳ Uploading..." : "📤 Upload"}
          <input
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            disabled={Boolean(uploadingKey)}
            onChange={(e) => handleDirectUpload(e.target.files?.[0], uploadKey, "image", onUrlChange)}
          />
        </label>
        {currentUrl && (
          <button
            type="button"
            className="dpb-mini-btn"
            style={{ color: "#b91c1c" }}
            title="Remove image"
            onClick={() => onUrlChange("")}
          >
            ✕ Remove
          </button>
        )}
      </div>
    );
  };

  // GATE 1: Login required
  if (!auth?.idToken) {
    return (
      <div className="dpb-page-wrap">
        <div className="dpb-container" style={{ maxWidth: 460, paddingTop: 56 }}>
          <form className="dpb-panel" style={{ padding: 26 }} onSubmit={handleLogin}>
            <h2 style={{ margin: "0 0 6px", color: "#0f2d3a" }}>🧩 Page &amp; Section Builder Login</h2>
            <p style={{ margin: "0 0 16px", fontSize: "0.86rem", color: "#64748b" }}>
              Sign in with your Super Admin or authorized Page Admin account to create and design pages.
            </p>
            {loginErr && (
              <div style={{ padding: 10, borderRadius: 8, background: "#fee2e2", color: "#991b1b", fontSize: "0.82rem", marginBottom: 12 }}>
                {loginErr}
              </div>
            )}
            <div className="dpb-field" style={{ marginBottom: 10 }}>
              <label>Admin Email</label>
              <input
                type="email"
                className="dpb-input"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />
            </div>
            <div className="dpb-field" style={{ marginBottom: 16 }}>
              <label>Password</label>
              <input
                type="password"
                className="dpb-input"
                required
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
              />
            </div>
            <button type="submit" className="dpb-btn dpb-btn-primary" style={{ width: "100%" }} disabled={loginBusy}>
              {loginBusy ? "Signing in..." : "Sign In to Page Builder"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // GATE 2: Logged in, no page builder permissions
  if (!loading && editablePages.length === 0) {
    return (
      <div className="dpb-page-wrap">
        <div className="dpb-container" style={{ maxWidth: 500, paddingTop: 56 }}>
          <div className="dpb-panel" style={{ padding: 28, textAlign: "center" }}>
            <div style={{ fontSize: "2.4rem", marginBottom: 8 }}>🚫</div>
            <h2 style={{ margin: "0 0 8px", color: "#0f2d3a" }}>Access Restricted</h2>
            <p style={{ margin: "0 0 18px", fontSize: "0.88rem", color: "#64748b" }}>
              Your account (<strong>{auth.email}</strong>) does not have Page Builder permission. Ask Super Admin to grant{" "}
              <strong>Dynamic Page Builder</strong> or a specific page permission in <em>Access Control</em>.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              {onBack && (
                <button type="button" className="dpb-btn dpb-btn-outline" onClick={onBack}>
                  ← Home
                </button>
              )}
              <button
                type="button"
                className="dpb-btn dpb-btn-danger"
                onClick={() => {
                  signOutMatrimonyAdmin();
                  setAuth(null);
                }}
              >
                Switch Account
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const livePageHash = activePage
    ? activePage.isBuiltin
      ? `#/${activePage.slug}`
      : `#/p/${activePage.slug}`
    : "#/";

  return (
    <div className="dpb-page-wrap">
      {/* TOP STICKY STUDIO BAR */}
      <header className="dpb-studio-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="dpb-btn"
            style={{ background: "rgba(255,255,255,0.14)", color: "#fff", padding: "6px 10px" }}
            onClick={() => setShowPagesList((p) => !p)}
          >
            {showPagesList ? "« Pages" : `📚 Pages (${editablePages.length})`}
          </button>
          <div>
            <div style={{ fontSize: "1rem", fontWeight: 800 }}>
              🧩 Dynamic Page &amp; Section Builder
              {activePage ? ` — ${activePage.icon || "📄"} ${activePage.titleEn}` : ""}
            </div>
            <div style={{ fontSize: "0.73rem", opacity: 0.84 }}>
              Signed in as {auth.email} • Live URL: <code>{livePageHash}</code>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {isDirty && (
            <span
              style={{
                padding: "5px 10px",
                borderRadius: 999,
                background: "#fef3c7",
                color: "#92400e",
                fontSize: "0.74rem",
                fontWeight: 800,
                border: "1px solid #fcd34d"
              }}
            >
              ● Unsaved Changes
            </span>
          )}
          {activePage && (
            <button
              type="button"
              className="dpb-btn"
              style={{ background: "rgba(255,255,255,0.14)", color: "#fff" }}
              disabled={saving}
              onClick={async () => {
                if (isDirty) {
                  const ok = await handleSaveAll();
                  if (!ok) return;
                }
                window.location.hash = livePageHash;
              }}
            >
              🔗 {isDirty ? "Save & Open Live Page" : "Open Live Page"}
            </button>
          )}
          <button
            type="button"
            className="dpb-btn dpb-btn-primary"
            onClick={() => handleSaveAll()}
            disabled={saving}
          >
            {saving ? "⏳ Saving..." : "💾 Save & Publish"}
          </button>
          {onBack && (
            <button
              type="button"
              className="dpb-btn"
              style={{ background: "rgba(255,255,255,0.12)", color: "#fff" }}
              onClick={onBack}
            >
              ← Home
            </button>
          )}
        </div>
      </header>

      {toast && (
        <div style={{ maxWidth: 1620, margin: "12px auto 0", padding: "0 16px" }}>
          <div
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              fontWeight: 700,
              fontSize: "0.85rem",
              background: toast.type === "err" ? "#fee2e2" : "#dcfce7",
              color: toast.type === "err" ? "#991b1b" : "#166534",
              border: `1px solid ${toast.type === "err" ? "#fca5a5" : "#86efac"}`
            }}
          >
            {toast.text}
          </div>
        </div>
      )}

      <div className={`dpb-studio-grid${!showPagesList ? " no-pages-list" : ""}`}>
        {/* LEFT SIDEBAR: PAGES MANAGER */}
        {showPagesList && (
          <aside className="dpb-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <strong style={{ fontSize: "0.88rem", color: "#0f2d3a" }}>
                📚 Community Pages ({editablePages.length})
              </strong>
              {isFullBuilderAdmin && (
                <button
                  type="button"
                  className="dpb-btn dpb-btn-primary"
                  style={{ padding: "5px 10px", fontSize: "0.75rem" }}
                  onClick={() => setNewPageOpen(true)}
                >
                  + New Page
                </button>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 7, maxHeight: "72vh", overflowY: "auto" }}>
              {editablePages.map((p, idx) => {
                const isSel = activePage?.id === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPageId(p.id)}
                    style={{
                      padding: "9px 10px",
                      borderRadius: 11,
                      cursor: "pointer",
                      border: `1.5px solid ${isSel ? "#e8650a" : "#e2e8f0"}`,
                      background: isSel ? "#fff7ed" : "#ffffff"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "#0f172a", minWidth: 0 }}>
                        {p.icon || "📄"} {p.labelEn || p.titleEn}
                      </div>
                      {isFullBuilderAdmin && (
                        <div style={{ display: "flex", gap: 3 }} onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="dpb-mini-btn"
                            style={{
                              padding: "2px 6px",
                              background: p.showInSidebar === false ? "#fee2e2" : "#ecfdf5",
                              borderColor: p.showInSidebar === false ? "#fca5a5" : "#6ee7b7"
                            }}
                            onClick={() => {
                              setIsDirty(true);
                              setStore((prev) => ({
                                ...prev,
                                pages: (prev.pages || []).map((x) =>
                                  x.id === p.id
                                    ? { ...x, showInSidebar: x.showInSidebar === false }
                                    : x
                                )
                              }));
                            }}
                            title={
                              p.showInSidebar === false
                                ? "Hidden from Left Side Panel — click to Unhide"
                                : "Visible in Left Side Panel — click to Hide (Under Dev)"
                            }
                          >
                            {p.showInSidebar === false ? "🙈" : "👁️"}
                          </button>
                          <button
                            type="button"
                            className="dpb-mini-btn"
                            style={{ padding: "2px 5px" }}
                            disabled={idx === 0}
                            onClick={() => handleMovePage(p.id, -1)}
                            title="Move up in sidebar"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="dpb-mini-btn"
                            style={{ padding: "2px 5px" }}
                            disabled={idx === editablePages.length - 1}
                            onClick={() => handleMovePage(p.id, 1)}
                            title="Move down in sidebar"
                          >
                            ↓
                          </button>
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 5, fontSize: "0.68rem" }}>
                      <span
                        style={{
                          padding: "1px 6px",
                          borderRadius: 999,
                          fontWeight: 700,
                          background: p.status === "draft" ? "#fef3c7" : "#dcfce7",
                          color: p.status === "draft" ? "#92400e" : "#166534"
                        }}
                      >
                        {p.status === "draft" ? "Draft" : "Published"}
                      </span>
                      <span
                        style={{
                          padding: "1px 6px",
                          borderRadius: 999,
                          background: "#f1f5f9",
                          color: "#475569",
                          fontWeight: 600
                        }}
                      >
                        {(p.sections || []).length} sections
                      </span>
                      {p.showInSidebar === false && (
                        <span style={{ padding: "1px 6px", borderRadius: 999, background: "#fee2e2", color: "#991b1b", fontWeight: 700 }}>
                          Hidden
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* MAIN STUDIO WORKSPACE */}
        {activePage && (
          <main style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            {/* STUDIO MODE TABS */}
            <div className="dpb-panel" style={{ padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div className="dpb-nav-tabs">
                <button
                  type="button"
                  className={`dpb-nav-tab${studioTab === "sections" ? " is-active" : ""}`}
                  onClick={() => setStudioTab("sections")}
                >
                  🧩 Sections &amp; Layout ({(activePage.sections || []).length})
                </button>
                <button
                  type="button"
                  className={`dpb-nav-tab${studioTab === "preview" ? " is-active" : ""}`}
                  onClick={() => setStudioTab("preview")}
                >
                  👁️ Live Preview
                </button>
                <button
                  type="button"
                  className={`dpb-nav-tab${studioTab === "settings" ? " is-active" : ""}`}
                  onClick={() => setStudioTab("settings")}
                >
                  ⚙️ Page &amp; Menu Settings
                </button>
                <button
                  type="button"
                  className={`dpb-nav-tab${studioTab === "links" ? " is-active" : ""}`}
                  onClick={() => setStudioTab("links")}
                >
                  👥 Team &amp; 🖼️ Gallery Link
                </button>
                {isFullBuilderAdmin && (
                  <button
                    type="button"
                    className={`dpb-nav-tab${studioTab === "access" ? " is-active" : ""}`}
                    onClick={() => setStudioTab("access")}
                  >
                    🔐 Page Admin Access
                  </button>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {studioTab === "sections" && (
                  <>
                    {openSecId && (
                      <button
                        type="button"
                        className="dpb-btn dpb-btn-outline"
                        onClick={() => setOpenSecId("")}
                      >
                        ▲ Collapse All
                      </button>
                    )}
                    <button
                      type="button"
                      className="dpb-btn dpb-btn-teal"
                      onClick={() => setShowAddPalette((v) => !v)}
                    >
                      {showAddPalette ? "✕ Close Section Picker" : "➕ Add Section"}
                    </button>
                  </>
                )}

                {studioTab === "preview" && (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className={`dpb-mini-btn${previewLang === "en" ? " is-active" : ""}`}
                      style={previewLang === "en" ? { background: "#0f2d3a", color: "#fff" } : undefined}
                      onClick={() => setPreviewLang("en")}
                    >
                      English Preview
                    </button>
                    <button
                      type="button"
                      className={`dpb-mini-btn${previewLang === "gu" ? " is-active" : ""}`}
                      style={previewLang === "gu" ? { background: "#e8650a", color: "#fff", borderColor: "#e8650a" } : undefined}
                      onClick={() => setPreviewLang("gu")}
                    >
                      ગુજરાતી Preview
                    </button>
                  </div>
                )}

                {(studioTab === "sections" || studioTab === "preview" || studioTab === "settings") && (
                  <button
                    type="button"
                    className="dpb-btn dpb-btn-primary"
                    onClick={() => handleSaveAll()}
                    disabled={saving}
                  >
                    {saving ? "⏳ Saving..." : isDirty ? "💾 Save & Publish *" : "💾 Save & Publish"}
                  </button>
                )}
              </div>
            </div>

            {/* ADD NEW SECTION PALETTE (9 SECTION TYPES) */}
            {studioTab === "sections" && showAddPalette && (
              <div className="dpb-panel" style={{ background: "#fffaf5", borderColor: "#fed7aa" }}>
                <div style={{ fontWeight: 800, fontSize: "0.9rem", color: "#9a3412", marginBottom: 10 }}>
                  ✨ Choose a Section Type to Add to {activePage.titleEn}:
                </div>
                <div className="dpb-type-picker">
                  {SECTION_TYPES.map((st) => (
                    <button
                      key={st.type}
                      type="button"
                      className="dpb-type-card"
                      onClick={() => handleAddSection(st.type)}
                    >
                      <div style={{ fontSize: "1.3rem", marginBottom: 4 }}>{st.icon}</div>
                      <div style={{ fontWeight: 800, fontSize: "0.86rem", color: "#0f2d3a" }}>{st.label}</div>
                      <div style={{ fontSize: "0.74rem", color: "#64748b", marginTop: 3, lineHeight: 1.4 }}>
                        {st.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 1: VISUAL SECTIONS EDITOR */}
            {studioTab === "sections" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {(activePage.sections || []).length === 0 ? (
                  <div className="dpb-panel" style={{ textAlign: "center", padding: 36 }}>
                    <div style={{ fontSize: "2.2rem", marginBottom: 8 }}>🧩</div>
                    <h3 style={{ margin: "0 0 6px" }}>No Sections Yet</h3>
                    <p style={{ margin: "0 0 14px", color: "#64748b", fontSize: "0.88rem" }}>
                      Click <strong>➕ Add Section</strong> to add a Hero Banner, Rich Text, Image Split, Cards, Stats, Video, PDFs, Timeline, or CTA!
                    </p>
                    <button type="button" className="dpb-btn dpb-btn-primary" onClick={() => setShowAddPalette(true)}>
                      ➕ Add First Section
                    </button>
                  </div>
                ) : (
                  (activePage.sections || []).map((sec, idx) => {
                    const meta = SECTION_TYPES.find((t) => t.type === sec.type) || SECTION_TYPES[0];
                    const isOpen = openSecId === sec.id;
                    const summaryTitle =
                      sec.titleEn || sec.headingEn || sec.badgeEn || meta.label;

                    return (
                      <div key={sec.id} className={`dpb-sec-editor-card${isOpen ? " is-open" : ""}`}>
                        <div
                          className="dpb-sec-editor-head"
                          onClick={() => setOpenSecId(isOpen ? "" : sec.id)}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                            <span
                              style={{
                                fontSize: "0.72rem",
                                fontWeight: 800,
                                padding: "3px 8px",
                                borderRadius: 6,
                                background: "#e2e8f0",
                                color: "#0f2d3a"
                              }}
                            >
                              #{idx + 1} {meta.icon} {meta.label}
                            </span>
                            <strong style={{ fontSize: "0.88rem", color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {summaryTitle}
                            </strong>
                            {sec.tabGroup && (
                              <span style={{ fontSize: "0.7rem", padding: "2px 7px", borderRadius: 999, background: "#e0e7ff", color: "#3730a3", fontWeight: 700 }}>
                                Tab: {sec.tabGroup}
                              </span>
                            )}
                            {sec.visible === false && (
                              <span style={{ fontSize: "0.7rem", padding: "2px 7px", borderRadius: 999, background: "#fee2e2", color: "#991b1b", fontWeight: 700 }}>
                                Hidden
                              </span>
                            )}
                          </div>

                          <div style={{ display: "flex", gap: 5, alignItems: "center" }} onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="dpb-mini-btn"
                              onClick={() => handleAutoTranslateSection(sec)}
                              disabled={translatingKey === sec.id}
                              title="Auto-translate English fields to Gujarati"
                            >
                              {translatingKey === sec.id ? "⏳..." : "🌐 EN→ગુજ"}
                            </button>
                            <button
                              type="button"
                              className="dpb-mini-btn"
                              disabled={idx === 0}
                              onClick={() => handleMoveSection(sec.id, -1)}
                              title="Move section up"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="dpb-mini-btn"
                              disabled={idx === (activePage.sections || []).length - 1}
                              onClick={() => handleMoveSection(sec.id, 1)}
                              title="Move section down"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="dpb-mini-btn"
                              onClick={() => handleDuplicateSection(sec)}
                              title="Duplicate section"
                            >
                              📋
                            </button>
                            <button
                              type="button"
                              className="dpb-mini-btn"
                              onClick={() => updateSection(sec.id, { visible: sec.visible === false })}
                              title="Show / Hide section"
                            >
                              {sec.visible === false ? "🙈 Show" : "👁️"}
                            </button>
                            <button
                              type="button"
                              className="dpb-mini-btn"
                              style={{ color: "#b91c1c" }}
                              onClick={() => handleDeleteSection(sec.id)}
                              title="Delete section"
                            >
                              🗑️
                            </button>
                            <button
                              type="button"
                              className="dpb-mini-btn"
                              style={{
                                background: isOpen ? "#0f2d3a" : "#f1f5f9",
                                color: isOpen ? "#ffffff" : "#0f2d3a",
                                borderColor: isOpen ? "#0f2d3a" : "#cbd5e1",
                                padding: "4px 9px"
                              }}
                              onClick={() => setOpenSecId(isOpen ? "" : sec.id)}
                              title={isOpen ? "Collapse section" : "Expand section to edit"}
                            >
                              {isOpen ? "▲ Collapse" : "▼ Edit"}
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="dpb-sec-editor-body">
                            {/* COMMON LAYOUT & THEME CONTROLS */}
                            <div className="dpb-form-row" style={{ background: "#f8fafc", padding: 10, borderRadius: 10 }}>
                              <div className="dpb-field">
                                <label>Background Theme</label>
                                <select
                                  className="dpb-select"
                                  value={sec.theme || "white"}
                                  onChange={(e) => updateSection(sec.id, { theme: e.target.value })}
                                >
                                  {SECTION_THEMES.map((th) => (
                                    <option key={th.id} value={th.id}>
                                      {th.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="dpb-field">
                                <label>Spacing / Padding</label>
                                <select
                                  className="dpb-select"
                                  value={sec.padding || "normal"}
                                  onChange={(e) => updateSection(sec.id, { padding: e.target.value })}
                                >
                                  <option value="compact">Compact</option>
                                  <option value="normal">Normal</option>
                                  <option value="spacious">Spacious</option>
                                </select>
                              </div>
                              <div className="dpb-field">
                                <label>Text Alignment</label>
                                <select
                                  className="dpb-select"
                                  value={sec.align || "left"}
                                  onChange={(e) => updateSection(sec.id, { align: e.target.value })}
                                >
                                  <option value="left">Left Aligned</option>
                                  <option value="center">Centered</option>
                                </select>
                              </div>
                              <div className="dpb-field">
                                <label>Sub-Tab Name (Optional EN / GU)</label>
                                <div style={{ display: "flex", gap: 5 }}>
                                  <input
                                    type="text"
                                    className="dpb-input"
                                    value={sec.tabGroup || ""}
                                    onChange={(e) => updateSection(sec.id, { tabGroup: e.target.value })}
                                    placeholder="e.g. Overview"
                                  />
                                  <input
                                    type="text"
                                    className="dpb-input"
                                    value={sec.tabGroupGu || ""}
                                    onChange={(e) => updateSection(sec.id, { tabGroupGu: e.target.value })}
                                    placeholder="ગુજરાતી ટેબ"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* 1. HERO EDITOR */}
                            {sec.type === "hero" && (
                              <>
                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Hero Layout Style</label>
                                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                      <select
                                        className="dpb-select"
                                        style={{ flex: "1 1 210px" }}
                                        value={sec.layout || "centered"}
                                        onChange={(e) => {
                                          const nextLayout = e.target.value;
                                          if (nextLayout === "freehand" && !sec.freehandPos) {
                                            updateSection(sec.id, {
                                              layout: "freehand",
                                              freehandHeight: sec.freehandHeight || 330,
                                              freehandPos: JSON.parse(
                                                JSON.stringify(FREEHAND_PRESETS.centered_stack.pos)
                                              )
                                            });
                                          } else {
                                            updateSection(sec.id, { layout: nextLayout });
                                          }
                                        }}
                                      >
                                        <option value="freehand">✋ Freehand Drag &amp; Position (Move Elements Anywhere)</option>
                                        <option value="centered">Centered Clean Hero</option>
                                        <option value="cover">Full-Width Background Cover Image</option>
                                        <option value="split_right">Split — Text Left + Image Right</option>
                                        <option value="split_left">Split — Image Left + Text Right</option>
                                      </select>
                                      {sec.layout !== "freehand" && (
                                        <button
                                          type="button"
                                          className="dpb-btn dpb-btn-primary"
                                          style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                                          onClick={() =>
                                            updateSection(sec.id, {
                                              layout: "freehand",
                                              freehandHeight: sec.freehandHeight || 330,
                                              freehandPos:
                                                sec.freehandPos ||
                                                JSON.parse(JSON.stringify(FREEHAND_PRESETS.centered_stack.pos))
                                            })
                                          }
                                        >
                                          ✋ Freehand Drag Mode
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <div className="dpb-field">
                                    <label>Top Badge (EN / ગુજરાતી)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        value={sec.badgeEn || ""}
                                        onChange={(e) => updateSection(sec.id, { badgeEn: e.target.value })}
                                        placeholder="Badge EN"
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        value={sec.badgeGu || ""}
                                        onChange={(e) => updateSection(sec.id, { badgeGu: e.target.value })}
                                        placeholder="Badge GU"
                                      />
                                    </div>
                                  </div>
                                </div>

                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Hero Heading (English)</label>
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      value={sec.titleEn || ""}
                                      onChange={(e) => updateSection(sec.id, { titleEn: e.target.value })}
                                    />
                                  </div>
                                  <div className="dpb-field">
                                    <label>Hero Heading (ગુજરાતી)</label>
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      value={sec.titleGu || ""}
                                      onChange={(e) => updateSection(sec.id, { titleGu: e.target.value })}
                                    />
                                  </div>
                                </div>

                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Subtitle (English)</label>
                                    <textarea
                                      rows={2}
                                      className="dpb-textarea"
                                      value={sec.subtitleEn || ""}
                                      onChange={(e) => updateSection(sec.id, { subtitleEn: e.target.value })}
                                    />
                                  </div>
                                  <div className="dpb-field">
                                    <label>Subtitle (ગુજરાતી)</label>
                                    <textarea
                                      rows={2}
                                      className="dpb-textarea"
                                      value={sec.subtitleGu || ""}
                                      onChange={(e) => updateSection(sec.id, { subtitleGu: e.target.value })}
                                    />
                                  </div>
                                </div>

                                <div
                                  className="dpb-field"
                                  style={{
                                    background: "#f8fafc",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: 12,
                                    padding: 12,
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 10
                                  }}
                                >
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                    <label style={{ margin: 0 }}>
                                      🖼️ Hero Images — Add 1 or Multiple Logos / Portraits ({(sec.imageUrl ? 1 : 0) + (sec.extraImages || []).length})
                                    </label>
                                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                      <button
                                        type="button"
                                        className="dpb-mini-btn"
                                        style={{ background: "#0f766e", color: "#fff", borderColor: "#0f766e", padding: "5px 10px" }}
                                        onClick={() => openMediaPickerForExtraHeroImage(sec)}
                                      >
                                        ➕ Add Image from Media Library
                                      </button>
                                      <label
                                        className="dpb-mini-btn"
                                        style={{ background: "#1d4ed8", color: "#fff", borderColor: "#1d4ed8", padding: "5px 10px" }}
                                      >
                                        {uploadingKey === `hero_add_${sec.id}` ? "⏳ Uploading..." : "📤 Upload Another Image"}
                                        <input
                                          type="file"
                                          accept="image/*"
                                          style={{ display: "none" }}
                                          disabled={Boolean(uploadingKey)}
                                          onChange={(e) =>
                                            handleDirectUpload(
                                              e.target.files?.[0],
                                              `hero_add_${sec.id}`,
                                              "image",
                                              (uploadedUrl) => appendHeroImageUrl(sec.id, uploadedUrl)
                                            )
                                          }
                                        />
                                      </label>
                                    </div>
                                  </div>

                                  {/* Primary Image #1 */}
                                  <div>
                                    <div style={{ fontSize: "0.73rem", fontWeight: 700, color: "#475569", marginBottom: 4 }}>
                                      Image #1 (Primary Logo / Photo)
                                    </div>
                                    {renderImageControl(sec.imageUrl, `hero_${sec.id}`, (url) =>
                                      updateSection(sec.id, { imageUrl: url })
                                    )}
                                  </div>

                                  {/* Additional Hero Images #2, #3, ... */}
                                  {(Array.isArray(sec.extraImages) ? sec.extraImages : []).map((ex, exIdx) => (
                                    <div key={ex.id || exIdx} style={{ paddingTop: 8, borderTop: "1px dashed #cbd5e1" }}>
                                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                        <span style={{ fontSize: "0.73rem", fontWeight: 700, color: "#0f766e" }}>
                                          Image #{exIdx + 2} (Freehand Draggable &amp; Resizable)
                                        </span>
                                      </div>
                                      {renderImageControl(
                                        ex.url,
                                        `hero_extra_${sec.id}_${ex.id}`,
                                        (newUrl) => {
                                          if (!newUrl) {
                                            updateSection(sec.id, {
                                              extraImages: (sec.extraImages || []).filter((it) => it.id !== ex.id)
                                            });
                                          } else {
                                            updateSection(sec.id, {
                                              extraImages: (sec.extraImages || []).map((it) =>
                                                it.id === ex.id ? { ...it, url: newUrl } : it
                                              )
                                            });
                                          }
                                        }
                                      )}
                                    </div>
                                  ))}
                                </div>

                                {sec.imageUrl && (!sec.layout || sec.layout === "centered") && (
                                  <div className="dpb-form-row">
                                    <div className="dpb-field">
                                      <label>Centered Hero Image Display Style</label>
                                      <select
                                        className="dpb-select"
                                        value={sec.heroImageShape || "portrait"}
                                        onChange={(e) => updateSection(sec.id, { heroImageShape: e.target.value })}
                                      >
                                        <option value="portrait">Portrait / Emblem Circle (124×124px)</option>
                                        <option value="card">Framed Portrait / Photo Card</option>
                                        <option value="banner">Wide Hero Banner Image</option>
                                      </select>
                                    </div>
                                  </div>
                                )}

                                {sec.imageUrl && sec.layout === "cover" && (
                                  <div className="dpb-form-row">
                                    <div className="dpb-field">
                                      <label>Cover Dark Overlay ({Math.round((sec.overlayOpacity ?? 0.6) * 100)}%)</label>
                                      <input
                                        type="range"
                                        min="0.15"
                                        max="0.9"
                                        step="0.05"
                                        value={sec.overlayOpacity ?? 0.6}
                                        onChange={(e) => updateSection(sec.id, { overlayOpacity: Number(e.target.value) })}
                                      />
                                    </div>
                                    <div className="dpb-field">
                                      <label>Cover Banner Height (px)</label>
                                      <input
                                        type="number"
                                        className="dpb-input"
                                        min={200}
                                        max={560}
                                        value={sec.minHeight || 300}
                                        onChange={(e) => updateSection(sec.id, { minHeight: Number(e.target.value) || 300 })}
                                      />
                                    </div>
                                  </div>
                                )}

                                {sec.layout === "freehand" && (
                                  <div
                                    style={{
                                      background: "#f8fafc",
                                      border: "1.5px solid #fdba74",
                                      borderRadius: 14,
                                      padding: 12,
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 10
                                    }}
                                  >
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                                      <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#0f2d3a" }}>
                                        🎯 Drag Badge, Logo, Heading &amp; Subtitle Anywhere on the Hero Canvas Below:
                                      </div>
                                      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                                        {sec.imageUrl && (
                                          <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}>
                                            <input
                                              type="checkbox"
                                              checked={Boolean(sec.freehandBgCover)}
                                              onChange={(e) =>
                                                updateSection(sec.id, { freehandBgCover: e.target.checked })
                                              }
                                            />
                                            Use image as full background cover
                                          </label>
                                        )}
                                        <select
                                          className="dpb-select"
                                          style={{ width: "auto", padding: "4px 8px", fontSize: "0.75rem" }}
                                          value={sec.freehandMobileMode || "scaled"}
                                          onChange={(e) =>
                                            updateSection(sec.id, { freehandMobileMode: e.target.value })
                                          }
                                        >
                                          <option value="scaled">📱 Mobile: Keep Exact Freehand Positions (Scaled)</option>
                                          <option value="stack">📱 Mobile: Auto-Stack Vertically on Small Phones</option>
                                        </select>
                                      </div>
                                    </div>

                                    <FreehandHeroStage
                                      sec={sec}
                                      lang={previewLang}
                                      editable
                                      onUpdate={(patch) => updateSection(sec.id, patch)}
                                      onRequestAddImage={(onAdded) =>
                                        openMediaPickerForExtraHeroImage(sec, onAdded)
                                      }
                                    />
                                  </div>
                                )}

                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Primary Button (EN / GU / Link URL)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Label EN"
                                        value={sec.primaryBtnTextEn || ""}
                                        onChange={(e) => updateSection(sec.id, { primaryBtnTextEn: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Label GU"
                                        value={sec.primaryBtnTextGu || ""}
                                        onChange={(e) => updateSection(sec.id, { primaryBtnTextGu: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="https:// or #/..."
                                        value={sec.primaryBtnUrl || ""}
                                        onChange={(e) => updateSection(sec.id, { primaryBtnUrl: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                  <div className="dpb-field">
                                    <label>Secondary Button (EN / GU / Link URL)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Label EN"
                                        value={sec.secondaryBtnTextEn || ""}
                                        onChange={(e) => updateSection(sec.id, { secondaryBtnTextEn: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Label GU"
                                        value={sec.secondaryBtnTextGu || ""}
                                        onChange={(e) => updateSection(sec.id, { secondaryBtnTextGu: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="https:// or #/..."
                                        value={sec.secondaryBtnUrl || ""}
                                        onChange={(e) => updateSection(sec.id, { secondaryBtnUrl: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                </div>
                              </>
                            )}

                            {/* COMMON SECTION HEADING FOR NON-HERO SECTIONS */}
                            {sec.type !== "hero" && sec.type !== "cta" && (
                              <div className="dpb-form-row">
                                <div className="dpb-field">
                                  <label>Section Heading (EN / ગુજરાતી)</label>
                                  <div style={{ display: "flex", gap: 6 }}>
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      placeholder="Heading EN"
                                      value={sec.headingEn || ""}
                                      onChange={(e) => updateSection(sec.id, { headingEn: e.target.value })}
                                    />
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      placeholder="Heading GU"
                                      value={sec.headingGu || ""}
                                      onChange={(e) => updateSection(sec.id, { headingGu: e.target.value })}
                                    />
                                  </div>
                                </div>
                                <div className="dpb-field">
                                  <label>Subheading (Optional EN / ગુજરાતી)</label>
                                  <div style={{ display: "flex", gap: 6 }}>
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      placeholder="Subheading EN"
                                      value={sec.subheadingEn || ""}
                                      onChange={(e) => updateSection(sec.id, { subheadingEn: e.target.value })}
                                    />
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      placeholder="Subheading GU"
                                      value={sec.subheadingGu || ""}
                                      onChange={(e) => updateSection(sec.id, { subheadingGu: e.target.value })}
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* 2. RICH TEXT EDITOR */}
                            {sec.type === "richtext" && (
                              <div className="dpb-form-row">
                                <div className="dpb-field">
                                  <label>Formatted Content (English)</label>
                                  <ReactQuill
                                    theme="snow"
                                    modules={QUILL_MODULES}
                                    value={sec.htmlEn || ""}
                                    onChange={(val) => updateSection(sec.id, { htmlEn: val })}
                                  />
                                </div>
                                <div className="dpb-field">
                                  <label>Formatted Content (ગુજરાતી — leave blank to reuse English)</label>
                                  <ReactQuill
                                    theme="snow"
                                    modules={QUILL_MODULES}
                                    value={sec.htmlGu || ""}
                                    onChange={(val) => updateSection(sec.id, { htmlGu: val })}
                                  />
                                </div>
                              </div>
                            )}

                            {/* 3. IMAGE + TEXT / BANNER EDITOR */}
                            {sec.type === "image_text" && (
                              <>
                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Image Position / Layout</label>
                                    <select
                                      className="dpb-select"
                                      value={sec.layout || "left"}
                                      onChange={(e) => updateSection(sec.id, { layout: e.target.value })}
                                    >
                                      <option value="left">Image Left + Text Right</option>
                                      <option value="right">Text Left + Image Right</option>
                                      <option value="top">Image Top + Text Below</option>
                                      <option value="banner">Full-Width Visual Poster / Banner</option>
                                    </select>
                                  </div>
                                  <div className="dpb-field">
                                    <label>Image Frame Ratio</label>
                                    <select
                                      className="dpb-select"
                                      value={sec.aspectRatio || "16/10"}
                                      onChange={(e) => updateSection(sec.id, { aspectRatio: e.target.value })}
                                    >
                                      <option value="auto">Natural / Original Ratio (Best for Posters)</option>
                                      <option value="16/9">Widescreen (16:9)</option>
                                      <option value="16/10">Standard Landscape (16:10)</option>
                                      <option value="4/3">Classic Photo (4:3)</option>
                                      <option value="1/1">Square (1:1)</option>
                                    </select>
                                  </div>
                                </div>

                                <div className="dpb-field">
                                  <label>Image Source</label>
                                  {renderImageControl(sec.imageUrl, `imgtxt_${sec.id}`, (url) =>
                                    updateSection(sec.id, { imageUrl: url })
                                  )}
                                </div>

                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Title (EN / ગુજરાતી)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Title EN"
                                        value={sec.titleEn || ""}
                                        onChange={(e) => updateSection(sec.id, { titleEn: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Title GU"
                                        value={sec.titleGu || ""}
                                        onChange={(e) => updateSection(sec.id, { titleGu: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                  <div className="dpb-field">
                                    <label>Caption (Optional EN / GU)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Caption EN"
                                        value={sec.captionEn || ""}
                                        onChange={(e) => updateSection(sec.id, { captionEn: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Caption GU"
                                        value={sec.captionGu || ""}
                                        onChange={(e) => updateSection(sec.id, { captionGu: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                </div>

                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Paragraph Text (English)</label>
                                    <textarea
                                      rows={3}
                                      className="dpb-textarea"
                                      value={sec.bodyEn || ""}
                                      onChange={(e) => updateSection(sec.id, { bodyEn: e.target.value })}
                                    />
                                  </div>
                                  <div className="dpb-field">
                                    <label>Paragraph Text (ગુજરાતી)</label>
                                    <textarea
                                      rows={3}
                                      className="dpb-textarea"
                                      value={sec.bodyGu || ""}
                                      onChange={(e) => updateSection(sec.id, { bodyGu: e.target.value })}
                                    />
                                  </div>
                                </div>

                                <div className="dpb-field">
                                  <label>Optional Action Button (EN / GU / Link URL)</label>
                                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      style={{ flex: 1 }}
                                      placeholder="Button EN"
                                      value={sec.btnTextEn || ""}
                                      onChange={(e) => updateSection(sec.id, { btnTextEn: e.target.value })}
                                    />
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      style={{ flex: 1 }}
                                      placeholder="Button GU"
                                      value={sec.btnTextGu || ""}
                                      onChange={(e) => updateSection(sec.id, { btnTextGu: e.target.value })}
                                    />
                                    <input
                                      type="text"
                                      className="dpb-input"
                                      style={{ flex: 2 }}
                                      placeholder="https:// or #/..."
                                      value={sec.btnUrl || ""}
                                      onChange={(e) => updateSection(sec.id, { btnUrl: e.target.value })}
                                    />
                                  </div>
                                </div>
                              </>
                            )}

                            {/* 4. CARDS GRID EDITOR */}
                            {sec.type === "cards" && (
                              <>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                                  <div className="dpb-field" style={{ width: 200 }}>
                                    <label>Columns per Row</label>
                                    <select
                                      className="dpb-select"
                                      value={sec.columns || 2}
                                      onChange={(e) => updateSection(sec.id, { columns: Number(e.target.value) })}
                                    >
                                      <option value={1}>1 Column (Full Width)</option>
                                      <option value={2}>2 Columns</option>
                                      <option value={3}>3 Columns</option>
                                      <option value={4}>4 Columns</option>
                                    </select>
                                  </div>
                                  <button
                                    type="button"
                                    className="dpb-btn dpb-btn-outline"
                                    onClick={() =>
                                      updateSection(sec.id, {
                                        items: [
                                          ...(sec.items || []),
                                          {
                                            id: `crd_${Date.now()}`,
                                            icon: "✨",
                                            imageUrl: "",
                                            titleEn: "New Card",
                                            titleGu: "નવું કાર્ડ",
                                            descEn: "",
                                            descGu: "",
                                            bulletsEn: [],
                                            bulletsGu: [],
                                            btnTextEn: "",
                                            btnTextGu: "",
                                            btnUrl: ""
                                          }
                                        ]
                                      })
                                    }
                                  >
                                    + Add Card
                                  </button>
                                </div>

                                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                  {(sec.items || []).map((crd, cIdx) => {
                                    const patchCard = (p) =>
                                      updateSection(sec.id, {
                                        items: (sec.items || []).map((x, i) => (i === cIdx ? { ...x, ...p } : x))
                                      });
                                    return (
                                      <div
                                        key={crd.id || cIdx}
                                        style={{ border: "1px solid #e2e8f0", borderRadius: 11, padding: 12, background: "#fafafa", display: "flex", flexDirection: "column", gap: 8 }}
                                      >
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                          <strong style={{ fontSize: "0.8rem", color: "#0f2d3a" }}>Card #{cIdx + 1}</strong>
                                          <button
                                            type="button"
                                            className="dpb-mini-btn"
                                            style={{ color: "#b91c1c" }}
                                            onClick={() =>
                                              updateSection(sec.id, {
                                                items: (sec.items || []).filter((_, i) => i !== cIdx)
                                              })
                                            }
                                          >
                                            🗑️ Remove Card
                                          </button>
                                        </div>
                                        <div className="dpb-form-row">
                                          <div className="dpb-field" style={{ maxWidth: 110 }}>
                                            <label>Emoji Icon</label>
                                            <input
                                              type="text"
                                              className="dpb-input"
                                              value={crd.icon || ""}
                                              onChange={(e) => patchCard({ icon: e.target.value })}
                                            />
                                          </div>
                                          <div className="dpb-field">
                                            <label>Title (EN / ગુજરાતી)</label>
                                            <div style={{ display: "flex", gap: 6 }}>
                                              <input
                                                type="text"
                                                className="dpb-input"
                                                placeholder="Title EN"
                                                value={crd.titleEn || ""}
                                                onChange={(e) => patchCard({ titleEn: e.target.value })}
                                              />
                                              <input
                                                type="text"
                                                className="dpb-input"
                                                placeholder="Title GU"
                                                value={crd.titleGu || ""}
                                                onChange={(e) => patchCard({ titleGu: e.target.value })}
                                              />
                                            </div>
                                          </div>
                                        </div>
                                        <div className="dpb-field">
                                          <label>Optional Card Photo (replaces icon if set)</label>
                                          {renderImageControl(crd.imageUrl, `crd_${crd.id || cIdx}`, (url) =>
                                            patchCard({ imageUrl: url })
                                          )}
                                        </div>
                                        <div className="dpb-form-row">
                                          <div className="dpb-field">
                                            <label>Description (EN)</label>
                                            <textarea
                                              rows={2}
                                              className="dpb-textarea"
                                              value={crd.descEn || ""}
                                              onChange={(e) => patchCard({ descEn: e.target.value })}
                                            />
                                          </div>
                                          <div className="dpb-field">
                                            <label>Description (ગુજરાતી)</label>
                                            <textarea
                                              rows={2}
                                              className="dpb-textarea"
                                              value={crd.descGu || ""}
                                              onChange={(e) => patchCard({ descGu: e.target.value })}
                                            />
                                          </div>
                                        </div>
                                        <div className="dpb-form-row">
                                          <div className="dpb-field">
                                            <label>Bullet Points EN (one per line)</label>
                                            <textarea
                                              rows={2}
                                              className="dpb-textarea"
                                              value={(crd.bulletsEn || []).join("\n")}
                                              onChange={(e) => patchCard({ bulletsEn: e.target.value.split("\n") })}
                                            />
                                          </div>
                                          <div className="dpb-field">
                                            <label>Bullet Points ગુજરાતી (one per line)</label>
                                            <textarea
                                              rows={2}
                                              className="dpb-textarea"
                                              value={(crd.bulletsGu || []).join("\n")}
                                              onChange={(e) => patchCard({ bulletsGu: e.target.value.split("\n") })}
                                            />
                                          </div>
                                        </div>
                                        <div className="dpb-field">
                                          <label>Optional Card Button (EN / GU / URL)</label>
                                          <div style={{ display: "flex", gap: 6 }}>
                                            <input
                                              type="text"
                                              className="dpb-input"
                                              placeholder="Label EN"
                                              value={crd.btnTextEn || ""}
                                              onChange={(e) => patchCard({ btnTextEn: e.target.value })}
                                            />
                                            <input
                                              type="text"
                                              className="dpb-input"
                                              placeholder="Label GU"
                                              value={crd.btnTextGu || ""}
                                              onChange={(e) => patchCard({ btnTextGu: e.target.value })}
                                            />
                                            <input
                                              type="text"
                                              className="dpb-input"
                                              placeholder="https:// or #/..."
                                              value={crd.btnUrl || ""}
                                              onChange={(e) => patchCard({ btnUrl: e.target.value })}
                                            />
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            )}

                            {/* 5. STATS EDITOR */}
                            {sec.type === "stats" && (
                              <>
                                <div>
                                  <button
                                    type="button"
                                    className="dpb-btn dpb-btn-outline"
                                    onClick={() =>
                                      updateSection(sec.id, {
                                        items: [
                                          ...(sec.items || []),
                                          { id: `st_${Date.now()}`, icon: "⭐", value: "100+", labelEn: "Label", labelGu: "લેબલ" }
                                        ]
                                      })
                                    }
                                  >
                                    + Add Stat Counter
                                  </button>
                                </div>
                                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                  {(sec.items || []).map((st, sIdx) => {
                                    const patchStat = (p) =>
                                      updateSection(sec.id, {
                                        items: (sec.items || []).map((x, i) => (i === sIdx ? { ...x, ...p } : x))
                                      });
                                    return (
                                      <div key={st.id || sIdx} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                        <input
                                          type="text"
                                          className="dpb-input"
                                          style={{ width: 64 }}
                                          value={st.icon || ""}
                                          onChange={(e) => patchStat({ icon: e.target.value })}
                                          placeholder="Icon"
                                        />
                                        <input
                                          type="text"
                                          className="dpb-input"
                                          style={{ width: 120, fontWeight: 800 }}
                                          value={st.value || ""}
                                          onChange={(e) => patchStat({ value: e.target.value })}
                                          placeholder="500+"
                                        />
                                        <input
                                          type="text"
                                          className="dpb-input"
                                          style={{ flex: 1 }}
                                          value={st.labelEn || ""}
                                          onChange={(e) => patchStat({ labelEn: e.target.value })}
                                          placeholder="Label EN"
                                        />
                                        <input
                                          type="text"
                                          className="dpb-input"
                                          style={{ flex: 1 }}
                                          value={st.labelGu || ""}
                                          onChange={(e) => patchStat({ labelGu: e.target.value })}
                                          placeholder="Label GU"
                                        />
                                        <button
                                          type="button"
                                          className="dpb-mini-btn"
                                          style={{ color: "#b91c1c" }}
                                          onClick={() =>
                                            updateSection(sec.id, {
                                              items: (sec.items || []).filter((_, i) => i !== sIdx)
                                            })
                                          }
                                        >
                                          🗑️
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            )}

                            {/* 6. MEDIA SHOWCASE EDITOR */}
                            {sec.type === "media_showcase" && (
                              <>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                  <div className="dpb-field" style={{ width: 180 }}>
                                    <label>Grid Columns</label>
                                    <select
                                      className="dpb-select"
                                      value={sec.columns || 3}
                                      onChange={(e) => updateSection(sec.id, { columns: Number(e.target.value) })}
                                    >
                                      <option value={1}>1 Column</option>
                                      <option value={2}>2 Columns</option>
                                      <option value={3}>3 Columns</option>
                                      <option value={4}>4 Columns</option>
                                    </select>
                                  </div>
                                  <button
                                    type="button"
                                    className="dpb-btn dpb-btn-outline"
                                    onClick={() =>
                                      updateSection(sec.id, {
                                        items: [
                                          ...(sec.items || []),
                                          { id: `med_${Date.now()}`, mediaType: "image", url: "", titleEn: "", titleGu: "" }
                                        ]
                                      })
                                    }
                                  >
                                    + Add Photo / YouTube Video
                                  </button>
                                </div>
                                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                  {(sec.items || []).map((m, mIdx) => {
                                    const patchMed = (p) =>
                                      updateSection(sec.id, {
                                        items: (sec.items || []).map((x, i) => (i === mIdx ? { ...x, ...p } : x))
                                      });
                                    return (
                                      <div key={m.id || mIdx} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 10, background: "#fafafa", display: "flex", flexDirection: "column", gap: 8 }}>
                                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                                          <select
                                            className="dpb-select"
                                            style={{ width: 150 }}
                                            value={m.mediaType || "image"}
                                            onChange={(e) => patchMed({ mediaType: e.target.value })}
                                          >
                                            <option value="image">🖼️ Photo</option>
                                            <option value="youtube">▶️ YouTube Video</option>
                                          </select>
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="Caption EN"
                                            value={m.titleEn || ""}
                                            onChange={(e) => patchMed({ titleEn: e.target.value })}
                                          />
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="Caption GU"
                                            value={m.titleGu || ""}
                                            onChange={(e) => patchMed({ titleGu: e.target.value })}
                                          />
                                          <button
                                            type="button"
                                            className="dpb-mini-btn"
                                            style={{ color: "#b91c1c" }}
                                            onClick={() =>
                                              updateSection(sec.id, {
                                                items: (sec.items || []).filter((_, i) => i !== mIdx)
                                              })
                                            }
                                          >
                                            🗑️
                                          </button>
                                        </div>
                                        {m.mediaType === "youtube" ? (
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            placeholder="Paste YouTube link (e.g. https://www.youtube.com/watch?v=...)"
                                            value={m.url || ""}
                                            onChange={(e) => patchMed({ url: e.target.value })}
                                          />
                                        ) : (
                                          renderImageControl(m.url, `med_${m.id || mIdx}`, (url) => patchMed({ url }))
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            )}

                            {/* 7. DOCUMENTS / PDF DOWNLOADS EDITOR */}
                            {sec.type === "documents" && (
                              <>
                                <div>
                                  <button
                                    type="button"
                                    className="dpb-btn dpb-btn-outline"
                                    onClick={() =>
                                      updateSection(sec.id, {
                                        items: [
                                          ...(sec.items || []),
                                          {
                                            id: `doc_${Date.now()}`,
                                            titleEn: "Document Title",
                                            titleGu: "દસ્તાવેજનું નામ",
                                            descEn: "",
                                            descGu: "",
                                            date: new Date().toISOString().slice(0, 10),
                                            fileUrl: ""
                                          }
                                        ]
                                      })
                                    }
                                  >
                                    + Add PDF / Document
                                  </button>
                                </div>
                                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                  {(sec.items || []).map((doc, dIdx) => {
                                    const patchDoc = (p) =>
                                      updateSection(sec.id, {
                                        items: (sec.items || []).map((x, i) => (i === dIdx ? { ...x, ...p } : x))
                                      });
                                    const upKey = `pdf_${doc.id || dIdx}`;
                                    return (
                                      <div key={doc.id || dIdx} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 10, background: "#fafafa", display: "flex", flexDirection: "column", gap: 8 }}>
                                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="Title EN"
                                            value={doc.titleEn || ""}
                                            onChange={(e) => patchDoc({ titleEn: e.target.value })}
                                          />
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="Title GU"
                                            value={doc.titleGu || ""}
                                            onChange={(e) => patchDoc({ titleGu: e.target.value })}
                                          />
                                          <input
                                            type="date"
                                            className="dpb-input"
                                            style={{ width: 145 }}
                                            value={doc.date || ""}
                                            onChange={(e) => patchDoc({ date: e.target.value })}
                                          />
                                          <button
                                            type="button"
                                            className="dpb-mini-btn"
                                            style={{ color: "#b91c1c" }}
                                            onClick={() =>
                                              updateSection(sec.id, {
                                                items: (sec.items || []).filter((_, i) => i !== dIdx)
                                              })
                                            }
                                          >
                                            🗑️
                                          </button>
                                        </div>
                                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="Short description EN"
                                            value={doc.descEn || ""}
                                            onChange={(e) => patchDoc({ descEn: e.target.value })}
                                          />
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="Short description GU"
                                            value={doc.descGu || ""}
                                            onChange={(e) => patchDoc({ descGu: e.target.value })}
                                          />
                                        </div>
                                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="PDF / Google Drive URL or click Upload PDF..."
                                            value={doc.fileUrl || ""}
                                            onChange={(e) => patchDoc({ fileUrl: e.target.value })}
                                          />
                                          <label
                                            className="dpb-mini-btn"
                                            style={{ background: "#fef2f2", borderColor: "#fca5a5", color: "#b91c1c", padding: "6px 11px" }}
                                          >
                                            {uploadingKey === upKey ? "⏳ Uploading PDF..." : "📤 Upload PDF to Drive"}
                                            <input
                                              type="file"
                                              accept=".pdf,.doc,.docx,application/pdf"
                                              style={{ display: "none" }}
                                              disabled={Boolean(uploadingKey)}
                                              onChange={(e) =>
                                                handleDirectUpload(e.target.files?.[0], upKey, "pdf", (url) =>
                                                  patchDoc({ fileUrl: url })
                                                )
                                              }
                                            />
                                          </label>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            )}

                            {/* 8. TIMELINE OR FAQ ACCORDION EDITOR */}
                            {sec.type === "timeline_faq" && (
                              <>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                  <div className="dpb-field" style={{ width: 230 }}>
                                    <label>Display Style</label>
                                    <select
                                      className="dpb-select"
                                      value={sec.mode || "timeline"}
                                      onChange={(e) => updateSection(sec.id, { mode: e.target.value })}
                                    >
                                      <option value="timeline">⏳ Vertical Timeline / Milestones</option>
                                      <option value="faq">❓ Expandable FAQ Accordion</option>
                                    </select>
                                  </div>
                                  <button
                                    type="button"
                                    className="dpb-btn dpb-btn-outline"
                                    onClick={() =>
                                      updateSection(sec.id, {
                                        items: [
                                          ...(sec.items || []),
                                          {
                                            id: `tf_${Date.now()}`,
                                            tag: sec.mode === "faq" ? "" : "Year / Step",
                                            titleEn: "Title / Question",
                                            titleGu: "શીર્ષક / પ્રશ્ન",
                                            descEn: "Details / Answer",
                                            descGu: "વિગત / જવાબ"
                                          }
                                        ]
                                      })
                                    }
                                  >
                                    + Add Item
                                  </button>
                                </div>
                                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                  {(sec.items || []).map((it, tIdx) => {
                                    const patchIt = (p) =>
                                      updateSection(sec.id, {
                                        items: (sec.items || []).map((x, i) => (i === tIdx ? { ...x, ...p } : x))
                                      });
                                    return (
                                      <div key={it.id || tIdx} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 10, background: "#fafafa", display: "flex", flexDirection: "column", gap: 6 }}>
                                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                          {sec.mode !== "faq" && (
                                            <input
                                              type="text"
                                              className="dpb-input"
                                              style={{ width: 120 }}
                                              placeholder="Year / Step"
                                              value={it.tag || ""}
                                              onChange={(e) => patchIt({ tag: e.target.value })}
                                            />
                                          )}
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="Heading / Question EN"
                                            value={it.titleEn || ""}
                                            onChange={(e) => patchIt({ titleEn: e.target.value })}
                                          />
                                          <input
                                            type="text"
                                            className="dpb-input"
                                            style={{ flex: 1 }}
                                            placeholder="Heading / Question GU"
                                            value={it.titleGu || ""}
                                            onChange={(e) => patchIt({ titleGu: e.target.value })}
                                          />
                                          <button
                                            type="button"
                                            className="dpb-mini-btn"
                                            style={{ color: "#b91c1c" }}
                                            onClick={() =>
                                              updateSection(sec.id, {
                                                items: (sec.items || []).filter((_, i) => i !== tIdx)
                                              })
                                            }
                                          >
                                            🗑️
                                          </button>
                                        </div>
                                        <div className="dpb-form-row">
                                          <textarea
                                            rows={2}
                                            className="dpb-textarea"
                                            placeholder="Details / Answer EN"
                                            value={it.descEn || ""}
                                            onChange={(e) => patchIt({ descEn: e.target.value })}
                                          />
                                          <textarea
                                            rows={2}
                                            className="dpb-textarea"
                                            placeholder="Details / Answer GU"
                                            value={it.descGu || ""}
                                            onChange={(e) => patchIt({ descGu: e.target.value })}
                                          />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            )}

                            {/* 9. CTA / WHATSAPP BANNER EDITOR */}
                            {sec.type === "cta" && (
                              <>
                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Banner Heading (EN / ગુજરાતી)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Heading EN"
                                        value={sec.titleEn || ""}
                                        onChange={(e) => updateSection(sec.id, { titleEn: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Heading GU"
                                        value={sec.titleGu || ""}
                                        onChange={(e) => updateSection(sec.id, { titleGu: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                  <div className="dpb-field">
                                    <label>Subtitle (EN / ગુજરાતી)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Subtitle EN"
                                        value={sec.subtitleEn || ""}
                                        onChange={(e) => updateSection(sec.id, { subtitleEn: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Subtitle GU"
                                        value={sec.subtitleGu || ""}
                                        onChange={(e) => updateSection(sec.id, { subtitleGu: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                </div>
                                <div className="dpb-form-row">
                                  <div className="dpb-field">
                                    <label>Action / Registration Link Button (EN / GU / URL)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Button EN"
                                        value={sec.primaryBtnTextEn || ""}
                                        onChange={(e) => updateSection(sec.id, { primaryBtnTextEn: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Button GU"
                                        value={sec.primaryBtnTextGu || ""}
                                        onChange={(e) => updateSection(sec.id, { primaryBtnTextGu: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="https://forms.gle/... or #/..."
                                        value={sec.primaryBtnUrl || ""}
                                        onChange={(e) => updateSection(sec.id, { primaryBtnUrl: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                  <div className="dpb-field">
                                    <label>Optional 1-Click WhatsApp Contact (Number &amp; Message)</label>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        style={{ maxWidth: 155 }}
                                        placeholder="9198XXXXXXXX"
                                        value={sec.whatsappPhone || ""}
                                        onChange={(e) => updateSection(sec.id, { whatsappPhone: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="dpb-input"
                                        placeholder="Pre-filled WhatsApp greeting"
                                        value={sec.whatsappMessage || ""}
                                        onChange={(e) => updateSection(sec.id, { whatsappMessage: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                </div>
                              </>
                            )}

                            {/* SECTION CARD ACTION FOOTER: COLLAPSE + PREVIEW + SAVE & PUBLISH */}
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: 10,
                                flexWrap: "wrap",
                                paddingTop: 12,
                                marginTop: 4,
                                borderTop: "1px dashed #cbd5e1"
                              }}
                            >
                              <button
                                type="button"
                                className="dpb-btn dpb-btn-outline"
                                onClick={() => setOpenSecId("")}
                              >
                                ▲ Collapse Section
                              </button>
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                <button
                                  type="button"
                                  className="dpb-btn dpb-btn-outline"
                                  onClick={() => setStudioTab("preview")}
                                >
                                  👁️ Live Preview
                                </button>
                                <button
                                  type="button"
                                  className="dpb-btn dpb-btn-primary"
                                  onClick={() => handleSaveAll()}
                                  disabled={saving}
                                >
                                  {saving ? "⏳ Saving..." : "💾 Save & Publish"}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 2: LIVE REAL-TIME PREVIEW */}
            {studioTab === "preview" && (
              <div className="dpb-panel" style={{ padding: 12, background: "#f1f5f9" }}>
                <DynamicPageRenderer
                  previewPage={activePage}
                  lang={previewLang}
                  onUpdateSection={(secId, patch) => updateSection(secId, patch)}
                  onRequestAddHeroImage={(heroSec, onAdded) =>
                    openMediaPickerForExtraHeroImage(heroSec, onAdded)
                  }
                />
              </div>
            )}

            {/* TAB 3: PAGE & LEFT SIDEBAR MENU SETTINGS */}
            {studioTab === "settings" && (
              <div className="dpb-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <h3 style={{ margin: 0, color: "#0f2d3a" }}>⚙️ Page &amp; Left Side Panel Menu Settings</h3>

                <div className="dpb-field">
                  <label>Choose Menu Icon</label>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {PAGE_ICONS.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => updateActivePage({ icon: ic })}
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 9,
                          fontSize: "1.15rem",
                          cursor: "pointer",
                          border: activePage.icon === ic ? "2px solid #e8650a" : "1px solid #cbd5e1",
                          background: activePage.icon === ic ? "#fff7ed" : "#ffffff"
                        }}
                      >
                        {ic}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="dpb-form-row">
                  <div className="dpb-field">
                    <label>Sidebar Menu Label (English)</label>
                    <input
                      type="text"
                      className="dpb-input"
                      value={activePage.labelEn || ""}
                      onChange={(e) => updateActivePage({ labelEn: e.target.value })}
                    />
                  </div>
                  <div className="dpb-field">
                    <label>Sidebar Menu Label (ગુજરાતી)</label>
                    <input
                      type="text"
                      className="dpb-input"
                      value={activePage.labelGu || ""}
                      onChange={(e) => updateActivePage({ labelGu: e.target.value })}
                    />
                  </div>
                  <div className="dpb-field">
                    <label>Full Page Title (EN / GU)</label>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        type="text"
                        className="dpb-input"
                        value={activePage.titleEn || ""}
                        onChange={(e) => updateActivePage({ titleEn: e.target.value })}
                      />
                      <input
                        type="text"
                        className="dpb-input"
                        value={activePage.titleGu || ""}
                        onChange={(e) => updateActivePage({ titleGu: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="dpb-form-row">
                  <div className="dpb-field">
                    <label>URL Slug {activePage.isBuiltin ? "(Built-in Route)" : "(#/p/<slug>)"}</label>
                    <input
                      type="text"
                      className="dpb-input"
                      disabled={Boolean(activePage.isBuiltin)}
                      value={activePage.slug || ""}
                      onChange={(e) => updateActivePage({ slug: slugifyPageName(e.target.value) })}
                    />
                  </div>
                  <div className="dpb-field">
                    <label>Publish Status</label>
                    <select
                      className="dpb-select"
                      value={activePage.status || "published"}
                      onChange={(e) => updateActivePage({ status: e.target.value })}
                    >
                      <option value="published">✅ Published (Live to Visitors)</option>
                      <option value="draft">📝 Draft (Admins Only)</option>
                    </select>
                  </div>
                  <div className="dpb-field">
                    <label>Sidebar Menu Badge (EN / GU — blank for none)</label>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        type="text"
                        className="dpb-input"
                        placeholder="New / Active"
                        value={activePage.badgeEn ?? ""}
                        onChange={(e) => updateActivePage({ badgeEn: e.target.value })}
                      />
                      <input
                        type="text"
                        className="dpb-input"
                        placeholder="નવું / ચાલુ"
                        value={activePage.badgeGu ?? ""}
                        onChange={(e) => updateActivePage({ badgeGu: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 18, flexWrap: "wrap", paddingTop: 4 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "0.86rem", fontWeight: 700, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={activePage.showInSidebar !== false}
                      onChange={(e) => updateActivePage({ showInSidebar: e.target.checked })}
                    />
                    Show this page in Left Side Panel (Community Hub)
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "0.86rem", fontWeight: 700, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={Boolean(activePage.adminOnly)}
                      onChange={(e) => updateActivePage({ adminOnly: e.target.checked })}
                    />
                    Admin-Only Page (hide from public visitors)
                  </label>
                </div>

                <div style={{ paddingTop: 12, borderTop: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div>
                    {!activePage.isBuiltin && isFullBuilderAdmin && (
                      <button
                        type="button"
                        className="dpb-btn dpb-btn-danger"
                        onClick={() => handleDeletePage(activePage)}
                      >
                        🗑️ Delete Page Permanently
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className="dpb-btn dpb-btn-primary"
                    onClick={() => handleSaveAll()}
                    disabled={saving}
                  >
                    {saving ? "⏳ Saving..." : "💾 Save & Publish Settings"}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: MANDATORY OUR TEAM & PHOTO GALLERY LINKAGE */}
            {studioTab === "links" && (
              <PortalLinkSettings
                portalId={activePage.id}
                portalLabel={activePage.titleEn || activePage.labelEn}
                mainConfig={mainConfig}
                idToken={auth?.idToken}
                onSaved={(updatedMain) => setMainConfig(updatedMain)}
              />
            )}

            {/* TAB 5: PER-PAGE ADMIN ACCESS (2-WAY SYNCED WITH ACCESS CONTROL) */}
            {studioTab === "access" && isFullBuilderAdmin && (() => {
              const permId = getPermissionIdForPage(activePage);
              const byEmail = new Map();
              (mainConfig?.access?.roles || []).forEach((r) => {
                const em = String(r?.email || "").trim().toLowerCase();
                if (!em) return;
                if (Array.isArray(r?.permissions) && r.permissions.includes(permId)) {
                  byEmail.set(em, { email: em, synced: true });
                }
              });
              (activePage.allowedAdmins || []).forEach((a) => {
                const em = String(a?.email || a || "").trim().toLowerCase();
                if (em && !byEmail.has(em)) byEmail.set(em, { email: em, synced: false });
              });
              const currentAdmins = Array.from(byEmail.values());

              return (
                <div className="dpb-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <h3 style={{ margin: "0 0 4px", color: "#0f2d3a" }}>
                      🔐 Delegate Admin Access for {activePage.titleEn}
                    </h3>
                    <p style={{ margin: 0, fontSize: "0.84rem", color: "#64748b" }}>
                      2-way synced with <strong>Main Admin → Access Control</strong> (permission key: <code>{permId}</code>).
                    </p>
                  </div>

                  <form onSubmit={handleGrantPageAdmin} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <select
                      className="dpb-select"
                      style={{ flex: "1 1 260px" }}
                      required
                      value={delegateEmail}
                      onChange={(e) => setDelegateEmail(e.target.value)}
                    >
                      <option value="">-- Select registered user email --</option>
                      {registeredUsers.map((u) => (
                        <option key={u.email} value={u.email}>
                          {u.name ? `${u.name} (${u.email})` : u.email}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className="dpb-btn dpb-btn-primary" disabled={!delegateEmail || saving}>
                      + Grant Page Access
                    </button>
                  </form>

                  {currentAdmins.length === 0 ? (
                    <div style={{ padding: 16, borderRadius: 10, background: "#f8fafc", color: "#64748b", fontSize: "0.84rem", textAlign: "center" }}>
                      Only Super Admins and Dynamic Page Builder admins can currently edit this page.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {currentAdmins.map((adm) => (
                        <div
                          key={adm.email}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderRadius: 10, border: "1px solid #e2e8f0" }}
                        >
                          <div>
                            <strong>{adm.email}</strong>{" "}
                            <span style={{ fontSize: "0.7rem", padding: "2px 7px", borderRadius: 999, background: "#dcfce7", color: "#166534", fontWeight: 700 }}>
                              ✓ Synced with Access Control
                            </span>
                          </div>
                          <button
                            type="button"
                            className="dpb-btn dpb-btn-danger"
                            style={{ padding: "5px 10px", fontSize: "0.76rem" }}
                            onClick={() => handleRevokePageAdmin(adm.email)}
                          >
                            Revoke
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </main>
        )}
      </div>

      {/* CREATE NEW DYNAMIC PAGE MODAL */}
      {newPageOpen && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.65)", zIndex: 1200, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
          onClick={() => setNewPageOpen(false)}
        >
          <form
            className="dpb-panel"
            style={{ width: "100%", maxWidth: 480, padding: 22, display: "flex", flexDirection: "column", gap: 12 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateNewPage}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, color: "#0f2d3a" }}>➕ Create New Dynamic Community Page</h3>
              <button type="button" className="dpb-mini-btn" onClick={() => setNewPageOpen(false)}>
                ✕
              </button>
            </div>
            <div className="dpb-field">
              <label>Choose Menu Icon</label>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                {PAGE_ICONS.slice(0, 16).map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setNewIcon(ic)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 8,
                      fontSize: "1.05rem",
                      cursor: "pointer",
                      border: newIcon === ic ? "2px solid #e8650a" : "1px solid #cbd5e1",
                      background: newIcon === ic ? "#fff7ed" : "#fff"
                    }}
                  >
                    {ic}
                  </button>
                ))}
              </div>
            </div>
            <div className="dpb-field">
              <label>Page Title / Menu Name (English) *</label>
              <input
                type="text"
                className="dpb-input"
                required
                autoFocus
                placeholder="e.g. Health & Medical Aid"
                value={newTitleEn}
                onChange={(e) => setNewTitleEn(e.target.value)}
              />
            </div>
            <div className="dpb-field">
              <label>Page Title / Menu Name (ગુજરાતી — auto-translated if left blank)</label>
              <input
                type="text"
                className="dpb-input"
                placeholder="e.g. આરોગ્ય અને તબીબી સહાય"
                value={newTitleGu}
                onChange={(e) => setNewTitleGu(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              <button type="button" className="dpb-btn dpb-btn-outline" onClick={() => setNewPageOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="dpb-btn dpb-btn-primary" disabled={saving}>
                Create Page &amp; Add Sections →
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MEDIA LIBRARY PICKER MODAL */}
      {mediaPickerCb && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.7)", zIndex: 1300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
          onClick={() => setMediaPickerCb(null)}
        >
          <div
            className="dpb-panel"
            style={{ width: "100%", maxWidth: 780, maxHeight: "84vh", display: "flex", flexDirection: "column", gap: 12, padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <h3 style={{ margin: 0, color: "#0f2d3a" }}>📁 Pick Image from Central Media Library</h3>
              <button type="button" className="dpb-btn dpb-btn-outline" style={{ padding: "5px 12px" }} onClick={() => setMediaPickerCb(null)}>
                ✕ Close
              </button>
            </div>
            <input
              type="text"
              className="dpb-input"
              placeholder="🔍 Search media by name or category..."
              value={mediaSearch}
              onChange={(e) => setMediaSearch(e.target.value)}
            />
            <div style={{ overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10, paddingRight: 4 }}>
              {mediaLibraryItems.length === 0 ? (
                <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: 28, color: "#64748b" }}>
                  No media found. Use the <strong>📤 Upload</strong> button to upload directly (it auto-saves here too!).
                </div>
              ) : (
                mediaLibraryItems.map((m) => (
                  <div
                    key={m.id || m.url}
                    onClick={() => {
                      mediaPickerCb(m.url);
                      setMediaPickerCb(null);
                    }}
                    style={{ border: "1.5px solid #e2e8f0", borderRadius: 10, overflow: "hidden", cursor: "pointer", background: "#fff" }}
                  >
                    <img
                      src={normalizeMediaImageUrl(m.url)}
                      alt={m.name}
                      style={{ width: "100%", height: 105, objectFit: "cover", display: "block", background: "#f1f5f9" }}
                    />
                    <div style={{ padding: "6px 8px", fontSize: "0.75rem", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {m.name || "Image"}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
