import { useEffect, useMemo, useState } from "react";
import { fetchMainSiteConfig, getPortalLinkConfig } from "./portalLinksApi";

/**
 * Shared hook for every community portal page to load main site config (`content/main`),
 * resolve its linked Our Team committee + Photo Gallery tags, and support `?view=team|gallery`.
 */
export function usePortalLinks(portalId) {
  const [mainConfig, setMainConfig] = useState(null);
  const [portalView, setPortalView] = useState(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const v = (sp.get("view") || "").toLowerCase();
      if (v === "team" || v === "gallery") return v;
    } catch {
      // ignore
    }
    return "main";
  });

  useEffect(() => {
    let mounted = true;
    fetchMainSiteConfig().then((cfg) => {
      if (mounted) setMainConfig(cfg);
    });
    return () => {
      mounted = false;
    };
  }, [portalId]);

  const linkConfig = useMemo(
    () => getPortalLinkConfig(mainConfig, portalId),
    [mainConfig, portalId]
  );

  return {
    mainConfig,
    setMainConfig,
    linkConfig,
    portalView,
    setPortalView
  };
}
