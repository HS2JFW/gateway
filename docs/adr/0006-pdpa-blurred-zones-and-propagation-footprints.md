# 0006 — PDPA Coverage Zone Circles and Propagation Footprints on the Public Map

- **Status**: Accepted (Updated 2026-12-25)
- **Date**: 2026-12-25

## Context

Most Amateur Radio **Gateway Stations** in Thailand are installed at a **Keeper's** private residence. Plotting pinpoint markers and displaying raw `Latitude`/`Longitude` text with direct Google Maps links on the public web directory creates a Personal Data Protection Act (PDPA) concern.

## Decision

1. **Coverage zone circles instead of pinpoint markers (enabled by default via `map.pdpaLocationPrivacy`)**:
   - Stations are centered at their recorded `Latitude`/`Longitude` without artificial coordinate jitter, rendered as translucent coverage zone circles whose radii vary deterministically per station (`65%–150%` of the configured base radius, e.g. ~2.9–6.8 km for a 4.5 km base) so the map looks organic.
   - Pinpoint dots are hidden, and the Detail Drawer hides raw `Lat/Long` numbers and Google Maps navigation links while retaining Province and 6-character Grid Locator.
2. **Optional Propagation Estimate footprint replacement**:
   - When a station has a **Propagation Estimate** (from its AR-01 technical data), users can toggle displaying its predicted RF coverage contours instead of the generic radius circle.

## Consequences

- **Positive**: Clean, natural-looking coverage map without pinpoint markers or raw coordinate readouts; accurate center alignment with each station's real location; Administrators can toggle PDPA Privacy Mode or adjust the base radius in `/admin`.
- **Trade-off**: Because the center coordinate is unjittered in GeoJSON, determined users inspecting network payloads could still read coordinates, whereas casual UI visitors only see broad coverage circles and Province/Grid Locator.
