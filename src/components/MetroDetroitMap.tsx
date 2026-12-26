"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import type { CategoryCode } from "@/lib/config";
import type { ResourceRow, ResourceTranslationRow } from "@/lib/backend";
import { mapsDirectionUrl, safeTelHref } from "@/lib/urlSafety";

const CATEGORY_PIN_COLOR: Record<CategoryCode, string> = {
  newcomer: "#0b5d56",
  food: "#059669",
  addiction: "#e11d48",
  housing: "#d97706",
  health: "#0284c7",
  legal: "#4f46e5",
};

interface MetroDetroitMapProps {
  resources: ResourceRow[];
  translations: Record<number, ResourceTranslationRow>;
  dir: "ltr" | "rtl";
  callLabel: string;
  directionsLabel: string;
  detailsLabel: string;
  onSelectResource: (resourceId: number) => void;
}

export default function MetroDetroitMap({
  resources,
  translations,
  dir,
  callLabel,
  directionsLabel,
  detailsLabel,
  onSelectResource,
}: MetroDetroitMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const selectCbRef = useRef(onSelectResource);

  useEffect(() => {
    selectCbRef.current = onSelectResource;
  }, [onSelectResource]);

  const mappableResources = useMemo(
    () =>
      resources.filter(
        (r) =>
          !r.is_confidential_location &&
          typeof r.lat === "number" &&
          typeof r.lng === "number"
      ),
    [resources]
  );

  // Initialize Leaflet map + ResizeObserver once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [39.5, -98.35],
      zoom: 4,
      preferCanvas: true,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Rebuild markers ONLY when filtered data or language strings change (never on unrelated parent renders!)
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const coords: [number, number][] = [];
    const seenBuckets = new Map<string, number>();

    for (const item of mappableResources) {
      const baseLat = item.lat as number;
      const baseLng = item.lng as number;

      // Deterministic tiny offset for co-located addresses so every pin stays tappable on mobile
      const bucketKey = `${baseLat.toFixed(3)},${baseLng.toFixed(3)}`;
      const dupIndex = seenBuckets.get(bucketKey) ?? 0;
      seenBuckets.set(bucketKey, dupIndex + 1);
      const angle = dupIndex * 2.1;
      const offset = dupIndex === 0 ? 0 : 0.00055 * dupIndex;
      const lat = baseLat + Math.cos(angle) * offset;
      const lng = baseLng + Math.sin(angle) * offset;
      coords.push([lat, lng]);

      const color = Object.hasOwn(CATEGORY_PIN_COLOR, item.category)
        ? CATEGORY_PIN_COLOR[item.category]
        : "#0b5d56";

      const tr = translations[item.id];
      const titleText = tr?.title ?? item.org_name;
      const telHref = safeTelHref(item.phone);
      const dirHref = mapsDirectionUrl(item.address, item.org_name);

      // Build popup DOM nodes directly (zero HTML string interpolation)
      const root = document.createElement("div");
      root.dir = dir;
      root.style.minWidth = "220px";
      root.style.maxWidth = "270px";
      root.style.fontFamily = "system-ui, sans-serif";
      root.style.lineHeight = "1.4";

      const cityEl = document.createElement("div");
      cityEl.textContent = `${item.city}, ${item.state}${
        item.hud_need_tier === "high_priority" ? " · HUD High-Need" : ""
      }`;
      cityEl.style.fontSize = "12px";
      cityEl.style.fontWeight = "700";
      cityEl.style.color = color;
      cityEl.style.marginBottom = "2px";

      const titleEl = document.createElement("div");
      titleEl.textContent = titleText;
      titleEl.style.fontSize = "14px";
      titleEl.style.fontWeight = "800";
      titleEl.style.color = "#0f172a";
      titleEl.style.marginBottom = "4px";

      const hoursEl = document.createElement("div");
      hoursEl.textContent = item.hours_summary;
      hoursEl.style.fontSize = "12px";
      hoursEl.style.color = "#475569";
      hoursEl.style.marginBottom = "10px";

      const actions = document.createElement("div");
      actions.style.display = "flex";
      actions.style.gap = "6px";
      actions.style.flexWrap = "wrap";

      if (telHref) {
        const callLink = document.createElement("a");
        callLink.href = telHref;
        callLink.textContent = callLabel;
        callLink.style.cssText =
          "display:inline-flex;align-items:center;min-height:44px;background:#0b5d56;color:#fff;padding:0 12px;border-radius:10px;font-size:12px;font-weight:700;text-decoration:none;";
        actions.appendChild(callLink);
      }

      const dirLink = document.createElement("a");
      dirLink.href = dirHref;
      dirLink.target = "_blank";
      dirLink.rel = "noopener noreferrer";
      dirLink.textContent = directionsLabel;
      dirLink.style.cssText =
        "display:inline-flex;align-items:center;min-height:44px;border:1px solid #cbd5e1;color:#0f172a;padding:0 12px;border-radius:10px;font-size:12px;font-weight:700;text-decoration:none;background:#fff;";
      actions.appendChild(dirLink);

      const detailsBtn = document.createElement("button");
      detailsBtn.type = "button";
      detailsBtn.textContent = detailsLabel;
      detailsBtn.style.cssText =
        "display:inline-flex;align-items:center;min-height:44px;border:1px solid #0b5d56;color:#0b5d56;padding:0 12px;border-radius:10px;font-size:12px;font-weight:700;background:#f0fdfa;cursor:pointer;";
      detailsBtn.addEventListener("click", () => selectCbRef.current(item.id));
      actions.appendChild(detailsBtn);

      root.append(cityEl, titleEl, hoursEl, actions);

      const marker = L.circleMarker([lat, lng], {
        radius: 10,
        fillColor: color,
        color: "#ffffff",
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.92,
      });

      marker.bindPopup(root);
      marker.addTo(layer);
    }

    if (coords.length > 1) {
      const statesInView = new Set(mappableResources.map((r) => r.state));
      if (statesInView.size > 10) {
        map.setView([39.5, -98.35], 4);
      } else {
        map.fitBounds(L.latLngBounds(coords), { padding: [32, 32], maxZoom: 13 });
      }
    } else if (coords.length === 1) {
      map.setView(coords[0], 13);
    }
  }, [mappableResources, translations, dir, callLabel, directionsLabel, detailsLabel]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div
        ref={containerRef}
        aria-label="Interactive community services map"
        className="h-[58dvh] min-h-[360px] w-full"
      />
      {mappableResources.length === 0 && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-white/90 p-6 text-center text-sm font-medium text-slate-700">
          Matching services are confidential helplines or mail/online programs with no
          public walk-in map pin. Switch to List view to call or access links directly.
        </div>
      )}
    </div>
  );
}
