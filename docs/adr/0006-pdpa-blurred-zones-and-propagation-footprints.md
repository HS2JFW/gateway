# 0006 — PDPA Blurred Zone Circles and Propagation Footprints on the Public Map

- **Status**: Accepted
- **Date**: 2026-12-25

## Context

Most Amateur Radio **Gateway Stations** in Thailand are installed at a **Keeper's** private residence. Plotting exact `Latitude`/`Longitude` pins and exposing raw coordinates on the public web directory allows anyone to reverse-geocode or open Street View on a keeper's home, creating a Personal Data Protection Act (PDPA) risk.

## Decision

1. **Server-side deterministic location masking (enabled by default via `map.pdpaLocationPrivacy`)**:
   - Before sending `GatewayStation` records to the public map (`/`), the server shifts each station's true coordinate by a deterministic 1.5–2.5 km offset (derived from SHA-256 of the callsign/ID) and strips exact coordinates (`locatorLatitude`, `locatorLongitude`).
   - Exact coordinates remain server-side only (used for RF interference coordination, propagation calculation, official AR-01 PDFs, and authenticated staff views in `/admin`).
2. **Blurred coverage zones instead of pinpoint markers**:
   - On the public map, masked stations render as translucent approximate-area circles (default ~4.5 km radius, configurable in `/admin`) rather than pinpoint dots, and the Detail Drawer hides raw `Lat/Long` and Google Maps navigation links while retaining Province and 6-character Grid Locator.
3. **Optional Propagation Estimate footprint replacement**:
   - When a station has a **Propagation Estimate** (from its AR-01 technical data), users can toggle displaying its predicted RF coverage contours instead of the generic blurred radius circle (also shifted by a small deterministic offset so symmetric omni contours cannot be reverse-centered to the keeper's house).

## Consequences

- **Positive**: Public browsers never receive true home coordinates when PDPA Privacy Mode is active; map remains visually clean at 200+ stations and still supports approximate "Near Me" sorting and clickable coverage zones.
- **Trade-off**: Public users cannot navigate directly to a station's street address via Google Maps; Administrators can toggle PDPA Privacy Mode or adjust the blur radius in `/admin` if needed.
