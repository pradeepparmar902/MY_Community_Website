// Shared zero-duplication loader & saver for linking main Our Team (committees/teamItems)
// and main Photo & Video Gallery (galleryItems by tag/category) to any individual community portal page.

const API_BASE = () => import.meta.env.VITE_API_BASE_URL || "/api.php";
const LOCAL_LINKS_KEY = "trust_portal_links_v1";

export const DEFAULT_COMMITTEES = [
  "Central Working Committee (CWC)",
  "Education Committee",
  "Marriage Consultation Committee",
  "Executive Committee"
];

export const DEFAULT_PORTAL_LINK = {
  showTeam: false,
  teamCommittee: "",
  teamTitle: "",
  showGallery: false,
  galleryTags: [],
  galleryTitle: ""
};

// Normalize Google Drive image links for crisp direct rendering
export function normalizeMediaImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return trimmed;
  // Already lh3
  if (trimmed.includes("lh3.googleusercontent.com")) return trimmed;
  // Extract Drive file ID
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/uc\?(?:[^&]*&)*id=([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/thumbnail\?(?:[^&]*&)*id=([a-zA-Z0-9_-]+)/
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m && m[1]) {
      return `https://lh3.googleusercontent.com/d/${m[1]}=s1200`;
    }
  }
  return trimmed;
}

export function extractYouTubeId(url) {
  if (!url || typeof url !== "string") return "";
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return m ? m[1] : "";
}

export function getYouTubeThumb(ytId) {
  if (!ytId) return "";
  return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
}

export function extractDriveFileId(url) {
  if (!url || typeof url !== "string") return "";
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/uc\?(?:[^&]*&)*id=([a-zA-Z0-9_-]+)/,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m && m[1]) return m[1];
  }
  return "";
}

export function isVideoGalleryItem(item) {
  if (!item) return false;
  return item.type === "youtube" || item.type === "video" || Boolean(extractYouTubeId(item.url));
}

// Parse tags on a gallery item (supports both single `category` and comma-separated tags / `tags` array)
export function getGalleryItemTags(item) {
  const tagSet = new Set();
  const pushSplit = (val) => {
    if (!val || typeof val !== "string") return;
    val.split(",").forEach((part) => {
      const clean = part.trim();
      if (clean) tagSet.add(clean);
    });
  };
  if (item?.category) pushSplit(item.category);
  if (Array.isArray(item?.tags)) {
    item.tags.forEach((t) => pushSplit(String(t || "")));
  } else if (typeof item?.tags === "string") {
    pushSplit(item.tags);
  }
  return Array.from(tagSet);
}

// Read local fallback portalLinks (useful in offline/localhost mode)
function readLocalPortalLinks() {
  try {
    const raw = localStorage.getItem(LOCAL_LINKS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalPortalLinks(portalLinks) {
  try {
    localStorage.setItem(LOCAL_LINKS_KEY, JSON.stringify(portalLinks || {}));
  } catch {
    // ignore storage quota errors
  }
}

// Fetch the full main site config (`C`) from `/api.php/content/main`
export async function fetchMainSiteConfig() {
  try {
    const res = await fetch(`${API_BASE()}/content/main?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const doc = await res.json();
    let cfg = null;
    if (doc?.fields?.data?.stringValue) {
      cfg = JSON.parse(doc.fields.data.stringValue);
    } else if (doc && typeof doc === "object" && !doc.error) {
      cfg = doc;
    }
    if (cfg && typeof cfg === "object") {
      // Merge local fallback if server has no portalLinks yet
      const localLinks = readLocalPortalLinks();
      if (!cfg.portalLinks && Object.keys(localLinks).length > 0) {
        cfg.portalLinks = localLinks;
      }
      // Hydrate dynamic pages sidebar index for all visitors
      if (Array.isArray(cfg.dynamicPagesIndex) && typeof window !== "undefined") {
        window.__MMP_DYNAMIC_PAGES_INDEX__ = cfg.dynamicPagesIndex;
        try {
          const nextJson = JSON.stringify(cfg.dynamicPagesIndex);
          const prevJson = localStorage.getItem("trust_dynamic_pages_index_v1");
          if (nextJson !== prevJson) {
            localStorage.setItem("trust_dynamic_pages_index_v1", nextJson);
            window.dispatchEvent(new Event("dynamic-pages-updated"));
          }
        } catch {
          // ignore
        }
      }
      // Hydrate Left Side Panel Hide/Unhide map (`portalVisibility`) for all visitors
      if (cfg.portalVisibility && typeof cfg.portalVisibility === "object" && typeof window !== "undefined") {
        window.__MMP_PORTAL_VISIBILITY__ = cfg.portalVisibility;
        try {
          const nextVisJson = JSON.stringify(cfg.portalVisibility);
          const prevVisJson = localStorage.getItem("trust_portal_visibility_v1");
          if (nextVisJson !== prevVisJson) {
            localStorage.setItem("trust_portal_visibility_v1", nextVisJson);
            window.dispatchEvent(new Event("dynamic-pages-updated"));
          }
        } catch {
          // ignore
        }
      }
      return cfg;
    }
  } catch {
    // Fallback to localStorage cached config if available
  }
  try {
    const cachedRaw = localStorage.getItem("trust_main_content_cache");
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (parsed && typeof parsed === "object") {
        return {
          ...parsed,
          portalLinks: { ...(parsed.portalLinks || {}), ...readLocalPortalLinks() }
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    committees: DEFAULT_COMMITTEES,
    teamItems: [],
    galleryItems: [],
    portalLinks: readLocalPortalLinks()
  };
}

// Get normalized linkage config for a specific portalId (e.g. 'newspaper', 'bandharan', 'matrimony', 'election-card')
export function getPortalLinkConfig(mainConfig, portalId) {
  const raw = mainConfig?.portalLinks?.[portalId] || {};
  return {
    showTeam: Boolean(raw.showTeam && raw.teamCommittee),
    teamCommittee: String(raw.teamCommittee || "").trim(),
    teamTitle: String(raw.teamTitle || "").trim(),
    showGallery: Boolean(raw.showGallery && Array.isArray(raw.galleryTags) && raw.galleryTags.length > 0),
    galleryTags: Array.isArray(raw.galleryTags) ? raw.galleryTags.filter(Boolean) : [],
    galleryTitle: String(raw.galleryTitle || "").trim()
  };
}

// Extract available committees with member counts from mainConfig
export function getCommitteesSummary(mainConfig) {
  const items = Array.isArray(mainConfig?.teamItems) ? mainConfig.teamItems : [];
  const baseList = Array.isArray(mainConfig?.committees) && mainConfig.committees.length > 0
    ? mainConfig.committees
    : DEFAULT_COMMITTEES;
  const primaryCommittee =
    (mainConfig?.defaultCommittee && baseList.includes(mainConfig.defaultCommittee))
      ? mainConfig.defaultCommittee
      : (baseList[0] || DEFAULT_COMMITTEES[0]);

  const seen = new Set(baseList);
  items.forEach((m) => {
    if (m?.committee && !seen.has(m.committee)) seen.add(m.committee);
  });

  return Array.from(seen).map((name) => {
    const count = items.filter(
      (i) => !i.isSeparator && (i.committee || primaryCommittee) === name
    ).length;
    return { name, count };
  });
}

// Extract all unique gallery tags with photo/video counts from mainConfig
export function getGalleryTagsSummary(mainConfig) {
  const items = Array.isArray(mainConfig?.galleryItems) ? mainConfig.galleryItems : [];
  const map = new Map();
  items.forEach((item) => {
    const tags = getGalleryItemTags(item);
    const isVid = isVideoGalleryItem(item);
    tags.forEach((tag) => {
      const cur = map.get(tag) || { tag, total: 0, photos: 0, videos: 0 };
      cur.total += 1;
      if (isVid) cur.videos += 1;
      else cur.photos += 1;
      map.set(tag, cur);
    });
  });
  return Array.from(map.values()).sort((a, b) => a.tag.localeCompare(b.tag));
}

// Filter gallery items matching any of the selected tags (case-insensitive)
export function filterGalleryByTags(mainConfig, selectedTags = []) {
  const items = Array.isArray(mainConfig?.galleryItems) ? mainConfig.galleryItems : [];
  if (!Array.isArray(selectedTags) || selectedTags.length === 0) return [];
  const wanted = new Set(selectedTags.map((t) => String(t).trim().toLowerCase()).filter(Boolean));
  return items.filter((item) => {
    const tags = getGalleryItemTags(item);
    return tags.some((t) => wanted.has(t.toLowerCase()));
  });
}

// Save only `portalLinks[portalId]` into `/api.php/content/main` without losing any other site data
export async function savePortalLinkConfig(portalId, linkConfig, idToken) {
  const latest = await fetchMainSiteConfig();
  const nextPortalLinks = {
    ...(latest.portalLinks || {}),
    [portalId]: {
      showTeam: Boolean(linkConfig.showTeam),
      teamCommittee: String(linkConfig.teamCommittee || "").trim(),
      teamTitle: String(linkConfig.teamTitle || "").trim(),
      showGallery: Boolean(linkConfig.showGallery),
      galleryTags: Array.isArray(linkConfig.galleryTags)
        ? Array.from(new Set(linkConfig.galleryTags.map((t) => String(t).trim()).filter(Boolean)))
        : [],
      galleryTitle: String(linkConfig.galleryTitle || "").trim(),
      updatedAt: new Date().toISOString()
    }
  };

  // Always cache locally for immediate UX & dev fallback
  writeLocalPortalLinks(nextPortalLinks);

  const updatedMain = {
    ...latest,
    portalLinks: nextPortalLinks
  };

  if (!idToken) {
    throw new Error("Admin login required to save settings to server.");
  }

  const res = await fetch(
    `${API_BASE()}/content/main?updateMask.fieldPaths=data&updateMask.fieldPaths=savedAt`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        fields: {
          data: { stringValue: JSON.stringify(updatedMain) },
          savedAt: { timestampValue: new Date().toISOString() }
        }
      })
    }
  );

  if (!res.ok) {
    let msg = `Save failed (HTTP ${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) msg = errJson.error.message;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  return updatedMain;
}

// 2-way sync helper: grant or revoke specific permission(s) for an email in Main Admin -> Access Control (`access.roles`)
export async function syncUserPermissionInAccessControl({
  email,
  addPermissions = [],
  removePermissions = [],
  idToken
}) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) return null;
  if (!idToken) return null;

  const latest = await fetchMainSiteConfig();
  const prevRoles = Array.isArray(latest?.access?.roles) ? latest.access.roles : [];
  const toAdd = Array.isArray(addPermissions) ? addPermissions.filter(Boolean) : [];
  const toRemoveSet = new Set(Array.isArray(removePermissions) ? removePermissions.filter(Boolean) : []);

  let found = false;
  let nextRoles = prevRoles.map((r) => {
    if (String(r?.email || "").trim().toLowerCase() !== cleanEmail) return r;
    found = true;
    const currentPerms = Array.isArray(r.permissions) ? r.permissions : [];
    const filtered = currentPerms.filter((p) => !toRemoveSet.has(p));
    const merged = Array.from(new Set([...filtered, ...toAdd]));
    return { ...r, email: cleanEmail, permissions: merged };
  });

  if (!found && toAdd.length > 0) {
    nextRoles = [...nextRoles, { email: cleanEmail, permissions: Array.from(new Set(toAdd)) }];
  }

  const updatedMain = {
    ...latest,
    access: {
      ...(latest.access || {}),
      roles: nextRoles
    }
  };

  const res = await fetch(
    `${API_BASE()}/content/main?updateMask.fieldPaths=data&updateMask.fieldPaths=savedAt`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        fields: {
          data: { stringValue: JSON.stringify(updatedMain) },
          savedAt: { timestampValue: new Date().toISOString() }
        }
      })
    }
  );

  if (!res.ok) {
    let msg = `Access Control sync failed (HTTP ${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) msg = errJson.error.message;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  if (typeof window !== "undefined") {
    window.__MMP_ACCESS_ROLES__ = nextRoles;
    try {
      localStorage.setItem("trustAccessRoles", JSON.stringify(nextRoles));
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("storage"));
  }

  return updatedMain;
}

// Save Hide / Unhide state for any Community Hub Left Side Panel page into `/api.php/content/main`
export async function savePortalVisibilityToggle(portalId, isVisible, idToken) {
  if (!portalId) throw new Error("Missing portalId");
  if (!idToken) throw new Error("Admin login required");

  const latest = await fetchMainSiteConfig();
  const prevVis =
    latest?.portalVisibility && typeof latest.portalVisibility === "object"
      ? latest.portalVisibility
      : {};

  const nextVis = {
    ...prevVis,
    [portalId]: Boolean(isVisible)
  };

  // Also keep `dynamicPagesIndex` showInSidebar aligned if this is a dynamic/built-in builder page
  let nextDynIndex = latest?.dynamicPagesIndex;
  if (Array.isArray(nextDynIndex)) {
    nextDynIndex = nextDynIndex.map((entry) => {
      if (!entry) return entry;
      const entryModId = entry.isBuiltin
        ? entry.id
        : `p/${String(entry.slug || "").trim().toLowerCase()}`;
      if (entryModId === portalId) {
        return { ...entry, showInSidebar: Boolean(isVisible) };
      }
      return entry;
    });
  }

  const updatedMain = {
    ...latest,
    portalVisibility: nextVis,
    ...(Array.isArray(nextDynIndex) ? { dynamicPagesIndex: nextDynIndex } : {})
  };

  if (typeof window !== "undefined") {
    window.__MMP_PORTAL_VISIBILITY__ = nextVis;
    if (Array.isArray(nextDynIndex)) {
      window.__MMP_DYNAMIC_PAGES_INDEX__ = nextDynIndex;
    }
    try {
      localStorage.setItem("trust_portal_visibility_v1", JSON.stringify(nextVis));
      if (Array.isArray(nextDynIndex)) {
        localStorage.setItem("trust_dynamic_pages_index_v1", JSON.stringify(nextDynIndex));
      }
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("dynamic-pages-updated"));
  }

  const res = await fetch(
    `${API_BASE()}/content/main?updateMask.fieldPaths=data&updateMask.fieldPaths=savedAt`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        fields: {
          data: { stringValue: JSON.stringify(updatedMain) },
          savedAt: { timestampValue: new Date().toISOString() }
        }
      })
    }
  );

  if (!res.ok) {
    throw new Error(`Failed to save menu visibility (HTTP ${res.status})`);
  }

  return nextVis;
}
