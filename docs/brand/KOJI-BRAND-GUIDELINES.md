# KOJI — MASTER BRAND GUIDELINES

**Document ID:** `KOJI-BRAND-02`  
**Version:** 3.0 — Clean Orange Edition  
**Owner:** RAW DIGITAL TECH  
**Design Language:** `KOJI MODERN GLASS DESIGN SYSTEM — CLEAN ORANGE EDITION`

---

## 1. Visual Identity Philosophy

> **ORANGE IS THE SIGNATURE. WHITE IS THE FOUNDATION. GLASS CREATES THE DEPTH. CLARITY DEFINES THE EXPERIENCE. FUNCTIONALITY PROVES THE QUALITY.**

KOJI's visual identity combines **Apple-inspired design philosophy** (material clarity, restrained depth, spatial hierarchy, fluid motion) with **enterprise SaaS rigor** (tabular financial legibility, solid content surfaces, zero decorative clutter).

### Core Rules

1. **White & Light Neutral Surfaces First:** Operational dashboards, tables, POS terminals, KDS screens, accounting ledgers, and R&D formulation tables always sit on crisp solid surfaces (`#FFFFFF`, `#F5F6F8`, `#F7F6F2`).
2. **Signature Orange (`#E85B19`) with Restraint:** Orange signals the KOJI brand mark, primary calls to action, active navigation indicators, and primary chart series. It never replaces semantic status colors (`Success`, `Warning`, `Danger`, `Info`).
3. **Selective Modern Glass:** Translucent frosted surfaces (`rgba(255,255,255,0.68–0.86)` with `backdrop-filter: blur(16px–24px)`) are reserved exclusively for floating navigation, command palettes, popovers, contextual toolbars, notification panels, and modal overlays.
4. **Zero Restaurant Clichés:** Never represent KOJI with chef hats, forks, spoons, coffee cups, cloches, generic leaves, or neon dark-gaming aesthetics.

---

## 2. Logo Governance

### 2.1 Clear Space

Maintain a minimum exclusion zone around every KOJI logo equal to **`1x` the height of the K-Symbol (`H`)** on all four sides (`Top = H`, `Bottom = H`, `Left = H`, `Right = H`). No text, UI borders, badges, or imagery may enter this zone.

### 2.2 Minimum Sizes

| Variant | Digital Minimum | Print Minimum |
|---|---|---|
| **Primary Horizontal Logo** | `105px` width × `24px` height | `28mm` width × `6.4mm` height |
| **Stacked Logo** | `72px` width × `58px` height | `20mm` width × `16mm` height |
| **Logo with Tagline** | `220px` width | `58mm` width |
| **Standalone Geometric Symbol** | `24px` height | `8mm` height |
| **Small-Size Optimized Symbol** | `16px` × `16px` (for favicons & 16px UI chrome) | `5mm` × `5mm` |

### 2.3 Incorrect Logo Usage (12 Prohibited Treatments)

1. Do **not** stretch, compress, or distort the aspect ratio.
2. Do **not** rotate or tilt the logo or K-Symbol.
3. Do **not** apply drop shadows, outer glows, bevels, or 3D extrusions to the flat vector mark.
4. Do **not** recolor the wordmark or K-Symbol outside the approved palette (never use deprecated Forest Green `#132217` or arbitrary gradients).
5. Do **not** place the full-color light-mode logo on dark backgrounds or busy photography without an approved reversed/monochrome lockup or high-contrast scrim.
6. Do **not** omit the directional spark accent (`#ac`) on the primary horizontal wordmark.
7. Do **not** swap the custom geometric `KOJI` wordmark for standard system fonts or Poppins.
8. Do **not** rearrange the spatial gap or scale ratio between the K-Symbol and the `KOJI` wordmark.
9. Do **not** enclose the logo inside unapproved badges, circles, or ribbons.
10. Do **not** animate the logo geometry destructively or mask it with video noise.
11. Do **not** misspell the parent company (`RAW DIGITAL TECH`, never `RAN DIGITAL TECH`) or brand (`KOJI`, never `SOJI`).
12. Do **not** display the KOJI SaaS brand logo as the tenant's own consumer restaurant logo on a tenant storefront.

---

## 3. Color & Surface Rules

- **Primary Brand:** Signature Orange `#E85B19`, Deep Orange `#CE480F`, Soft Orange `#FFF1E8`.
- **Neutral Foundation:** Charcoal `#25292B`, Deep Charcoal `#181B1D`, Midnight `#101214`, Warm Ivory `#F7F6F2`, Pure White `#FFFFFF`, Metallic Silver `#C9CECA`.
- **UI Palette:** Canvas `#F5F6F8`, Surface `#FFFFFF`, Subtle Surface `#F0F1F3`, Primary Text `#17181B`, Secondary Text `#64676D`, Muted Text `#858992`, Border `#E3E5E8`.
- **Semantic Status:** Success `#16834A`, Warning `#A96500`, Danger `#C73535`, Information `#1769AA`, Neutral `#858992`.

See [KOJI-COLOR-SYSTEM.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-COLOR-SYSTEM.md) for full scales, dark mode mappings, and WCAG contrast verification.

---

## 4. Typography & Iconography Rules

- **Primary UI & Brand System Typeface:** **Inter** (SIL Open Font License 1.1), paired optionally with **Manrope** for marketing display headlines and **JetBrains Mono** for API keys, SKUs, and timestamps.
- **Tabular Numerals Mandatory:** Apply `font-variant-numeric: tabular-nums` to all currency totals, KPI cards, POS line items, financial tables, stock counts, and R&D batch formulas.
- **Unified Iconography:** `24×24px` optical grid, `1.75px` uniform stroke weight, `round` caps and joins, geometric clarity across all **35 product module groups**.

---

## 5. Layout, Composition & Visual Hierarchy

### 5-Layer Architecture

| Layer | Name | Material Treatment | Examples |
|---|---|---|---|
| **Layer 1** | Light Canvas | Solid `#F5F6F8` or `#F7F6F2` | Application background |
| **Layer 2** | Main Workspace | Structured grid, `24–32px` desktop gutters | Content layout frame |
| **Layer 3** | Solid Content Surfaces | Solid `#FFFFFF` + `1px solid #E3E5E8` | Data tables, forms, POS, KDS, finance, R&D |
| **Layer 4** | Floating Glass Chrome | `rgba(255,255,255,0.78)` + `blur(20px)` + specular highlight | Topbar, floating nav, toolbar, inspector |
| **Layer 5** | Overlays & Modals | `rgba(255,255,255,0.86)` + `blur(24px)` + `E3` shadow | Command palette, modals, drawers, popovers |

### Composition Principles

- **Spacing Scale:** Strict multiples of `4px` (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64 px`).
- **Corner Radius Hierarchy:** `6px` small chips/inputs, `10px` standard controls, `14px` cards/panels, `18px` large surfaces/modals, `9999px` pill badges/toggles only where appropriate.
- **Control Heights:** `32px` compact table/filter controls, `40px` standard Back Office controls, `44–48px` touch-first POS/KDS/mobile controls.

---

## 6. Accessibility & Co-Branding Standards

- **WCAG 2.2 AA Minimum Contrast:** `4.5:1` for body text, `3:1` for large text and UI components. Note: Signature Orange `#E85B19` passes large-text/UI contrast on white (`3.49:1`); for small body text links or labels on white/soft-orange surfaces, use Deep Orange `#CE480F` (`4.56:1` on white) or `#A9360C` (`6.76:1` on white).
- **Never Encode Status by Color Alone:** Every status indicator pairs color with an explicit text label and/or semantic icon.
- **Reduced Motion:** `prefers-reduced-motion: reduce` disables non-essential motion and reduces heavy backdrop-blur effects for low-power devices.
- **Print Rules:** Use CMYK-converted Pantone-matched ink equivalents for offset/stationery, enforce `≥ 300 DPI` raster assets or pure SVG/PDF vector masters, and reserve generous white/ivory margins on A4 corporate documents.
- **Tenant Co-Branding Rule:** Tenants customize their Public Storefront and Customer Experience with their own brand logo and theme colors; KOJI appears only as a subtle attribution badge (`Powered by KOJI`) where permitted, never overriding the tenant's identity.
