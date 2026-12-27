"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CategoryCode } from "@/lib/config";
import type { MapPinRow, ResourceRow, ResourceTranslationRow } from "@/lib/backend";
import { mapsDirectionUrl, safeTelHref } from "@/lib/urlSafety";

const CATEGORY_PIN_COLOR: Record<CategoryCode, string> = {
  newcomer: "#0b5d56",
  food: "#059669",
  addiction: "#e11d48",
  housing: "#d97706",
  health: "#0284c7",
  legal: "#4f46e5",
};

interface NationalResourceMapProps {
  resources: ResourceRow[];
  mapPins?: MapPinRow[] | null;
  translations: Record<number, ResourceTranslationRow>;
  dir: "ltr" | "rtl";
  callLabel: string;
  directionsLabel: string;
  detailsLabel: string;
  onSelectResource: (resourceId: number) => void;
}

export default function NationalResourceMap({
  resources,
  mapPins,
  translations,
  dir,
  callLabel,
  directionsLabel,
  detailsLabel,
  onSelectResource,
}: NationalResourceMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const selectCbRef = useRef(onSelectResource);
  const [zoomLevel, setZoomLevel] = useState(4);

  useEffect(() => {
    selectCbRef.current = onSelectResource;
  }, [onSelectResource]);

  const mappableItems = useMemo<MapPinRow[]>(() => {
    if (mapPins && mapPins.length > 0) return mapPins;
    return resources
      .filter(
        (r) =>
          !r.is_confidential_location &&
          typeof r.lat === "number" &&
          typeof r.lng === "number"
      )
      .map((r) => ({
        id: r.id,
        lat: r.lat as number,
        lng: r.lng as number,
        cat: r.category,
        city: r.city,
        state: r.state,
        county: r.county,
        name: r.org_name,
        hud: r.hud_need_tier === "high_priority",
        phone: r.phone,
        addr: r.address,
      }));
  }, [mapPins, resources]);

  // Initialize Leaflet Canvas map + ResizeObserver + zoom listener once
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

    map.on("zoomend", () => {
      setZoomLevel(map.getZoom());
    });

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

  // Auto-fit bounds when filtered dataset changes (not on manual zoom!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mappableItems.length === 0) return;
    const statesInView = new Set(mappableItems.map((r) => r.state));
    if (statesInView.size > 10) {
      map.setView([39.5, -98.35], 4);
      return;
    }
    if (mappableItems.length === 1) {
      map.setView([mappableItems[0].lat, mappableItems[0].lng], 13);
      return;
    }
    const coords = mappableItems.map((r) => [r.lat, r.lng] as [number, number]);
    map.fitBounds(L.latLngBounds(coords), { padding: [32, 32], maxZoom: 12 });
  }, [mappableItems]);

  // Zoom-adaptive Canvas rendering:
  // - At national overview (zoom <= 5 & >300 pins): crisp interactive State cluster bubbles (tap to zoom into counties!)
  // - At state/county zoom (zoom >= 6 or <=300 pins): individual color-coded Canvas pins with lazy tap popups
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const useStateClusters = mappableItems.length > 300 && zoomLevel <= 5;

    if (useStateClusters) {
      const byState = new Map<
        string,
        { sumLat: number; sumLng: number; count: number; coords: [number, number][] }
      >();
      for (const item of mappableItems) {
        const entry = byState.get(item.state) ?? {
          sumLat: 0,
          sumLng: 0,
          count: 0,
          coords: [],
        };
        entry.sumLat += item.lat;
        entry.sumLng += item.lng;
        entry.count += 1;
        entry.coords.push([item.lat, item.lng]);
        byState.set(item.state, entry);
      }

      for (const [st, group] of byState.entries()) {
        const avgLat = group.sumLat / group.count;
        const avgLng = group.sumLng / group.count;
        const size = group.count >= 120 ? 44 : group.count >= 60 ? 38 : 32;

        const icon = L.divIcon({
          className: "firsthelp-cluster-pin",
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#0b5d56;color:#ffffff;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.28);display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:system-ui,sans-serif;line-height:1.05;cursor:pointer;"><span style="font-size:10px;font-weight:700;opacity:0.9;">${st}</span><span style="font-size:11px;font-weight:800;">${group.count}</span></div>`,
        });

        const clusterMarker = L.marker([avgLat, avgLng], { icon });
        clusterMarker.on("click", () => {
          map.fitBounds(L.latLngBounds(group.coords), { padding: [36, 36], maxZoom: 8 });
        });
        clusterMarker.addTo(layer);
      }
      return;
    }

    const seenBuckets = new Map<string, number>();
    const denseMode = mappableItems.length > 400;

    for (const item of mappableItems) {
      const bucketKey = `${item.lat.toFixed(3)},${item.lng.toFixed(3)}`;
      const dupIndex = seenBuckets.get(bucketKey) ?? 0;
      seenBuckets.set(bucketKey, dupIndex + 1);
      const angle = dupIndex * 2.1;
      const offset = dupIndex === 0 ? 0 : 0.00055 * dupIndex;
      const lat = item.lat + Math.cos(angle) * offset;
      const lng = item.lng + Math.sin(angle) * offset;

      const color = Object.hasOwn(CATEGORY_PIN_COLOR, item.cat)
        ? CATEGORY_PIN_COLOR[item.cat]
        : "#0b5d56";

      const tr = translations[item.id];
      const titleText = tr?.title ?? item.name;
      const telHref = safeTelHref(item.phone);
      const dirHref = mapsDirectionUrl(item.addr, item.name);

      const marker = L.circleMarker([lat, lng], {
        radius: denseMode ? 6 : 9,
        fillColor: color,
        color: "#ffffff",
        weight: denseMode ? 1.25 : 2.5,
        opacity: 1,
        fillOpacity: 0.9,
      });

      marker.bindPopup(() => {
        const root = document.createElement("div");
        root.dir = dir;
        root.style.minWidth = "220px";
        root.style.maxWidth = "270px";
        root.style.fontFamily = "system-ui, sans-serif";
        root.style.lineHeight = "1.4";

        const cityEl = document.createElement("div");
        cityEl.textContent = `${item.city}, ${item.state} (${item.county} County)${
          item.hud ? " · HUD High-Need" : ""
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

        const addrEl = document.createElement("div");
        addrEl.textContent = item.addr;
        addrEl.style.fontSize = "12px";
        addrEl.style.color = "#475569";
        addrEl.style.marginBottom = "10px";

        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "6px";
        actions.style.flexWrap = "wrap";

        if (telHref) {
          const callLink = document.createElement("a");
          callLink.href = telHref;
          callLink.textContent = callLabel;
          callLink.style.cssText =
            "display:inline-flex;align-items:center;min-height:40px;background:#0b5d56;color:#fff;padding:0 12px;border-radius:10px;font-size:12px;font-weight:700;text-decoration:none;";
          actions.appendChild(callLink);
        }

        const dirLink = document.createElement("a");
        dirLink.href = dirHref;
        dirLink.target = "_blank";
        dirLink.rel = "noopener noreferrer";
        dirLink.textContent = directionsLabel;
        dirLink.style.cssText =
          "display:inline-flex;align-items:center;min-height:40px;border:1px solid #cbd5e1;color:#0f172a;padding:0 12px;border-radius:10px;font-size:12px;font-weight:700;text-decoration:none;background:#fff;";
        actions.appendChild(dirLink);

        const detailsBtn = document.createElement("button");
        detailsBtn.type = "button";
        detailsBtn.textContent = detailsLabel;
        detailsBtn.style.cssText =
          "display:inline-flex;align-items:center;min-height:40px;border:1px solid #0b5d56;color:#0b5d56;padding:0 12px;border-radius:10px;font-size:12px;font-weight:700;background:#f0fdfa;cursor:pointer;";
        detailsBtn.addEventListener("click", () => selectCbRef.current(item.id));
        actions.appendChild(detailsBtn);

        root.append(cityEl, titleEl, addrEl, actions);
        return root;
      });
      marker.addTo(layer);
    }
  }, [mappableItems, zoomLevel, translations, dir, callLabel, directionsLabel, detailsLabel]);

  const isClustered = mappableItems.length > 300 && zoomLevel <= 5;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div
        ref={containerRef}
        aria-label="Interactive national community services map"
        className="h-[58dvh] min-h-[360px] w-full"
      />
      {isClustered && (
        <div className="pointer-events-none absolute bottom-3 start-3 z-[400] rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
          Click any state circle or zoom in to inspect individual county services
        </div>
      )}
      {mappableItems.length === 0 && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-white/90 p-6 text-center text-sm font-medium text-slate-700">
          Matching services are confidential helplines or mail/online programs with no
          public walk-in map pin. Switch to List view to call or access links directly.
        </div>
      )}
    </div>
  );
}
