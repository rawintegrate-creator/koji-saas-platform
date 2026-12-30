# KOJI — COLOR & MODERN GLASS SYSTEM SPECIFICATION

**Document ID:** `KOJI-BRAND-04`  
**Version:** 3.0 — Clean Orange Edition  
**Token Files:** [koji-brand-tokens.css](file:///C:/Users/Culture%20Terate/koji-saas-platform/brand-identity/tokens/koji-brand-tokens.css) | [koji-brand-tokens.json](file:///C:/Users/Culture%20Terate/koji-saas-platform/brand-identity/tokens/koji-brand-tokens.json)

---

## 1. Official Brand Palette

### 1.1 Primary Brand Colors

| Name | Token | Hex | RGB | Role |
|---|---|---|---|---|
| **Signature Orange** | `--koji-orange-500` | `#E85B19` | `232, 91, 25` | Primary brand mark, primary CTA buttons, active indicator, primary chart series |
| **Deep Orange** | `--koji-orange-600` | `#CE480F` | `206, 72, 15` | Hover/pressed primary actions, accessible orange text on white/soft orange |
| **Soft Orange** | `--koji-orange-50` | `#FFF1E8` | `255, 241, 232` | Selected nav pill background, warm highlight tint, badge fill |

### 1.2 Full Signature Orange Scale

| Step | Hex | Primary Usage |
|---|---|---|
| `orange.50` | `#FFF1E8` | Soft backgrounds, active sidebar item tint |
| `orange.100` | `#FFDCC8` | Soft hover fill, subtle icon container |
| `orange.200` | `#FFBD96` | Light decorative ring, progress track |
| `orange.300` | `#F99560` | Highlight & warm illustration accent |
| `orange.400` | `#F2763A` | Dark-mode primary CTA & dark-mode focus accent |
| `orange.500` | `#E85B19` | **Signature Orange** — primary brand color |
| `orange.600` | `#CE480F` | **Deep Orange** — hover, pressed, accessible orange text |
| `orange.700` | `#A9360C` | High-contrast pressed state & text on `orange.50` |
| `orange.800` | `#81290D` | Deep warm brand surface |
| `orange.900` | `#5C210F` | Deepest warm accent |
| `orange.950` | `#351A13` | Dark tonal brand container |

> **Superseding Notice:** Earlier experimental Forest Green (`#132217`) explorations from legacy templates are officially superseded for the KOJI SaaS brand identity. Green is used strictly as a semantic `Success` indicator (`#16834A`).

---

## 2. Neutral & Interface Palettes

### 2.1 Brand Neutrals

| Name | Token | Hex | Usage |
|---|---|---|---|
| **Charcoal** | `--koji-neutral-charcoal` | `#25292B` | Dark UI raised cards, brand hardware, dark wordmark surfaces |
| **Deep Charcoal** | `--koji-neutral-deep-charcoal` | `#181B1D` | Dark theme primary surface, signage, reversed logo backdrop |
| **Midnight** | `--koji-neutral-midnight` | `#101214` | Dark theme canvas |
| **Warm Ivory** | `--koji-neutral-warm-ivory` | `#F7F6F2` | Editorial brand board canvas, print stationery warm base |
| **Pure White** | `--koji-neutral-white` | `#FFFFFF` | Primary solid content cards, tables, modals |
| **Metallic Silver** | `--koji-neutral-silver` | `#C9CECA` | Subtle metallic borders, hardware trims, secondary dividers |

### 2.2 Interface Tokens (Light Enterprise Default vs. Dark Enterprise)

| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `canvas` | `#F5F6F8` | `#101214` | Application background |
| `surface` | `#FFFFFF` | `#181B1D` | Main solid panels, tables, forms |
| `surface.subtle` | `#F0F1F3` | `#202427` | Table header tint, secondary well |
| `surface.raised` | `#FFFFFF` | `#25292B` | Elevated cards, drawers |
| `text.primary` | `#17181B` | `#FAFAF7` | Headings, table values, primary labels |
| `text.secondary` | `#64676D` | `#B8BFBC` | Descriptions, column subtitles |
| `text.muted` | `#858992` | `#858D90` | Timestamps, placeholders, breadcrumbs |
| `border` | `#E3E5E8` | `#343A3D` | Card outlines, table rules, dividers |

---

## 3. Semantic Status & Analytics Palettes

**Strict Rule:** Brand orange (`#E85B19`) must **never** replace semantic status tokens. Always pair status colors with a label and/or icon.

| Semantic Role | Light Hex | Dark Hex | Soft Fill (Light) | Usage |
|---|---|---|---|---|
| **Success** | `#16834A` | `#4BC784` | `#ECFDF3` | Paid, completed, published, healthy, approved |
| **Warning** | `#A96500` | `#F3B94F` | `#FFF8EB` | Low stock, pending approval, expiring soon, SLA risk |
| **Danger** | `#C73535` | `#FF7777` | `#FEF2F2` | Voided, overdue, critical outage, rejected, destructive action |
| **Information** | `#1769AA` | `#74B9F2` | `#EFF7FF` | Syncing, scheduled, draft, system notice |
| **Neutral** | `#858992` | `#858B95` | `#F0F1F3` | Archived, inactive, closed, unassigned |

### Analytics 6-Series Palette
1. `#E85B19` (Primary Brand Orange)  
2. `#3478C6` (Enterprise Blue)  
3. `#18A58A` (Emerald Teal)  
4. `#8463C7` (Studio Violet)  
5. `#D6A34A` (Warm Amber)  
6. `#64717A` (Slate Grey)

---

## 4. Apple-Inspired Modern Glass Specification

Glassmorphism provides tactile depth and contextual spatial awareness without sacrificing enterprise readability.

### 4.1 Glass Token Specifications

| Property | Light Mode Glass | Dark Mode Glass |
|---|---|---|
| **Background Fill** | `rgba(255, 255, 255, 0.68)` to `0.86` (Default `0.78`) | `rgba(24, 27, 29, 0.78)` to `0.86` |
| **Backdrop Filter** | `blur(16px–24px) saturate(165%)` (Default `20px`) | `blur(20px–24px) saturate(150%)` |
| **Specular Border** | `1px solid rgba(255, 255, 255, 0.75)` | `1px solid rgba(255, 255, 255, 0.14)` |
| **Outer Hairline** | `0 0 0 1px rgba(23, 24, 27, 0.06)` | `0 0 0 1px rgba(255, 255, 255, 0.06)` |
| **Top Highlight** | `inset 0 1px 0 rgba(255, 255, 255, 0.90)` | `inset 0 1px 0 rgba(255, 255, 255, 0.12)` |
| **Ambient Shadow** | `0 12px 32px -8px rgba(24, 27, 29, 0.09)` | `0 16px 40px -10px rgba(0, 0, 0, 0.55)` |

### 4.2 Selective Application Matrix

| Apply Modern Glass (Layers 4–5) | Keep Solid Surfaces (Layer 3) |
|---|---|
| Floating top navigation bar | Financial & accounting tables |
| Contextual bulk-action toolbar | POS checkout terminal & cart |
| Notification center drawer | Kitchen Display System (KDS) tickets |
| Command palette (`Cmd+K`) | Inventory opname & procurement grids |
| Dropdown menus & popovers | Forms, payroll runs, tax ledgers |
| Floating mobile bottom nav | R&D formula & HPP comparison tables |
| Modal layers & contextual inspectors | Dense analytics data grids |

---

## 5. WCAG 2.2 AA Contrast Verification (Computed)

| Foreground | Background | Ratio | Compliance | Usage Rule |
|---|---|---|---|---|
| `#17181B` (Primary Text) | `#FFFFFF` (Surface) | `17.75 : 1` | AAA | Headings, body copy, financial numbers |
| `#17181B` (Primary Text) | `#F5F6F8` (Canvas) | `16.42 : 1` | AAA | Canvas titles, breadcrumbs |
| `#64676D` (Secondary Text) | `#FFFFFF` (Surface) | `5.67 : 1` | AA | Subtitles, metadata, descriptions |
| `#FFFFFF` (Pure White) | `#CE480F` (Deep Orange) | `4.61 : 1` | AA | Small white text inside orange buttons/badges |
| `#CE480F` (Deep Orange) | `#FFFFFF` (Surface) | `4.61 : 1` | AA | Orange text links & active labels on white |
| `#A9360C` (Orange 700) | `#FFF1E8` (Soft Orange) | `5.90 : 1` | AA | Active nav pill text on Soft Orange |
| `#FFFFFF` (Pure White) | `#E85B19` (Signature Orange) | `3.53 : 1` | AA Large | Bold `≥14px` semibold CTA labels, icons, app icon mark |
| `#FAFAF7` (Dark Primary) | `#181B1D` (Deep Charcoal) | `16.55 : 1` | AAA | Dark mode primary headings & body |
