# KOJI — LOGO SYSTEM & GEOMETRIC SPECIFICATION

**Document ID:** `KOJI-BRAND-03`  
**Version:** 3.0 — Production Vector Master Specification  
**Vector Master Directory:** [brand-identity/logos/svg/](file:///C:/Users/Culture%20Terate/koji-saas-platform/brand-identity/logos/svg)

---

## 1. Symbol Concept & Architectural DNA

The KOJI symbol is an original geometric construction built from **three interlocking faceted planes** forming an architectural monogram **`K`**. It communicates four brand pillars simultaneously:

1. **Letter K** — The core monogram of KOJI, precision-cut at crisp 45°/90° geometric angles.
2. **Connected Modules** — Three distinct modular facets locking into a unified whole, symbolizing 35 integrated platform modules.
3. **Operational Flow** — Forward-leaning directional chevrons conveying continuous movement from storefront to kitchen to ledger.
4. **Ecosystem & Growth** — Open right-facing expansion angles expressing multi-outlet and enterprise scalability.

> **Construction Geometry (`#mk` Master):**  
> - `viewBox="40 31 568 476"` (568 × 476 units)  
> - Spine facet: left vertical chamfered chevron (`x: 48→289, y: 39→499`)  
> - Upper wing facet: ascending parallelogram (`x: 275→598, y: 39→235`)  
> - Lower wing facet: descending base vector (`x: 275→594, y: 310→499`)  
> - Corner join: `stroke-linejoin="round"` (`6` units in master viewBox) for subtle Apple-inspired tactile precision without losing sharp geometry.

---

## 2. Custom Geometric Wordmark (`KOJI` + Spark Accent)

The **KOJI** wordmark is a bespoke geometric letterform construction (`#wd` + `#ac`) rather than an unmodified font string:

- **K:** Bold vertical stem paired with clean angular upper and lower strokes.
- **O:** Super-elliptical squircle-inspired counter (`rx/ry` proportional to KOJI app icon geometry).
- **J:** Clean vertical stem curving smoothly into an architectural horizontal base terminal.
- **I + Directional Spark (`#ac`):** Lowered rectangular `I` stem topped by a tilted Signature Orange (`#E85B19`) parallelogram spark floating precisely at cap-height alignment — signaling intelligence, forward momentum, and precision.

---

## 3. Complete 14-Variant Logo Matrix

| # | Variant Name | SVG Master File | Intended Usage |
|---|---|---|---|
| **01** | Primary Horizontal Logo (Light) | `01-koji-logo-horizontal-light.svg` | Default header, web nav, Back Office sidebar, corporate decks |
| **02** | Primary Stacked Logo (Light) | `02-koji-logo-stacked-light.svg` | Square cards, loading screens, packaging seals, event banners |
| **03** | Standalone Geometric Symbol | `03-koji-symbol-primary.svg` | Collapsed sidebar (`76px`), watermarks, avatars, hardware badges |
| **03b** | Dimensional Symbol Concept | `03b-koji-symbol-concept-dimensional.svg` | Brand storytelling, keynote covers, architectural signage |
| **04** | Wordmark Only (Light / Dark) | `04-koji-wordmark-light.svg`, `04b-koji-wordmark-dark.svg` | Co-branded footers, sub-brand headers, horizontal strips |
| **05** | Logo with Descriptor | `05-koji-logo-descriptor-light.svg` | Investor decks, enterprise proposals, marketing hero |
| **06** | Logo with Tagline | `06-koji-logo-tagline-light.svg` | Presentation covers, brand profiles, trade booth backdrops |
| **07** | Light-Background Full Lockup | `07-koji-logo-light-background.svg` | Pure White (`#FFFFFF`) hero showcases and document covers |
| **08** | Dark-Background Reversed | `08-koji-logo-dark-reversed.svg`, `08b-koji-logo-dark-reversed-full.svg` | Deep Charcoal (`#181B1D`) & Midnight (`#101214`) surfaces |
| **09** | Monochrome Black | `09-koji-logo-mono-black.svg`, `09b-koji-symbol-mono-black.svg` | Thermal receipts, single-ink print, laser engraving, embossing |
| **10** | Monochrome White | `10-koji-logo-mono-white.svg`, `10b-koji-symbol-mono-white.svg` | Dark photography overlays, frosted dark hardware, uniforms |
| **11** | Single-Color Orange | `11-koji-logo-single-orange.svg`, `11b-koji-symbol-single-orange.svg` | Branded foil stamps, stickers, orange merchandise accents |
| **12** | App Icon (Orange / Dark / Glass) | `app-icons/svg/12-koji-app-icon-*.svg` | iOS, Android, macOS/Windows desktop, PWA (`128`–`1024px`) |
| **13** | Favicon | `app-icons/svg/13-koji-favicon.svg` | Browser tabs, bookmarks, `.ico` (`16`, `32`, `64px`) |
| **14** | Small-Size Optimized Symbol | `14-koji-symbol-small-optimized.svg` | Optical-compensated bold strokes for `16px–24px` micro UI |

---

## 4. Clear Space, Optical Proportions & Minimum Size

- **Unit `X`:** Defined as the full vertical height of the K-Symbol (`460` units in master viewBox).
- **Minimum Clear Space:** `1.0 X` on all four sides (`Top`, `Right`, `Bottom`, `Left`).
- **Wordmark-to-Symbol Gap:** Fixed at `0.33 X` (`155` master units between `x=598` and `x=753`).
- **Minimum Digital Height:** `24px` (`~105px` width) for horizontal lockup; `16px × 16px` for `14-koji-symbol-small-optimized.svg`.
- **Minimum Print Height:** `6.4mm` (`~28mm` width) for horizontal lockup.

---

## 5. Vector File Integrity Standards

- All master files in `brand-identity/logos/svg/` are **true editable vector SVGs** using pure `<path>` outlines for marks and wordmarks.
- Raster PNG exports in `brand-identity/logos/png/` and `brand-identity/app-icons/png/` are **derived exports** rendered at `@2x` or exact icon dimensions — never treat PNGs as editable vector masters.
