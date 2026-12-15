import React from "react";
import { Team } from "../CharitableTrust";
import { DEFAULT_COMMITTEES } from "./portalLinksApi";
import "./PortalExtras.css";

/**
 * Reusable Our Team viewer for every community portal page.
 * Renders the EXACT same `Team` hierarchy component from the main website
 * (org-chart connector lines, row wrap patterns, row labels, photos via resolveMediaUrl,
 * search, full-screen org chart, and member profile modal), locked to the linked committee.
 */
export default function PortalTeamView({
  mainConfig,
  committeeName,
  title,
  lang = "en",
  portalLabel = ""
}) {
  const items = Array.isArray(mainConfig?.teamItems) ? mainConfig.teamItems : [];
  const committees =
    Array.isArray(mainConfig?.committees) && mainConfig.committees.length > 0
      ? mainConfig.committees
      : DEFAULT_COMMITTEES;
  const primaryCommittee =
    mainConfig?.defaultCommittee && committees.includes(mainConfig.defaultCommittee)
      ? mainConfig.defaultCommittee
      : committees[0];

  const matchingCount = committeeName
    ? items.filter((i) => !i.isSeparator && (i.committee || primaryCommittee) === committeeName)
        .length
    : 0;

  if (!mainConfig || !committeeName || matchingCount === 0) {
    return (
      <div className="px-wrap">
        <div className="px-empty">
          <div className="px-empty-icon">👥</div>
          <h3>{lang === "gu" ? "સમિતિની માહિતી ઉપલબ્ધ નથી" : "Team Committee Not Linked Yet"}</h3>
          <p>
            {committeeName
              ? lang === "gu"
                ? `"${committeeName}" માં હજુ સભ્યો ઉમેરાયા નથી. મુખ્ય Our Team વિભાગમાં સભ્યો ઉમેરો.`
                : `No members found in "${committeeName}" yet. Add members under this committee in the main Our Team admin section.`
              : lang === "gu"
              ? "એડમિન પેનલમાંથી આ પેજ સાથે કોઈ સમિતિ લિંક કરો."
              : "Admin can link a committee from the main Our Team section in this page's Admin panel."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        "--sf": "#E8650A",
        "--dt": "#0F2D3A",
        "--bd": "#E5E7EB",
        "--mu": "#64748B",
        "--cr": "#FDFBF7",
        "--tm2": "#475569"
      }}
    >
      <Team
        C={mainConfig}
        lang={lang}
        forcedCommittee={committeeName}
        customTitle={title}
        portalLabel={portalLabel}
      />
    </div>
  );
}
