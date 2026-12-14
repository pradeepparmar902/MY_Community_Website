import * as XLSX from "xlsx";
import {
  callGoogleDriveScript,
  extractGoogleDriveFileId,
  fbFetchNewspaperStore,
  fbFetchNewspaperViews,
  fbSaveNewspaperStore,
  fbSaveNewspaperViews,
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

const LOCAL_STORAGE_KEY = "community_newspaper_store_v1";

export const DEFAULT_NEWSPAPER_DATA = {
  editions: [],
  newsItems: [],
  editorialTeam: [],
  nextPostItSeq: 1,
  updatedAt: ""
};

export const formatPostItNumber = (seq) => {
  const n = Number(seq) || 1;
  return `MP-${String(n).padStart(3, "0")}`;
};

export const parsePostItSeq = (postItNumber) => {
  const m = String(postItNumber || "").match(/(\d+)$/);
  return m ? parseInt(m[1], 10) : 0;
};

export const ensurePostItNumbers = (items = [], savedNextSeq = 1) => {
  let maxSeq = Math.max(0, (Number(savedNextSeq) || 1) - 1);
  items.forEach((it) => {
    const s = Number(it?.postItSeq) || parsePostItSeq(it?.postItNumber);
    if (s > maxSeq) maxSeq = s;
  });

  // Assign numbers oldest-first to any legacy items missing a number
  const byOldest = [...items].sort((a, b) => {
    const ta = new Date(a?.createdAt || a?.updatedAt || 0).getTime();
    const tb = new Date(b?.createdAt || b?.updatedAt || 0).getTime();
    return ta - tb;
  });

  const assigned = new Map();
  byOldest.forEach((it) => {
    const existingSeq = Number(it?.postItSeq) || parsePostItSeq(it?.postItNumber);
    if (existingSeq > 0) {
      assigned.set(it.id, {
        postItSeq: existingSeq,
        postItNumber: it.postItNumber || formatPostItNumber(existingSeq)
      });
    } else {
      maxSeq += 1;
      assigned.set(it.id, {
        postItSeq: maxSeq,
        postItNumber: formatPostItNumber(maxSeq)
      });
    }
  });

  const numberedItems = items.map((it) => {
    const meta = assigned.get(it.id);
    return meta ? { ...it, ...meta } : it;
  });

  return {
    items: numberedItems,
    nextPostItSeq: maxSeq + 1
  };
};

export const ensureNewspaperConfigLoaded = async () => {
  await ensureMatrimonyStorageConfigLoaded();
};

export const getNewspaperStorageInfo = () => {
  const cfg = getStorageConfig();
  const sec = cfg?.sections?.newspaper || {
    dataProvider: "gdrive",
    mediaProvider: "gdrive",
    folderName: "Meghu_Pushp_Newspaper"
  };
  const hasGDriveUrl = Boolean((cfg?.gdriveScriptUrl || "").trim());
  return {
    dataProvider: sec.dataProvider || "gdrive",
    mediaProvider: sec.mediaProvider || "gdrive",
    folderName: sec.folderName || "Meghu_Pushp_Newspaper",
    gdriveFolderId: cfg?.gdriveFolderId || "",
    gdriveRootUrl: cfg?.gdriveFolderId
      ? `https://drive.google.com/drive/folders/${cfg.gdriveFolderId}`
      : "",
    hasGDriveUrl,
    effectiveDataProvider: sec.dataProvider === "gdrive" && hasGDriveUrl ? "gdrive" : "hostinger",
    effectiveMediaProvider: sec.mediaProvider === "gdrive" && hasGDriveUrl ? "gdrive" : "hostinger"
  };
};

export const ensureNewspaperDriveFolder = async () => {
  await ensureNewspaperConfigLoaded();
  const cfg = getStorageConfig();
  const sec = cfg?.sections?.newspaper || { folderName: "Meghu_Pushp_Newspaper" };
  const folderName = sec.folderName || "Meghu_Pushp_Newspaper";
  if (!cfg?.gdriveScriptUrl) {
    return {
      ok: false,
      folderName,
      error: "Google Drive Script URL is not configured in Storage Routing yet."
    };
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
      rootFolderUrl: res?.folderUrl || (cfg.gdriveFolderId ? `https://drive.google.com/drive/folders/${cfg.gdriveFolderId}` : ""),
      subFolders: res?.subFolders || []
    };
  } catch (err) {
    return {
      ok: false,
      folderName,
      error: err?.message || "Could not verify Google Drive folder."
    };
  }
};

export const getNewspaperUserRole = (email, editorialTeam = [], rolesOverride = null) => {
  if (!email) return null;
  const cleanEmail = String(email).trim().toLowerCase();
  if (isMasterAdminEmail(cleanEmail)) return "admin";

  // Check Meghu Pushp's own editorialTeam list first
  if (Array.isArray(editorialTeam)) {
    const member = editorialTeam.find(
      (m) => String(m?.email || "").trim().toLowerCase() === cleanEmail
    );
    if (member) {
      if (member.role === "admin") return "admin";
      if (member.role === "editor") return "editor";
      return "assistant_editor";
    }
  }

  // Fallback to global trustAccessRoles permissions
  const roles = Array.isArray(rolesOverride) ? rolesOverride : getStoredAccessRoles();
  const role = roles.find((r) => String(r?.email || "").trim().toLowerCase() === cleanEmail);
  if (!role || !Array.isArray(role.permissions)) return null;
  if (
    role.permissions.includes("newspaper") ||
    role.permissions.includes("meghupushp") ||
    role.permissions.includes("editor") ||
    role.permissions.includes("matrimony")
  ) {
    return "editor";
  }
  if (
    role.permissions.includes("assistant_editor") ||
    role.permissions.includes("assistant_admin") ||
    role.permissions.includes("newspaper_assistant")
  ) {
    return "assistant_editor";
  }
  return null;
};

export const hasNewspaperAdminAccess = (email, editorialTeam = [], rolesOverride = null) => {
  return Boolean(getNewspaperUserRole(email, editorialTeam, rolesOverride));
};

export const canPublishFinalEdition = (role) => role === "admin" || role === "editor";

export const getNewspaperAdminAuth = () => getStoredAdminAuth();
export const signInNewspaperAdmin = (email, password) => signInMatrimonyAdmin(email, password);
export const signOutNewspaperAdmin = () => signOutMatrimonyAdmin();

export const sortEditionsNewestFirst = (editions = []) => {
  const hasCustomOrder = editions.some((e) => typeof e?.sortOrder === "number");
  return [...editions].sort((a, b) => {
    if (hasCustomOrder) {
      const oa = typeof a?.sortOrder === "number" ? a.sortOrder : Number.MAX_SAFE_INTEGER;
      const ob = typeof b?.sortOrder === "number" ? b.sortOrder : Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
    }
    const da = new Date(a?.date || a?.createdAt || 0).getTime();
    const db = new Date(b?.date || b?.createdAt || 0).getTime();
    if (db !== da) return db - da;
    return String(b?.createdAt || "").localeCompare(String(a?.createdAt || ""));
  });
};

export const sortNewsItemsNewestFirst = (items = []) => {
  return [...items].sort((a, b) => {
    const ta = new Date(a?.updatedAt || a?.createdAt || a?.targetDate || 0).getTime();
    const tb = new Date(b?.updatedAt || b?.createdAt || b?.targetDate || 0).getTime();
    return tb - ta;
  });
};

export const normalizeNewspaperData = (raw) => {
  const list = Array.isArray(raw?.editions) ? raw.editions : [];
  const rawNews = Array.isArray(raw?.newsItems) ? raw.newsItems : [];
  const editorialTeam = Array.isArray(raw?.editorialTeam) ? raw.editorialTeam : [];
  const { items: numberedNews, nextPostItSeq } = ensurePostItNumbers(rawNews, raw?.nextPostItSeq);
  return {
    editions: sortEditionsNewestFirst(list),
    newsItems: sortNewsItemsNewestFirst(numberedNews),
    editorialTeam,
    nextPostItSeq,
    updatedAt: raw?.updatedAt || ""
  };
};

export const readLocalNewspaperData = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_NEWSPAPER_DATA;
    return normalizeNewspaperData(JSON.parse(raw));
  } catch {
    return DEFAULT_NEWSPAPER_DATA;
  }
};

export const writeLocalNewspaperData = (data) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalizeNewspaperData(data)));
  } catch {}
};

export const loadNewspaperData = async (idToken = "") => {
  await ensureNewspaperConfigLoaded();
  try {
    const remote = await fbFetchNewspaperStore(idToken);
    if (remote && Array.isArray(remote.editions)) {
      const normalized = normalizeNewspaperData(remote);
      writeLocalNewspaperData(normalized);
      return { data: normalized, source: "remote" };
    }
  } catch {
    // Fallback to local cache
  }
  return { data: readLocalNewspaperData(), source: "local" };
};

export const saveNewspaperData = async (data, idToken = "") => {
  await ensureNewspaperConfigLoaded();
  const { items: numberedNews, nextPostItSeq } = ensurePostItNumbers(
    data?.newsItems || [],
    data?.nextPostItSeq
  );
  const payload = {
    editions: sortEditionsNewestFirst(data?.editions || []),
    newsItems: sortNewsItemsNewestFirst(numberedNews),
    editorialTeam: Array.isArray(data?.editorialTeam) ? data.editorialTeam : [],
    nextPostItSeq,
    updatedAt: new Date().toISOString()
  };
  writeLocalNewspaperData(payload);

  try {
    const ok = await fbSaveNewspaperStore(payload, idToken);
    return { ok: Boolean(ok), data: payload };
  } catch (err) {
    return { ok: false, data: payload, error: err?.message || "Failed to sync to remote storage" };
  }
};

export const POSTIT_LIMITS = {
  photo: 10,
  pdf: 2,
  video: 2
};

export const uploadNewsAttachment = async (file, newsMeta = {}) => {
  await ensureNewspaperConfigLoaded();
  if (!file) throw new Error("Please select a file to attach.");

  const mime = String(file.type || "").toLowerCase();
  const name = String(file.name || "");
  const extMatch = name.match(/\.([a-zA-Z0-9]+)$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : "";

  let kind = newsMeta.kind || "";
  if (!kind) {
    if (mime.includes("pdf") || ext === "pdf") kind = "pdf";
    else if (mime.startsWith("video/") || ["mp4", "webm", "mov", "m4v", "avi"].includes(ext)) kind = "video";
    else if (mime.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) kind = "photo";
    else throw new Error("Unsupported file type. Please upload Photos, PDFs, or Videos.");
  }

  const maxBytes = kind === "video" ? 35 * 1024 * 1024 : kind === "pdf" ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`${file.name} is too large (max ${mb} MB for ${kind}).`);
  }

  const datePart = new Date().toISOString().slice(0, 10);
  const slugPart = String(newsMeta.label || newsMeta.headline || "postit")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  const safeExt = ext || (kind === "pdf" ? "pdf" : kind === "video" ? "mp4" : "jpg");
  const customFileName = `PostIt_${kind}_${datePart}_${slugPart || "Note"}_${Date.now().toString().slice(-4)}.${safeExt}`;
  const storageInfo = getNewspaperStorageInfo();

  let uploadedUrl = "";
  if (storageInfo.hasGDriveUrl) {
    uploadedUrl = await uploadFileToGoogleDrive(file, "newspaper", customFileName);
  } else {
    uploadedUrl = await uploadMediaBySection(file, "newspaper", customFileName);
  }

  const fileId = extractGoogleDriveFileId(uploadedUrl) || "";
  let previewUrl = uploadedUrl;
  let openUrl = uploadedUrl;

  if (fileId) {
    if (kind === "photo") {
      previewUrl = `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
      openUrl = `https://drive.google.com/file/d/${fileId}/view`;
    } else if (kind === "pdf" || kind === "video") {
      previewUrl = `https://drive.google.com/file/d/${fileId}/preview`;
      openUrl = `https://drive.google.com/file/d/${fileId}/view`;
    }
  }

  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    url: uploadedUrl,
    previewUrl,
    openUrl,
    fileName: file.name || customFileName,
    fileId,
    size: file.size || 0
  };
};

export const getPdfPreviewUrl = (rawUrl) => {
  const u = String(rawUrl || "").trim();
  if (!u) return "";
  const gdriveId = extractGoogleDriveFileId(u);
  if (gdriveId) {
    return `https://drive.google.com/file/d/${gdriveId}/preview`;
  }
  return u;
};

export const getPdfDownloadUrl = (rawUrl) => {
  const u = String(rawUrl || "").trim();
  if (!u) return "";
  const gdriveId = extractGoogleDriveFileId(u);
  if (gdriveId) {
    return `https://drive.google.com/uc?export=download&id=${gdriveId}`;
  }
  return u;
};

export const getPdfOpenUrl = (rawUrl) => {
  const u = String(rawUrl || "").trim();
  if (!u) return "";
  const gdriveId = extractGoogleDriveFileId(u);
  if (gdriveId) {
    return `https://drive.google.com/file/d/${gdriveId}/view`;
  }
  return u;
};

export const uploadNewspaperPdf = async (file, editionMeta = {}) => {
  await ensureNewspaperConfigLoaded();
  if (!file) throw new Error("Please select a PDF file to upload.");

  const isPdf =
    String(file.type || "").toLowerCase().includes("pdf") ||
    String(file.name || "").toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    throw new Error("Only PDF files (.pdf) are supported for Meghu Pushp editions.");
  }

  const maxBytes = 35 * 1024 * 1024; // 35 MB safety cap for base64 Apps Script upload
  if (file.size > maxBytes) {
    throw new Error("PDF file is too large (max 35 MB). Please compress the PDF or paste a Google Drive link.");
  }

  const datePart = (editionMeta.date || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, "");
  const slugPart = String(editionMeta.subject || file.name || "edition")
    .replace(/\.pdf$/i, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  const customFileName = `MeghuPushp_${datePart}_${slugPart || "Edition"}.pdf`;

  const storageInfo = getNewspaperStorageInfo();

  if (storageInfo.hasGDriveUrl) {
    const uploadedUrl = await uploadFileToGoogleDrive(file, "newspaper", customFileName);
    return {
      pdfUrl: uploadedUrl,
      fileId: extractGoogleDriveFileId(uploadedUrl) || "",
      fileName: customFileName,
      storageProvider: "gdrive",
      folderName: storageInfo.folderName
    };
  }

  // Fallback to Hostinger / configured media router if Google Drive Script URL is not configured yet
  const fallbackUrl = await uploadMediaBySection(file, "newspaper", customFileName);
  return {
    pdfUrl: fallbackUrl,
    fileId: extractGoogleDriveFileId(fallbackUrl) || "",
    fileName: customFileName,
    storageProvider: "hostinger",
    folderName: storageInfo.folderName
  };
};

const formatThumbnailForWhatsApp = (file, editionMeta = {}) =>
  new Promise((resolve) => {
    if (typeof document === "undefined" || typeof Image === "undefined") {
      resolve(file);
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const W = 1200;
        const H = 630;
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          resolve(file);
          return;
        }

        const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        if (ratio > 2.3) {
          // Wide masthead banner (like Meghu Pushp header): design a rich full-bleed editorial card with zero empty white gaps
          const grad = ctx.createLinearGradient(0, 0, 0, H);
          grad.addColorStop(0, "#102A36");
          grad.addColorStop(1, "#164E63");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, W, H);

          // Place the masthead edge-to-edge across the top half on a crisp white strip
          const drawW = W;
          const drawH = Math.min(360, Math.round(W / ratio));
          const drawY = 34;
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, drawY - 8, W, drawH + 16);
          ctx.drawImage(img, 0, drawY, drawW, drawH);

          // Clean editorial info block filling the bottom half
          const title = String(editionMeta.subject || "Meghu Pushp — Digital Edition").trim().slice(0, 58);
          const dateStr = editionMeta.date ? formatEditionDate(editionMeta.date, "en") : "";
          const infoStartY = drawY + drawH + 58;

          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 40px 'Segoe UI', Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(title, W / 2, infoStartY, W - 80);

          if (dateStr) {
            ctx.fillStyle = "#FED7AA";
            ctx.font = "600 26px 'Segoe UI', Arial, sans-serif";
            ctx.fillText(dateStr, W / 2, infoStartY + 48, W - 80);
          }

          // Call-to-action pill
          const pillW = 420;
          const pillH = 54;
          const pillX = (W - pillW) / 2;
          const pillY = H - 78;
          ctx.fillStyle = "#EA580C";
          ctx.beginPath();
          ctx.roundRect(pillX, pillY, pillW, pillH, 27);
          ctx.fill();

          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 24px 'Segoe UI', Arial, sans-serif";
          ctx.fillText("TAP TO READ FULL EDITION", W / 2, pillY + pillH / 2 + 1);
        } else {
          // Standard cover / front-page image: fill the 1200x630 card cleanly (cover crop)
          ctx.fillStyle = "#102A36";
          ctx.fillRect(0, 0, W, H);
          const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
          const drawW = Math.round(img.naturalWidth * scale);
          const drawH = Math.round(img.naturalHeight * scale);
          const drawX = Math.round((W - drawW) / 2);
          const drawY = Math.round((H - drawH) / 2);
          ctx.drawImage(img, drawX, drawY, drawW, drawH);
        }

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            const formatted = new File([blob], "thumbnail_1200x630.jpg", { type: "image/jpeg" });
            resolve(formatted);
          },
          "image/jpeg",
          0.86
        );
      } catch {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });

export const uploadNewspaperThumbnail = async (file, editionMeta = {}) => {
  await ensureNewspaperConfigLoaded();
  if (!file) throw new Error("Please select a thumbnail image.");

  const isImage =
    String(file.type || "").toLowerCase().startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(String(file.name || ""));
  if (!isImage) {
    throw new Error("Thumbnail must be an image file (JPG, PNG, or WebP).");
  }

  const maxBytes = 8 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error("Thumbnail image is too large (max 8 MB).");
  }

  // Auto-frame into crisp 1200x630 HD JPEG so WhatsApp always renders a full-width large banner card
  const readyFile = await formatThumbnailForWhatsApp(file, editionMeta);

  const datePart = (editionMeta.date || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, "");
  const slugPart = String(editionMeta.subject || "edition")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  const customFileName = `MeghuPushp_Thumb_${datePart}_${slugPart || "Edition"}.jpg`;

  const storageInfo = getNewspaperStorageInfo();

  if (storageInfo.hasGDriveUrl) {
    const uploadedUrl = await uploadFileToGoogleDrive(readyFile, "newspaper", customFileName);
    const fileId = extractGoogleDriveFileId(uploadedUrl) || "";
    const thumbUrl = fileId
      ? `https://lh3.googleusercontent.com/d/${fileId}=s1600`
      : uploadedUrl;
    return {
      thumbnailUrl: thumbUrl,
      thumbnailFileId: fileId,
      thumbnailName: customFileName,
      storageProvider: "gdrive",
      folderName: storageInfo.folderName
    };
  }

  const fallbackUrl = await uploadMediaBySection(readyFile, "newspaper", customFileName);
  return {
    thumbnailUrl: fallbackUrl,
    thumbnailFileId: extractGoogleDriveFileId(fallbackUrl) || "",
    thumbnailName: customFileName,
    storageProvider: "hostinger",
    folderName: storageInfo.folderName
  };
};

export const getEditionShareUrl = (editionId) => {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set("page", "newspaper");
  if (editionId) url.searchParams.set("edition", editionId);
  return url.toString();
};

export const formatEditionDate = (dateStr, lang = "en") => {
  if (!dateStr) return "";
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  try {
    return dt.toLocaleDateString(lang === "gu" ? "gu-IN" : "en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  } catch {
    return dateStr;
  }
};

export const translateEnglishToGujarati = async (text) => {
  const raw = String(text || "").trim();
  if (!raw) return "";
  // Clean filename underscores into readable spaces for cleaner translation
  const cleaned = raw
    .replace(/Meghu\s*Pushp/gi, "Meghu Pushp")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const res = await fetch(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=gu&dt=t&q=${encodeURIComponent(cleaned)}`
  );
  if (!res.ok) {
    throw new Error("Translation service unavailable right now.");
  }
  const data = await res.json();
  const translated = Array.isArray(data?.[0])
    ? data[0].map((chunk) => chunk?.[0] || "").join("")
    : "";
  return translated.trim();
};

/* =========================================================================
   READER ANALYTICS & EDITION VIEW TRACKER
   ========================================================================= */

const LOCAL_VIEWS_KEY = "community_newspaper_views_v1";
const VISITOR_ID_KEY = "community_visitor_uid_v1";
const GEO_CACHE_KEY = "community_geo_cache_v1";
const RECENT_VIEW_DEDUP_MS = 60 * 1000;
const MAX_STORED_VIEWS = 2000;

const getOrCreateVisitorId = () => {
  try {
    let uid = localStorage.getItem(VISITOR_ID_KEY);
    if (!uid) {
      uid = `V-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      localStorage.setItem(VISITOR_ID_KEY, uid);
    }
    return uid;
  } catch {
    return `V-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }
};

const readKnownReaderIdentity = () => {
  let name = "";
  let mobile = "";
  let email = "";
  let memberType = "Guest";

  try {
    const rawPublic =
      localStorage.getItem("trustPublicProfile") || localStorage.getItem("globalProfile");
    if (rawPublic) {
      const p = JSON.parse(rawPublic);
      if (p && typeof p === "object") {
        name = String(p.name || p["Full Name"] || p.displayName || "").trim();
        mobile = String(p.mobile || p["Mobile Number"] || p.phone || "").trim();
        email = String(p.email || p["Email"] || "").trim();
        if (name || mobile || email) memberType = "Member";
      }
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

  return { name, mobile, email, memberType };
};

const detectDeviceAndBrowser = () => {
  if (typeof navigator === "undefined") {
    return { deviceType: "Unknown", os: "Unknown", browser: "Unknown", screen: "" };
  }
  const ua = navigator.userAgent || "";
  const isTablet = /iPad|Tablet|PlayBook/i.test(ua) || (/(Android)/i.test(ua) && !/Mobile/i.test(ua));
  const isMobile = !isTablet && /Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const deviceType = isMobile ? "Mobile" : isTablet ? "Tablet" : "Desktop";

  let os = "Other";
  if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  let browser = "Browser";
  if (/WhatsApp/i.test(ua)) browser = "WhatsApp In-App";
  else if (/Edg/i.test(ua)) browser = "Edge";
  else if (/CriOS|Chrome/i.test(ua) && !/OPR/i.test(ua)) browser = "Chrome";
  else if (/Safari/i.test(ua) && !/Chrome|CriOS/i.test(ua)) browser = "Safari";
  else if (/Firefox|FxiOS/i.test(ua)) browser = "Firefox";

  const screen =
    typeof window !== "undefined" && window.screen
      ? `${window.screen.width}x${window.screen.height}`
      : "";

  return { deviceType, os, browser, screen };
};

const fetchApproximateGeo = async () => {
  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || ""
      : "";

  try {
    const cached = sessionStorage.getItem(GEO_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {}

  const fallback = { city: "", region: "", country: "", ip: "", isp: "", timezone: tz };

  // Fast, free HTTPS Geo-IP lookup (never blocks or throws)
  try {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
    const res = await fetch("https://ipwho.is/", {
      signal: ctrl?.signal,
      cache: "no-store"
    });
    if (timer) clearTimeout(timer);
    if (res.ok) {
      const g = await res.json();
      if (g && g.success !== false) {
        const result = {
          city: String(g.city || "").trim(),
          region: String(g.region || "").trim(),
          country: String(g.country || "").trim(),
          ip: String(g.ip || "").trim(),
          isp: String(g.connection?.isp || g.connection?.org || "").trim(),
          timezone: String(g.timezone?.id || tz).trim()
        };
        try {
          sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(result));
        } catch {}
        return result;
      }
    }
  } catch {}

  try {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
    const res = await fetch("https://ipapi.co/json/", {
      signal: ctrl?.signal,
      cache: "no-store"
    });
    if (timer) clearTimeout(timer);
    if (res.ok) {
      const g = await res.json();
      if (g && !g.error) {
        const result = {
          city: String(g.city || "").trim(),
          region: String(g.region || "").trim(),
          country: String(g.country_name || g.country || "").trim(),
          ip: String(g.ip || "").trim(),
          isp: String(g.org || "").trim(),
          timezone: String(g.timezone || tz).trim()
        };
        try {
          sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(result));
        } catch {}
        return result;
      }
    }
  } catch {}

  return fallback;
};

export const loadNewspaperViews = async (idToken = "") => {
  await ensureNewspaperConfigLoaded();
  try {
    const remote = await fbFetchNewspaperViews(idToken);
    if (remote && Array.isArray(remote.views)) {
      try {
        localStorage.setItem(LOCAL_VIEWS_KEY, JSON.stringify(remote.views));
      } catch {}
      return remote.views;
    }
  } catch {}

  try {
    const localRaw = localStorage.getItem(LOCAL_VIEWS_KEY);
    if (localRaw) {
      const parsed = JSON.parse(localRaw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
};

let _trackingInFlight = false;

export const trackEditionOpen = async (edition, { lang = "en" } = {}) => {
  if (!edition?.id || typeof window === "undefined" || _trackingInFlight) return;

  const visitorId = getOrCreateVisitorId();
  const dedupKey = `mp_tracked_${visitorId}_${edition.id}`;
  try {
    const lastTs = Number(sessionStorage.getItem(dedupKey) || 0);
    if (lastTs && Date.now() - lastTs < RECENT_VIEW_DEDUP_MS) {
      return;
    }
    sessionStorage.setItem(dedupKey, String(Date.now()));
  } catch {}

  _trackingInFlight = true;
  try {
    await ensureNewspaperConfigLoaded();
    const identity = readKnownReaderIdentity();
    const device = detectDeviceAndBrowser();
    const geo = await fetchApproximateGeo();

    const params = new URLSearchParams(window.location.search);
    const cameFromDirectLink = Boolean(params.get("edition"));
    const ref = document.referrer || "";
    const source = /whatsapp|wa\.me/i.test(ref) || device.browser === "WhatsApp In-App"
      ? "WhatsApp"
      : cameFromDirectLink
        ? "Shared Link (WhatsApp / Direct)"
        : ref
          ? ref.replace(/^https?:\/\//i, "").split("/")[0]
          : "Portal Browse";

    const locationLabel =
      [geo.city, geo.region, geo.country].filter(Boolean).join(", ") ||
      geo.timezone ||
      "Unknown";

    const viewEvent = {
      id: `vw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      editionId: edition.id,
      editionSubject: edition.subject || "Meghu Pushp Edition",
      editionDate: edition.date || "",
      openedAt: new Date().toISOString(),
      visitorId,
      memberType: identity.memberType,
      readerName: identity.name || "Guest Reader",
      mobile: identity.mobile || "",
      email: identity.email || "",
      location: locationLabel,
      city: geo.city || "",
      region: geo.region || "",
      country: geo.country || "",
      ip: geo.ip || "",
      isp: geo.isp || "",
      timezone: geo.timezone || "",
      deviceType: device.deviceType,
      os: device.os,
      browser: device.browser,
      screen: device.screen,
      lang: lang === "gu" ? "GU" : "EN",
      source
    };

    const existing = await loadNewspaperViews();
    const nextViews = [viewEvent, ...existing].slice(0, MAX_STORED_VIEWS);
    try {
      localStorage.setItem(LOCAL_VIEWS_KEY, JSON.stringify(nextViews));
    } catch {}
    await fbSaveNewspaperViews({
      views: nextViews,
      updatedAt: new Date().toISOString()
    });
  } catch {
    // Analytics must never interrupt newspaper reading
  } finally {
    _trackingInFlight = false;
  }
};

export const exportNewspaperViewsExcel = (views = [], editionSummaryRows = []) => {
  const wb = XLSX.utils.book_new();

  if (Array.isArray(editionSummaryRows) && editionSummaryRows.length > 0) {
    const sumSheet = XLSX.utils.json_to_sheet(
      editionSummaryRows.map((row, idx) => ({
        "Sr No": idx + 1,
        "Edition": row.subject || "",
        "Edition Date": row.date || "",
        "Total Opens": row.totalOpens || 0,
        "Unique Readers": row.uniqueReaders || 0,
        "With Mobile / Email": row.identifiedCount || 0,
        "Mobile Readers %": `${row.mobilePct || 0}%`,
        "Top Location": row.topLocation || "—",
        "Last Opened": row.lastOpenedAt
          ? new Date(row.lastOpenedAt).toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: true
            })
          : "—"
      }))
    );
    XLSX.utils.book_append_sheet(wb, sumSheet, "Edition-Wise Summary");
  }

  const rows = views.map((v, idx) => ({
    "Sr No": idx + 1,
    "Opened Date & Time": v.openedAt
      ? new Date(v.openedAt).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        })
      : "",
    "Edition": v.editionSubject || "",
    "Reader Name": v.readerName || "Guest Reader",
    "Reader Type": v.memberType || "Guest",
    "Mobile Number": v.mobile || "",
    "Email ID": v.email || "",
    "Visitor ID": v.visitorId || "",
    "Location": v.location || "",
    "City": v.city || "",
    "State / Region": v.region || "",
    "Country": v.country || "",
    "IP Address": v.ip || "",
    "Device": v.deviceType || "",
    "OS": v.os || "",
    "Browser": v.browser || "",
    "Source": v.source || "",
    "Language": v.lang || "EN"
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Reader Activity Log");
  XLSX.writeFile(wb, `MeghuPushp_Reader_Tracker_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
