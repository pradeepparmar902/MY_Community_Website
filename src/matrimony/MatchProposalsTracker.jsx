import React, { useMemo, useState } from "react";

const RESPONSE_META = {
  pending: { label: "⏳ Pending", bg: "#FEF3C7", color: "#92400E", border: "#FCD34D" },
  yes: { label: "✅ Yes", bg: "#DCFCE7", color: "#166534", border: "#86EFAC" },
  no: { label: "❌ No", bg: "#FEE2E2", color: "#991B1B", border: "#FCA5A5" },
  on_hold: { label: "⏸️ On Hold", bg: "#E0F2FE", color: "#0369A1", border: "#7DD3FC" }
};

const formatShortDate = (iso) => {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return String(iso);
  }
};

export default function MatchProposalsTracker({
  proposals = [],
  profiles = [],
  saving = false,
  onUpdateProposal,
  onDeleteProposal,
  onViewProfile,
  onOpenMatchmakingFor,
  onLoadTestProfiles,
  onRefresh,
  refreshing = false
}) {
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [candidateSearch, setCandidateSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tableSearch, setTableSearch] = useState("");
  const [commentDrafts, setCommentDrafts] = useState({});

  const profileMap = useMemo(() => {
    const map = new Map();
    (profiles || []).forEach((p) => {
      if (p?.profileId) map.set(p.profileId, p);
    });
    return map;
  }, [profiles]);

  const getProfileLabel = (pid) => {
    const p = profileMap.get(pid);
    if (!p) return pid || "-";
    return `${p.profileId} — ${p.fullName || p.surname || "Profile"}`;
  };

  // Detect mutual Yes pairs (A said Yes to B AND B said Yes to A)
  const mutualYesPairSet = useMemo(() => {
    const yesPairs = new Set();
    const mutual = new Set();
    (proposals || []).forEach((mp) => {
      if (mp.response === "yes") {
        yesPairs.add(`${mp.toProfileId}__${mp.proposedProfileId}`);
      }
    });
    (proposals || []).forEach((mp) => {
      if (
        mp.response === "yes" &&
        yesPairs.has(`${mp.proposedProfileId}__${mp.toProfileId}`)
      ) {
        mutual.add(`${mp.toProfileId}__${mp.proposedProfileId}`);
      }
    });
    return mutual;
  }, [proposals]);

  const isMutualYes = (mp) => mutualYesPairSet.has(`${mp.toProfileId}__${mp.proposedProfileId}`);

  const stats = useMemo(() => {
    const all = proposals || [];
    let pending = 0;
    let yes = 0;
    let no = 0;
    let onHold = 0;
    const mutualUniquePairs = new Set();
    all.forEach((mp) => {
      if (mp.response === "yes") yes++;
      else if (mp.response === "no") no++;
      else if (mp.response === "on_hold") onHold++;
      else pending++;
      if (isMutualYes(mp)) {
        const pairKey = [mp.toProfileId, mp.proposedProfileId].sort().join("__");
        mutualUniquePairs.add(pairKey);
      }
    });
    return {
      total: all.length,
      pending,
      yes,
      no,
      onHold,
      mutual: mutualUniquePairs.size
    };
  }, [proposals, mutualYesPairSet]);

  // Candidate options sorted by those with proposals first
  const candidateOptions = useMemo(() => {
    const counts = new Map();
    (proposals || []).forEach((mp) => {
      counts.set(mp.toProfileId, (counts.get(mp.toProfileId) || 0) + 1);
      counts.set(mp.proposedProfileId, (counts.get(mp.proposedProfileId) || 0) + 1);
    });
    const q = candidateSearch.trim().toLowerCase();
    return (profiles || [])
      .filter((p) => {
        if (!q) return true;
        const text = `${p.profileId || ""} ${p.fullName || ""} ${p.surname || ""} ${p.city || ""}`.toLowerCase();
        return text.includes(q);
      })
      .sort((a, b) => {
        const ca = counts.get(a.profileId) || 0;
        const cb = counts.get(b.profileId) || 0;
        if (cb !== ca) return cb - ca;
        return String(a.profileId || "").localeCompare(String(b.profileId || ""));
      });
  }, [profiles, proposals, candidateSearch]);

  const selectedProfile = selectedCandidateId ? profileMap.get(selectedCandidateId) : null;

  const proposedToSelected = useMemo(() => {
    if (!selectedCandidateId) return [];
    return (proposals || [])
      .filter((mp) => mp.toProfileId === selectedCandidateId)
      .sort((a, b) => String(b.informedAt || "").localeCompare(String(a.informedAt || "")));
  }, [proposals, selectedCandidateId]);

  const selectedProposedToOthers = useMemo(() => {
    if (!selectedCandidateId) return [];
    return (proposals || [])
      .filter((mp) => mp.proposedProfileId === selectedCandidateId)
      .sort((a, b) => String(b.informedAt || "").localeCompare(String(a.informedAt || "")));
  }, [proposals, selectedCandidateId]);

  const filteredTableRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return (proposals || [])
      .filter((mp) => {
        if (statusFilter === "mutual") {
          if (!isMutualYes(mp)) return false;
        } else if (statusFilter !== "all") {
          if ((mp.response || "pending") !== statusFilter) return false;
        }
        if (!q) return true;
        const toP = profileMap.get(mp.toProfileId);
        const propP = profileMap.get(mp.proposedProfileId);
        const hay = `${mp.toProfileId} ${toP?.fullName || ""} ${toP?.surname || ""} ${mp.proposedProfileId} ${propP?.fullName || ""} ${propP?.surname || ""} ${mp.responseComment || ""} ${mp.channel || ""}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => String(b.informedAt || "").localeCompare(String(a.informedAt || "")));
  }, [proposals, statusFilter, tableSearch, profileMap, mutualYesPairSet]);

  const handleSaveComment = (mp) => {
    if (!onUpdateProposal) return;
    const draft = commentDrafts[mp.id];
    if (draft === undefined || draft === (mp.responseComment || "")) return;
    onUpdateProposal(mp.id, { responseComment: draft });
  };

  const renderProposalCard = (mp, direction) => {
    // direction === "sentToSelected": show proposedProfileId; direction === "selectedSentToOther": show toProfileId
    const otherPid = direction === "sentToSelected" ? mp.proposedProfileId : mp.toProfileId;
    const otherP = profileMap.get(otherPid);
    const meta = RESPONSE_META[mp.response || "pending"] || RESPONSE_META.pending;
    const curComment = commentDrafts[mp.id] !== undefined ? commentDrafts[mp.id] : mp.responseComment || "";
    const mutual = isMutualYes(mp);

    return (
      <div
        key={mp.id}
        style={{
          background: "#FFFFFF",
          border: `1.5px solid ${mutual ? "#15803D" : meta.border}`,
          borderRadius: 10,
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 7
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
          <div>
            <button
              type="button"
              onClick={() => setSelectedCandidateId(otherPid)}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                textAlign: "left",
                fontWeight: 800,
                fontSize: "0.86rem",
                color: "#0D4B5E",
                textDecoration: "underline"
              }}
              title="Click to inspect this candidate's two-way proposal history"
            >
              {otherP ? `${otherP.fullName || otherP.surname} (${otherP.profileId})` : otherPid}
            </button>
            {otherP && (
              <div style={{ fontSize: "0.73rem", color: "#475569", marginTop: 2 }}>
                {otherP.surname || "-"} • {otherP.city || "-"} ({otherP.nativeVillage || "-"}) • {otherP.education || "-"}
              </div>
            )}
            <div style={{ fontSize: "0.7rem", color: "#64748B", marginTop: 2 }}>
              {mp.channel || "Manual"} • {formatShortDate(mp.informedAt)} {mp.informedBy ? `by ${mp.informedBy}` : ""}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
            {mutual && (
              <span
                style={{
                  background: "#15803D",
                  color: "#FFFFFF",
                  fontSize: "0.68rem",
                  fontWeight: 800,
                  padding: "2px 7px",
                  borderRadius: 999
                }}
              >
                🤝 Mutual Yes!
              </span>
            )}
            <span
              style={{
                background: meta.bg,
                color: meta.color,
                border: `1px solid ${meta.border}`,
                fontSize: "0.71rem",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: 999
              }}
            >
              {meta.label}
            </span>
            {otherP && onViewProfile && (
              <button
                type="button"
                className="mat-btn mat-btn-outline mat-btn-sm"
                style={{ padding: "2px 7px", fontSize: "0.7rem" }}
                onClick={() => onViewProfile(otherP)}
                title="View full biodata"
              >
                👁️
              </button>
            )}
            {onDeleteProposal && (
              <button
                type="button"
                className="mat-btn mat-btn-outline mat-btn-sm"
                style={{ padding: "2px 7px", fontSize: "0.7rem", borderColor: "#FECACA", color: "#DC2626" }}
                disabled={saving}
                onClick={() => {
                  if (window.confirm("Remove this proposal tracking entry?")) onDeleteProposal(mp.id);
                }}
                title="Delete proposal record"
              >
                🗑️
              </button>
            )}
          </div>
        </div>

        {/* 1-Click Yes / No / On Hold / Pending Response Buttons */}
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: "0.71rem", fontWeight: 700, color: "#475569" }}>
            {direction === "sentToSelected" ? "Their Response:" : `${otherP?.fullName || otherPid}'s Response:`}
          </span>
          {["yes", "no", "on_hold", "pending"].map((respKey) => {
            const rMeta = RESPONSE_META[respKey];
            const active = (mp.response || "pending") === respKey;
            return (
              <button
                key={respKey}
                type="button"
                disabled={saving}
                onClick={() => onUpdateProposal && onUpdateProposal(mp.id, { response: respKey })}
                style={{
                  border: `1px solid ${active ? rMeta.color : "#CBD5E1"}`,
                  background: active ? rMeta.bg : "#F8FAFC",
                  color: active ? rMeta.color : "#475569",
                  fontWeight: active ? 800 : 600,
                  fontSize: "0.7rem",
                  borderRadius: 999,
                  padding: "2px 8px",
                  cursor: "pointer"
                }}
              >
                {rMeta.label}
              </button>
            );
          })}
        </div>

        {/* Response Comment Input */}
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input
            type="text"
            className="mat-input"
            style={{ padding: "5px 8px", fontSize: "0.78rem", flex: 1 }}
            placeholder="Add response comment / reason (e.g. Family liked profile, Age gap issue, Meeting planned)..."
            value={curComment}
            onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [mp.id]: e.target.value }))}
            onBlur={() => handleSaveComment(mp)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSaveComment(mp);
              }
            }}
          />
          {commentDrafts[mp.id] !== undefined && commentDrafts[mp.id] !== (mp.responseComment || "") && (
            <button
              type="button"
              className="mat-btn mat-btn-success mat-btn-sm"
              style={{ padding: "4px 9px", fontSize: "0.72rem" }}
              disabled={saving}
              onClick={() => handleSaveComment(mp)}
            >
              💾 Save
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mat-card" style={{ borderTop: "4px solid #7C3AED", marginTop: 18 }}>
      <h3 className="mat-card-title">
        <span>🤝 Matchmaking Proposal Tracker (Admin Two-Way Dashboard)</span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {onLoadTestProfiles && (
            <button
              type="button"
              className="mat-btn mat-btn-outline mat-btn-sm"
              style={{ borderColor: "#7C3AED", color: "#5B21B6", background: "#F5F3FF", fontWeight: 700 }}
              disabled={saving}
              onClick={onLoadTestProfiles}
              title="Add 5 Male + 5 Female approved dummy profiles (without affecting real entries) to test Matchmaking & Proposal Tracker"
            >
              🧪 Add 5M + 5F Dummy Profiles
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              className="mat-btn mat-btn-outline mat-btn-sm"
              disabled={refreshing}
              onClick={onRefresh}
            >
              {refreshing ? "⏳ Refreshing..." : "🔄 Refresh"}
            </button>
          )}
        </div>
      </h3>
      <p className="mat-card-sub" style={{ marginBottom: 14 }}>
        Tracks every match shortlisted or sent via WhatsApp (Text / PDF / Image), along with each family&apos;s{" "}
        <strong>Yes / No / On Hold</strong> response and comments. Select any candidate below to see{" "}
        <strong>whom we proposed to them</strong> AND <strong>to whom they were proposed</strong>.
      </p>

      {/* Summary KPI Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(125px, 1fr))",
          gap: 10,
          marginBottom: 16
        }}
      >
        {[
          { label: "Total Proposed", val: stats.total, bg: "#F5F3FF", color: "#5B21B6", border: "#DDD6FE", filter: "all" },
          { label: "⏳ Pending", val: stats.pending, bg: "#FFFBEB", color: "#92400E", border: "#FDE68A", filter: "pending" },
          { label: "✅ Yes (Interested)", val: stats.yes, bg: "#F0FDF4", color: "#166534", border: "#BBF7D0", filter: "yes" },
          { label: "❌ No", val: stats.no, bg: "#FEF2F2", color: "#991B1B", border: "#FECACA", filter: "no" },
          { label: "⏸️ On Hold", val: stats.onHold, bg: "#F0F9FF", color: "#0369A1", border: "#BAE6FD", filter: "on_hold" },
          { label: "🤝 Mutual Yes", val: stats.mutual, bg: "#DCFCE7", color: "#14532D", border: "#4ADE80", filter: "mutual" }
        ].map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => {
              setSelectedCandidateId("");
              setStatusFilter(k.filter);
            }}
            style={{
              textAlign: "left",
              background: k.bg,
              border: `1.5px solid ${statusFilter === k.filter && !selectedCandidateId ? k.color : k.border}`,
              borderRadius: 10,
              padding: "9px 12px",
              cursor: "pointer"
            }}
          >
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: k.color }}>{k.label}</div>
            <div style={{ fontSize: "1.35rem", fontWeight: 800, color: k.color, marginTop: 2 }}>{k.val}</div>
          </button>
        ))}
      </div>

      {/* Candidate Two-Way Selector Bar */}
      <div
        style={{
          background: "#F8FAFC",
          border: "1.5px solid #CBD5E1",
          borderRadius: 10,
          padding: "10px 12px",
          marginBottom: 14,
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center"
        }}
      >
        <span style={{ fontWeight: 800, fontSize: "0.82rem", color: "#0D4B5E" }}>
          🔍 Candidate Two-Way View:
        </span>
        <input
          type="text"
          className="mat-input"
          style={{ width: 190, padding: "6px 9px", fontSize: "0.8rem" }}
          placeholder="Filter candidate list..."
          value={candidateSearch}
          onChange={(e) => setCandidateSearch(e.target.value)}
        />
        <select
          className="mat-select"
          style={{ flex: 1, minWidth: 230, padding: "6px 10px", fontSize: "0.82rem" }}
          value={selectedCandidateId}
          onChange={(e) => setSelectedCandidateId(e.target.value)}
        >
          <option value="">-- All Proposals Log ({proposals.length}) --</option>
          {candidateOptions.map((p) => {
            const sentToCount = (proposals || []).filter((mp) => mp.toProfileId === p.profileId).length;
            const sentOfCount = (proposals || []).filter((mp) => mp.proposedProfileId === p.profileId).length;
            return (
              <option key={p.profileId} value={p.profileId}>
                {p.profileId} — {p.fullName || p.surname} ({p.gender || "-"}, {p.city || "-"})
                {sentToCount || sentOfCount ? ` [Sent To: ${sentToCount} | Proposed Of: ${sentOfCount}]` : ""}
              </option>
            );
          })}
        </select>
        {selectedCandidateId && (
          <>
            {onOpenMatchmakingFor && selectedProfile && (
              <button
                type="button"
                className="mat-btn mat-btn-primary mat-btn-sm"
                onClick={() => onOpenMatchmakingFor(selectedProfile)}
              >
                💞 Open in Matchmaking
              </button>
            )}
            <button
              type="button"
              className="mat-btn mat-btn-outline mat-btn-sm"
              onClick={() => setSelectedCandidateId("")}
            >
              Show All Proposals
            </button>
          </>
        )}
      </div>

      {/* MODE 1: TWO-WAY CANDIDATE VIEW */}
      {selectedCandidateId ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 14
          }}
        >
          {/* LEFT: Proposed TO this candidate */}
          <div
            style={{
              background: "#F0F9FF",
              border: "2px solid #7DD3FC",
              borderTop: "5px solid #0369A1",
              borderRadius: 12,
              padding: 12
            }}
          >
            <div style={{ fontWeight: 800, fontSize: "0.9rem", color: "#0C4A6E", marginBottom: 4 }}>
              📤 Proposed TO {selectedProfile?.fullName || selectedCandidateId} ({proposedToSelected.length})
            </div>
            <div style={{ fontSize: "0.74rem", color: "#0369A1", marginBottom: 10 }}>
              Matches we shortlisted / sent to this candidate &amp; their Yes/No response:
            </div>
            {proposedToSelected.length === 0 ? (
              <div style={{ fontSize: "0.8rem", color: "#64748B", padding: "12px 4px" }}>
                No matches have been proposed to this candidate yet.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {proposedToSelected.map((mp) => renderProposalCard(mp, "sentToSelected"))}
              </div>
            )}
          </div>

          {/* RIGHT: This candidate proposed TO others */}
          <div
            style={{
              background: "#F0FDF4",
              border: "2px solid #86EFAC",
              borderTop: "5px solid #15803D",
              borderRadius: 12,
              padding: 12
            }}
          >
            <div style={{ fontWeight: 800, fontSize: "0.9rem", color: "#14532D", marginBottom: 4 }}>
              📥 {selectedProfile?.fullName || selectedCandidateId} Proposed TO Others ({selectedProposedToOthers.length})
            </div>
            <div style={{ fontSize: "0.74rem", color: "#15803D", marginBottom: 10 }}>
              Other candidates who received this candidate&apos;s biodata &amp; their Yes/No response:
            </div>
            {selectedProposedToOthers.length === 0 ? (
              <div style={{ fontSize: "0.8rem", color: "#64748B", padding: "12px 4px" }}>
                This candidate&apos;s profile has not been proposed to anyone yet.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {selectedProposedToOthers.map((mp) => renderProposalCard(mp, "selectedSentToOther"))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* MODE 2: ALL PROPOSALS TABLE */
        <div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            <input
              type="text"
              className="mat-input"
              style={{ flex: 1, minWidth: 220, padding: "6px 10px", fontSize: "0.82rem" }}
              placeholder="Search by candidate name, ID, surname, or comment..."
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
            />
            {["all", "pending", "yes", "no", "on_hold", "mutual"].map((st) => (
              <button
                key={st}
                type="button"
                className={`mat-btn mat-btn-sm ${statusFilter === st ? "mat-btn-primary" : "mat-btn-outline"}`}
                style={{ padding: "4px 10px", fontSize: "0.74rem" }}
                onClick={() => setStatusFilter(st)}
              >
                {st === "all"
                  ? "All"
                  : st === "mutual"
                  ? "🤝 Mutual Yes"
                  : RESPONSE_META[st]?.label || st}
              </button>
            ))}
          </div>

          {filteredTableRows.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "24px 12px",
                background: "#F8FAFC",
                borderRadius: 10,
                border: "1px dashed #CBD5E1",
                color: "#64748B",
                fontSize: "0.84rem"
              }}
            >
              {proposals.length === 0
                ? "No matchmaking proposals tracked yet. Open Matchmaking View and click WhatsApp Text, Send PDF, Send Image, or Shortlist & Log to start tracking!"
                : "No proposals match the current filter."}
            </div>
          ) : (
            <div className="mat-table-wrap">
              <table className="mat-table">
                <thead>
                  <tr>
                    <th>Informed To (Candidate)</th>
                    <th>Proposed Match</th>
                    <th>Channel &amp; Date</th>
                    <th>Response (Yes / No)</th>
                    <th>Response Comment</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTableRows.map((mp) => {
                    const meta = RESPONSE_META[mp.response || "pending"] || RESPONSE_META.pending;
                    const curComment =
                      commentDrafts[mp.id] !== undefined ? commentDrafts[mp.id] : mp.responseComment || "";
                    const mutual = isMutualYes(mp);
                    return (
                      <tr key={mp.id}>
                        <td>
                          <button
                            type="button"
                            onClick={() => setSelectedCandidateId(mp.toProfileId)}
                            style={{
                              background: "none",
                              border: "none",
                              padding: 0,
                              cursor: "pointer",
                              fontWeight: 700,
                              color: "#0D4B5E",
                              textDecoration: "underline",
                              textAlign: "left"
                            }}
                          >
                            {getProfileLabel(mp.toProfileId)}
                          </button>
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => setSelectedCandidateId(mp.proposedProfileId)}
                            style={{
                              background: "none",
                              border: "none",
                              padding: 0,
                              cursor: "pointer",
                              fontWeight: 700,
                              color: "#15803D",
                              textDecoration: "underline",
                              textAlign: "left"
                            }}
                          >
                            {getProfileLabel(mp.proposedProfileId)}
                          </button>
                          {mutual && (
                            <span
                              style={{
                                marginLeft: 6,
                                background: "#15803D",
                                color: "#FFFFFF",
                                fontSize: "0.66rem",
                                fontWeight: 800,
                                padding: "1px 6px",
                                borderRadius: 999
                              }}
                            >
                              🤝 Mutual Yes
                            </span>
                          )}
                        </td>
                        <td style={{ fontSize: "0.76rem", color: "#475569" }}>
                          <div style={{ fontWeight: 700, color: "#1E293B" }}>{mp.channel || "Manual"}</div>
                          <div>{formatShortDate(mp.informedAt)}</div>
                        </td>
                        <td>
                          <select
                            className="mat-select"
                            disabled={saving}
                            value={mp.response || "pending"}
                            onChange={(e) =>
                              onUpdateProposal && onUpdateProposal(mp.id, { response: e.target.value })
                            }
                            style={{
                              padding: "4px 8px",
                              fontSize: "0.78rem",
                              fontWeight: 700,
                              background: meta.bg,
                              color: meta.color,
                              borderColor: meta.border,
                              minWidth: 120
                            }}
                          >
                            <option value="pending">⏳ Pending</option>
                            <option value="yes">✅ Yes (Interested)</option>
                            <option value="no">❌ No (Not Interested)</option>
                            <option value="on_hold">⏸️ On Hold</option>
                          </select>
                        </td>
                        <td style={{ minWidth: 210 }}>
                          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                            <input
                              type="text"
                              className="mat-input"
                              style={{ padding: "4px 7px", fontSize: "0.78rem", flex: 1 }}
                              placeholder="Add comment..."
                              value={curComment}
                              onChange={(e) =>
                                setCommentDrafts((prev) => ({ ...prev, [mp.id]: e.target.value }))
                              }
                              onBlur={() => handleSaveComment(mp)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveComment(mp);
                                }
                              }}
                            />
                            {commentDrafts[mp.id] !== undefined &&
                              commentDrafts[mp.id] !== (mp.responseComment || "") && (
                                <button
                                  type="button"
                                  className="mat-btn mat-btn-success mat-btn-sm"
                                  style={{ padding: "3px 7px", fontSize: "0.7rem" }}
                                  onClick={() => handleSaveComment(mp)}
                                >
                                  💾
                                </button>
                              )}
                          </div>
                        </td>
                        <td>
                          {onDeleteProposal && (
                            <button
                              type="button"
                              className="mat-btn mat-btn-outline mat-btn-sm"
                              style={{ padding: "3px 7px", fontSize: "0.74rem", borderColor: "#FECACA", color: "#DC2626" }}
                              disabled={saving}
                              onClick={() => {
                                if (window.confirm("Remove this proposal tracking record?")) {
                                  onDeleteProposal(mp.id);
                                }
                              }}
                              title="Delete proposal"
                            >
                              🗑️
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
