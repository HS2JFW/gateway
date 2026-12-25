"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import { Layers, Maximize2, Radar } from "lucide-react";
import { getNetworkColor } from "@/domain/colors";
import type { GatewayStation } from "@/domain/types";

export type BasemapId = "auto" | "osm" | "osm-dark" | "openfreemap" | "topo" | "satellite";

interface GatewayMapCanvasProps {
  stations: GatewayStation[];
  selectedStation: GatewayStation | null;
  onSelectStation: (station: GatewayStation) => void;
  userLocation: { lat: number; lng: number } | null;
  isDarkTheme: boolean;
  showCoverage: boolean;
  coverageOpacity: number;
  pdpaLocationPrivacy?: boolean;
  showPropagationZones?: boolean;
  onTogglePropagationZones?: (show: boolean) => void;
  defaultBasemap?: BasemapId;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  networkColors?: Record<string, string>;
}

const THAILAND_CENTER: [number, number] = [100.9925, 13.7563];
const THAILAND_ZOOM = 5.4;

function buildRasterStyle(
  tiles: string[],
  attribution: string,
  paint?: Record<string, number>,
): StyleSpecification {
  return {
    version: 8,
    sources: {
      basemap: {
        type: "raster",
        tiles,
        tileSize: 256,
        attribution,
      },
    },
    layers: [
      {
        id: "basemap-layer",
        type: "raster",
        source: "basemap",
        ...(paint ? { paint } : {}),
      },
    ],
  };
}

function getBasemapStyle(
  basemap: BasemapId,
  isDarkTheme: boolean,
): StyleSpecification | string {
  const effective =
    basemap === "auto" ? (isDarkTheme ? "osm-dark" : "osm") : basemap;
  switch (effective) {
    case "osm-dark":
      return buildRasterStyle(
        ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        "&copy; OpenStreetMap contributors",
        {
          "raster-brightness-min": 0.05,
          "raster-brightness-max": 0.42,
          "raster-saturation": -0.65,
          "raster-contrast": 0.2,
        },
      );
    case "openfreemap":
      return "https://tiles.openfreemap.org/styles/liberty";
    case "topo":
      return buildRasterStyle(
        ["https://tile.opentopomap.org/{z}/{x}/{y}.png"],
        "&copy; OpenStreetMap contributors, SRTM | &copy; OpenTopoMap (CC-BY-SA)",
      );
    case "satellite":
      return buildRasterStyle(
        [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        "&copy; Esri, Maxar, Earthstar Geographics",
      );
    case "osm":
    default:
      return buildRasterStyle(
        ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        "&copy; OpenStreetMap contributors",
      );
  }
}

function createClientCircleRing(
  centerLat: number,
  centerLng: number,
  radiusKm: number,
  steps = 36,
): [number, number][] {
  const R = 6371;
  const radLat = (centerLat * Math.PI) / 180;
  const radLng = (centerLng * Math.PI) / 180;
  const d = radiusKm / R;
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const brng = ((i / steps) * 360 * Math.PI) / 180;
    const lat2 = Math.asin(
      Math.sin(radLat) * Math.cos(d) +
        Math.cos(radLat) * Math.sin(d) * Math.cos(brng),
    );
    const lng2 =
      radLng +
      Math.atan2(
        Math.sin(brng) * Math.sin(d) * Math.cos(radLat),
        Math.cos(d) - Math.sin(radLat) * Math.sin(lat2),
      );
    ring.push([(lng2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  return ring;
}

function stationsToZonesGeoJson(
  stations: GatewayStation[],
  selectedId: string | null,
  showPropagationZones: boolean,
  networkColors?: Record<string, string>,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const features: GeoJSON.Feature<GeoJSON.Polygon>[] = [];

  for (const s of stations) {
    if (s.latitude === null || s.longitude === null) continue;
    const isSelected = s.id === selectedId ? 1 : 0;

    if (
      showPropagationZones &&
      s.propagationTiers &&
      s.propagationTiers.length > 0
    ) {
      for (const tier of s.propagationTiers) {
        if (!tier.polygon || tier.polygon.length < 4) continue;
        features.push({
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [tier.polygon],
          },
          properties: {
            id: s.id,
            callsign: s.callsign,
            color: tier.color,
            fillOpacity: isSelected
              ? Math.min(0.42, tier.fillOpacity + 0.14)
              : Math.min(0.28, tier.fillOpacity + 0.04),
            selected: isSelected,
            isPropagation: 1,
          },
        });
      }
      continue;
    }

    const baseColor = s.application?.isPendingLicense
      ? "#f97316"
      : getNetworkColor(s.linkedNetwork, networkColors).hex;
    const radiusKm = s.privacyRadiusKm ?? 4.5;
    features.push({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [createClientCircleRing(s.latitude, s.longitude, radiusKm)],
      },
      properties: {
        id: s.id,
        callsign: s.callsign,
        color: baseColor,
        fillOpacity: isSelected ? 0.34 : 0.18,
        selected: isSelected,
        isPropagation: 0,
      },
    });
  }

  return { type: "FeatureCollection", features };
}

function stationsToGeoJson(
  stations: GatewayStation[],
  selectedId: string | null,
  networkColors?: Record<string, string>,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: stations
      .filter((s) => s.latitude !== null && s.longitude !== null)
      .map((s) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [s.longitude!, s.latitude!],
        },
        properties: {
          id: s.id,
          callsign: s.callsign,
          label:
            s.callsign === "E25??" && s.keeper && s.keeper !== "-"
              ? `E25??\n${s.keeper}`
              : s.callsign,
          linkedNetwork: s.linkedNetwork,
          color: s.application?.isPendingLicense
            ? "#f97316"
            : getNetworkColor(s.linkedNetwork, networkColors).hex,
          selected: s.id === selectedId ? 1 : 0,
          isFallback: s.coordinateSource === "locator_fallback" ? 1 : 0,
          isPendingApp: s.application?.isPendingLicense ? 1 : 0,
        },
      })),
  };
}

export function GatewayMapCanvas({
  stations,
  selectedStation,
  onSelectStation,
  userLocation,
  isDarkTheme,
  showCoverage,
  coverageOpacity,
  pdpaLocationPrivacy = true,
  showPropagationZones = false,
  onTogglePropagationZones,
  defaultBasemap = "auto",
  defaultCenter = THAILAND_CENTER,
  defaultZoom = THAILAND_ZOOM,
  networkColors,
}: GatewayMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const stationsRef = useRef<GatewayStation[]>(stations);
  const onSelectRef = useRef(onSelectStation);
  const selectedStationRef = useRef<GatewayStation | null>(selectedStation);
  const showCoverageRef = useRef(showCoverage);
  const coverageOpacityRef = useRef(coverageOpacity);
  const [basemap, setBasemap] = useState<BasemapId>(defaultBasemap);
  const [showBasemapMenu, setShowBasemapMenu] = useState(false);

  stationsRef.current = stations;
  onSelectRef.current = onSelectStation;
  selectedStationRef.current = selectedStation;
  showCoverageRef.current = showCoverage;
  coverageOpacityRef.current = coverageOpacity;

  const geojson = useMemo(
    () => stationsToGeoJson(stations, selectedStation?.id ?? null, networkColors),
    [stations, selectedStation?.id, networkColors],
  );
  const geojsonRef = useRef(geojson);
  geojsonRef.current = geojson;

  const zonesGeoJson = useMemo(
    () =>
      pdpaLocationPrivacy || showPropagationZones
        ? stationsToZonesGeoJson(
            stations,
            selectedStation?.id ?? null,
            showPropagationZones,
            networkColors,
          )
        : ({ type: "FeatureCollection", features: [] } as GeoJSON.FeatureCollection<GeoJSON.Polygon>),
    [stations, selectedStation?.id, pdpaLocationPrivacy, showPropagationZones, networkColors],
  );
  const zonesGeoJsonRef = useRef(zonesGeoJson);
  zonesGeoJsonRef.current = zonesGeoJson;

  const hasAnyPropagationStation = useMemo(
    () => stations.some((s) => s.propagationTiers && s.propagationTiers.length > 0),
    [stations],
  );

  // Unique linked networks in current view for legend + count of pending AR-01 applications
  const { legendNetworks, pendingAppCount } = useMemo(() => {
    const counts = new Map<string, number>();
    let pending = 0;
    for (const s of stations) {
      if (s.latitude === null || s.longitude === null) continue;
      if (s.application?.isPendingLicense) {
        pending++;
      } else {
        counts.set(s.linkedNetwork, (counts.get(s.linkedNetwork) ?? 0) + 1);
      }
    }
    return {
      legendNetworks: Array.from(counts.entries()).sort((a, b) => b[1] - a[1]),
      pendingAppCount: pending,
    };
  }, [stations]);

  const syncCoverageLayer = (map: maplibregl.Map) => {
    const existingLayer = map.getLayer("coverage-overlay-layer");
    const existingSource = map.getSource("coverage-overlay");
    if (existingLayer) map.removeLayer("coverage-overlay-layer");
    if (existingSource) map.removeSource("coverage-overlay");

    const overlay = selectedStationRef.current?.coverageOverlay;
    if (!overlay || !showCoverageRef.current) return;

    const { north, south, east, west } = overlay.bounds;
    map.addSource("coverage-overlay", {
      type: "image",
      url: overlay.imageUrl,
      coordinates: [
        [west, north],
        [east, north],
        [east, south],
        [west, south],
      ],
    });

    const beforeLayer = map.getLayer("clusters") ? "clusters" : undefined;
    map.addLayer(
      {
        id: "coverage-overlay-layer",
        type: "raster",
        source: "coverage-overlay",
        paint: {
          "raster-opacity": coverageOpacityRef.current,
          "raster-fade-duration": 150,
        },
      },
      beforeLayer,
    );
  };

  const addStationLayers = (map: maplibregl.Map) => {
    if (map.getSource("gateways")) return;

    // Blurred PDPA coverage zones & optional RF propagation contour polygons
    map.addSource("station-zones", {
      type: "geojson",
      data: zonesGeoJsonRef.current,
    });

    map.addLayer({
      id: "station-zones-fill",
      type: "fill",
      source: "station-zones",
      paint: {
        "fill-color": ["get", "color"],
        "fill-opacity": ["get", "fillOpacity"],
      },
    });

    map.addLayer({
      id: "station-zones-outline",
      type: "line",
      source: "station-zones",
      paint: {
        "line-color": ["get", "color"],
        "line-width": ["case", ["==", ["get", "selected"], 1], 2.5, 1.3],
        "line-opacity": ["case", ["==", ["get", "selected"], 1], 0.95, 0.65],
      },
    });

    map.addSource("gateways", {
      type: "geojson",
      data: geojsonRef.current,
      cluster: true,
      clusterMaxZoom: pdpaLocationPrivacy ? 9 : 11,
      clusterRadius: 46,
    });

    // Clustered circles
    map.addLayer({
      id: "clusters",
      type: "circle",
      source: "gateways",
      filter: ["has", "point_count"],
      paint: {
        "circle-color": [
          "step",
          ["get", "point_count"],
          "#2563eb",
          10,
          "#7c3aed",
          30,
          "#059669",
        ],
        "circle-radius": ["step", ["get", "point_count"], 18, 10, 22, 30, 26],
        "circle-stroke-width": 2.5,
        "circle-stroke-color": "#ffffff",
        "circle-opacity": 0.92,
      },
    });

    // Cluster count labels
    map.addLayer({
      id: "cluster-count",
      type: "symbol",
      source: "gateways",
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["get", "point_count_abbreviated"],
        "text-size": 12,
      },
      paint: {
        "text-color": "#ffffff",
      },
    });

    // Individual station markers (hidden in PDPA mode so blurred zones replace pinpoint dots)
    if (!pdpaLocationPrivacy) {
      map.addLayer({
        id: "selected-halo",
        type: "circle",
        source: "gateways",
        filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "selected"], 1]],
        paint: {
          "circle-radius": 15,
          "circle-color": ["get", "color"],
          "circle-opacity": 0.28,
          "circle-stroke-width": 2,
          "circle-stroke-color": ["get", "color"],
        },
      });

      map.addLayer({
        id: "unclustered-point",
        type: "circle",
        source: "gateways",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": ["case", ["==", ["get", "selected"], 1], 9, 7],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#ffffff",
        },
      });
    } else {
      // In PDPA mode, show a clean Callsign pill label at high zoom (no pinpoint dot)
      map.addLayer({
        id: "unclustered-label",
        type: "symbol",
        source: "gateways",
        minzoom: 9,
        filter: ["!", ["has", "point_count"]],
        layout: {
          "text-field": ["get", "label"],
          "text-size": 11,
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": isDarkTheme ? "#f8fafc" : "#0f172a",
          "text-halo-color": isDarkTheme ? "#0f172a" : "#ffffff",
          "text-halo-width": 1.8,
        },
      });
    }

    // Click cluster to zoom in
    map.on("click", "clusters", async (e) => {
      const features = map.queryRenderedFeatures(e.point, {
        layers: ["clusters"],
      });
      const clusterId = features[0]?.properties?.cluster_id as number | undefined;
      if (clusterId === undefined) return;
      const source = map.getSource("gateways") as GeoJSONSource;
      try {
        const zoom = await source.getClusterExpansionZoom(clusterId);
        const coords = (features[0].geometry as GeoJSON.Point).coordinates as [
          number,
          number,
        ];
        map.easeTo({ center: coords, zoom: zoom + 0.5, duration: 400 });
      } catch {
        // ignore expansion error
      }
    });

    // Click blurred zone / propagation polygon to select station
    map.on("click", "station-zones-fill", (e) => {
      const feature = e.features?.[0];
      const id = feature?.properties?.id as string | undefined;
      if (!id) return;
      const found = stationsRef.current.find((s) => s.id === id);
      if (found) {
        onSelectRef.current(found);
      }
    });

    // Click individual station (when non-PDPA mode)
    if (!pdpaLocationPrivacy) {
      map.on("click", "unclustered-point", (e) => {
        const feature = e.features?.[0];
        const id = feature?.properties?.id as string | undefined;
        if (!id) return;
        const found = stationsRef.current.find((s) => s.id === id);
        if (found) {
          onSelectRef.current(found);
        }
      });
    }

    // Pointer cursor on hover
    const interactiveLayers = pdpaLocationPrivacy
      ? ["clusters", "station-zones-fill"]
      : ["clusters", "unclustered-point", "station-zones-fill"];
    for (const layerId of interactiveLayers) {
      map.on("mouseenter", layerId, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layerId, () => {
        map.getCanvas().style.cursor = "";
      });
    }
  };

  // Initialize map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getBasemapStyle(basemap, isDarkTheme),
      center: defaultCenter,
      zoom: defaultZoom,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      addStationLayers(map);
      syncCoverageLayer(map);
    });

    mapRef.current = map;

    return () => {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update basemap style when theme or basemap choice changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    map.setStyle(getBasemapStyle(basemap, isDarkTheme));
    map.once("style.load", () => {
      addStationLayers(map);
      syncCoverageLayer(map);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap, isDarkTheme]);

  // Update GeoJSON data when filters, propagation mode, or selected station change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource("gateways") as GeoJSONSource | undefined;
    if (source) {
      source.setData(geojson);
    }
    const zoneSource = map.getSource("station-zones") as GeoJSONSource | undefined;
    if (zoneSource) {
      zoneSource.setData(zonesGeoJson);
    }
  }, [geojson, zonesGeoJson]);

  // Sync RF coverage overlay when selected station or toggle changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    syncCoverageLayer(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStation, showCoverage]);

  // Update RF coverage opacity smoothly without reloading the image
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer("coverage-overlay-layer")) return;
    map.setPaintProperty(
      "coverage-overlay-layer",
      "raster-opacity",
      coverageOpacity,
    );
  }, [coverageOpacity]);

  // Fly to selected station (or fit coverage bounds if available)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStation) return;
    if (selectedStation.latitude === null || selectedStation.longitude === null) return;

    if (selectedStation.coverageOverlay && showCoverage) {
      const { west, south, east, north } = selectedStation.coverageOverlay.bounds;
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: { top: 40, bottom: 40, left: 40, right: 420 }, duration: 700, maxZoom: 10 },
      );
      return;
    }

    map.flyTo({
      center: [selectedStation.longitude, selectedStation.latitude],
      zoom: Math.max(map.getZoom(), 10.5),
      duration: 600,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStation]);

  // Render user GPS location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      const el = document.createElement("div");
      el.className =
        "w-4 h-4 rounded-full bg-sky-500 border-2 border-white shadow-lg ring-4 ring-sky-500/30";
      userMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }

    map.flyTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: 9.5,
      duration: 700,
    });
  }, [userLocation]);

  const handleResetView = () => {
    mapRef.current?.flyTo({
      center: defaultCenter,
      zoom: defaultZoom,
      duration: 500,
    });
  };

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {/* Basemap switcher & Reset view controls */}
      <div className="absolute bottom-4 md:bottom-6 right-3 z-10 flex flex-col items-end gap-2">
        <div className="relative">
          {showBasemapMenu && (
            <div className="mb-1.5 p-1.5 rounded-xl shadow-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 flex flex-col gap-0.5 min-w-[180px]">
              {(
                [
                  ["auto", "อัตโนมัติ (ตามธีม)"],
                  ["osm", "OpenStreetMap (ฟรี)"],
                  ["osm-dark", "OSM โหมดมืด (ฟรี)"],
                  ["openfreemap", "OpenFreeMap Vector (ฟรี)"],
                  ["topo", "ภูมิประเทศ OpenTopoMap"],
                  ["satellite", "ดาวเทียม (Esri ฟรี)"],
                ] as [BasemapId, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setBasemap(id);
                    setShowBasemapMenu(false);
                  }}
                  className={`text-left px-2.5 py-1.5 text-xs rounded-lg transition ${
                    basemap === id
                      ? "bg-blue-600 text-white font-medium"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {hasAnyPropagationStation && onTogglePropagationZones && (
              <button
                type="button"
                onClick={() => onTogglePropagationZones(!showPropagationZones)}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl shadow-md backdrop-blur-md border transition ${
                  showPropagationZones
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
                title="แสดงขอบเขตการแพร่กระจายคลื่น (Propagation Estimate) แทนวงกลมรัศมี"
              >
                <Radar className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {showPropagationZones ? "ขอบเขตคลื่น RF ✓" : "ขอบเขตคลื่น RF"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetView}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl shadow-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              title="ดูภาพรวมทั้งประเทศ"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ทั้งประเทศ</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBasemapMenu((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl shadow-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              title="เปลี่ยนแผนที่ฐาน"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>แผนที่ฐาน</span>
            </button>
          </div>
        </div>
      </div>

      {/* Linked Network Color Legend */}
      {(legendNetworks.length > 0 || pendingAppCount > 0) && (
        <div className="absolute bottom-6 left-3 z-10 max-w-[260px] rounded-xl shadow-md bg-white/92 dark:bg-slate-900/92 backdrop-blur-sm border border-slate-200/90 dark:border-slate-700/90 px-3 py-2.5 hidden sm:block">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Linked Network
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {pendingAppCount > 0 && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-orange-700 dark:text-orange-300 w-full pb-1 mb-0.5 border-b border-slate-200/80 dark:border-slate-700/80">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/80 shadow-xs"
                  style={{ backgroundColor: "#f97316" }}
                />
                <span className="truncate">อยู่ระหว่างขออนุญาต (AR-01)</span>
                <span className="text-[11px] text-orange-500">
                  ({pendingAppCount})
                </span>
              </div>
            )}
            {legendNetworks.slice(0, 8).map(([network, count]) => {
              const color = getNetworkColor(network, networkColors);
              return (
                <div
                  key={network}
                  className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/80 shadow-xs"
                    style={{ backgroundColor: color.hex }}
                  />
                  <span className="truncate max-w-[110px]">{network}</span>
                  <span className="text-[11px] text-slate-400">({count})</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
