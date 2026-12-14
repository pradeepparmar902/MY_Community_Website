import JSZip from "jszip";
import * as XLSX from "xlsx";
import {
  callGoogleDriveScript,
  extractGoogleDriveFileId,
  fbFetchBandharanStore,
  fbFetchBandharanViews,
  fbSaveBandharanStore,
  fbSaveBandharanViews,
  getStorageConfig,
  uploadFileToGoogleDrive,
  uploadMediaBySection
} from "../CharitableTrust";
import {
  ensureMatrimonyStorageConfigLoaded,
  getStoredAccessRoles,
  getStoredAdminAuth,
  isMasterAdminEmail,
  signInMatrimonyAdmin,
  signOutMatrimonyAdmin
} from "../matrimony/matrimonyApi";

const LOCAL_STORAGE_KEY = "community_bandharan_store_v1";
const LOCAL_VIEWS_KEY = "community_bandharan_views_v1";
const VISITOR_ID_KEY = "community_visitor_uid_v1";
const GEO_CACHE_KEY = "community_geo_cache_v1";
const RECENT_VIEW_DEDUP_MS = 60 * 1000;
const MAX_STORED_VIEWS = 2000;

export const DEFAULT_VIBHAGS = [
  {
    id: "vibhag_0",
    order: 0,
    titleGu: "પ્રસ્તાવના — કાર્યક્ષેત્ર, વ્યાખ્યા અને અનુપાલન",
    titleEn: "Introduction — Scope, Definition & Compliance"
  },
  {
    id: "vibhag_1",
    order: 1,
    titleGu: "વિભાગ ૧ — જન્મ અને તેને સ્પર્શતી બાબતો",
    titleEn: "Part 1 — Birth & Related Customs"
  },
  {
    id: "vibhag_2",
    order: 2,
    titleGu: "વિભાગ ૨ — લગ્ન અને તેને સ્પર્શતી બાબતો",
    titleEn: "Part 2 — Marriage & Related Customs"
  },
  {
    id: "vibhag_3",
    order: 3,
    titleGu: "વિભાગ ૩ — દત્તક વિધિ અને તેને સ્પર્શતી બાબતો",
    titleEn: "Part 3 — Adoption Rules & Guidelines"
  },
  {
    id: "vibhag_4",
    order: 4,
    titleGu: "વિભાગ ૪ — વિલ અથવા વસિયતનામું અને વારસાગત હક",
    titleEn: "Part 4 — Will & Inheritance Rights"
  },
  {
    id: "vibhag_5",
    order: 5,
    titleGu: "વિભાગ ૫ — મૃત્યુ અને તેને સ્પર્શતી બાબતો",
    titleEn: "Part 5 — Death & Bereavement Customs"
  },
  {
    id: "vibhag_6",
    order: 6,
    titleGu: "વિભાગ ૬ — જ્ઞાતિ અટકોનું પરિશિષ્ટ",
    titleEn: "Part 6 — Community Surnames Appendix"
  },
  {
    id: "vibhag_7",
    order: 7,
    titleGu: "વિભાગ ૭ — સમાજફંડના લાગાનું કોષ્ટક",
    titleEn: "Part 7 — Community Fund Contribution Table"
  },
  {
    id: "vibhag_8",
    order: 8,
    titleGu: "વિભાગ ૮ — ગોર મહારાજની દક્ષિણાનું કોષ્ટક",
    titleEn: "Part 8 — Priest Dakshina Table"
  },
  {
    id: "vibhag_9",
    order: 9,
    titleGu: "વિભાગ ૯ — માંગલિક પ્રસંગે રોકડ રકમનો વ્યવહાર",
    titleEn: "Part 9 — Cash Gifts on Auspicious Occasions"
  },
  {
    id: "vibhag_10",
    order: 10,
    titleGu: "વિભાગ ૧૦ — દત્તકપત્ર અને વિવિધ પ્રકારના ફારગતીપત્રના નમૂના",
    titleEn: "Part 10 — Sample Adoption & Divorce Deeds"
  },
  {
    id: "vibhag_11",
    order: 11,
    titleGu: "વિભાગ ૧૧ — જૂના બંધારણ (૧૯૫૩–૧૯૯૬) પુનરાવૃત્તિ",
    titleEn: "Part 11 — Historical Bandharan Editions (1953–1996)"
  }
];

export const DEFAULT_BANDHARAN_DATA = {
  vibhags: DEFAULT_VIBHAGS,
  sections: [],
  updatedAt: ""
};

export const ensureBandharanConfigLoaded = async () => {
  await ensureMatrimonyStorageConfigLoaded();
};

export const getBandharanStorageInfo = () => {
  const cfg = getStorageConfig();
  const sec = cfg?.sections?.bandharan || {
    dataProvider: "gdrive",
    mediaProvider: "gdrive",
    folderName: "Bandharan_Rulebook"
  };
  const hasGDriveUrl = Boolean((cfg?.gdriveScriptUrl || "").trim());
  return {
    dataProvider: sec.dataProvider || "gdrive",
    mediaProvider: sec.mediaProvider || "gdrive",
    folderName: sec.folderName || "Bandharan_Rulebook",
    gdriveFolderId: cfg?.gdriveFolderId || "",
    gdriveRootUrl: cfg?.gdriveFolderId
      ? `https://drive.google.com/drive/folders/${cfg.gdriveFolderId}`
      : "",
    hasGDriveUrl
  };
};

export const ensureBandharanDriveFolder = async () => {
  await ensureBandharanConfigLoaded();
  const cfg = getStorageConfig();
  const sec = cfg?.sections?.bandharan || { folderName: "Bandharan_Rulebook" };
  const folderName = sec.folderName || "Bandharan_Rulebook";
  if (!cfg?.gdriveScriptUrl) {
    return { ok: false, folderName, error: "Google Drive Script URL not configured." };
  }
  try {
    const res = await callGoogleDriveScript(cfg.gdriveScriptUrl, {
      action: "ping",
      rootFolderId: cfg.gdriveFolderId || "",
      subFolders: [folderName]
    });
    return {
      ok: Boolean(res?.success),
      folderName,
      rootFolderName: res?.folderName || "",
      rootFolderUrl:
        res?.folderUrl ||
        (cfg.gdriveFolderId ? `https://drive.google.com/drive/folders/${cfg.gdriveFolderId}` : "")
    };
  } catch (err) {
    return { ok: false, folderName, error: err?.message || "Could not verify Drive folder." };
  }
};

export const hasBandharanAdminAccess = (email, rolesOverride = null) => {
  if (!email) return false;
  const clean = String(email).trim().toLowerCase();
  if (isMasterAdminEmail(clean)) return true;
  const roles = Array.isArray(rolesOverride) ? rolesOverride : getStoredAccessRoles();
  const role = roles.find((r) => String(r?.email || "").trim().toLowerCase() === clean);
  if (!role || !Array.isArray(role.permissions)) return false;
  return (
    role.permissions.includes("bandharan") ||
    role.permissions.includes("newspaper") ||
    role.permissions.includes("editor") ||
    role.permissions.includes("matrimony")
  );
};

export const getBandharanAdminAuth = () => getStoredAdminAuth();
export const signInBandharanAdmin = (email, password) => signInMatrimonyAdmin(email, password);
export const signOutBandharanAdmin = () => signOutMatrimonyAdmin();

export const sortSections = (sections = []) => {
  return [...sections].sort((a, b) => {
    const oa = typeof a?.sortOrder === "number" ? a.sortOrder : Number.MAX_SAFE_INTEGER;
    const ob = typeof b?.sortOrder === "number" ? b.sortOrder : Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    const ra = parseInt(String(a?.ruleNo || "").replace(/[^\d]/g, ""), 10) || Number.MAX_SAFE_INTEGER;
    const rb = parseInt(String(b?.ruleNo || "").replace(/[^\d]/g, ""), 10) || Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return String(a?.createdAt || "").localeCompare(String(b?.createdAt || ""));
  });
};

export const normalizeBandharanData = (raw) => {
  const vibhags =
    Array.isArray(raw?.vibhags) && raw.vibhags.length > 0 ? raw.vibhags : DEFAULT_VIBHAGS;
  const sections = Array.isArray(raw?.sections) ? sortSections(raw.sections) : [];
  return {
    vibhags,
    sections,
    updatedAt: raw?.updatedAt || ""
  };
};

export const loadBandharanData = async (idToken = "") => {
  await ensureBandharanConfigLoaded();
  try {
    const remote = await fbFetchBandharanStore(idToken);
    if (remote && (Array.isArray(remote.sections) || Array.isArray(remote.vibhags))) {
      const normalized = normalizeBandharanData(remote);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
      } catch {}
      return { data: normalized, source: "remote" };
    }
  } catch {}

  try {
    const localRaw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (localRaw) {
      return { data: normalizeBandharanData(JSON.parse(localRaw)), source: "local" };
    }
  } catch {}
  return { data: DEFAULT_BANDHARAN_DATA, source: "default" };
};

export const saveBandharanData = async (data, idToken = "") => {
  await ensureBandharanConfigLoaded();
  const payload = {
    vibhags: Array.isArray(data?.vibhags) && data.vibhags.length > 0 ? data.vibhags : DEFAULT_VIBHAGS,
    sections: sortSections(data?.sections || []),
    updatedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  } catch {}

  try {
    const ok = await fbSaveBandharanStore(payload, idToken);
    return { ok: Boolean(ok), data: payload };
  } catch (err) {
    return { ok: false, data: payload, error: err?.message || "Sync failed" };
  }
};

/* =========================================================================
   WORD (.docx) & TEXT (.txt) FILE IMPORTER -> RICH HTML
   ========================================================================= */

const escapeHtml = (str) =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const importDocxOrTxtToHtml = async (file) => {
  if (!file) throw new Error("Please select a Word (.docx) or Text (.txt) file.");
  const name = String(file.name || "").toLowerCase();

  // Plain Text (.txt)
  if (name.endsWith(".txt") || file.type === "text/plain") {
    const text = await file.text();
    const lines = text.split(/\r?\n/);
    const html = lines
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => `<p>${escapeHtml(l)}</p>`)
      .join("");
    return { html, suggestedTitle: file.name.replace(/\.txt$/i, "").replace(/[_-]+/g, " ").trim() };
  }

  // Word (.docx) via JSZip XML parser (preserves headings, bold, italic, underline, paragraphs & tables)
  if (name.endsWith(".docx")) {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const docFile = zip.file("word/document.xml");
    if (!docFile) throw new Error("Invalid .docx file (missing document.xml).");

    const xmlText = await docFile.async("string");
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, "application/xml");
    const body = xmlDoc.getElementsByTagName("w:body")[0];
    if (!body) throw new Error("Could not read Word document content.");

    const renderParagraph = (pNode) => {
      const pStyleEl = pNode.getElementsByTagName("w:pStyle")[0];
      const styleVal = (pStyleEl?.getAttribute("w:val") || "").toLowerCase();
      const runs = Array.from(pNode.getElementsByTagName("w:r"));
      let inner = "";

      runs.forEach((r) => {
        const rPr = r.getElementsByTagName("w:rPr")[0];
        const isBold = Boolean(rPr?.getElementsByTagName("w:b")[0]);
        const isItalic = Boolean(rPr?.getElementsByTagName("w:i")[0]);
        const isUnderline = Boolean(rPr?.getElementsByTagName("w:u")[0]);

        const textNodes = Array.from(r.getElementsByTagName("w:t"));
        const brNodes = Array.from(r.getElementsByTagName("w:br"));
        let chunk = textNodes.map((t) => escapeHtml(t.textContent || "")).join("");
        if (brNodes.length > 0 && !chunk) chunk = "<br/>";
        if (!chunk) return;

        if (isBold) chunk = `<strong>${chunk}</strong>`;
        if (isItalic) chunk = `<em>${chunk}</em>`;
        if (isUnderline) chunk = `<u>${chunk}</u>`;
        inner += chunk;
      });

      if (!inner.trim()) return "";
      if (styleVal.includes("heading1") || styleVal === "title") return `<h2>${inner}</h2>`;
      if (styleVal.includes("heading2") || styleVal.includes("heading3")) return `<h3>${inner}</h3>`;
      return `<p>${inner}</p>`;
    };

    const parts = [];
    Array.from(body.childNodes).forEach((child) => {
      const tag = child.nodeName;
      if (tag === "w:p") {
        const pHtml = renderParagraph(child);
        if (pHtml) parts.push(pHtml);
      } else if (tag === "w:tbl") {
        const rows = Array.from(child.getElementsByTagName("w:tr"));
        const rowsHtml = rows
          .map((tr) => {
            const cells = Array.from(tr.getElementsByTagName("w:tc"));
            const tds = cells
              .map((tc) => {
                const ps = Array.from(tc.getElementsByTagName("w:p"))
                  .map(renderParagraph)
                  .filter(Boolean)
                  .join("");
                return `<td>${ps || "&nbsp;"}</td>`;
              })
              .join("");
            return `<tr>${tds}</tr>`;
          })
          .join("");
        if (rowsHtml) {
          parts.push(`<table class="bd-rule-table"><tbody>${rowsHtml}</tbody></table>`);
        }
      }
    });

    return {
      html: parts.join(""),
      suggestedTitle: file.name.replace(/\.docx$/i, "").replace(/[_-]+/g, " ").trim()
    };
  }

  throw new Error("Please upload a .docx (Word) or .txt (Text) file.");
};

export const uploadBandharanImage = async (file, sectionTitle = "bandharan") => {
  await ensureBandharanConfigLoaded();
  if (!file) throw new Error("Please select an image file.");
  const isImg =
    String(file.type || "").toLowerCase().startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(String(file.name || ""));
  if (!isImg) throw new Error("Only image files (JPG, PNG, WebP) are supported.");

  const extMatch = String(file.name || "").match(/\.(png|jpe?g|webp|gif)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
  const slug = String(sectionTitle || "rule")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 36);
  const customFileName = `Bandharan_${slug || "Page"}_${Date.now().toString().slice(-5)}.${ext}`;
  const storageInfo = getBandharanStorageInfo();

  let uploadedUrl = "";
  if (storageInfo.hasGDriveUrl) {
    uploadedUrl = await uploadFileToGoogleDrive(file, "bandharan", customFileName);
  } else {
    uploadedUrl = await uploadMediaBySection(file, "bandharan", customFileName);
  }

  const fileId = extractGoogleDriveFileId(uploadedUrl) || "";
  const imageUrl = fileId
    ? `https://lh3.googleusercontent.com/d/${fileId}=s1600`
    : uploadedUrl;

  return { imageUrl, fileId, fileName: customFileName };
};

export const translateBandharanText = async (text, targetLang = "gu") => {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const sl = targetLang === "gu" ? "en" : "gu";
  const res = await fetch(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${targetLang}&dt=t&q=${encodeURIComponent(raw)}`
  );
  if (!res.ok) throw new Error("Translation unavailable.");
  const data = await res.json();
  return Array.isArray(data?.[0])
    ? data[0].map((c) => c?.[0] || "").join("").trim()
    : "";
};

export const getBandharanShareUrl = (sectionId) => {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set("page", "bandharan");
  if (sectionId) url.searchParams.set("section", sectionId);
  return url.toString();
};

/* =========================================================================
   BANDHARAN READER TRACKER
   ========================================================================= */

let _bdTrackingInFlight = false;

export const loadBandharanViews = async (idToken = "") => {
  await ensureBandharanConfigLoaded();
  try {
    const remote = await fbFetchBandharanViews(idToken);
    if (remote && Array.isArray(remote.views)) {
      try {
        localStorage.setItem(LOCAL_VIEWS_KEY, JSON.stringify(remote.views));
      } catch {}
      return remote.views;
    }
  } catch {}
  try {
    const raw = localStorage.getItem(LOCAL_VIEWS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
};

export const trackBandharanOpen = async (section, { lang = "gu" } = {}) => {
  if (!section?.id || typeof window === "undefined" || _bdTrackingInFlight) return;

  let visitorId = "";
  try {
    visitorId = localStorage.getItem(VISITOR_ID_KEY) || "";
    if (!visitorId) {
      visitorId = `V-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      localStorage.setItem(VISITOR_ID_KEY, visitorId);
    }
  } catch {
    visitorId = `V-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }

  const dedupKey = `bd_tracked_${visitorId}_${section.id}`;
  try {
    const lastTs = Number(sessionStorage.getItem(dedupKey) || 0);
    if (lastTs && Date.now() - lastTs < RECENT_VIEW_DEDUP_MS) return;
    sessionStorage.setItem(dedupKey, String(Date.now()));
  } catch {}

  _bdTrackingInFlight = true;
  try {
    await ensureBandharanConfigLoaded();

    let name = "";
    let mobile = "";
    let email = "";
    let memberType = "Guest";
    try {
      const rawPub = localStorage.getItem("trustPublicProfile") || localStorage.getItem("globalProfile");
      if (rawPub) {
        const p = JSON.parse(rawPub);
        name = String(p?.name || p?.["Full Name"] || "").trim();
        mobile = String(p?.mobile || p?.["Mobile Number"] || p?.phone || "").trim();
        email = String(p?.email || p?.["Email"] || "").trim();
        if (name || mobile || email) memberType = "Member";
      }
    } catch {}
    if (!email) {
      const adm = getStoredAdminAuth();
      if (adm?.email) {
        email = String(adm.email).trim();
        if (!name) name = email.split("@")[0];
        memberType = "Editorial / Admin";
      }
    }

    const ua = navigator.userAgent || "";
    const isMobile = /Mobi|Android|iPhone|iPod/i.test(ua);
    const deviceType = isMobile ? "Mobile" : /iPad|Tablet/i.test(ua) ? "Tablet" : "Desktop";
    const os = /iPhone|iPad|iPod/i.test(ua)
      ? "iOS"
      : /Android/i.test(ua)
        ? "Android"
        : /Windows/i.test(ua)
          ? "Windows"
          : /Mac OS X/i.test(ua)
            ? "macOS"
            : "Other";

    let geo = { city: "", region: "", country: "", ip: "" };
    try {
      const cachedGeo = sessionStorage.getItem(GEO_CACHE_KEY);
      if (cachedGeo) geo = JSON.parse(cachedGeo) || geo;
    } catch {}

    const location =
      [geo.city, geo.region, geo.country].filter(Boolean).join(", ") ||
      Intl.DateTimeFormat().resolvedOptions().timeZone ||
      "Unknown";

    const viewEvent = {
      id: `bdvw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sectionId: section.id,
      sectionTitle: section.titleGu || section.titleEn || "Bandharan Section",
      ruleNo: section.ruleNo || "",
      openedAt: new Date().toISOString(),
      visitorId,
      memberType,
      readerName: name || "Guest Reader",
      mobile,
      email,
      location,
      city: geo.city || "",
      ip: geo.ip || "",
      deviceType,
      os,
      lang: lang === "gu" ? "GU" : "EN"
    };

    const existing = await loadBandharanViews();
    const nextViews = [viewEvent, ...existing].slice(0, MAX_STORED_VIEWS);
    try {
      localStorage.setItem(LOCAL_VIEWS_KEY, JSON.stringify(nextViews));
    } catch {}
    await fbSaveBandharanViews({ views: nextViews, updatedAt: new Date().toISOString() });
  } catch {
    // Never block reading
  } finally {
    _bdTrackingInFlight = false;
  }
};

export const exportBandharanViewsExcel = (views = []) => {
  const rows = views.map((v, idx) => ({
    "Sr No": idx + 1,
    "Date & Time": v.openedAt ? new Date(v.openedAt).toLocaleString("en-IN") : "",
    "Rule No": v.ruleNo || "",
    "Bandharan Section": v.sectionTitle || "",
    "Reader Name": v.readerName || "Guest Reader",
    "Type": v.memberType || "Guest",
    "Mobile": v.mobile || "",
    "Email": v.email || "",
    "Location": v.location || "",
    "Device": v.deviceType || "",
    "OS": v.os || ""
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Bandharan Views");
  XLSX.writeFile(wb, `Bandharan_Reader_Tracker_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
