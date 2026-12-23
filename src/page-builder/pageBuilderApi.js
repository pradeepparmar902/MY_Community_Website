import {
  fbFetchDynamicPagesStore,
  fbSaveDynamicPagesStore,
  uploadMediaBySection
} from "../CharitableTrust";
import {
  ensureMatrimonyStorageConfigLoaded,
  getStoredAccessRoles,
  getStoredAdminAuth,
  isMasterAdminEmail
} from "../matrimony/matrimonyApi";
import { fetchMainSiteConfig } from "../components/portalLinksApi";
import { COMMUNITY_SCAFFOLD_PAGES } from "../config/communityPagesConfig";

const LOCAL_STORE_KEY = "mmp_dynamic_pages_store_v1";
const LOCAL_INDEX_KEY = "trust_dynamic_pages_index_v1";
const API_BASE = () => import.meta.env.VITE_API_BASE_URL || "/api.php";

export const BUILTIN_BUILDER_PAGE_IDS = [
  "education",
  "samuh-lagan",
  "babasaheb",
  "about-meghwal"
];

export const PAGE_ICONS = [
  "📄", "🎓", "💒", "⚖️", "🏛️", "🏥", "🩺", "🌳", "🤝", "🏆",
  "📚", "💼", "🎯", "🪔", "🕉️", "🎉", "📣", "🍽️", "🚌", "🏠",
  "🇮🇳", "🌟", "💡", "🛡️", "🎭", "⚽", "🧘", "❤️"
];

export const SECTION_TYPES = [
  {
    type: "hero",
    icon: "🌟",
    label: "Hero Banner",
    desc: "Cover / split hero with background image, badge, title, subtitle & CTA buttons"
  },
  {
    type: "richtext",
    icon: "📝",
    label: "Rich Text / Article",
    desc: "MS Word-style formatted content with headings, highlights, lists & quotes"
  },
  {
    type: "image_text",
    icon: "🖼️",
    label: "Image + Text / Banner",
    desc: "Left image, Right image, Top image, or Full-width visual banner with caption"
  },
  {
    type: "cards",
    icon: "🃏",
    label: "Cards Grid (1–4 Cols)",
    desc: "Feature, program, or rule cards with icon/photo, bullets & optional link"
  },
  {
    type: "stats",
    icon: "📊",
    label: "Impact Stats / Numbers",
    desc: "Highlight key community milestones & numbers in a bold counter strip"
  },
  {
    type: "media_showcase",
    icon: "🎬",
    label: "Video & Photo Showcase",
    desc: "Embed YouTube videos or showcase curated photos with captions"
  },
  {
    type: "documents",
    icon: "📄",
    label: "PDF / Document Downloads",
    desc: "Upload or link PDFs, forms, brochures & circulars with View / Download"
  },
  {
    type: "timeline_faq",
    icon: "⏳",
    label: "Timeline or FAQ Accordion",
    desc: "Historical milestones timeline or expandable Question & Answer list"
  },
  {
    type: "cta",
    icon: "📣",
    label: "Call-to-Action / WhatsApp",
    desc: "Action banner with registration link, phone call, or 1-click WhatsApp button"
  }
];

export const SECTION_THEMES = [
  { id: "white", label: "Clean White", bg: "#ffffff", text: "#0f172a", border: "#e2e8f0" },
  { id: "cream", label: "Warm Heritage Cream", bg: "#fffaf2", text: "#1e293b", border: "#fed7aa" },
  { id: "slate", label: "Soft Slate Gray", bg: "#f8fafc", text: "#0f172a", border: "#e2e8f0" },
  { id: "teal", label: "Deep Royal Teal (Dark)", bg: "linear-gradient(135deg, #0f2d3a 0%, #164e63 100%)", text: "#ffffff", border: "#155e75", isDark: true },
  { id: "saffron", label: "Festive Saffron Glow", bg: "linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)", text: "#431407", border: "#fdba74" },
  { id: "indigo", label: "Constitutional Blue (Dark)", bg: "linear-gradient(135deg, #1e1b4b 0%, #1e3a8a 100%)", text: "#ffffff", border: "#3730a3", isDark: true }
];

export function slugifyPageName(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export function getPermissionIdForPage(page) {
  if (!page) return "page_builder";
  if (page.permissionId) return page.permissionId;
  return `dynpage_${String(page.slug || page.id || "").replace(/-/g, "_")}`;
}

export function canUserManagePageBuilder(auth, mainConfig = null) {
  if (!auth?.idToken || !auth?.email) return false;
  const email = String(auth.email).trim().toLowerCase();
  if (isMasterAdminEmail(email)) return true;
  const roles = Array.isArray(mainConfig?.access?.roles)
    ? mainConfig.access.roles
    : getStoredAccessRoles();
  const match = (roles || []).find(
    (r) => String(r?.email || "").trim().toLowerCase() === email
  );
  return Boolean(
    match &&
      Array.isArray(match.permissions) &&
      (match.permissions.includes("page_builder") || match.permissions.includes("all"))
  );
}

export function canUserEditSpecificDynamicPage(page, auth, mainConfig = null) {
  if (!auth?.idToken || !auth?.email) return false;
  if (canUserManagePageBuilder(auth, mainConfig)) return true;
  const email = String(auth.email).trim().toLowerCase();
  const permId = getPermissionIdForPage(page);
  const roles = Array.isArray(mainConfig?.access?.roles)
    ? mainConfig.access.roles
    : getStoredAccessRoles();
  const match = (roles || []).find(
    (r) => String(r?.email || "").trim().toLowerCase() === email
  );
  if (match && Array.isArray(match.permissions)) {
    if (match.permissions.includes(permId) || match.permissions.includes("all")) return true;
  }
  const pageAdmins = Array.isArray(page?.allowedAdmins) ? page.allowedAdmins : [];
  return pageAdmins.some((e) => String(e?.email || e || "").trim().toLowerCase() === email);
}

// Create a brand-new section of any of the 9 supported types
export function createDefaultSection(type = "cards") {
  const id = `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const base = {
    id,
    type,
    visible: true,
    tabGroup: "", // Optional sub-tab name on page; blank = always visible on main page flow
    tabGroupGu: "",
    theme: "white",
    padding: "normal", // 'compact' | 'normal' | 'spacious'
    align: "left" // 'left' | 'center'
  };

  switch (type) {
    case "hero":
      return {
        ...base,
        theme: "teal",
        layout: "split_right", // 'cover' | 'split_right' | 'split_left' | 'centered'
        badgeEn: "Community Initiative",
        badgeGu: "સમાજ પહેલ",
        titleEn: "Welcome to Our Community Page",
        titleGu: "અમારા સમાજ વિભાગમાં આપનું સ્વાગત છે",
        subtitleEn: "Empowering families through unity, education, and shared cultural heritage.",
        subtitleGu: "એકતા, શિક્ષણ અને સાંસ્કૃતિક વારસા દ્વારા સમાજનો સર્વાંગી વિકાસ.",
        imageUrl: "",
        overlayOpacity: 0.58,
        minHeight: 300,
        primaryBtnTextEn: "",
        primaryBtnTextGu: "",
        primaryBtnUrl: "",
        secondaryBtnTextEn: "",
        secondaryBtnTextGu: "",
        secondaryBtnUrl: ""
      };

    case "richtext":
      return {
        ...base,
        headingEn: "Section Heading",
        headingGu: "વિભાગનું શીર્ષક",
        subheadingEn: "",
        subheadingGu: "",
        htmlEn: "<p>Write your detailed information, rules, announcements, or story here...</p>",
        htmlGu: "",
        boxed: true
      };

    case "image_text":
      return {
        ...base,
        layout: "left", // 'left' | 'right' | 'top' | 'banner'
        imageUrl: "",
        imageAlt: "",
        captionEn: "",
        captionGu: "",
        imageRounded: true,
        aspectRatio: "16/10", // 'auto' | '16/9' | '16/10' | '4/3' | '1/1'
        titleEn: "Featured Highlight",
        titleGu: "મુખ્ય વિગત",
        bodyEn: "Share important context alongside a photo, poster, or banner image.",
        bodyGu: "ફોટો અથવા બેનર સાથે મહત્વપૂર્ણ માહિતી અહીં રજૂ કરો.",
        btnTextEn: "",
        btnTextGu: "",
        btnUrl: ""
      };

    case "cards":
      return {
        ...base,
        columns: 2, // 1 | 2 | 3 | 4
        headingEn: "Key Highlights",
        headingGu: "મુખ્ય મુદ્દાઓ",
        subheadingEn: "",
        subheadingGu: "",
        items: [
          {
            id: `crd_${Date.now()}_1`,
            icon: "🌟",
            imageUrl: "",
            titleEn: "Program / Highlight 1",
            titleGu: "કાર્યક્રમ / મુદ્દો ૧",
            descEn: "Brief description of this community service or initiative.",
            descGu: "આ સામાજિક સેવા અથવા પહેલની સંક્ષિપ્ત માહિતી.",
            bulletsEn: ["Key point one", "Key point two"],
            bulletsGu: ["મુખ્ય મુદ્દો ૧", "મુખ્ય મુદ્દો ૨"],
            btnTextEn: "",
            btnTextGu: "",
            btnUrl: ""
          },
          {
            id: `crd_${Date.now()}_2`,
            icon: "🤝",
            imageUrl: "",
            titleEn: "Program / Highlight 2",
            titleGu: "કાર્યક્રમ / મુદ્દો ૨",
            descEn: "How members and families can participate and benefit.",
            descGu: "સમાજના સભ્યો અને પરિવારો કેવી રીતે જોડાઈ શકે તેની વિગત.",
            bulletsEn: ["Easy participation", "Community support"],
            bulletsGu: ["સરળ નોંધણી", "સમાજ સહયોગ"],
            btnTextEn: "",
            btnTextGu: "",
            btnUrl: ""
          }
        ]
      };

    case "stats":
      return {
        ...base,
        theme: "cream",
        headingEn: "Community Impact at a Glance",
        headingGu: "સમાજ સેવાની ઝલક",
        items: [
          { id: `st_${Date.now()}_1`, icon: "🎓", value: "500+", labelEn: "Students Honored", labelGu: "સન્માનિત વિદ્યાર્થીઓ" },
          { id: `st_${Date.now()}_2`, icon: "👨‍👩‍👧‍👦", value: "1,200+", labelEn: "Families Connected", labelGu: "જોડાયેલા પરિવારો" },
          { id: `st_${Date.now()}_3`, icon: "🤝", value: "85+", labelEn: "Active Volunteers", labelGu: "સક્રિય સ્વયંસેવકો" },
          { id: `st_${Date.now()}_4`, icon: "🏛️", value: "25+ Yrs", labelEn: "Service Legacy", labelGu: "સેવા પરંપરા" }
        ]
      };

    case "media_showcase":
      return {
        ...base,
        columns: 3,
        headingEn: "Photos & Videos",
        headingGu: "ફોટો અને વિડિયો ઝલક",
        subheadingEn: "",
        subheadingGu: "",
        items: [
          {
            id: `med_${Date.now()}_1`,
            mediaType: "image", // 'image' | 'youtube'
            url: "",
            titleEn: "Event Highlight",
            titleGu: "કાર્યક્રમની ઝલક"
          }
        ]
      };

    case "documents":
      return {
        ...base,
        headingEn: "Important Forms, Circulars & PDFs",
        headingGu: "મહત્વપૂર્ણ ફોર્મ, પરિપત્રો અને PDF",
        subheadingEn: "Click to view online or download official PDF documents.",
        subheadingGu: "ઓનલાઇન જોવા અથવા ડાઉનલોડ કરવા માટે નીચે ક્લિક કરો.",
        items: [
          {
            id: `doc_${Date.now()}_1`,
            titleEn: "Application Form / Guidelines (PDF)",
            titleGu: "અરજી ફોર્મ / માર્ગદર્શિકા (PDF)",
            descEn: "Official PDF document",
            descGu: "સત્તાવાર PDF દસ્તાવેજ",
            date: new Date().toISOString().slice(0, 10),
            badge: "PDF",
            fileUrl: ""
          }
        ]
      };

    case "timeline_faq":
      return {
        ...base,
        mode: "timeline", // 'timeline' | 'faq'
        headingEn: "Milestones & Key Information",
        headingGu: "મહત્વના પડાવો અને માહિતી",
        items: [
          {
            id: `tf_${Date.now()}_1`,
            tag: "Step 1",
            titleEn: "First Milestone or Question",
            titleGu: "પ્રથમ પડાવ અથવા પ્રશ્ન",
            descEn: "Detailed explanation, historical milestone, or answer goes here.",
            descGu: "વિગતવાર માહિતી, ઐતિહાસિક પ્રસંગ અથવા જવાબ અહીં લખો."
          },
          {
            id: `tf_${Date.now()}_2`,
            tag: "Step 2",
            titleEn: "Second Milestone or Question",
            titleGu: "બીજો પડાવ અથવા પ્રશ્ન",
            descEn: "Additional details for community members.",
            descGu: "સમાજના સભ્યો માટે વધારાની માહિતી."
          }
        ]
      };

    case "cta":
    default:
      return {
        ...base,
        theme: "saffron",
        align: "center",
        titleEn: "Want to Participate or Need Assistance?",
        titleGu: "જોડાવા માંગો છો અથવા માર્ગદર્શન જોઈએ છે?",
        subtitleEn: "Reach out to our committee coordinators or register online.",
        subtitleGu: "અમારી સમિતિના સંયોજકોનો સંપર્ક કરો અથવા ઓનલાઇન નોંધણી કરો.",
        primaryBtnTextEn: "Register / Apply Now",
        primaryBtnTextGu: "અત્યારે જ નોંધણી કરો",
        primaryBtnUrl: "",
        whatsappPhone: "",
        whatsappMessage: "Jai Bhim / Namaste, I would like information regarding this community initiative."
      };
  }
}

// Convert the 4 built-in scaffold configs (Education, Samuh Lagan, Babasaheb, About Meghwal) into rich editable pages!
function buildSeedPagesFromScaffolds() {
  return BUILTIN_BUILDER_PAGE_IDS.map((id, index) => {
    const sc = COMMUNITY_SCAFFOLD_PAGES[id];
    if (!sc) return null;

    const heroTheme = id === "babasaheb" ? "indigo" : "teal";
    const sections = [
      {
        ...createDefaultSection("hero"),
        id: `seed_hero_${id}`,
        theme: heroTheme,
        layout: "centered",
        badgeEn: "Mumbai Meghwal Panchayat",
        badgeGu: "મુંબઈ મેઘવાળ પંચાયત",
        titleEn: `${sc.icon} ${sc.titleEn}`,
        titleGu: `${sc.icon} ${sc.titleGu}`,
        subtitleEn: sc.subtitleEn,
        subtitleGu: sc.subtitleGu
      },
      ...(sc.sections || []).map((tabSec, sIdx) => ({
        ...createDefaultSection("cards"),
        id: `seed_cards_${id}_${sIdx}`,
        tabGroup: tabSec.labelEn || "",
        tabGroupGu: tabSec.labelGu || "",
        columns: (tabSec.cards || []).length === 1 ? 1 : 2,
        headingEn: tabSec.labelEn,
        headingGu: tabSec.labelGu,
        subheadingEn: "",
        subheadingGu: "",
        items: (tabSec.cards || []).map((c, cIdx) => ({
          id: `seed_crd_${id}_${sIdx}_${cIdx}`,
          icon: c.icon || "🌟",
          imageUrl: "",
          titleEn: c.titleEn || "",
          titleGu: c.titleGu || "",
          descEn: c.descEn || "",
          descGu: c.descGu || "",
          bulletsEn: Array.isArray(c.bulletsEn) ? c.bulletsEn : [],
          bulletsGu: Array.isArray(c.bulletsGu) ? c.bulletsGu : [],
          btnTextEn: "",
          btnTextGu: "",
          btnUrl: ""
        }))
      }))
    ];

    return {
      id,
      slug: id,
      isBuiltin: true,
      permissionId: sc.permissionId,
      icon: sc.icon,
      labelEn: id === "babasaheb" ? "Babasaheb" : sc.titleEn,
      labelGu: id === "babasaheb" ? "બાબાસાહેબ" : id === "about-meghwal" ? "મેઘવાળ સમાજ" : sc.titleGu,
      titleEn: sc.titleEn,
      titleGu: sc.titleGu,
      subtitleEn: sc.subtitleEn,
      subtitleGu: sc.subtitleGu,
      badgeEn: "New",
      badgeGu: "નવું",
      status: "published", // 'published' | 'draft'
      showInSidebar: true,
      adminOnly: false,
      order: index + 1,
      allowedAdmins: [],
      sections,
      updatedAt: ""
    };
  }).filter(Boolean);
}

export function createEmptyDynamicPage({
  titleEn = "New Community Page",
  titleGu = "નવું સમાજ પેજ",
  icon = "📄",
  order = 10
} = {}) {
  const baseSlug = slugifyPageName(titleEn) || `page-${Date.now().toString().slice(-4)}`;
  const id = `dyn_${baseSlug}_${Date.now().toString().slice(-4)}`;
  const permissionId = `dynpage_${baseSlug.replace(/-/g, "_")}`;
  return {
    id,
    slug: baseSlug,
    isBuiltin: false,
    permissionId,
    icon,
    labelEn: titleEn,
    labelGu: titleGu || titleEn,
    titleEn,
    titleGu: titleGu || titleEn,
    subtitleEn: "",
    subtitleGu: "",
    badgeEn: "New",
    badgeGu: "નવું",
    status: "published",
    showInSidebar: true,
    adminOnly: false,
    order,
    allowedAdmins: [],
    sections: [
      {
        ...createDefaultSection("hero"),
        titleEn: `${icon} ${titleEn}`,
        titleGu: `${icon} ${titleGu || titleEn}`
      },
      createDefaultSection("cards")
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

// Merge remote pages with the 4 built-in seed pages so built-ins are always present & editable
function normalizeDynamicPagesStore(rawStore) {
  const seeds = buildSeedPagesFromScaffolds();
  const rawPages = Array.isArray(rawStore?.pages) ? rawStore.pages : [];
  const byId = new Map();

  rawPages.forEach((p) => {
    if (p && p.id) byId.set(p.id, p);
  });

  seeds.forEach((seed) => {
    if (!byId.has(seed.id)) {
      byId.set(seed.id, seed);
    } else {
      const cur = byId.get(seed.id);
      byId.set(seed.id, {
        ...seed,
        ...cur,
        isBuiltin: true,
        permissionId: seed.permissionId
      });
    }
  });

  const pages = Array.from(byId.values()).sort(
    (a, b) => (Number(a.order) || 99) - (Number(b.order) || 99)
  );

  return {
    pages,
    updatedAt: rawStore?.updatedAt || ""
  };
}

// Build lightweight index for Left Side Panel & Access Control
export function buildDynamicPagesIndex(pages = []) {
  return (Array.isArray(pages) ? pages : []).map((p, idx) => ({
    id: p.id,
    slug: p.slug || p.id,
    isBuiltin: Boolean(p.isBuiltin),
    permissionId: getPermissionIdForPage(p),
    icon: p.icon || "📄",
    labelEn: p.labelEn || p.titleEn || "Page",
    labelGu: p.labelGu || p.titleGu || p.labelEn || "પેજ",
    descEn: p.subtitleEn || "",
    descGu: p.subtitleGu || "",
    badgeEn: p.badgeEn ?? "New",
    badgeGu: p.badgeGu ?? "નવું",
    status: p.status || "published",
    showInSidebar: p.showInSidebar !== false,
    adminOnly: Boolean(p.adminOnly),
    order: typeof p.order === "number" ? p.order : idx + 1
  }));
}

export function getCachedDynamicPagesIndex() {
  if (typeof window !== "undefined" && Array.isArray(window.__MMP_DYNAMIC_PAGES_INDEX__)) {
    return window.__MMP_DYNAMIC_PAGES_INDEX__;
  }
  try {
    const raw = localStorage.getItem(LOCAL_INDEX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function cacheDynamicPagesIndex(indexList) {
  const safe = Array.isArray(indexList) ? indexList : [];
  if (typeof window !== "undefined") {
    window.__MMP_DYNAMIC_PAGES_INDEX__ = safe;
  }
  try {
    localStorage.setItem(LOCAL_INDEX_KEY, JSON.stringify(safe));
  } catch {
    // ignore
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("dynamic-pages-updated"));
  }
}

export async function loadDynamicPagesStore(idToken = "") {
  try {
    await ensureMatrimonyStorageConfigLoaded();
    const remote = await fbFetchDynamicPagesStore(idToken);
    if (remote && Array.isArray(remote.pages)) {
      const normalized = normalizeDynamicPagesStore(remote);
      try {
        localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(normalized));
      } catch {
        // ignore
      }
      cacheDynamicPagesIndex(buildDynamicPagesIndex(normalized.pages));
      return normalized;
    }
  } catch {
    // fallback to local cache
  }

  try {
    const localRaw = localStorage.getItem(LOCAL_STORE_KEY);
    if (localRaw) {
      const parsed = JSON.parse(localRaw);
      const normalized = normalizeDynamicPagesStore(parsed);
      cacheDynamicPagesIndex(buildDynamicPagesIndex(normalized.pages));
      return normalized;
    }
  } catch {
    // ignore
  }

  const seeded = normalizeDynamicPagesStore({ pages: [] });
  cacheDynamicPagesIndex(buildDynamicPagesIndex(seeded.pages));
  return seeded;
}

// Save full dynamic pages store to Google Drive / Storage Routing AND sync lightweight index into mainConfig
export async function saveDynamicPagesStore(nextStore, idToken = "") {
  const authToken = idToken || getStoredAdminAuth()?.idToken || "";
  if (!authToken) {
    throw new Error("Admin login required to save pages.");
  }

  const normalized = normalizeDynamicPagesStore(nextStore);
  const payload = {
    ...normalized,
    updatedAt: new Date().toISOString()
  };

  const indexList = buildDynamicPagesIndex(payload.pages);
  cacheDynamicPagesIndex(indexList);
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }

  const ok = await fbSaveDynamicPagesStore(payload, authToken);
  if (!ok) {
    throw new Error("Failed to save dynamic pages to storage.");
  }

  // Also mirror lightweight menu index & portalVisibility into `/api.php/content/main` so every visitor's Left Side Panel sees updates immediately
  try {
    const latestMain = await fetchMainSiteConfig();
    const prevVis =
      latestMain?.portalVisibility && typeof latestMain.portalVisibility === "object"
        ? { ...latestMain.portalVisibility }
        : {};
    for (const entry of indexList) {
      if (!entry) continue;
      const modId = entry.isBuiltin
        ? entry.id
        : `p/${String(entry.slug || "").trim().toLowerCase()}`;
      prevVis[modId] = entry.showInSidebar !== false;
    }
    if (typeof window !== "undefined") {
      window.__MMP_PORTAL_VISIBILITY__ = prevVis;
      try {
        localStorage.setItem("trust_portal_visibility_v1", JSON.stringify(prevVis));
      } catch {
        // ignore
      }
      window.dispatchEvent(new Event("dynamic-pages-updated"));
    }
    const updatedMain = {
      ...latestMain,
      dynamicPagesIndex: indexList,
      portalVisibility: prevVis
    };
    await fetch(
      `${API_BASE()}/content/main?updateMask.fieldPaths=data&updateMask.fieldPaths=savedAt`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          fields: {
            data: { stringValue: JSON.stringify(updatedMain) },
            savedAt: { timestampValue: new Date().toISOString() }
          }
        })
      }
    );
  } catch (e) {
    console.warn("Could not mirror dynamicPagesIndex to main content:", e);
  }

  return payload;
}

// Upload an image or PDF for a Dynamic Page section AND auto-save images into Central Media Library
export async function uploadDynamicPageAsset(file, idToken = "", kind = "image") {
  const authToken = idToken || getStoredAdminAuth()?.idToken || "";
  if (!authToken) throw new Error("Admin login required to upload files.");
  if (!file) throw new Error("No file selected.");

  const safeName = file.name || `page_asset_${Date.now()}`;
  const url = await uploadMediaBySection(file, authToken, "dynamic_pages", safeName);
  if (!url) throw new Error("Upload did not return a URL.");

  // Mirror uploaded images into Central Media Library (`general`) so they are reusable across the portal
  if (kind === "image" && String(file.type || "").startsWith("image/")) {
    try {
      const latestMain = await fetchMainSiteConfig();
      const existingLib = Array.isArray(latestMain?.mediaLibrary) ? latestMain.mediaLibrary : [];
      if (!existingLib.some((m) => m?.url === url)) {
        const assetId = `media_page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const assetDoc = {
          id: assetId,
          name: safeName.replace(/\.[^/.]+$/, ""),
          category: "general",
          url,
          fileSize: file.size ? `${Math.max(1, Math.round(file.size / 1024))} KB` : "",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        const updatedMain = {
          ...latestMain,
          mediaLibrary: [assetDoc, ...existingLib]
        };
        await fetch(
          `${API_BASE()}/content/main?updateMask.fieldPaths=data&updateMask.fieldPaths=savedAt`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${authToken}`
            },
            body: JSON.stringify({
              fields: {
                data: { stringValue: JSON.stringify(updatedMain) },
                savedAt: { timestampValue: new Date().toISOString() }
              }
            })
          }
        );
      }
    } catch (e) {
      console.warn("Could not mirror uploaded image to Media Library:", e);
    }
  }

  return url;
}

// 1-click English -> Gujarati translation helper
export async function translateBuilderTextEnToGu(text) {
  const clean = String(text || "").trim();
  if (!clean) return "";
  try {
    const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=gu&dt=t&q=${encodeURIComponent(
      clean
    )}`;
    const res = await fetch(endpoint);
    if (!res.ok) throw new Error("Translation failed");
    const data = await res.json();
    if (Array.isArray(data?.[0])) {
      return data[0].map((chunk) => chunk?.[0] || "").join("");
    }
    return clean;
  } catch {
    return clean;
  }
}
