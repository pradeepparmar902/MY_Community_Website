import JSZip from "jszip";
import * as XLSX from "xlsx";
import {
  ensureMatrimonyStorageConfigLoaded,
  getStoredAccessRoles,
  getStoredAdminAuth,
  isMasterAdminEmail,
  signInMatrimonyAdmin,
  signOutMatrimonyAdmin
} from "../matrimony/matrimonyApi";
import {
  fbAppendLetterView,
  fbFetchLetterEditorStore,
  fbFetchLetterViews,
  fbSaveLetterEditorStore
} from "../CharitableTrust";
import { normalizeMediaImageUrl } from "../components/portalLinksApi";

const LOCAL_STORE_KEY = "mmp_letter_editor_store_v1";

export const LETTER_CATEGORIES = [
  "Official Letter",
  "Notice / Circular",
  "Invitation",
  "WhatsApp Broadcast",
  "Meeting Minutes",
  "Thank You / Condolence",
  "General"
];

export const PAGE_BORDERS = [
  { id: "none", label: "No Border" },
  { id: "simple", label: "Simple Thin Border" },
  { id: "double", label: "Double Official Border" },
  { id: "heritage", label: "Heritage Crimson-Gold Border" }
];

export const DEFAULT_LETTER_STORE = {
  letters: [],
  contentTemplates: [],
  letterheadTemplates: [],
  allowedAdmins: [],
  updatedAt: ""
};

export const getLetterEditorAuth = () => getStoredAdminAuth();
export const signInLetterEditorAdmin = signInMatrimonyAdmin;
export const signOutLetterEditorAdmin = signOutMatrimonyAdmin;

// Determine if signed-in user is Main Super Admin
export function isLetterSuperAdmin(auth) {
  if (!auth?.idToken) return false;
  const email = String(auth.email || "").trim().toLowerCase();
  if (!email) return false;
  try {
    const roles = getStoredAccessRoles();
    if (!Array.isArray(roles) || roles.length === 0) return true;
    const match = roles.find((r) => String(r?.email || "").trim().toLowerCase() === email);
    if (!match) return true; // Master login account is not restricted in sub-admin roles list
    const roleStr = String(match.role || "").toLowerCase();
    return roleStr.includes("super") || roleStr.includes("master") || match.isMaster === true;
  } catch {
    return true;
  }
}

// Check if signed-in user has access to Letter & WhatsApp Editor
export function checkLetterEditorAccess(auth, allowedAdmins = []) {
  if (!auth?.idToken) {
    return { allowed: false, isSuperAdmin: false, reason: "login_required" };
  }
  const email = String(auth.email || "").trim().toLowerCase();
  const superAdmin = isLetterSuperAdmin(auth);
  if (superAdmin) {
    return { allowed: true, isSuperAdmin: true, reason: "super_admin" };
  }

  // Check Main Admin Access Control permission (`letter_editor`)
  try {
    const roles = getStoredAccessRoles();
    const roleMatch = (roles || []).find(
      (r) => String(r?.email || "").trim().toLowerCase() === email
    );
    if (roleMatch && Array.isArray(roleMatch.permissions)) {
      if (
        roleMatch.permissions.includes("letter_editor") ||
        roleMatch.permissions.includes("all")
      ) {
        return { allowed: true, isSuperAdmin: false, reason: "role_permission" };
      }
    }
  } catch {
    // ignore
  }

  // Check Super Admin explicit grant list stored in letter_editor store
  const grantMatch = (allowedAdmins || []).some(
    (entry) => String(entry?.email || entry || "").trim().toLowerCase() === email
  );
  if (grantMatch) {
    return { allowed: true, isSuperAdmin: false, reason: "explicit_grant" };
  }

  return { allowed: false, isSuperAdmin: false, reason: "not_authorized" };
}

// ── PER-USER LETTER PRIVACY & SHARING HELPERS ──
export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function getLetterOwnerEmail(letter) {
  return normalizeEmail(letter?.createdBy || letter?.savedBy || letter?.updatedBy || "");
}

export function isLetterOwner(letter, userEmail, isSuperAdmin = false) {
  const me = normalizeEmail(userEmail);
  if (!me) return false;
  if (!letter?.id) return true; // unsaved new draft belongs to current user
  const owner = getLetterOwnerEmail(letter);
  if (!owner) return Boolean(isSuperAdmin);
  return owner === me;
}

export function canUserViewLetter(letter, userEmail, isSuperAdmin = false) {
  const me = normalizeEmail(userEmail);
  if (!me || !letter) return false;
  const owner = getLetterOwnerEmail(letter);
  if (owner && owner === me) return true;
  const shared = Array.isArray(letter.sharedWith)
    ? letter.sharedWith.map(normalizeEmail).filter(Boolean)
    : [];
  if (shared.includes(me)) return true;
  if (!owner && isSuperAdmin) return true; // legacy draft without owner
  return false;
}

// Returns ONLY users who have Letter & WhatsApp Editor access (for the Share dropdown)
export function getEligibleLetterShareUsers(
  mainConfig,
  allowedAdmins = [],
  excludeEmail = "",
  letters = []
) {
  const excluded = normalizeEmail(excludeEmail);
  const byEmail = new Map();

  const addUser = (email, name = "", roleLabel = "Authorized Admin") => {
    const clean = normalizeEmail(email);
    if (!clean || clean === excluded) return;
    if (!byEmail.has(clean)) {
      byEmail.set(clean, {
        email: clean,
        name: String(name || "").trim() || clean,
        roleLabel
      });
    } else if (name && byEmail.get(clean).name === clean) {
      byEmail.get(clean).name = String(name).trim();
    }
  };

  // 1. Main Admin Access Control roles who have letter_editor / all / Super Admin access
  const roles = Array.isArray(mainConfig?.access?.roles)
    ? mainConfig.access.roles
    : getStoredAccessRoles();
  (roles || []).forEach((r) => {
    const email = normalizeEmail(r?.email);
    if (!email) return;
    const roleStr = String(r?.role || "").toLowerCase();
    const isSuper =
      roleStr.includes("super") ||
      roleStr.includes("master") ||
      r?.isMaster === true ||
      isMasterAdminEmail(email);
    const hasPerm =
      Array.isArray(r?.permissions) &&
      (r.permissions.includes("letter_editor") || r.permissions.includes("all"));
    if (isSuper || hasPerm) {
      addUser(email, r?.name || r?.label || "", isSuper ? "Super Admin" : r?.role || "Letter Admin");
    }
  });

  // 2. Super Admin explicit grants in Letter Editor store
  (allowedAdmins || []).forEach((entry) => {
    if (typeof entry === "string") {
      addUser(entry, "", "Letter Admin");
    } else if (entry?.email) {
      addUser(entry.email, entry.name || "", "Letter Admin");
    }
  });

  // 3. Include Master Super Admin accounts that have authored letters (even if not in sub-admin roles)
  (letters || []).forEach((l) => {
    const owner = getLetterOwnerEmail(l);
    if (owner && isMasterAdminEmail(owner)) {
      addUser(owner, "", "Super Admin");
    }
  });

  return Array.from(byEmail.values()).sort((a, b) =>
    (a.name || a.email).localeCompare(b.name || b.email)
  );
}

// Helper for Left Side Panel visibility (Admin-only, hidden from public)
export function canSeeLetterEditorMenu() {
  try {
    const auth = getStoredAdminAuth();
    if (!auth?.idToken) return false;
    let cachedAllowed = [];
    try {
      const raw = localStorage.getItem(LOCAL_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.allowedAdmins)) cachedAllowed = parsed.allowedAdmins;
      }
    } catch {
      // ignore
    }
    return checkLetterEditorAccess(auth, cachedAllowed).allowed;
  } catch {
    return false;
  }
}

// Load saved letters, letterhead templates & allowedAdmins from Google Drive / configured storage (with localStorage fallback)
export async function loadLetterEditorStore(idToken = "") {
  try {
    await ensureMatrimonyStorageConfigLoaded();
    const remote = await fbFetchLetterEditorStore(idToken);
    if (
      remote &&
      (Array.isArray(remote.letters) ||
        Array.isArray(remote.contentTemplates) ||
        Array.isArray(remote.letterheadTemplates) ||
        Array.isArray(remote.allowedAdmins))
    ) {
      const normalized = {
        letters: Array.isArray(remote.letters) ? remote.letters : [],
        contentTemplates: Array.isArray(remote.contentTemplates) ? remote.contentTemplates : [],
        letterheadTemplates: Array.isArray(remote.letterheadTemplates)
          ? remote.letterheadTemplates
          : [],
        allowedAdmins: Array.isArray(remote.allowedAdmins) ? remote.allowedAdmins : [],
        updatedAt: remote.updatedAt || ""
      };
      try {
        localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(normalized));
      } catch {
        // ignore
      }
      return normalized;
    }
  } catch {
    // fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        letters: Array.isArray(parsed?.letters) ? parsed.letters : [],
        contentTemplates: Array.isArray(parsed?.contentTemplates) ? parsed.contentTemplates : [],
        letterheadTemplates: Array.isArray(parsed?.letterheadTemplates)
          ? parsed.letterheadTemplates
          : [],
        allowedAdmins: Array.isArray(parsed?.allowedAdmins) ? parsed.allowedAdmins : [],
        updatedAt: parsed?.updatedAt || ""
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_LETTER_STORE };
}

// Save letters, content templates, letterhead templates & allowedAdmins via unified storage routing
export async function saveLetterEditorStore(nextStore, idToken) {
  await ensureMatrimonyStorageConfigLoaded();
  const payload = {
    letters: Array.isArray(nextStore?.letters) ? nextStore.letters : [],
    contentTemplates: Array.isArray(nextStore?.contentTemplates)
      ? nextStore.contentTemplates
      : [],
    letterheadTemplates: Array.isArray(nextStore?.letterheadTemplates)
      ? nextStore.letterheadTemplates
      : [],
    allowedAdmins: Array.isArray(nextStore?.allowedAdmins) ? nextStore.allowedAdmins : [],
    updatedAt: new Date().toISOString()
  };

  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }

  if (!idToken) {
    throw new Error("Admin login required to save to server.");
  }

  const ok = await fbSaveLetterEditorStore(payload, idToken);
  if (!ok) {
    throw new Error("Could not sync with cloud storage. Check Storage Routing settings.");
  }

  return payload;
}

// Import Word (.docx) or Plain Text (.txt) file into clean HTML
export async function importWordOrTextToHtml(file) {
  if (!file) throw new Error("No file selected");
  const name = String(file.name || "").toLowerCase();

  if (name.endsWith(".txt")) {
    const txt = await file.text();
    const lines = txt.replace(/\r\n/g, "\n").split("\n");
    return lines
      .map((line) => {
        const clean = line.trim();
        if (!clean) return "<p><br></p>";
        return `<p>${clean.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`;
      })
      .join("");
  }

  if (name.endsWith(".docx")) {
    const buf = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);
    const docXml = await zip.file("word/document.xml")?.async("string");
    if (!docXml) throw new Error("Invalid .docx file");

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(docXml, "application/xml");
    const paragraphs = Array.from(xmlDoc.getElementsByTagName("w:p"));
    const htmlParts = [];

    paragraphs.forEach((p) => {
      const runs = Array.from(p.getElementsByTagName("w:r"));
      let pHtml = "";
      runs.forEach((r) => {
        const tNodes = Array.from(r.getElementsByTagName("w:t"));
        const text = tNodes.map((t) => t.textContent || "").join("");
        if (!text) return;
        let esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const rPr = r.getElementsByTagName("w:rPr")[0];
        if (rPr) {
          if (rPr.getElementsByTagName("w:b").length > 0) esc = `<strong>${esc}</strong>`;
          if (rPr.getElementsByTagName("w:i").length > 0) esc = `<em>${esc}</em>`;
          if (rPr.getElementsByTagName("w:u").length > 0) esc = `<u>${esc}</u>`;
        }
        pHtml += esc;
      });
      if (pHtml.trim()) {
        htmlParts.push(`<p>${pHtml}</p>`);
      }
    });

    return htmlParts.join("") || "<p></p>";
  }

  throw new Error("Please select a .docx (MS Word) or .txt file.");
}

// Translate English text to Gujarati via public Google Translate endpoint
export async function translateTextEnToGu(text) {
  const clean = String(text || "").trim();
  if (!clean) return "";
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=gu&dt=t&q=${encodeURIComponent(
      clean
    )}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Translate failed");
    const data = await res.json();
    if (Array.isArray(data?.[0])) {
      return data[0].map((chunk) => chunk?.[0] || "").join("");
    }
  } catch {
    // ignore
  }
  return clean;
}

// Language-specific clean official labels (English OR Gujarati — never mixed!)
export function getLetterFieldLabels(letterLang = "en") {
  if (letterLang === "gu") {
    return {
      ref: "જા.નં.:",
      date: "તા.:",
      to: "પ્રતિ,",
      subject: "વિષય:",
      pageOf: (n, total) => `પાનું ${n} / ${total}`
    };
  }
  return {
    ref: "Ref No:",
    date: "Date:",
    to: "To:",
    subject: "Subject:",
    pageOf: (n, total) => `Page ${n} of ${total}`
  };
}

// Convert formatted letter (header fields + rich HTML body + signature) into WhatsApp-ready formatted text
export function buildWhatsAppFormattedText(letter) {
  const lbl = getLetterFieldLabels(letter.letterLang || "en");
  const lines = [];

  if (letter.orgHeading) {
    lines.push(`*${letter.orgHeading.trim()}*`);
  }
  const metaParts = [];
  if (letter.refNo) metaParts.push(`${lbl.ref} ${letter.refNo.trim()}`);
  if (letter.date) metaParts.push(`${lbl.date} ${letter.date.trim()}`);
  if (metaParts.length > 0) lines.push(metaParts.join("  |  "));

  if (letter.recipient) {
    lines.push("");
    lines.push(letter.recipient.trim());
  }
  if (letter.subject) {
    lines.push("");
    lines.push(`*${lbl.subject} ${letter.subject.trim()}*`);
  }
  if (lines.length > 0) {
    lines.push("━━━━━━━━━━━━━━━━━━");
  }

  // Parse HTML body into WhatsApp markdown (*bold*, _italic_, ~strike~, numbered & bullet lists)
  const container = document.createElement("div");
  container.innerHTML = letter.bodyHtml || "";

  const walkNode = (node, listContext = null) => {
    if (!node) return "";
    if (node.nodeType === 3) {
      return node.nodeValue || "";
    }
    if (node.nodeType !== 1) return "";
    const tag = node.tagName.toLowerCase();

    if (tag === "br") return "\n";
    if (tag === "hr") return "\n━━━━━━━━━━━━━━━━━━\n";
    if (tag === "img") return "";

    const inner = () =>
      Array.from(node.childNodes)
        .map((c) => walkNode(c, listContext))
        .join("");

    if (tag === "strong" || tag === "b") {
      const txt = inner().trim();
      return txt ? `*${txt}* ` : "";
    }
    if (tag === "em" || tag === "i") {
      const txt = inner().trim();
      return txt ? `_${txt}_ ` : "";
    }
    if (tag === "s" || tag === "strike" || tag === "del") {
      const txt = inner().trim();
      return txt ? `~${txt}~ ` : "";
    }
    if (tag === "a") {
      const href = (node.getAttribute("href") || "").trim();
      const txt = inner().trim();
      if (href && /^https?:\/\//i.test(href)) {
        if (!txt || txt === href || txt.includes(href)) return href;
        return `${txt}\n${href}`;
      }
      return txt;
    }
    if (tag === "h1" || tag === "h2" || tag === "h3") {
      const txt = inner().trim();
      return txt ? `\n*${txt}*\n` : "";
    }
    if (tag === "ul") {
      const items = Array.from(node.children)
        .map((li) => `• ${walkNode(li, "ul").trim()}`)
        .filter((s) => s !== "• ");
      return `\n${items.join("\n")}\n`;
    }
    if (tag === "ol") {
      const items = Array.from(node.children)
        .map((li, idx) => `${idx + 1}. ${walkNode(li, "ol").trim()}`)
        .filter((s) => !/^\d+\.\s*$/.test(s));
      return `\n${items.join("\n")}\n`;
    }
    if (tag === "li") {
      return inner();
    }
    if (tag === "blockquote") {
      const txt = inner().trim();
      return txt ? `\n> ${txt}\n` : "";
    }
    if (tag === "table") {
      const rows = Array.from(node.querySelectorAll("tr")).map((tr) =>
        Array.from(tr.children)
          .map((cell) => (cell.textContent || "").trim())
          .filter(Boolean)
          .join(" | ")
      );
      return `\n${rows.filter(Boolean).join("\n")}\n`;
    }
    if (tag === "p" || tag === "div") {
      const txt = inner().trim();
      return txt ? `${txt}\n` : "\n";
    }
    return inner();
  };

  const bodyText = walkNode(container)
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (bodyText) {
    lines.push(bodyText);
  }

  if (letter.signatoryName || letter.signatoryRole) {
    lines.push("");
    if (letter.signatoryName) lines.push(`*${letter.signatoryName.trim()}*`);
    if (letter.signatoryRole) lines.push(`_${letter.signatoryRole.trim()}_`);
  }

  // Append clickable trackable app link when enabled & letter is saved
  if (letter.includeTrackableLink && letter.id) {
    const shareUrl = getNoticeShareUrl(letter.id, letter.updatedAt);
    const readPrompt =
      (letter.letterLang || "en") === "gu"
        ? "👇 સંપૂર્ણ માહિતી વાંચવા માટે ક્લિક કરો:"
        : "👇 Tap to open & read full notice:";
    lines.push("");
    lines.push(`${readPrompt}\n${shareUrl}`);
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function getNoticeShareUrl(letterId, updatedAt = "") {
  if (!letterId || typeof window === "undefined") return "";
  const v = updatedAt ? `&v=${Math.floor(new Date(updatedAt).getTime() / 1000) || ""}` : "";
  return `${window.location.origin}/?page=notice&id=${encodeURIComponent(letterId)}${v}`;
}

// Track when a community member opens a shared WhatsApp notice/letter link
export async function trackLetterOpen(letter) {
  if (!letter?.id || typeof window === "undefined") return;
  const sessionKey = `mmp_letter_tracked_${letter.id}`;
  try {
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, "1");
  } catch {}

  let memberName = "";
  let memberMobile = "";
  let memberEmail = "";
  try {
    const pub = JSON.parse(localStorage.getItem("trustPublicProfile") || "null");
    if (pub) {
      memberName = pub.name || pub.fullName || "";
      memberMobile = pub.mobile || pub.phone || "";
      memberEmail = pub.email || "";
    }
    const adm = JSON.parse(localStorage.getItem("trustAdminAuth") || "null");
    if (!memberEmail && adm?.email) memberEmail = adm.email;
  } catch {}

  let locationStr = "";
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    locationStr = tz;
    const geoRes = await fetch("https://ipapi.co/json/", { cache: "no-store" });
    if (geoRes.ok) {
      const g = await geoRes.json();
      const parts = [g.city, g.region, g.country_name].filter(Boolean);
      if (parts.length > 0) locationStr = parts.join(", ");
    }
  } catch {}

  const ua = navigator.userAgent || "";
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const record = {
    id: `lv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    letterId: letter.id,
    letterTitle: letter.title || letter.subject || "Notice",
    openedAt: new Date().toISOString(),
    memberName: memberName || "Guest Reader",
    memberMobile,
    memberEmail,
    device: isMobile ? "Mobile" : "Desktop",
    location: locationStr || "Unknown",
    referrer: document.referrer || "WhatsApp / Direct"
  };

  try {
    const localKey = "mmp_letter_views_local";
    const cur = JSON.parse(localStorage.getItem(localKey) || "[]");
    localStorage.setItem(localKey, JSON.stringify([record, ...cur].slice(0, 500)));
  } catch {}

  try {
    await ensureMatrimonyStorageConfigLoaded();
    await fbAppendLetterView(record);
  } catch {}
}

export async function loadLetterViews(idToken = "") {
  let remote = [];
  try {
    await ensureMatrimonyStorageConfigLoaded();
    remote = await fbFetchLetterViews(idToken);
  } catch {}
  let local = [];
  try {
    local = JSON.parse(localStorage.getItem("mmp_letter_views_local") || "[]");
  } catch {}
  const map = new Map();
  [...remote, ...local].forEach((v) => {
    if (v?.id) map.set(v.id, v);
  });
  return Array.from(map.values()).sort((a, b) =>
    String(b.openedAt || "").localeCompare(String(a.openedAt || ""))
  );
}

export function exportLetterViewsExcel(views = [], letters = []) {
  const wb = XLSX.utils.book_new();
  const byLetter = new Map();
  letters.forEach((l) => {
    byLetter.set(l.id, {
      "Letter / Notice Title": l.title || l.subject || l.id,
      Category: l.category || "General",
      "Total Opens": 0,
      "Unique Readers": new Set(),
      "Last Opened": ""
    });
  });
  views.forEach((v) => {
    const cur = byLetter.get(v.letterId) || {
      "Letter / Notice Title": v.letterTitle || v.letterId,
      Category: "Notice",
      "Total Opens": 0,
      "Unique Readers": new Set(),
      "Last Opened": ""
    };
    cur["Total Opens"] += 1;
    cur["Unique Readers"].add(v.memberMobile || v.memberEmail || v.location || v.id);
    if (!cur["Last Opened"] || v.openedAt > cur["Last Opened"]) cur["Last Opened"] = v.openedAt;
    byLetter.set(v.letterId, cur);
  });

  const summaryRows = Array.from(byLetter.values()).map((r) => ({
    "Letter / Notice Title": r["Letter / Notice Title"],
    Category: r.Category,
    "Total Opens": r["Total Opens"],
    "Unique Readers": r["Unique Readers"].size,
    "Last Opened": r["Last Opened"] ? new Date(r["Last Opened"]).toLocaleString() : "—"
  }));

  const detailRows = views.map((v) => ({
    "Letter / Notice": v.letterTitle || v.letterId,
    "Reader Name": v.memberName || "Guest Reader",
    Mobile: v.memberMobile || "—",
    Email: v.memberEmail || "—",
    "Opened Date & Time": v.openedAt ? new Date(v.openedAt).toLocaleString() : "—",
    Device: v.device || "—",
    Location: v.location || "—"
  }));

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Message Open Summary");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), "Reader Log");
  XLSX.writeFile(wb, `Letter_WhatsApp_Open_Tracker_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// Open WhatsApp with full text (supports Gujarati UTF-8 safely up to ~30,000 encoded chars)
export function openWhatsAppWithText(messageText, phoneNumber = "") {
  const MAX_ENCODED = 29000;
  let text = String(messageText || "").trim();
  if (encodeURIComponent(text).length > MAX_ENCODED) {
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (encodeURIComponent(text.slice(0, mid)).length <= MAX_ENCODED - 120) lo = mid;
      else hi = mid - 1;
    }
    text = `${text.slice(0, lo).trim()}…`;
  }

  const digits = String(phoneNumber || "").replace(/\D/g, "");
  const base = digits
    ? `https://api.whatsapp.com/send?phone=${digits}&text=`
    : `https://api.whatsapp.com/send?text=`;
  window.open(`${base}${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
}

// Automatically paginate letter body HTML into exact A4 pages (794x1123px)
// Splits <ol>/<ul> lists per <li> and preserves <ol start="N"> numbering across pages!
export function paginateLetterContent(letter, safeBodyHtml) {
  if (typeof document === "undefined") {
    return [{ pageNo: 1, bodyHtml: safeBodyHtml || "", showSignature: true }];
  }

  const lhUrl = normalizeMediaImageUrl(letter.letterheadUrl || "");
  const isFullPageBg = Boolean(lhUrl && (letter.letterheadMode || "fullpage") === "fullpage");
  const repeatLh = Boolean(letter.repeatLetterheadOnAllPages);
  const padTop = isFullPageBg ? Number(letter.letterheadPadTop ?? 255) : 48;
  const padX = isFullPageBg ? Number(letter.letterheadPadX ?? 56) : 52;
  const padBottom = isFullPageBg ? Number(letter.letterheadPadBottom ?? 80) : 48;
  const contPadTop = isFullPageBg && repeatLh ? padTop : 64;
  const contentWidth = Math.max(260, 794 - padX * 2);

  const measurer = document.createElement("div");
  measurer.style.cssText = [
    "position:fixed",
    "left:-99999px",
    "top:0",
    `width:${contentWidth}px`,
    `font-family:${letter.fontFamily || "'Noto Sans Gujarati', 'DM Sans', sans-serif"}`,
    `line-height:${letter.lineHeight || "1.65"}`,
    "font-size:14.5px",
    "visibility:hidden",
    "pointer-events:none",
    "box-sizing:border-box"
  ].join(";");
  document.body.appendChild(measurer);

  const measureHtmlHeight = (html) => {
    measurer.innerHTML = `<div class="le-a4-body">${html}</div>`;
    return measurer.offsetHeight || 0;
  };

  let headerHtml = "";
  if (!isFullPageBg && lhUrl) {
    headerHtml += `<div style="height:${Number(letter.letterheadHeight || 145) + 12}px"></div>`;
  }
  if (letter.orgHeading) {
    headerHtml += `<div style="font-size:20px;font-weight:800;margin-bottom:10px;">${letter.orgHeading}</div>`;
  }
  if (letter.refNo || letter.date) {
    headerHtml += `<div style="font-size:13.5px;margin-bottom:14px;padding-bottom:8px;border-bottom:1.5px solid #e5e7eb;">Ref Date</div>`;
  }
  if (letter.recipient) {
    headerHtml += `<div style="font-size:14.5px;margin-bottom:12px;white-space:pre-wrap;">${String(letter.recipient)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")}</div>`;
  }
  if (letter.subject) {
    headerHtml += `<div style="margin:10px 0 16px;font-size:15px;font-weight:700;padding:8px 12px;">Subject: ${String(letter.subject)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")}</div>`;
  }
  const page1HeaderHeight = headerHtml ? measureHtmlHeight(headerHtml) : 0;

  const hasSignature = Boolean(
    letter.signatureUrl || letter.signatoryName || letter.signatoryRole
  );
  const sigHeight = hasSignature
    ? (letter.signatureUrl ? 85 : 0) +
      (letter.signatoryName ? 24 : 0) +
      (letter.signatoryRole ? 22 : 0) +
      36
    : 0;

  const page1Avail = Math.max(160, 1123 - padTop - padBottom - page1HeaderHeight - 24);
  const contAvail = Math.max(240, 1123 - contPadTop - padBottom - 44);

  const tmp = document.createElement("div");
  tmp.innerHTML = safeBodyHtml || "<p></p>";
  const blocks = [];

  Array.from(tmp.childNodes).forEach((node) => {
    if (node.nodeType === 3) {
      if ((node.nodeValue || "").trim()) {
        blocks.push({ kind: "html", html: `<p>${node.nodeValue}</p>` });
      }
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === "ol" || tag === "ul") {
      const startAttr = parseInt(node.getAttribute("start") || "1", 10) || 1;
      const items = Array.from(node.children).filter((c) => c.tagName.toLowerCase() === "li");
      items.forEach((li, idx) => {
        blocks.push({
          kind: "listItem",
          listTag: tag,
          itemIndex: startAttr + idx,
          liHtml: li.outerHTML
        });
      });
    } else {
      blocks.push({ kind: "html", html: node.outerHTML });
    }
  });

  const blocksToHtml = (arr) => {
    let out = "";
    let openList = null;
    const flushList = () => {
      if (!openList) return;
      const startPart =
        openList.tag === "ol" && openList.start > 1 ? ` start="${openList.start}"` : "";
      out += `<${openList.tag}${startPart}>${openList.items.join("")}</${openList.tag}>`;
      openList = null;
    };
    arr.forEach((b) => {
      if (b.kind === "listItem") {
        if (!openList || openList.tag !== b.listTag) {
          flushList();
          openList = { tag: b.listTag, start: b.itemIndex, items: [b.liHtml] };
        } else {
          openList.items.push(b.liHtml);
        }
      } else {
        flushList();
        out += b.html;
      }
    });
    flushList();
    return out;
  };

  const pages = [];
  let curBlocks = [];
  let pageIndex = 0;
  const getLimit = (pIdx) => (pIdx === 0 ? page1Avail : contAvail);

  for (let i = 0; i < blocks.length; i += 1) {
    const candidate = [...curBlocks, blocks[i]];
    const h = measureHtmlHeight(blocksToHtml(candidate));
    if (h > getLimit(pageIndex) && curBlocks.length > 0) {
      pages.push({
        pageNo: pageIndex + 1,
        bodyHtml: blocksToHtml(curBlocks),
        showSignature: false
      });
      pageIndex += 1;
      curBlocks = [blocks[i]];
    } else {
      curBlocks = candidate;
    }
  }

  const lastHtml = blocksToHtml(curBlocks);
  const lastHeight = measureHtmlHeight(lastHtml);
  if (hasSignature && lastHeight + sigHeight > getLimit(pageIndex) && curBlocks.length > 0) {
    pages.push({ pageNo: pageIndex + 1, bodyHtml: lastHtml, showSignature: false });
    pages.push({ pageNo: pageIndex + 2, bodyHtml: "", showSignature: true });
  } else {
    pages.push({ pageNo: pageIndex + 1, bodyHtml: lastHtml, showSignature: hasSignature });
  }

  document.body.removeChild(measurer);
  return pages.length > 0
    ? pages
    : [{ pageNo: 1, bodyHtml: safeBodyHtml || "", showSignature: hasSignature }];
}

// Generate crisp multi-page A4 PDF via browser native print engine (renders Gujarati Unicode 100% faithfully)
export function printOfficialLetterPdf(letter, precomputedPages = null) {
  const win = window.open("", "_blank", "width=900,height=1050");
  if (!win) {
    alert("Popup blocked. Please allow popups for this site to generate the PDF.");
    return;
  }

  const borderStyleMap = {
    none: "border: none; padding: 0;",
    simple: "border: 1.5px solid #1f2937; padding: 18px 22px;",
    double: "border: 4px double #1f2937; padding: 20px 24px;",
    heritage: "border: 3px solid #7a1c1c; outline: 1.5px solid #d4a017; outline-offset: -7px; padding: 22px 26px;"
  };

  const letterheadUrl = normalizeMediaImageUrl(letter.letterheadUrl || "");
  const letterheadMode = letter.letterheadMode || "fullpage"; // 'fullpage' | 'banner'
  const repeatLh = Boolean(letter.repeatLetterheadOnAllPages);
  const padTop = Number(letter.letterheadPadTop ?? 255);
  const padX = Number(letter.letterheadPadX ?? 56);
  const padBottom = Number(letter.letterheadPadBottom ?? 80);
  const contPadTop = letterheadUrl && letterheadMode === "fullpage" && repeatLh ? padTop : 64;
  const vAlign = letter.verticalAlign || "top";
  const signatureUrl = normalizeMediaImageUrl(letter.signatureUrl || "");
  const fontFamily = letter.fontFamily || "'Noto Sans Gujarati', 'DM Sans', Arial, sans-serif";
  const lineHeight = letter.lineHeight || "1.65";
  const isFullPageBg = Boolean(letterheadUrl && letterheadMode === "fullpage");
  const pages =
    Array.isArray(precomputedPages) && precomputedPages.length > 0
      ? precomputedPages
      : paginateLetterContent(letter, letter.bodyHtml || "");

  const escHtml = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br/>");

  const renderPageHtml = (pg, idx) => {
    const isFirst = idx === 0;
    const showBgOnThisPage = isFullPageBg && (isFirst || repeatLh);
    const topPad = isFirst ? padTop : contPadTop;
    const framePadStyle = isFullPageBg
      ? `padding: ${topPad}px ${padX}px ${padBottom}px;`
      : borderStyleMap[letter.pageBorder || "none"] || "";
    const lbl = getLetterFieldLabels(letter.letterLang || "en");

    // Custom Subject formatting & alignment chosen by Admin
    const subAlign = letter.subjectAlign || "left";
    const subIndent = Number(letter.subjectIndent || 0);
    const subBold = letter.subjectBold !== false;
    const subItalic = Boolean(letter.subjectItalic);
    const subUnderline = Boolean(letter.subjectUnderline);
    const subHighlight = letter.subjectHighlight || "";
    const subWrapStyle = [
      `text-align: ${subAlign}`,
      subIndent > 0 && subAlign === "left" ? `padding-left: ${subIndent}px` : ""
    ]
      .filter(Boolean)
      .join("; ");
    const subSpanStyle = [
      `font-weight: ${subBold ? 700 : 400}`,
      subItalic ? "font-style: italic" : "",
      subUnderline ? "text-decoration: underline" : "",
      subHighlight ? `background: ${subHighlight}; padding: 2px 6px; border-radius: 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone;` : ""
    ]
      .filter(Boolean)
      .join("; ");

    return `
      <div class="sheet${idx < pages.length - 1 ? " page-break" : ""}">
        ${showBgOnThisPage ? `<img class="bg-letterhead" src="${letterheadUrl}" alt="Letterhead" />` : ""}
        <div class="frame" style="${framePadStyle}">
          ${isFirst && !isFullPageBg && letterheadUrl ? `<img class="letterhead" src="${letterheadUrl}" alt="Letterhead" />` : ""}
          ${isFirst && letter.orgHeading ? `<div class="org-heading">${escHtml(letter.orgHeading)}</div>` : ""}
          ${
            isFirst && (letter.refNo || letter.date)
              ? `<div class="meta-row">
                  <span>${letter.refNo ? `${lbl.ref} ${escHtml(letter.refNo)}` : ""}</span>
                  <span>${letter.date ? `${lbl.date} ${escHtml(letter.date)}` : ""}</span>
                </div>`
              : ""
          }
          ${isFirst && letter.recipient ? `<div class="recipient">${escHtml(letter.recipient)}</div>` : ""}
          ${isFirst && letter.subject ? `<div class="subject-box" style="${subWrapStyle}"><span style="${subSpanStyle}">${lbl.subject} ${escHtml(letter.subject)}</span></div>` : ""}
          ${
            !isFirst && !repeatLh && letter.subject
              ? `<div class="cont-header"><span>${escHtml(letter.subject)}</span><span>${lbl.pageOf(pg.pageNo, pages.length)}</span></div>`
              : ""
          }
          <div class="letter-body">${pg.bodyHtml || ""}</div>
          ${
            pg.showSignature && (signatureUrl || letter.signatoryName || letter.signatoryRole)
              ? `<div class="sign-block">
                  <div class="sign-inner">
                    ${signatureUrl ? `<img class="sign-img" src="${signatureUrl}" alt="Signature" />` : ""}
                    ${letter.signatoryName ? `<div style="font-weight:800;font-size:14.5px;">${escHtml(letter.signatoryName)}</div>` : ""}
                    ${letter.signatoryRole ? `<div style="font-size:13px;color:#4b5563;">${escHtml(letter.signatoryRole)}</div>` : ""}
                  </div>
                </div>`
              : ""
          }
          ${
            pages.length > 1
              ? `<div class="page-num-footer">${lbl.pageOf(pg.pageNo, pages.length)}</div>`
              : ""
          }
        </div>
      </div>`;
  };

  const html = `<!DOCTYPE html>
<html lang="gu">
<head>
  <meta charset="utf-8" />
  <title>${escHtml(letter.title || letter.subject || "Official Letter")}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Gujarati:wght@400;600;700;800&family=Playfair+Display:wght@600;700&display=swap" rel="stylesheet">
  <style>
    @page { size: A4; margin: ${isFullPageBg ? "0mm" : "12mm"}; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #f1f5f9;
      font-family: ${fontFamily};
      color: #111827;
      line-height: ${lineHeight};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .print-toolbar {
      position: sticky;
      top: 0;
      background: #0f172a;
      color: #fff;
      padding: 10px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      z-index: 10;
      font-family: system-ui, sans-serif;
    }
    .print-btn {
      background: #e8650a;
      color: #fff;
      border: none;
      padding: 8px 16px;
      border-radius: 8px;
      font-weight: 700;
      cursor: pointer;
      font-size: 14px;
    }
    .sheet {
      position: relative;
      width: 210mm;
      height: 297mm;
      margin: 16px auto;
      background: #fff;
      padding: ${isFullPageBg ? "0" : "14mm"};
      box-shadow: 0 10px 30px rgba(0,0,0,0.15);
      overflow: hidden;
    }
    .sheet.page-break { page-break-after: always; break-after: page; }
    .bg-letterhead {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: fill;
      z-index: 0;
      pointer-events: none;
    }
    .frame {
      position: relative;
      z-index: 1;
      height: ${isFullPageBg ? "297mm" : "265mm"};
      display: flex;
      flex-direction: column;
      justify-content: ${vAlign === "center" ? "center" : vAlign === "spread" ? "space-between" : "flex-start"};
    }
    .cont-header {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      font-weight: 700;
      color: #64748b;
      padding-bottom: 6px;
      margin-bottom: 14px;
      border-bottom: 1px solid #e2e8f0;
    }
    .page-num-footer {
      position: absolute;
      bottom: 18px;
      right: 32px;
      font-size: 11px;
      font-weight: 700;
      color: #64748b;
    }
    .letterhead {
      width: 100%;
      max-height: ${letter.letterheadHeight || 150}px;
      object-fit: contain;
      display: block;
      margin: 0 auto 12px;
    }
    .org-heading {
      text-align: center;
      font-size: 20px;
      font-weight: 800;
      color: #7a1c1c;
      margin: 0 0 10px;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      font-size: 13.5px;
      font-weight: 600;
      margin-bottom: 14px;
    }
    .recipient {
      margin-bottom: 12px;
      font-size: 14.5px;
      white-space: pre-wrap;
    }
    .subject-box {
      margin: 10px 0 14px;
      font-size: 15px;
      font-weight: 700;
    }
    .letter-body {
      flex: ${vAlign === "spread" ? "1" : "0 0 auto"};
      font-size: 14.5px;
    }
    .letter-body p { margin: 0 0 10px; min-height: 1.25em; white-space: pre-wrap; }
    .letter-body p:empty::before { content: "\\00a0"; }
    .letter-body img { max-width: 100%; height: auto; border-radius: 6px; margin: 8px 0; }
    .letter-body hr { border: none; border-top: 1.5px solid #cbd5e1; margin: 14px 0; }
    .letter-body table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    .letter-body th, .letter-body td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
    .letter-body blockquote {
      border-left: 4px solid #e8650a;
      background: #fff7ed;
      margin: 10px 0;
      padding: 10px 14px;
      border-radius: 6px;
    }
    .ql-align-center { text-align: center; }
    .ql-align-right { text-align: right; }
    .ql-align-justify { text-align: justify; }
    .ql-indent-1 { padding-left: 3em; }
    .ql-indent-2 { padding-left: 6em; }
    .ql-indent-3 { padding-left: 9em; }
    .ql-indent-4 { padding-left: 12em; }
    .ql-indent-5 { padding-left: 15em; }
    .ql-indent-6 { padding-left: 18em; }
    .ql-indent-7 { padding-left: 21em; }
    .ql-indent-8 { padding-left: 24em; }
    .sign-block {
      margin-top: 28px;
      display: flex;
      justify-content: flex-end;
    }
    .sign-inner {
      text-align: center;
      min-width: 190px;
    }
    .sign-img {
      max-height: 75px;
      max-width: 180px;
      object-fit: contain;
      display: block;
      margin: 0 auto 6px;
    }
    @media print {
      body { background: #fff; }
      .print-toolbar { display: none !important; }
      .sheet { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <span>📄 <strong>${escHtml(letter.title || letter.subject || "Official Letter")}</strong> (${pages.length} ${pages.length === 1 ? "Page" : "Pages"}) — Choose "Save as PDF" in the print dialog</span>
    <button class="print-btn" onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>
  ${pages.map((pg, idx) => renderPageHtml(pg, idx)).join("")}
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } catch {
      // user can click Print / Save as PDF button
    }
  }, 600);
}

// Load an image cleanly with CORS so HTML5 2D Canvas is NEVER tainted
async function loadCleanCorsImage(url) {
  if (!url) return null;
  const tryLoad = (src, useCors) =>
    new Promise((resolve) => {
      const img = new Image();
      if (useCors) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  if (url.startsWith("data:") || url.startsWith("blob:")) {
    return tryLoad(url, false);
  }

  // 1. Try fetch -> objectURL (completely avoids CORS canvas taint when server allows CORS)
  try {
    const res = await fetch(url, { mode: "cors", credentials: "omit" });
    if (res.ok) {
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const img = await tryLoad(objUrl, false);
      URL.revokeObjectURL(objUrl);
      if (img) return img;
    }
  } catch {
    // fallback below
  }

  // 2. Try direct Image with crossOrigin="anonymous" + cache-buster (prevents non-CORS cached response)
  const sep = url.includes("?") ? "&" : "?";
  const img = await tryLoad(`${url}${sep}cb=${Date.now()}`, true);
  if (img) return img;

  return null;
}

// Render a single A4 letter page using pure HTML5 2D Canvas (100% taint-free across Chrome, Edge & Firefox!)
export async function renderLetterPageToPngBlob(letter, pageObj, totalPages = 1) {
  const scale = 1.5; // 1191 x 1684 crisp HD A4 PNG
  const W = 794;
  const H = 1123;

  const rawLhUrl = normalizeMediaImageUrl(letter.letterheadUrl || "");
  const rawSigUrl = normalizeMediaImageUrl(letter.signatureUrl || "");
  const isFirst = (pageObj?.pageNo || 1) === 1;
  const isFullPageBg = Boolean(rawLhUrl && (letter.letterheadMode || "fullpage") === "fullpage");
  const repeatLh = Boolean(letter.repeatLetterheadOnAllPages);
  const showBgOnThisPage = isFullPageBg && (isFirst || repeatLh);

  const [lhImg, sigImg] = await Promise.all([
    showBgOnThisPage || (isFirst && rawLhUrl) ? loadCleanCorsImage(rawLhUrl) : Promise.resolve(null),
    pageObj?.showSignature && rawSigUrl ? loadCleanCorsImage(rawSigUrl) : Promise.resolve(null)
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  // White A4 background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const padTop = isFullPageBg ? Number(letter.letterheadPadTop ?? 255) : 48;
  const padX = isFullPageBg ? Number(letter.letterheadPadX ?? 56) : 52;
  const padBottom = isFullPageBg ? Number(letter.letterheadPadBottom ?? 80) : 48;
  const contPadTop = isFullPageBg && repeatLh ? padTop : 64;
  const topPad = isFirst ? padTop : contPadTop;
  const maxWidth = W - padX * 2;
  const fontFamily = letter.fontFamily || "'Noto Sans Gujarati', 'DM Sans', Arial, sans-serif";
  const lineHFactor = parseFloat(letter.lineHeight || "1.65") || 1.65;
  const baseFontSize = 14.5;
  const lineStep = Math.round(baseFontSize * lineHFactor);
  const lbl = getLetterFieldLabels(letter.letterLang || "en");

  // 1. Full-page Letterhead Background
  if (showBgOnThisPage && lhImg) {
    ctx.drawImage(lhImg, 0, 0, W, H);
  } else if (!isFullPageBg && letter.pageBorder && letter.pageBorder !== "none") {
    ctx.strokeStyle = letter.pageBorder === "heritage" ? "#7a1c1c" : "#1f2937";
    ctx.lineWidth = letter.pageBorder === "simple" ? 1.5 : 3;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    if (letter.pageBorder === "heritage" || letter.pageBorder === "double") {
      ctx.strokeStyle = letter.pageBorder === "heritage" ? "#d4a017" : "#1f2937";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(32, 32, W - 64, H - 64);
    }
  }

  let y = topPad;
  ctx.textBaseline = "top";

  // Helper: word-wrap & draw a line of styled runs (supports bold, italic, underline, color, highlight)
  const drawWrappedText = (text, x, widthLimit, opts = {}) => {
    const fSize = opts.fontSize || baseFontSize;
    const weight = opts.bold ? "700" : "400";
    const style = opts.italic ? "italic" : "normal";
    const align = opts.align || "left";
    const color = opts.color || "#111827";
    const highlight = opts.highlight || "";
    const underline = Boolean(opts.underline);
    const step = Math.round(fSize * lineHFactor);

    ctx.font = `${style} ${weight} ${fSize}px ${fontFamily}`;
    const rawLines = String(text || "").split("\n");

    rawLines.forEach((rawLine) => {
      if (!rawLine.trim()) {
        y += step;
        return;
      }
      const words = rawLine.split(" ");
      let cur = "";
      const outLines = [];
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width > widthLimit && cur) {
          outLines.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      if (cur) outLines.push(cur);

      outLines.forEach((ln) => {
        const tw = ctx.measureText(ln).width;
        let dx = x;
        if (align === "center") dx = x + (widthLimit - tw) / 2;
        else if (align === "right") dx = x + widthLimit - tw;

        if (highlight) {
          ctx.fillStyle = highlight;
          ctx.fillRect(dx - 4, y - 2, tw + 8, fSize + 6);
        }
        ctx.fillStyle = color;
        ctx.fillText(ln, dx, y);

        if (underline) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(dx, y + fSize + 2);
          ctx.lineTo(dx + tw, y + fSize + 2);
          ctx.stroke();
        }
        y += step;
      });
    });
  };

  // 2. Top Banner Letterhead (if banner mode)
  if (isFirst && !isFullPageBg && lhImg) {
    const maxH = Number(letter.letterheadHeight || 145);
    const ratio = Math.min(maxWidth / lhImg.width, maxH / lhImg.height);
    const dw = lhImg.width * ratio;
    const dh = lhImg.height * ratio;
    ctx.drawImage(lhImg, padX + (maxWidth - dw) / 2, y, dw, dh);
    y += dh + 14;
  }

  // 3. Org Heading
  if (isFirst && letter.orgHeading) {
    drawWrappedText(letter.orgHeading, padX, maxWidth, {
      fontSize: 20,
      bold: true,
      align: "center",
      color: "#7a1c1c"
    });
    y += 6;
  }

  // 4. Ref No & Date
  if (isFirst && (letter.refNo || letter.date)) {
    ctx.font = `600 13.5px ${fontFamily}`;
    ctx.fillStyle = "#111827";
    if (letter.refNo) {
      ctx.fillText(`${lbl.ref} ${letter.refNo}`, padX, y);
    }
    if (letter.date) {
      const dateStr = `${lbl.date} ${letter.date}`;
      const dw = ctx.measureText(dateStr).width;
      ctx.fillText(dateStr, padX + maxWidth - dw, y);
    }
    y += 28;
  }

  // 5. Recipient (To)
  if (isFirst && letter.recipient) {
    drawWrappedText(letter.recipient, padX, maxWidth, { fontSize: 14.5 });
    y += 8;
  }

  // 6. Subject (with alignment, slide indent, bold/italic/underline & text-only highlight)
  if (isFirst && letter.subject) {
    const subAlign = letter.subjectAlign || "left";
    const subIndent = subAlign === "left" ? Number(letter.subjectIndent || 0) : 0;
    drawWrappedText(`${lbl.subject} ${letter.subject}`, padX + subIndent, maxWidth - subIndent, {
      fontSize: 15,
      bold: letter.subjectBold !== false,
      italic: Boolean(letter.subjectItalic),
      underline: Boolean(letter.subjectUnderline),
      align: subAlign,
      highlight: letter.subjectHighlight || ""
    });
    y += 10;
  }

  // Continuation header on Page 2+ (when not repeating letterhead)
  if (!isFirst && !repeatLh && letter.subject) {
    ctx.font = `700 12px ${fontFamily}`;
    ctx.fillStyle = "#64748b";
    ctx.fillText(letter.subject, padX, y);
    const pgStr = lbl.pageOf(pageObj.pageNo, totalPages);
    ctx.fillText(pgStr, padX + maxWidth - ctx.measureText(pgStr).width, y);
    y += 20;
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + maxWidth, y);
    ctx.stroke();
    y += 14;
  }

  // 7. Body HTML blocks (preserving blank lines, numbered/bullet lists, headings, alignment, indents, blockquotes, hr)
  const tmp = document.createElement("div");
  tmp.innerHTML = pageObj?.bodyHtml || "";

  const getBlockIndentPx = (el) => {
    const cls = String(el?.className || "");
    const m = cls.match(/ql-indent-(\d+)/);
    return m ? parseInt(m[1], 10) * 32 : 0;
  };
  const getBlockAlign = (el) => {
    const cls = String(el?.className || "");
    if (cls.includes("ql-align-center")) return "center";
    if (cls.includes("ql-align-right")) return "right";
    return "left";
  };

  const renderElement = (el) => {
    if (!el) return;
    if (el.nodeType === 3) {
      if ((el.nodeValue || "").trim()) drawWrappedText(el.nodeValue, padX, maxWidth);
      return;
    }
    if (el.nodeType !== 1) return;
    const tag = el.tagName.toLowerCase();

    if (tag === "hr") {
      y += 6;
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(padX + maxWidth, y);
      ctx.stroke();
      y += 14;
      return;
    }

    if (tag === "ol" || tag === "ul") {
      const startNum = parseInt(el.getAttribute("start") || "1", 10) || 1;
      const items = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === "li");
      items.forEach((li, idx) => {
        const ind = getBlockIndentPx(li);
        const prefix = tag === "ol" ? `${startNum + idx}. ` : "• ";
        const txt = (li.textContent || "").trim();
        drawWrappedText(`${prefix}${txt}`, padX + 20 + ind, maxWidth - 20 - ind, {
          bold: Boolean(li.querySelector("strong, b")) && li.textContent.trim() === (li.querySelector("strong, b")?.textContent || "").trim()
        });
      });
      y += 6;
      return;
    }

    if (tag === "blockquote") {
      const startY = y;
      const txt = (el.textContent || "").trim();
      if (txt) {
        y += 8;
        drawWrappedText(txt, padX + 18, maxWidth - 24, { color: "#1f2937" });
        y += 6;
        ctx.fillStyle = "rgba(255, 247, 237, 0.45)";
        ctx.fillRect(padX, startY, maxWidth, y - startY);
        ctx.fillStyle = "#e8650a";
        ctx.fillRect(padX, startY, 4, y - startY);
        // Redraw text crisp on top
        y = startY + 8;
        drawWrappedText(txt, padX + 18, maxWidth - 24, { color: "#1f2937" });
        y += 12;
      }
      return;
    }

    // Headings & Paragraphs (including blank Enter lines <p><br></p>)
    const ind = getBlockIndentPx(el);
    const align = getBlockAlign(el);
    const fSize = tag === "h1" ? 21 : tag === "h2" ? 18 : tag === "h3" ? 16 : baseFontSize;
    const txt = el.textContent || "";

    if (!txt.trim()) {
      // Preserve blank Enter lines!
      y += lineStep;
      return;
    }

    const isAllBold =
      tag.startsWith("h") ||
      (Boolean(el.querySelector("strong, b")) &&
        txt.trim() === (el.querySelector("strong, b")?.textContent || "").trim());
    const isAllItalic =
      Boolean(el.querySelector("em, i")) &&
      txt.trim() === (el.querySelector("em, i")?.textContent || "").trim();
    const isAllUnderline =
      Boolean(el.querySelector("u")) &&
      txt.trim() === (el.querySelector("u")?.textContent || "").trim();

    drawWrappedText(txt, padX + ind, maxWidth - ind, {
      fontSize: fSize,
      bold: isAllBold,
      italic: isAllItalic,
      underline: isAllUnderline,
      align
    });
    y += 4;
  };

  Array.from(tmp.childNodes).forEach(renderElement);

  // 8. Signature & Signatory Block
  if (pageObj?.showSignature && (sigImg || letter.signatoryName || letter.signatoryRole)) {
    const sigBlockW = 210;
    const sigX = padX + maxWidth - sigBlockW;
    let sigY = Math.max(y + 20, letter.verticalAlign === "spread" ? H - padBottom - 120 : y + 20);
    if (sigY > H - padBottom - 60) sigY = H - padBottom - 60;

    if (sigImg) {
      const ratio = Math.min(180 / sigImg.width, 75 / sigImg.height);
      const sw = sigImg.width * ratio;
      const sh = sigImg.height * ratio;
      ctx.drawImage(sigImg, sigX + (sigBlockW - sw) / 2, sigY, sw, sh);
      sigY += sh + 6;
    }
    if (letter.signatoryName) {
      ctx.font = `700 14.5px ${fontFamily}`;
      ctx.fillStyle = "#111827";
      const nw = ctx.measureText(letter.signatoryName).width;
      ctx.fillText(letter.signatoryName, sigX + (sigBlockW - nw) / 2, sigY);
      sigY += 20;
    }
    if (letter.signatoryRole) {
      ctx.font = `400 13px ${fontFamily}`;
      ctx.fillStyle = "#4b5563";
      const rw = ctx.measureText(letter.signatoryRole).width;
      ctx.fillText(letter.signatoryRole, sigX + (sigBlockW - rw) / 2, sigY);
    }
  }

  // 9. Page Number Footer (multi-page)
  if (totalPages > 1) {
    ctx.font = `700 11px ${fontFamily}`;
    ctx.fillStyle = "#64748b";
    const pTxt = lbl.pageOf(pageObj.pageNo, totalPages);
    ctx.fillText(pTxt, W - 32 - ctx.measureText(pTxt).width, H - 28);
  }

  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG generation failed."));
    }, "image/png");
  });
}

export async function copyLetterPageImageToClipboard(letter, pageObj, totalPages = 1) {
  // Pass the PNG Promise directly inside ClipboardItem synchronously on user click!
  // This preserves the user-gesture token in Edge, Chrome & Safari (even in InPrivate mode).
  const pngPromise = renderLetterPageToPngBlob(letter, pageObj, totalPages);

  if (navigator.clipboard && typeof window.ClipboardItem !== "undefined") {
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": pngPromise })]);
      const blob = await pngPromise;
      return { copied: true, blob };
    } catch {
      // Fallback: try writing the resolved blob directly
      const blob = await pngPromise;
      try {
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        return { copied: true, blob };
      } catch {
        // Final fallback: auto-download PNG so user never pastes an old screenshot
        const safeName = `${(letter.title || letter.subject || "Letter").replace(/[^\w\s-]/g, "_")}_P${pageObj?.pageNo || 1}.png`;
        downloadBlobAsFile(blob, safeName);
        return { copied: false, blob };
      }
    }
  }

  const blob = await pngPromise;
  const safeName = `${(letter.title || letter.subject || "Letter").replace(/[^\w\s-]/g, "_")}_P${pageObj?.pageNo || 1}.png`;
  downloadBlobAsFile(blob, safeName);
  return { copied: false, blob };
}

export function downloadBlobAsFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Native OS / Mobile Share (attaches actual PNG file directly to WhatsApp on Windows 11 / Android / iOS)
export async function shareLetterBlobNative(blob, letter, pageNo = 1) {
  const safeName = `${(letter.title || letter.subject || "Letter").replace(/[^\w\s-]/g, "_").slice(0, 40)}_P${pageNo}.png`;
  const file = new File([blob], safeName, { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({
      title: letter.title || letter.subject || "Official Letter",
      text: letter.subject || "",
      files: [file]
    });
    return true;
  }
  return false;
}
