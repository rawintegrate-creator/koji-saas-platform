# KOJI — BRAND ASSET REGISTRY

**Document ID:** `KOJI-BRAND-09`  
**Version:** 3.0 — Master Asset Inventory  
**Last Updated:** 29 December 2026

---

## 1. Documentation Suite (`/docs/brand/`)

| ID | File | Scope |
|---|---|---|
| `KOJI-BRAND-01` | [KOJI-BRAND-STRATEGY.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-BRAND-STRATEGY.md) | Positioning, hierarchy, segments, personality, voice |
| `KOJI-BRAND-02` | [KOJI-BRAND-GUIDELINES.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-BRAND-GUIDELINES.md) | Master rules, clear space, min sizes, 12 don'ts, accessibility |
| `KOJI-BRAND-03` | [KOJI-LOGO-SPECIFICATION.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-LOGO-SPECIFICATION.md) | K-symbol & wordmark construction, 14 variants |
| `KOJI-BRAND-04` | [KOJI-COLOR-SYSTEM.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-COLOR-SYSTEM.md) | Signature Orange, Neutrals, Interface, Semantic, Modern Glass |
| `KOJI-BRAND-05` | [KOJI-TYPOGRAPHY-SYSTEM.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-TYPOGRAPHY-SYSTEM.md) | Inter type scale, tabular numerals, OFL licensing |
| `KOJI-BRAND-06` | [KOJI-ICONOGRAPHY-SYSTEM.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-ICONOGRAPHY-SYSTEM.md) | Unified stroke standard & all 35 module group specs |
| `KOJI-BRAND-07` | [KOJI-PHOTOGRAPHY-ART-DIRECTION.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-PHOTOGRAPHY-ART-DIRECTION.md) | 9 photography domains, editorial & illustration rules |
| `KOJI-BRAND-08` | [KOJI-BRAND-APPLICATIONS.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-BRAND-APPLICATIONS.md) | Corporate, digital, application & physical touchpoints |
| `KOJI-BRAND-09` | [KOJI-BRAND-ASSET-REGISTRY.md](file:///C:/Users/Culture%20Terate/koji-saas-platform/docs/brand/KOJI-BRAND-ASSET-REGISTRY.md) | Authoritative registry of all brand deliverables |

---

## 2. Design Tokens (`/brand-identity/tokens/`)

| File | Format | Purpose |
|---|---|---|
| [koji-brand-tokens.css](file:///C:/Users/Culture%20Terate/koji-saas-platform/brand-identity/tokens/koji-brand-tokens.css) | CSS Custom Properties | Light & Dark mode variables, glass, typography, spacing, radius, motion |
| [koji-brand-tokens.json](file:///C:/Users/Culture%20Terate/koji-saas-platform/brand-identity/tokens/koji-brand-tokens.json) | W3C JSON Tokens | Design tooling, Figma sync, multi-platform consumption |

---

## 3. Logo Master Vectors & PNG Exports (`/brand-identity/logos/`)

### Editable Vector SVG Masters (`/logos/svg/`)
- `01-koji-logo-horizontal-light.svg` — Primary horizontal lockup (light)
- `02-koji-logo-stacked-light.svg` — Primary stacked lockup with descriptor
- `03-koji-symbol-primary.svg` — Standalone K geometric symbol
- `03b-koji-symbol-concept-dimensional.svg` — Dimensional faceted K symbol
- `04-koji-wordmark-light.svg` & `04b-koji-wordmark-dark.svg` — Custom geometric wordmark
- `05-koji-logo-descriptor-light.svg` — Horizontal logo + descriptor
- `06-koji-logo-tagline-light.svg` — Horizontal logo + descriptor + tagline
- `07-koji-logo-light-background.svg` — Full light-background card master
- `08-koji-logo-dark-reversed.svg` & `08b-koji-logo-dark-reversed-full.svg` — Dark-background reversed lockups
- `09-koji-logo-mono-black.svg` & `09b-koji-symbol-mono-black.svg` — Monochrome black
- `10-koji-logo-mono-white.svg` & `10b-koji-symbol-mono-white.svg` — Monochrome white
- `11-koji-logo-single-orange.svg` & `11b-koji-symbol-single-orange.svg` — Single-color Signature Orange
- `14-koji-symbol-small-optimized.svg` — Small-size (`16–24px`) optical-compensated symbol
- `subbrand-koji-{pos,kds,rnd,delivery,loyalty,analytics,ai,superadmin}.svg` — Ecosystem sub-brand badges

### High-Resolution Derived PNG Exports (`/logos/png/`)
- `01` through `14` exported at `@2x` print/web-ready pixel dimensions (`1024px–1800px` wide) with alpha transparency (except `07` light-background and `08b` dark-background masters).

---

## 4. App Icons & Favicons (`/brand-identity/app-icons/`)

- **Vector Masters (`/app-icons/svg/`):** `12-koji-app-icon-orange.svg`, `12b-koji-app-icon-dark.svg`, `12c-koji-app-icon-glass.svg`, `13-koji-favicon.svg`
- **PNG & ICO Exports (`/app-icons/png/`):**
  - `koji-app-icon-orange-{1024,512,256,192,180,128}x*.png`
  - `koji-app-icon-dark-{512,256,192,180,128}x*.png`
  - `koji-app-icon-glass-{512,256,192}x*.png`
  - `koji-favicon-{64,32,16}x*.png` + multi-resolution `favicon.ico`

---

## 5. 35-Module Unified Icon Pack (`/brand-identity/icons/svg/`)

- `01-pos-cashier.svg` through `35-koji-rnd-studio.svg` — all 35 product module groups from `KOJI_MASTER_FINAL.md` Section 6.

---

## 6. Interactive Brand Book & Visual Presentation Boards (`/brand-identity/`)

- [KOJI-Brand-Identity-Full.html](file:///C:/Users/Culture%20Terate/koji-saas-platform/brand-identity/KOJI-Brand-Identity-Full.html) — Interactive, self-contained HTML Brand Book & Visual System Portal (Inter, `#E85B19`, Apple-inspired Modern Glass, interactive theme switcher, all 14 logos, 35 modules, corporate/digital/app/physical applications, and 5-experience + R&D visual previews).
- **High-Resolution Visual Presentation Boards (`/brand-identity/boards/`):**
  - `01-KOJI-Brand-Identity-Master-Board.png`
  - `02-KOJI-Logo-System-and-Usage-Board.png`
  - `03-KOJI-Color-Typography-and-Glass-Board.png`
  - `04-KOJI-35-Module-Iconography-Board.png`
  - `05-KOJI-Brand-Applications-Board.png`
  - `06-KOJI-Ecosystem-5-Experiences-and-RnD-Board.png`
