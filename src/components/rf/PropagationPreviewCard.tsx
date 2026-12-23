"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource } from "maplibre-gl";
import { Mountain, Radar, RefreshCw } from "lucide-react";
import type { Ar01FormPayload } from "@/domain/ar01-types";
import {
  computeAnalyticalPropagation,
  type PropagationEstimate,
} from "@/domain/rf-propagation";

interface PropagationPreviewCardProps {
  payload: Ar01FormPayload;
  compact?: boolean;
}

function estimateToGeoJson(est: PropagationEstimate): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: est.tiers.map((tier) => ({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [tier.polygon],
      },
      properties: {
        id: tier.id,
        color: tier.color,
        fillOpacity: tier.fillOpacity,
      },
    })),
  };
}

export function PropagationPreviewCard({
  payload,
  compact = false,
}: PropagationPreviewCardProps) {
  const analytical = useMemo(
    () => computeAnalyticalPropagation(payload),
    [payload],
  );
  const [terrainEstimate, setTerrainEstimate] =
    useState<PropagationEstimate | null>(null);
  const [loadingTerrain, setLoadingTerrain] = useState(false);
  const [useTopo, setUseTopo] = useState(false);

  // Reset terrain cache when key RF parameters change
  const paramKey = `${payload.latitude}|${payload.longitude}|${payload.expectedFrequency1}|${payload.txPowerWatts}|${payload.txAntenna.gainDbd}|${payload.txAntenna.heightMeters}|${payload.txAntenna.pattern}|${payload.txAntenna.azimuthDeg}|${payload.txAntenna.feedlineType}|${payload.txAntenna.feedlineLength}`;
  useEffect(() => {
    setTerrainEstimate(null);
  }, [paramKey]);

  const active = terrainEstimate ?? analytical;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);

  const geojson = useMemo(() => estimateToGeoJson(active), [active]);
  const geojsonRef = useRef(geojson);
  geojsonRef.current = geojson;

  const addLayers = (map: maplibregl.Map) => {
    if (map.getSource("rf-tiers")) return;
    map.addSource("rf-tiers", {
      type: "geojson",
      data: geojsonRef.current,
    });
    map.addLayer({
      id: "rf-tiers-fill",
      type: "fill",
      source: "rf-tiers",
      paint: {
        "fill-color": ["get", "color"],
        "fill-opacity": ["get", "fillOpacity"],
      },
    });
    map.addLayer({
      id: "rf-tiers-outline",
      type: "line",
      source: "rf-tiers",
      paint: {
        "line-color": ["get", "color"],
        "line-width": 1.5,
      },
    });
  };

  useEffect(() => {
    if (!active.valid || !containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          base: {
            type: "raster",
            tiles: [
              useTopo
                ? "https://tile.opentopomap.org/{z}/{x}/{y}.png"
                : "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
            ],
            tileSize: 256,
            attribution: "&copy; OpenStreetMap contributors",
          },
        },
        layers: [{ id: "base-layer", type: "raster", source: "base" }],
      },
      center: [active.longitude, active.latitude],
      zoom: 9.2,
      attributionControl: { compact: true },
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right",
    );

    map.on("load", () => {
      addLayers(map);
    });

    markerRef.current = new maplibregl.Marker({ color: "#dc2626" })
      .setLngLat([active.longitude, active.latitude])
      .addTo(map);

    mapRef.current = map;

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active.valid]);

  // Switch OSM / OpenTopoMap
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle({
      version: 8,
      sources: {
        base: {
          type: "raster",
          tiles: [
            useTopo
              ? "https://tile.opentopomap.org/{z}/{x}/{y}.png"
              : "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          ],
          tileSize: 256,
          attribution: "&copy; OpenStreetMap contributors",
        },
      },
      layers: [{ id: "base-layer", type: "raster", source: "base" }],
    });
    map.once("style.load", () => {
      addLayers(map);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useTopo]);

  // Update polygons & center smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !active.valid) return;
    const src = map.getSource("rf-tiers") as GeoJSONSource | undefined;
    if (src) {
      src.setData(geojson);
    }
    markerRef.current?.setLngLat([active.longitude, active.latitude]);
    map.easeTo({ center: [active.longitude, active.latitude], duration: 350 });
  }, [geojson, active.latitude, active.longitude, active.valid]);

  const handleRunTerrain = async () => {
    setLoadingTerrain(true);
    try {
      const res = await fetch("/api/propagation/terrain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as PropagationEstimate;
        setTerrainEstimate(data);
      }
    } finally {
      setLoadingTerrain(false);
    }
  };

  if (!active.valid) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-4 text-xs text-slate-500">
        {active.reason}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/30 dark:bg-indigo-950/20 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Radar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
            ประเมินการแพร่กระจายคลื่นเบื้องต้น (Propagation Estimate)
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/70 text-indigo-700 dark:text-indigo-200 font-medium">
            {active.mode === "terrain_srtm"
              ? "SRTM ภูมิประเทศจริง + Knife-Edge"
              : "Analytical (Okumura-Hata)"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setUseTopo((v) => !v)}
            className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {useTopo ? "แผนที่ถนน (OSM)" : "แผนที่ภูเขา (Topo)"}
          </button>
          <button
            type="button"
            disabled={loadingTerrain}
            onClick={handleRunTerrain}
            className="h-7 inline-flex items-center gap-1 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-[11px] font-medium transition"
          >
            {loadingTerrain ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : (
              <Mountain className="w-3 h-3" />
            )}
            <span>
              {loadingTerrain
                ? "กำลังคำนวณ SRTM..."
                : "คำนวณพร้อมภูมิประเทศจริง (SRTM)"}
            </span>
          </button>
        </div>
      </div>

      {active.reason && (
        <div className="text-[11px] text-amber-700 dark:text-amber-300">
          {active.reason}
        </div>
      )}

      {/* RF Link Budget KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
          <div className="text-[10px] text-slate-500">ERP / EIRP</div>
          <div className="font-mono font-bold text-slate-900 dark:text-white">
            {active.erpWatts} W{" "}
            <span className="text-[11px] font-normal text-slate-500">
              ({active.erpDbm} dBm)
            </span>
          </div>
        </div>
        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
          <div className="text-[10px] text-slate-500">
            Feedline Loss ({active.feedlineType})
          </div>
          <div className="font-mono font-bold text-slate-900 dark:text-white">
            {(active.feedlineLossDb + active.connectorLossDb).toFixed(2)} dB
          </div>
        </div>
        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
          <div className="text-[10px] text-slate-500">Radio Horizon (LOS)</div>
          <div className="font-mono font-bold text-slate-900 dark:text-white">
            {active.radioHorizonKm} กม.
          </div>
        </div>
        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
          <div className="text-[10px] text-slate-500">
            Handheld / Mobile สูงสุด
          </div>
          <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {active.tiers[2]?.maxRadiusKm ?? 0} /{" "}
            {active.tiers[1]?.maxRadiusKm ?? 0} กม.
          </div>
        </div>
      </div>

      {/* Map Canvas */}
      <div
        className={`w-full ${compact ? "h-56" : "h-72"} rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700`}
      >
        <div ref={containerRef} className="w-full h-full" />
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 flex-wrap text-[11px] text-slate-600 dark:text-slate-300">
        {active.tiers
          .slice()
          .reverse()
          .map((t) => (
            <div key={t.id} className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: t.color }}
              />
              <span>
                {t.label}: <strong>~{t.maxRadiusKm} กม.</strong>
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
