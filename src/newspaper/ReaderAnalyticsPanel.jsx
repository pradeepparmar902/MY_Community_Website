import { useEffect, useMemo, useState } from "react";
import { exportNewspaperViewsExcel, loadNewspaperViews } from "./newspaperApi";

const formatViewDate = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  } catch {
    return iso;
  }
};

const formatViewTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    });
  } catch {
    return "";
  }
};

const formatViewTimestamp = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });
  } catch {
    return iso;
  }
};

const formatRelativeTime = (iso) => {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  return "";
};

const getTimeSlot = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const h = d.getHours();
  if (h >= 5 && h < 12) return "Morning (5am–12pm)";
  if (h >= 12 && h < 17) return "Afternoon (12pm–5pm)";
  if (h >= 17 && h < 21) return "Evening (5pm–9pm)";
  return "Night (9pm–5am)";
};

export default function ReaderAnalyticsPanel({ adminAuth, editions = [] }) {
  const [views, setViews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editionFilter, setEditionFilter] = useState("all");
  const [editionPickerOpen, setEditionPickerOpen] = useState(false);
  const [editionPickerSearch, setEditionPickerSearch] = useState("");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [rangeFilter, setRangeFilter] = useState("all"); // 'all' | 'today' | '7d' | '30d'
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");

  const fetchViews = async () => {
    setLoading(true);
    const list = await loadNewspaperViews(adminAuth?.idToken || "");
    setViews(Array.isArray(list) ? list : []);
    setLoading(false);
  };

  useEffect(() => {
    fetchViews();
  }, [adminAuth?.idToken]);

  // Base views filtered by device, date range, custom date, and search
  const baseViews = useMemo(() => {
    const now = Date.now();
    const q = search.trim().toLowerCase();
    const fromTs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toTs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return views.filter((v) => {
      if (deviceFilter !== "all" && v.deviceType !== deviceFilter) return false;

      if (v.openedAt) {
        const ts = new Date(v.openedAt).getTime();
        if (!Number.isNaN(ts)) {
          if (fromTs && ts < fromTs) return false;
          if (toTs && ts > toTs) return false;
          if (rangeFilter !== "all") {
            if (rangeFilter === "today") {
              const startOfToday = new Date();
              startOfToday.setHours(0, 0, 0, 0);
              if (ts < startOfToday.getTime()) return false;
            } else if (rangeFilter === "7d") {
              if (now - ts > 7 * 24 * 60 * 60 * 1000) return false;
            } else if (rangeFilter === "30d") {
              if (now - ts > 30 * 24 * 60 * 60 * 1000) return false;
            }
          }
        }
      }

      if (!q) return true;
      return (
        String(v.readerName || "").toLowerCase().includes(q) ||
        String(v.mobile || "").toLowerCase().includes(q) ||
        String(v.email || "").toLowerCase().includes(q) ||
        String(v.location || "").toLowerCase().includes(q) ||
        String(v.city || "").toLowerCase().includes(q) ||
        String(v.ip || "").toLowerCase().includes(q) ||
        String(v.editionSubject || "").toLowerCase().includes(q) ||
        String(v.source || "").toLowerCase().includes(q) ||
        String(v.visitorId || "").toLowerCase().includes(q)
      );
    });
  }, [views, deviceFilter, rangeFilter, fromDate, toDate, search]);

  const filteredViews = useMemo(() => {
    const list =
      editionFilter === "all"
        ? baseViews
        : baseViews.filter((v) => v.editionId === editionFilter);
    return [...list].sort((a, b) => {
      const ta = new Date(a.openedAt || 0).getTime() || 0;
      const tb = new Date(b.openedAt || 0).getTime() || 0;
      return tb - ta;
    });
  }, [baseViews, editionFilter]);

  // Visit sequence per reader (e.g., 1st visit, 2nd visit, etc.)
  const visitCountByEventId = useMemo(() => {
    const chronological = [...filteredViews].reverse();
    const counts = new Map();
    const result = new Map();
    chronological.forEach((v) => {
      const key = (v.mobile || v.email || v.visitorId || v.ip || v.id || "").toLowerCase();
      const next = (counts.get(key) || 0) + 1;
      counts.set(key, next);
      result.set(v.id, next);
    });
    return result;
  }, [filteredViews]);

  // Complete Edition-Wise Performance Analysis
  const editionWiseAnalysis = useMemo(() => {
    const map = new Map();

    editions.forEach((ed) => {
      map.set(ed.id, {
        id: ed.id,
        subject: ed.subject || "Untitled Edition",
        date: ed.date || "",
        views: []
      });
    });

    baseViews.forEach((v) => {
      const id = v.editionId || v.editionSubject || "unknown";
      if (!map.has(id)) {
        map.set(id, {
          id,
          subject: v.editionSubject || "Edition",
          date: v.editionDate || "",
          views: []
        });
      }
      map.get(id).views.push(v);
    });

    return Array.from(map.values())
      .map((bucket) => {
        const list = bucket.views;
        const uniqueSet = new Set();
        let identifiedCount = 0;
        let mobileCount = 0;
        const cityMap = new Map();
        let firstOpenedAt = "";
        let lastOpenedAt = "";

        list.forEach((v) => {
          const uKey = (v.mobile || v.email || v.visitorId || v.id || "").toLowerCase();
          if (uKey) uniqueSet.add(uKey);
          if (v.mobile || v.email) identifiedCount += 1;
          if (v.deviceType === "Mobile") mobileCount += 1;
          const loc = v.city || v.location || "";
          if (loc) cityMap.set(loc, (cityMap.get(loc) || 0) + 1);
          if (v.openedAt) {
            if (!firstOpenedAt || v.openedAt < firstOpenedAt) firstOpenedAt = v.openedAt;
            if (!lastOpenedAt || v.openedAt > lastOpenedAt) lastOpenedAt = v.openedAt;
          }
        });

        const topLocEntry = Array.from(cityMap.entries()).sort((a, b) => b[1] - a[1])[0];
        const mobilePct = list.length > 0 ? Math.round((mobileCount / list.length) * 100) : 0;
        const avgPerReader =
          uniqueSet.size > 0 ? (list.length / uniqueSet.size).toFixed(1) : "0.0";

        return {
          id: bucket.id,
          subject: bucket.subject,
          date: bucket.date,
          totalOpens: list.length,
          uniqueReaders: uniqueSet.size,
          avgPerReader,
          identifiedCount,
          mobilePct,
          topLocation: topLocEntry ? `${topLocEntry[0]} (${topLocEntry[1]})` : "—",
          firstOpenedAt,
          lastOpenedAt
        };
      })
      .sort((a, b) => b.totalOpens - a.totalOpens);
  }, [editions, baseViews]);

  const stats = useMemo(() => {
    const readerOpenCounts = new Map();
    const identifiedProfiles = new Map();
    let identifiedCount = 0;
    let mobileCount = 0;
    let todayOpens = 0;
    let lastOpenedAt = "";
    const cityCounts = new Map();
    const sourceCounts = new Map();
    const deviceCounts = new Map();
    const slotCounts = new Map([
      ["Morning (5am–12pm)", 0],
      ["Afternoon (12pm–5pm)", 0],
      ["Evening (5pm–9pm)", 0],
      ["Night (9pm–5am)", 0]
    ]);

    // Last 7 days daily trend buckets
    const dailyMap = new Map();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
      dailyMap.set(key, { key, label, count: 0 });
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayTs = startOfToday.getTime();

    filteredViews.forEach((v) => {
      const uKey = (v.mobile || v.email || v.visitorId || v.id || "").toLowerCase();
      if (uKey) readerOpenCounts.set(uKey, (readerOpenCounts.get(uKey) || 0) + 1);
      if (v.mobile || v.email) {
        identifiedCount += 1;
        const pKey = (v.mobile || v.email).toLowerCase();
        const cur = identifiedProfiles.get(pKey) || {
          name: v.readerName || "Member",
          mobile: v.mobile || "",
          email: v.email || "",
          memberType: v.memberType || "Member",
          opens: 0,
          editions: new Set(),
          lastOpenedAt: "",
          location: v.city || v.location || ""
        };
        cur.opens += 1;
        if (v.editionSubject) cur.editions.add(v.editionSubject);
        if (v.readerName && cur.name === "Member") cur.name = v.readerName;
        if (v.openedAt && (!cur.lastOpenedAt || v.openedAt > cur.lastOpenedAt)) {
          cur.lastOpenedAt = v.openedAt;
        }
        identifiedProfiles.set(pKey, cur);
      }

      if (v.deviceType === "Mobile") mobileCount += 1;
      const dev = v.deviceType || "Unknown";
      deviceCounts.set(dev, (deviceCounts.get(dev) || 0) + 1);

      const loc = v.city || v.location || "Unknown";
      cityCounts.set(loc, (cityCounts.get(loc) || 0) + 1);

      const src = v.source || "Direct";
      sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);

      if (v.openedAt) {
        if (!lastOpenedAt || v.openedAt > lastOpenedAt) lastOpenedAt = v.openedAt;
        const d = new Date(v.openedAt);
        if (!Number.isNaN(d.getTime())) {
          if (d.getTime() >= todayTs) todayOpens += 1;
          const slot = getTimeSlot(v.openedAt);
          if (slot) slotCounts.set(slot, (slotCounts.get(slot) || 0) + 1);
          const dayKey = d.toISOString().slice(0, 10);
          if (dailyMap.has(dayKey)) dailyMap.get(dayKey).count += 1;
        }
      }
    });

    const repeatReaders = Array.from(readerOpenCounts.values()).filter((c) => c > 1).length;
    const topLocations = Array.from(cityCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const sourceBreakdown = Array.from(sourceCounts.entries()).sort((a, b) => b[1] - a[1]);
    const timeSlots = Array.from(slotCounts.entries());
    const peakSlot = [...timeSlots].sort((a, b) => b[1] - a[1])[0];
    const dailyTrend = Array.from(dailyMap.values());
    const maxDaily = Math.max(1, ...dailyTrend.map((d) => d.count));
    const topReaders = Array.from(identifiedProfiles.values())
      .sort((a, b) => b.opens - a.opens)
      .slice(0, 8);

    const mobilePct =
      filteredViews.length > 0 ? Math.round((mobileCount / filteredViews.length) * 100) : 0;

    return {
      totalOpens: filteredViews.length,
      uniqueReaders: readerOpenCounts.size,
      repeatReaders,
      todayOpens,
      identifiedCount,
      mobilePct,
      lastOpenedAt,
      topLocations,
      sourceBreakdown,
      timeSlots,
      peakSlot: peakSlot && peakSlot[1] > 0 ? peakSlot[0] : "—",
      dailyTrend,
      maxDaily,
      topReaders
    };
  }, [filteredViews]);

  const selectedEditionRow = useMemo(
    () => editionWiseAnalysis.find((e) => e.id === editionFilter) || null,
    [editionWiseAnalysis, editionFilter]
  );

  const pickerEditions = useMemo(() => {
    const q = editionPickerSearch.trim().toLowerCase();
    if (!q) return editionWiseAnalysis;
    return editionWiseAnalysis.filter(
      (ed) =>
        String(ed.subject || "").toLowerCase().includes(q) ||
        String(ed.date || "").toLowerCase().includes(q)
    );
  }, [editionWiseAnalysis, editionPickerSearch]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Compact Searchable & Scrollable Edition Selector Box */}
      <div className="pi-toolbar" style={{ padding: "10px 14px", position: "relative" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, width: "100%" }}>
          <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#102a36" }}>
            📰 Edition Analysis:
          </span>

          <div className="mp-ed-picker-wrap">
            <button
              type="button"
              className="mp-ed-picker-trigger"
              onClick={() => setEditionPickerOpen((prev) => !prev)}
            >
              <span className="mp-ed-picker-label">
                {selectedEditionRow
                  ? `${selectedEditionRow.subject} (${selectedEditionRow.totalOpens})`
                  : `All Editions (${baseViews.length} opens)`}
              </span>
              <span>{editionPickerOpen ? "▲" : "▼"}</span>
            </button>

            {editionPickerOpen && (
              <div className="mp-ed-picker-box">
                <input
                  type="text"
                  className="mp-search-input"
                  style={{ marginBottom: 8 }}
                  value={editionPickerSearch}
                  onChange={(e) => setEditionPickerSearch(e.target.value)}
                  placeholder="Search edition by title or date..."
                  autoFocus
                />
                <div className="mp-ed-picker-scroll">
                  <button
                    type="button"
                    className={`mp-ed-picker-item${editionFilter === "all" ? " is-active" : ""}`}
                    onClick={() => {
                      setEditionFilter("all");
                      setEditionPickerOpen(false);
                      setEditionPickerSearch("");
                    }}
                  >
                    <span>All Editions</span>
                    <span className="mp-count-pill">{baseViews.length}</span>
                  </button>

                  {pickerEditions.map((ed) => (
                    <button
                      key={ed.id}
                      type="button"
                      className={`mp-ed-picker-item${editionFilter === ed.id ? " is-active" : ""}`}
                      onClick={() => {
                        setEditionFilter(ed.id);
                        setEditionPickerOpen(false);
                        setEditionPickerSearch("");
                      }}
                    >
                      <div style={{ minWidth: 0, textAlign: "left" }}>
                        <div style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {ed.subject}
                        </div>
                        {ed.date && (
                          <div style={{ fontSize: "0.72rem", color: "#64748b" }}>{ed.date}</div>
                        )}
                      </div>
                      <span className="mp-count-pill">{ed.totalOpens}</span>
                    </button>
                  ))}

                  {pickerEditions.length === 0 && (
                    <div style={{ padding: "10px 8px", fontSize: "0.8rem", color: "#64748b" }}>
                      No matching edition found.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {editionFilter !== "all" && (
            <button
              type="button"
              className="mp-btn mp-btn-outline"
              style={{ padding: "6px 10px", fontSize: "0.78rem" }}
              onClick={() => setEditionFilter("all")}
            >
              ✕ Show All Editions
            </button>
          )}

          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {stats.lastOpenedAt && (
              <span
                style={{
                  fontSize: "0.76rem",
                  color: "#0f766e",
                  background: "#f0fdfa",
                  border: "1px solid #99f6e4",
                  borderRadius: 999,
                  padding: "4px 10px",
                  fontWeight: 700
                }}
              >
                🕒 Last Open: {formatViewTimestamp(stats.lastOpenedAt)} ({formatRelativeTime(stats.lastOpenedAt)})
              </span>
            )}
            <button
              type="button"
              className="mp-btn mp-btn-outline"
              style={{ padding: "5px 10px", fontSize: "0.78rem" }}
              onClick={fetchViews}
              disabled={loading}
            >
              {loading ? "⏳" : "🔄 Refresh"}
            </button>
          </div>
        </div>
      </div>

      {/* Enhanced KPI Cards (6 Metrics) */}
      <div className="mp-nd-stats" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
        <div className="mp-nd-stat">
          <span className="mp-nd-stat-num">{stats.totalOpens}</span>
          <span className="mp-nd-stat-label">👁️ Total Opens</span>
        </div>
        <div className="mp-nd-stat">
          <span className="mp-nd-stat-num">{stats.uniqueReaders}</span>
          <span className="mp-nd-stat-label">👤 Unique Readers</span>
        </div>
        <div className="mp-nd-stat">
          <span className="mp-nd-stat-num">{stats.todayOpens}</span>
          <span className="mp-nd-stat-label">📅 Opens Today</span>
        </div>
        <div className="mp-nd-stat">
          <span className="mp-nd-stat-num">{stats.repeatReaders}</span>
          <span className="mp-nd-stat-label">🔁 Repeat Readers</span>
        </div>
        <div className="mp-nd-stat">
          <span className="mp-nd-stat-num">{stats.identifiedCount}</span>
          <span className="mp-nd-stat-label">📱 With Mobile / Email</span>
        </div>
        <div className="mp-nd-stat">
          <span className="mp-nd-stat-num">{stats.mobilePct}%</span>
          <span className="mp-nd-stat-label">📲 Mobile Readers</span>
        </div>
      </div>

      {/* Smart Insights Row: Peak Reading Hours + 7-Day Trend + Traffic Sources */}
      {filteredViews.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: 14
          }}
        >
          {/* Peak Reading Time of Day */}
          <section className="mp-card" style={{ padding: "14px 16px" }}>
            <h3 style={{ margin: "0 0 4px", fontSize: "0.92rem", color: "#102a36" }}>
              ⏰ Best Reading Time (Peak Hours)
            </h3>
            <p style={{ margin: "0 0 10px", fontSize: "0.74rem", color: "#64748b" }}>
              Peak window: <strong style={{ color: "#c2410c" }}>{stats.peakSlot}</strong>
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {stats.timeSlots.map(([label, cnt]) => {
                const pct =
                  stats.totalOpens > 0 ? Math.round((cnt / stats.totalOpens) * 100) : 0;
                return (
                  <div key={label}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.76rem",
                        marginBottom: 3
                      }}
                    >
                      <span style={{ fontWeight: 600, color: "#334155" }}>{label}</span>
                      <span style={{ fontWeight: 700, color: "#0f2d3a" }}>
                        {cnt} ({pct}%)
                      </span>
                    </div>
                    <div
                      style={{
                        height: 7,
                        borderRadius: 999,
                        background: "#f1f5f9",
                        overflow: "hidden"
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: "100%",
                          background: "linear-gradient(90deg, #e8650a, #f59e0b)",
                          borderRadius: 999
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 7-Day Daily Opens Trend */}
          <section className="mp-card" style={{ padding: "14px 16px" }}>
            <h3 style={{ margin: "0 0 4px", fontSize: "0.92rem", color: "#102a36" }}>
              📆 Last 7 Days Readership Trend
            </h3>
            <p style={{ margin: "0 0 12px", fontSize: "0.74rem", color: "#64748b" }}>
              Daily opens across the past week
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: 6,
                alignItems: "end",
                height: 112,
                paddingTop: 10
              }}
            >
              {stats.dailyTrend.map((d) => {
                const barH = Math.max(6, Math.round((d.count / stats.maxDaily) * 76));
                return (
                  <div
                    key={d.key}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 4
                    }}
                    title={`${d.label}: ${d.count} opens`}
                  >
                    <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#0f2d3a" }}>
                      {d.count}
                    </span>
                    <div
                      style={{
                        width: "100%",
                        maxWidth: 28,
                        height: barH,
                        borderRadius: "6px 6px 2px 2px",
                        background:
                          d.count > 0
                            ? "linear-gradient(180deg, #0d4b5e, #164e63)"
                            : "#e2e8f0"
                      }}
                    />
                    <span style={{ fontSize: "0.66rem", color: "#64748b", whiteSpace: "nowrap" }}>
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Traffic Sources & Top Locations */}
          <section className="mp-card" style={{ padding: "14px 16px" }}>
            <h3 style={{ margin: "0 0 8px", fontSize: "0.92rem", color: "#102a36" }}>
              📣 Sources &amp; 📍 Top Locations
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
              {stats.sourceBreakdown.map(([src, cnt]) => (
                <span
                  key={src}
                  style={{
                    fontSize: "0.74rem",
                    fontWeight: 700,
                    padding: "4px 9px",
                    borderRadius: 999,
                    background: "#eff6ff",
                    color: "#1e40af",
                    border: "1px solid #bfdbfe"
                  }}
                >
                  {src}: {cnt}
                </span>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {stats.topLocations.slice(0, 4).map(([loc, cnt]) => (
                <div
                  key={loc}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "0.78rem",
                    padding: "5px 9px",
                    borderRadius: 8,
                    background: "#fffdf9",
                    border: "1px solid #efe4d4"
                  }}
                >
                  <span style={{ fontWeight: 600, color: "#102a36" }}>📍 {loc}</span>
                  <span className="mp-count-pill">{cnt}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Top Identified / Loyal Readers Card */}
      {stats.topReaders.length > 0 && (
        <section className="mp-card" style={{ padding: "14px 16px" }}>
          <h2 style={{ fontSize: "0.96rem", margin: "0 0 10px" }}>
            🏆 Most Active Identified Readers ({stats.topReaders.length})
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 10
            }}
          >
            {stats.topReaders.map((r, idx) => (
              <div
                key={r.mobile || r.email || idx}
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                  <strong style={{ fontSize: "0.86rem", color: "#0f2d3a" }}>
                    #{idx + 1} {r.name}
                  </strong>
                  <span className="mp-count-pill">{r.opens} opens</span>
                </div>
                <div style={{ fontSize: "0.75rem", color: "#475569" }}>
                  {r.mobile ? `📞 ${r.mobile}` : ""}
                  {r.mobile && r.email ? " • " : ""}
                  {r.email ? `✉️ ${r.email}` : ""}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#64748b", display: "flex", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                  <span>📰 {r.editions.size} edition(s)</span>
                  <span>🕒 {formatViewTimestamp(r.lastOpenedAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Edition-Wise Performance Analysis Table (Scrollable) */}
      {editionWiseAnalysis.length > 0 && (
        <section className="mp-card" style={{ padding: "16px 18px" }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: 12
            }}
          >
            <h2 style={{ fontSize: "0.98rem", margin: 0 }}>
              📈 Edition-Wise Analysis ({editionWiseAnalysis.length})
            </h2>
            {editionFilter !== "all" && (
              <button
                type="button"
                className="mp-btn mp-btn-outline"
                style={{ padding: "4px 10px", fontSize: "0.76rem" }}
                onClick={() => setEditionFilter("all")}
              >
                Show All Editions
              </button>
            )}
          </div>

          <div className="mp-admin-table-wrap" style={{ maxHeight: 320, overflowY: "auto" }}>
            <table className="mp-admin-table">
              <thead>
                <tr>
                  <th>Edition</th>
                  <th>Opens</th>
                  <th>Unique</th>
                  <th>Avg/Reader</th>
                  <th>Mobile %</th>
                  <th>Top Location</th>
                  <th>First Opened</th>
                  <th>Last Opened</th>
                  <th>Focus</th>
                </tr>
              </thead>
              <tbody>
                {editionWiseAnalysis.map((row) => {
                  const isFocused = editionFilter === row.id;
                  return (
                    <tr
                      key={row.id}
                      style={isFocused ? { background: "#fff4ec" } : undefined}
                    >
                      <td>
                        <strong>{row.subject}</strong>
                        {row.date && (
                          <div style={{ fontSize: "0.74rem", color: "#64748b" }}>{row.date}</div>
                        )}
                      </td>
                      <td>
                        <span className="mp-count-pill">{row.totalOpens}</span>
                      </td>
                      <td>
                        <strong>{row.uniqueReaders}</strong>
                      </td>
                      <td style={{ fontSize: "0.8rem", color: "#334155" }}>{row.avgPerReader}×</td>
                      <td>{row.mobilePct}%</td>
                      <td style={{ fontSize: "0.8rem" }}>{row.topLocation}</td>
                      <td style={{ fontSize: "0.76rem", whiteSpace: "nowrap", color: "#64748b" }}>
                        {row.firstOpenedAt ? formatViewTimestamp(row.firstOpenedAt) : "—"}
                      </td>
                      <td style={{ fontSize: "0.76rem", whiteSpace: "nowrap", color: "#0f2d3a", fontWeight: 600 }}>
                        {row.lastOpenedAt ? formatViewTimestamp(row.lastOpenedAt) : "—"}
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`mp-btn ${isFocused ? "mp-btn-accent" : "mp-btn-outline"}`}
                          style={{ padding: "4px 10px", fontSize: "0.74rem" }}
                          onClick={() => setEditionFilter(isFocused ? "all" : row.id)}
                        >
                          {isFocused ? "✓ Selected" : "Filter"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Detailed Reader Activity Log Table (with Exact Date, Time, Relative Time & Visit #) */}
      <section className="mp-card">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            marginBottom: 14
          }}
        >
          <div>
            <h2 style={{ margin: 0 }}>📊 Reader Activity Log — Date &amp; Time ({filteredViews.length})</h2>
            <p style={{ margin: "3px 0 0", fontSize: "0.78rem", color: "#64748b" }}>
              Shows exact Date &amp; Time every reader opened an edition, repeat visit count, contact details, location, device &amp; source.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="mp-btn mp-btn-outline"
              onClick={fetchViews}
              disabled={loading}
            >
              {loading ? "⏳ Refreshing..." : "🔄 Refresh"}
            </button>
            <button
              type="button"
              className="mp-btn mp-btn-accent"
              disabled={filteredViews.length === 0 && editionWiseAnalysis.length === 0}
              onClick={() => exportNewspaperViewsExcel(filteredViews, editionWiseAnalysis)}
            >
              📥 Export Excel (.xlsx)
            </button>
          </div>
        </div>

        {/* Filter Bar (including From / To Date Range) */}
        <div className="mp-nd-filters">
          <input
            type="text"
            className="mp-search-input"
            style={{ flex: 1, minWidth: 190 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, mobile, email, city, IP, source..."
          />

          <select
            className="mp-select"
            style={{ width: "auto", minWidth: 160 }}
            value={editionFilter}
            onChange={(e) => setEditionFilter(e.target.value)}
          >
            <option value="all">All Editions</option>
            {editions.map((ed) => (
              <option key={ed.id} value={ed.id}>
                {ed.subject}
              </option>
            ))}
          </select>

          <select
            className="mp-select"
            style={{ width: "auto", minWidth: 120 }}
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value)}
          >
            <option value="all">All Devices</option>
            <option value="Mobile">📲 Mobile</option>
            <option value="Desktop">💻 Desktop</option>
            <option value="Tablet">📱 Tablet</option>
          </select>

          <select
            className="mp-select"
            style={{ width: "auto", minWidth: 125 }}
            value={rangeFilter}
            onChange={(e) => setRangeFilter(e.target.value)}
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <input
            type="date"
            className="mp-input"
            style={{ width: "auto", padding: "6px 8px", fontSize: "0.78rem" }}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="From Date"
          />
          <input
            type="date"
            className="mp-input"
            style={{ width: "auto", padding: "6px 8px", fontSize: "0.78rem" }}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="To Date"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              className="mp-btn mp-btn-outline"
              style={{ padding: "5px 9px", fontSize: "0.74rem" }}
              onClick={() => {
                setFromDate("");
                setToDate("");
              }}
            >
              ✕ Dates
            </button>
          )}
        </div>

        {loading ? (
          <p style={{ color: "#64748b", fontSize: "0.88rem", margin: 0 }}>
            Loading reader tracker logs...
          </p>
        ) : filteredViews.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: "0.88rem", margin: 0 }}>
            No edition views recorded yet for this filter. Views appear automatically as soon as
            readers open Meghu Pushp editions.
          </p>
        ) : (
          <div className="mp-admin-table-wrap" style={{ maxHeight: 460, overflowY: "auto" }}>
            <table className="mp-admin-table">
              <thead>
                <tr>
                  <th>Opened Date &amp; Time</th>
                  <th>Edition</th>
                  <th>Reader / Contact</th>
                  <th>Location &amp; IP</th>
                  <th>Device &amp; Browser</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {filteredViews.map((v) => {
                  const visitNum = visitCountByEventId.get(v.id) || 1;
                  const rel = formatRelativeTime(v.openedAt);
                  return (
                    <tr key={v.id}>
                      <td style={{ whiteSpace: "nowrap", fontSize: "0.8rem" }}>
                        <div style={{ fontWeight: 700, color: "#0f2d3a" }}>
                          📅 {formatViewDate(v.openedAt)}
                        </div>
                        <div style={{ fontSize: "0.76rem", color: "#c2410c", fontWeight: 700 }}>
                          🕒 {formatViewTime(v.openedAt) || "—"}
                        </div>
                        {rel && (
                          <span
                            style={{
                              display: "inline-block",
                              marginTop: 2,
                              fontSize: "0.66rem",
                              padding: "1px 6px",
                              borderRadius: 999,
                              background: "#f1f5f9",
                              color: "#475569",
                              fontWeight: 600
                            }}
                          >
                            {rel}
                          </span>
                        )}
                      </td>
                      <td>
                        <strong>{v.editionSubject}</strong>
                        <div style={{ marginTop: 3 }}>
                          <span
                            style={{
                              fontSize: "0.66rem",
                              padding: "1px 6px",
                              borderRadius: 999,
                              background: visitNum > 1 ? "#dcfce7" : "#eff6ff",
                              color: visitNum > 1 ? "#166534" : "#1e40af",
                              fontWeight: 700
                            }}
                          >
                            {visitNum === 1 ? "New Open" : `Visit #${visitNum}`}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <div>
                            <strong>{v.readerName || "Guest Reader"}</strong>{" "}
                            <span
                              className={`mp-badge ${
                                v.memberType === "Guest" ? "is-draft" : "is-published"
                              }`}
                              style={{ fontSize: "0.66rem", padding: "1px 6px" }}
                            >
                              {v.memberType || "Guest"}
                            </span>
                          </div>
                          {v.mobile && (
                            <span style={{ fontSize: "0.78rem", color: "#0f172a" }}>
                              📞 {v.mobile}
                            </span>
                          )}
                          {v.email && (
                            <span style={{ fontSize: "0.78rem", color: "#475569" }}>
                              ✉️ {v.email}
                            </span>
                          )}
                          {!v.mobile && !v.email && v.visitorId && (
                            <span style={{ fontSize: "0.73rem", color: "#94a3b8" }}>
                              ID: {v.visitorId}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span>📍 {v.location || "Unknown"}</span>
                          {v.ip && (
                            <span style={{ fontSize: "0.73rem", color: "#64748b" }}>
                              IP: {v.ip}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontSize: "0.8rem" }}>
                        <div>
                          <strong>{v.deviceType || "Unknown"}</strong> • {v.os || ""}
                        </div>
                        <div style={{ fontSize: "0.74rem", color: "#64748b" }}>
                          {v.browser || ""}
                          {v.screen ? ` (${v.screen})` : ""}
                        </div>
                      </td>
                      <td style={{ fontSize: "0.78rem", color: "#475569" }}>
                        {v.source || "Direct"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
