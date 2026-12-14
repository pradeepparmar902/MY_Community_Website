import { useEffect, useMemo, useState } from "react";
import { exportNewspaperViewsExcel, loadNewspaperViews } from "./newspaperApi";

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

export default function ReaderAnalyticsPanel({ adminAuth, editions = [] }) {
  const [views, setViews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editionFilter, setEditionFilter] = useState("all");
  const [editionPickerOpen, setEditionPickerOpen] = useState(false);
  const [editionPickerSearch, setEditionPickerSearch] = useState("");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [rangeFilter, setRangeFilter] = useState("all"); // 'all' | 'today' | '7d' | '30d'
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

  // Base views filtered by device, date range, and search (used to build the Edition-Wise Comparison table)
  const baseViews = useMemo(() => {
    const now = Date.now();
    const q = search.trim().toLowerCase();

    return views.filter((v) => {
      if (deviceFilter !== "all" && v.deviceType !== deviceFilter) return false;

      if (rangeFilter !== "all" && v.openedAt) {
        const ts = new Date(v.openedAt).getTime();
        if (!Number.isNaN(ts)) {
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

      if (!q) return true;
      return (
        String(v.readerName || "").toLowerCase().includes(q) ||
        String(v.mobile || "").toLowerCase().includes(q) ||
        String(v.email || "").toLowerCase().includes(q) ||
        String(v.location || "").toLowerCase().includes(q) ||
        String(v.city || "").toLowerCase().includes(q) ||
        String(v.ip || "").toLowerCase().includes(q) ||
        String(v.editionSubject || "").toLowerCase().includes(q) ||
        String(v.visitorId || "").toLowerCase().includes(q)
      );
    });
  }, [views, deviceFilter, rangeFilter, search]);

  const filteredViews = useMemo(() => {
    if (editionFilter === "all") return baseViews;
    return baseViews.filter((v) => v.editionId === editionFilter);
  }, [baseViews, editionFilter]);

  // Complete Edition-Wise Performance Analysis (same metrics broken down per edition)
  const editionWiseAnalysis = useMemo(() => {
    const map = new Map();

    // Seed with all existing editions so even 0-view editions appear in comparison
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
        let lastOpenedAt = "";

        list.forEach((v) => {
          const uKey = (v.mobile || v.email || v.visitorId || v.id || "").toLowerCase();
          if (uKey) uniqueSet.add(uKey);
          if (v.mobile || v.email) identifiedCount += 1;
          if (v.deviceType === "Mobile") mobileCount += 1;
          const loc = v.city || v.location || "";
          if (loc) cityMap.set(loc, (cityMap.get(loc) || 0) + 1);
          if (v.openedAt && (!lastOpenedAt || v.openedAt > lastOpenedAt)) {
            lastOpenedAt = v.openedAt;
          }
        });

        const topLocEntry = Array.from(cityMap.entries()).sort((a, b) => b[1] - a[1])[0];
        const mobilePct = list.length > 0 ? Math.round((mobileCount / list.length) * 100) : 0;

        return {
          id: bucket.id,
          subject: bucket.subject,
          date: bucket.date,
          totalOpens: list.length,
          uniqueReaders: uniqueSet.size,
          identifiedCount,
          mobilePct,
          topLocation: topLocEntry ? `${topLocEntry[0]} (${topLocEntry[1]})` : "—",
          lastOpenedAt
        };
      })
      .sort((a, b) => b.totalOpens - a.totalOpens);
  }, [editions, baseViews]);

  const stats = useMemo(() => {
    const uniqueKeys = new Set();
    let identifiedCount = 0;
    let mobileCount = 0;
    const cityCounts = new Map();
    const editionCounts = new Map();

    filteredViews.forEach((v) => {
      const uKey = (v.mobile || v.email || v.visitorId || v.id || "").toLowerCase();
      if (uKey) uniqueKeys.add(uKey);
      if (v.mobile || v.email) identifiedCount += 1;
      if (v.deviceType === "Mobile") mobileCount += 1;

      const loc = v.city || v.location || "Unknown";
      cityCounts.set(loc, (cityCounts.get(loc) || 0) + 1);

      const edName = v.editionSubject || "Edition";
      editionCounts.set(edName, (editionCounts.get(edName) || 0) + 1);
    });

    const topLocations = Array.from(cityCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const editionBreakdown = Array.from(editionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const mobilePct =
      filteredViews.length > 0 ? Math.round((mobileCount / filteredViews.length) * 100) : 0;

    return {
      totalOpens: filteredViews.length,
      uniqueReaders: uniqueKeys.size,
      identifiedCount,
      mobilePct,
      topLocations,
      editionBreakdown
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
      {/* Compact Searchable & Scrollable Edition Selector Box (scales cleanly to 100+ editions) */}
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
        </div>
      </div>

      {/* KPI Cards */}
      <div className="mp-nd-stats">
        <div className="mp-nd-stat">
          <span className="mp-nd-stat-num">{stats.totalOpens}</span>
          <span className="mp-nd-stat-label">👁️ Total Edition Opens</span>
        </div>
        <div className="mp-nd-stat">
          <span className="mp-nd-stat-num">{stats.uniqueReaders}</span>
          <span className="mp-nd-stat-label">👤 Unique Readers</span>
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

      {/* Full Edition-Wise Performance Analysis Table */}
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

          <div className="mp-admin-table-wrap">
            <table className="mp-admin-table">
              <thead>
                <tr>
                  <th>Edition</th>
                  <th>Total Opens</th>
                  <th>Unique Readers</th>
                  <th>Mobile / Email</th>
                  <th>Mobile %</th>
                  <th>Top Location</th>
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
                      <td>{row.identifiedCount}</td>
                      <td>{row.mobilePct}%</td>
                      <td style={{ fontSize: "0.8rem" }}>{row.topLocation}</td>
                      <td style={{ fontSize: "0.78rem", whiteSpace: "nowrap", color: "#64748b" }}>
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

      {/* Top Locations Card */}
      {stats.topLocations.length > 0 && (
        <section className="mp-card" style={{ padding: "16px 18px" }}>
          <h2 style={{ fontSize: "0.96rem", marginBottom: 10 }}>
            📍 Top Reader Locations{" "}
            {editionFilter !== "all"
              ? `(${editionWiseAnalysis.find((e) => e.id === editionFilter)?.subject || "Selected Edition"})`
              : "(All Editions)"}
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
            {stats.topLocations.map(([loc, cnt]) => (
              <div
                key={loc}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "0.84rem",
                  padding: "8px 12px",
                  borderRadius: 9,
                  background: "#fffdf9",
                  border: "1px solid #efe4d4"
                }}
              >
                <span style={{ fontWeight: 600, color: "#102a36" }}>{loc}</span>
                <span className="mp-count-pill">{cnt}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Detailed Reader Log Table */}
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
            <h2 style={{ margin: 0 }}>📊 Reader Activity Log ({filteredViews.length})</h2>
            <p style={{ margin: "3px 0 0", fontSize: "0.78rem", color: "#64748b" }}>
              Logged-in community members &amp; admins automatically record Name, Mobile &amp; Email.
              Guest visitors from WhatsApp record approximate City/Location, Device, OS &amp; Time.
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

        {/* Filter Bar */}
        <div className="mp-nd-filters">
          <input
            type="text"
            className="mp-search-input"
            style={{ flex: 1, minWidth: 200 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, mobile, email, city, IP, edition..."
          />

          <select
            className="mp-select"
            style={{ width: "auto", minWidth: 170 }}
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
            style={{ width: "auto", minWidth: 130 }}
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
            style={{ width: "auto", minWidth: 135 }}
            value={rangeFilter}
            onChange={(e) => setRangeFilter(e.target.value)}
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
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
          <div className="mp-admin-table-wrap">
            <table className="mp-admin-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Edition</th>
                  <th>Reader / Mobile / Email</th>
                  <th>Location &amp; IP</th>
                  <th>Device &amp; Browser</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {filteredViews.map((v) => (
                  <tr key={v.id}>
                    <td style={{ whiteSpace: "nowrap", fontSize: "0.8rem" }}>
                      {formatViewTimestamp(v.openedAt)}
                    </td>
                    <td>
                      <strong>{v.editionSubject}</strong>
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
