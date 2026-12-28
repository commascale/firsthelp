"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LocationFacetRow, ResourceRow } from "@/lib/backend";

interface LocationFilterPopoverProps {
  resources: ResourceRow[];
  locationFacets?: LocationFacetRow[];
  selectedStates: string[];
  selectedCounties: string[];
  selectedCities: string[];
  onChangeStates: (next: string[]) => void;
  onChangeCounties: (next: string[]) => void;
  onChangeCities: (next: string[]) => void;
  onClearLocations: () => void;
  onOpenRequest?: () => void;
  label?: string;
}

const STATE_NAMES: Record<string, string> = {
  AL: "Alabama (AL)", AK: "Alaska (AK)", AZ: "Arizona (AZ)", AR: "Arkansas (AR)",
  CA: "California (CA)", CO: "Colorado (CO)", CT: "Connecticut (CT)", DE: "Delaware (DE)",
  DC: "District of Columbia (DC)", FL: "Florida (FL)", GA: "Georgia (GA)", HI: "Hawaii (HI)",
  ID: "Idaho (ID)", IL: "Illinois (IL)", IN: "Indiana (IN)", IA: "Iowa (IA)",
  KS: "Kansas (KS)", KY: "Kentucky (KY)", LA: "Louisiana (LA)", ME: "Maine (ME)",
  MD: "Maryland (MD)", MA: "Massachusetts (MA)", MI: "Michigan (MI)", MN: "Minnesota (MN)",
  MS: "Mississippi (MS)", MO: "Missouri (MO)", MT: "Montana (MT)", NE: "Nebraska (NE)",
  NV: "Nevada (NV)", NH: "New Hampshire (NH)", NJ: "New Jersey (NJ)", NM: "New Mexico (NM)",
  NY: "New York (NY)", NC: "North Carolina (NC)", ND: "North Dakota (ND)", OH: "Ohio (OH)",
  OK: "Oklahoma (OK)", OR: "Oregon (OR)", PA: "Pennsylvania (PA)", RI: "Rhode Island (RI)",
  SC: "South Carolina (SC)", SD: "South Dakota (SD)", TN: "Tennessee (TN)", TX: "Texas (TX)",
  UT: "Utah (UT)", VT: "Vermont (VT)", VA: "Virginia (VA)", WA: "Washington (WA)",
  WV: "West Virginia (WV)", WI: "Wisconsin (WI)", WY: "Wyoming (WY)",
};

export function LocationFilterPopover({
  resources,
  locationFacets,
  selectedStates,
  selectedCounties,
  selectedCities,
  onChangeStates,
  onChangeCounties,
  onChangeCities,
  onClearLocations,
  onOpenRequest,
  label = "Location",
}: LocationFilterPopoverProps) {
  const [open, setOpen] = useState(false);
  const [stateFilter, setStateFilter] = useState("");
  const [countyFilter, setCountyFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const facetSource = useMemo<LocationFacetRow[]>(() => {
    if (locationFacets && locationFacets.length > 0) return locationFacets;
    return resources.map((r) => ({
      s: (r.state || "MI").toUpperCase(),
      co: r.county,
      ci: r.city,
      n: 1,
    }));
  }, [locationFacets, resources]);

  useEffect(() => {
    function handleOutside(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  const stateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    const q = stateFilter.trim().toLowerCase();
    for (const f of facetSource) {
      const st = f.s.toUpperCase();
      const label = (STATE_NAMES[st] ?? st).toLowerCase();
      if (q && !label.includes(q) && !st.toLowerCase().includes(q)) continue;
      counts.set(st, (counts.get(st) ?? 0) + f.n);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [facetSource, stateFilter]);

  const countyOptions = useMemo(() => {
    const counts = new Map<string, { count: number; states: Set<string> }>();
    const q = countyFilter.trim().toLowerCase();
    for (const f of facetSource) {
      const st = f.s.toUpperCase();
      if (selectedStates.length > 0 && !selectedStates.includes(st)) continue;
      if (q && !f.co.toLowerCase().includes(q) && !st.toLowerCase().includes(q)) continue;
      const cur = counts.get(f.co) ?? { count: 0, states: new Set<string>() };
      cur.count += f.n;
      cur.states.add(st);
      counts.set(f.co, cur);
    }
    return Array.from(counts.entries())
      .map(([co, meta]) => [co, meta.count, meta.states.size > 1 ? `${meta.states.size} states` : Array.from(meta.states)[0]] as const)
      .sort((a, b) => {
        const aSel = selectedCounties.includes(a[0]) ? 0 : 1;
        const bSel = selectedCounties.includes(b[0]) ? 0 : 1;
        return aSel - bSel || b[1] - a[1] || a[0].localeCompare(b[0]);
      });
  }, [facetSource, selectedStates, selectedCounties, countyFilter]);

  const distinctCountyPairs = useMemo(() => {
    const set = new Set<string>();
    for (const f of facetSource) {
      const st = f.s.toUpperCase();
      if (selectedStates.length > 0 && !selectedStates.includes(st)) continue;
      set.add(`${st}|${f.co.toLowerCase()}`);
    }
    return set.size;
  }, [facetSource, selectedStates]);

  const cityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    const q = cityFilter.trim().toLowerCase();
    for (const f of facetSource) {
      const st = f.s.toUpperCase();
      if (selectedStates.length > 0 && !selectedStates.includes(st)) continue;
      if (selectedCounties.length > 0 && !selectedCounties.includes(f.co)) continue;
      if (q && !f.ci.toLowerCase().includes(q)) continue;
      counts.set(f.ci, (counts.get(f.ci) ?? 0) + f.n);
    }
    return Array.from(counts.entries()).sort((a, b) => {
      const aSel = selectedCities.includes(a[0]) ? 0 : 1;
      const bSel = selectedCities.includes(b[0]) ? 0 : 1;
      return aSel - bSel || b[1] - a[1] || a[0].localeCompare(b[0]);
    });
  }, [facetSource, selectedStates, selectedCounties, selectedCities, cityFilter]);

  const activeCount =
    selectedStates.length + selectedCounties.length + selectedCities.length;

  const summaryText = useMemo(() => {
    if (activeCount === 0) return label;
    if (selectedCities.length > 0) {
      return selectedCities.length <= 2
        ? selectedCities.join(", ")
        : `${selectedCities[0]} +${selectedCities.length - 1} cities`;
    }
    if (selectedCounties.length > 0) {
      return selectedCounties.length <= 2
        ? selectedCounties.join(", ")
        : `${selectedCounties.length} counties`;
    }
    return selectedStates.join(", ");
  }, [activeCount, label, selectedCities, selectedCounties, selectedStates]);

  function toggleItem(list: string[], value: string, setter: (next: string[]) => void) {
    if (list.includes(value)) {
      setter(list.filter((v) => v !== value));
    } else {
      setter([...list, value]);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onPointerEnter={() => onOpenRequest?.()}
        onFocus={() => onOpenRequest?.()}
        onClick={() => {
          onOpenRequest?.();
          setOpen((prev) => !prev);
        }}
        className={
          activeCount > 0
            ? "inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white sm:min-h-8"
            : "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:min-h-8"
        }
      >
        <span>{summaryText}</span>
        <span aria-hidden="true" className="text-[10px] opacity-80">
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Filter by state, county, and municipality"
          className="absolute start-0 top-full z-40 mt-1.5 w-[min(92vw,34rem)] rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <p className="text-xs font-semibold text-slate-900">
              State, County &amp; City (select multiple)
            </p>
            <div className="flex items-center gap-3">
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={onClearLocations}
                  className="text-xs font-medium text-[#0b5d56] hover:underline"
                >
                  Clear all
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Done
              </button>
            </div>
          </div>

          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            {/* State */}
            <div>
              <p className="text-xs font-medium text-slate-500">State ({stateOptions.length})</p>
              <input
                type="search"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                placeholder="Filter state..."
                aria-label="Filter states"
                className="mt-1.5 block min-h-8 w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
              />
              <div className="mt-1.5 max-h-48 space-y-1 overflow-y-auto pe-1">
                {stateOptions.map(([st, count]) => (
                  <label
                    key={st}
                    className="flex min-h-8 cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 text-xs text-slate-800 hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        checked={selectedStates.includes(st)}
                        onChange={() => toggleItem(selectedStates, st, onChangeStates)}
                        className="h-3.5 w-3.5 shrink-0 rounded"
                      />
                      <span className="truncate">{STATE_NAMES[st] ?? st}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400">{count}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* County */}
            <div>
              <p className="text-xs font-medium text-slate-500">
                County ({countyFilter.trim() ? countyOptions.length : distinctCountyPairs.toLocaleString()})
              </p>
              <input
                type="search"
                value={countyFilter}
                onChange={(e) => setCountyFilter(e.target.value)}
                placeholder="Filter county..."
                aria-label="Filter counties"
                className="mt-1.5 block min-h-8 w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
              />
              <div className="mt-1.5 max-h-48 space-y-1 overflow-y-auto pe-1">
                {countyOptions.slice(0, 80).map(([county, count, stateHint]) => (
                  <label
                    key={county}
                    className="flex min-h-8 cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 text-xs text-slate-800 hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        checked={selectedCounties.includes(county)}
                        onChange={() => toggleItem(selectedCounties, county, onChangeCounties)}
                        className="h-3.5 w-3.5 shrink-0 rounded"
                      />
                      <span className="truncate">
                        {county}
                        {selectedStates.length !== 1 && (
                          <span className="ms-1 text-[10px] text-slate-400">({stateHint})</span>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400">{count}</span>
                  </label>
                ))}
                {countyOptions.length > 80 && (
                  <p className="px-1.5 py-1 text-[11px] text-slate-500">
                    Showing 80 of {countyOptions.length} — type to filter
                  </p>
                )}
              </div>
            </div>

            {/* City / Municipality */}
            <div>
              <p className="text-xs font-medium text-slate-500">
                City / Municipality ({cityOptions.length})
              </p>
              <input
                type="search"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                placeholder="Filter city..."
                aria-label="Filter cities"
                className="mt-1.5 block min-h-8 w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
              />
              <div className="mt-1.5 max-h-48 space-y-1 overflow-y-auto pe-1">
                {cityOptions.slice(0, 80).map(([city, count]) => (
                  <label
                    key={city}
                    className="flex min-h-8 cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 text-xs text-slate-800 hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        checked={selectedCities.includes(city)}
                        onChange={() => toggleItem(selectedCities, city, onChangeCities)}
                        className="h-3.5 w-3.5 shrink-0 rounded"
                      />
                      <span className="truncate">{city}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400">{count}</span>
                  </label>
                ))}
                {cityOptions.length > 80 && (
                  <p className="px-1.5 py-1 text-[11px] text-slate-500">
                    Showing 80 of {cityOptions.length} — type to filter
                  </p>
                )}
                {cityOptions.length === 0 && (
                  <p className="px-1.5 py-2 text-xs text-slate-500">No matching cities</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
