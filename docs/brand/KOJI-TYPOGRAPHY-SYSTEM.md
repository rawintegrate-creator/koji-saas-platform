# KOJI — TYPOGRAPHY SYSTEM SPECIFICATION

**Document ID:** `KOJI-BRAND-05`  
**Version:** 3.0 — Enterprise Typography Standard  
**Primary UI Typeface:** **Inter**  
**Optional Display Pairing:** **Inter** / **Manrope**  
**Monospace Pairing:** **JetBrains Mono**

---

## 1. Font Strategy & Licensing

### Primary Typeface: Inter

- **Role:** Universal UI, Back Office tables, POS/KDS interfaces, customer apps, corporate stationery, and brand guidelines.
- **Why Inter:** Engineered specifically for high-density digital screens with tall x-height, crisp aperture separation at `11px–13px`, and native OpenType `tnum` (tabular numerals) and `cv05` (distinguishable lowercase `l`).
- **License:** **SIL Open Font License (OFL) 1.1** — free for commercial SaaS bundling, web embedding (`woff2`), desktop/mobile apps, and print materials without per-seat royalties. Preserve the SIL OFL header notice when redistributing font binaries.

### Wordmark Distinction

The **KOJI** logo wordmark is a bespoke geometric vector construction (`04-koji-wordmark-*.svg`) with custom terminals and the `#E85B19` spark accent — never typeset the logo using Inter or Poppins.

---

## 2. Official 10-Style Type Scale

| Style Token | Size / Line Height | Weight | Letter Spacing | Tabular Nums | Primary Usage |
|---|---|---|---|---|---|
| `type.display` | `32px / 40px` | `600` (SemiBold) | `-0.025em` | Optional | Hero headlines, executive overview titles |
| `type.h1` | `28px / 36px` | `600` (SemiBold) | `-0.022em` | No | Page title (`Dashboard`, `R&D Studio`, `Tenant 360`) |
| `type.h2` | `22px / 30px` | `600` (SemiBold) | `-0.018em` | No | Major section headers |
| `type.h3` | `18px / 26px` | `600` (SemiBold) | `-0.014em` | No | Card titles, drawer & modal headings |
| `type.body` | `14px / 22px` | `400` (Regular) | `-0.006em` | No | Default body prose, descriptions, form inputs |
| `type.bodyStrong` | `14px / 22px` | `600` (SemiBold) | `-0.006em` | When numeric | Emphasized item titles, active menu rows, user names |
| `type.label` | `12px / 16px` | `600` (SemiBold) | `+0.01em` | No | Form labels, table column headers, pill badges |
| `type.caption` | `11px / 16px` | `400` (Regular) | `+0.01em` | Optional | Timestamps, helper hints, secondary metadata |
| `type.numericKpi` | `28px–36px / 1.1` | `600` (SemiBold) | `-0.02em` | **Mandatory** | Revenue KPIs, total orders, margin %, MRR |
| `type.denseTable` | `13px / 18px` | `400 / 500` | `0em` | **Mandatory** | Financial ledgers, POS line items, inventory grids, HPP rows |

---

## 3. Tabular Numerals & Financial Formatting

All numerical data in tables, POS carts, receipts, KDS timers, payroll runs, and KPI cards **must** enable:

```css
font-variant-numeric: tabular-nums;
font-feature-settings: "tnum" 1, "cv05" 1;
```

### Formatting Rules

1. **Right-align** currency, quantity, percentage, and tax columns inside data tables so decimal/thousand separators align vertically.
2. **Never drop below `11px`** in any operational screen; dense tables use `13px` (`12px` minimum for secondary sub-captions).
3. **Mobile input rule:** Form `<input>`, `<select>`, and `<textarea>` elements use `16px` minimum on mobile viewports (`≤ 768px`) to prevent automatic browser zoom on iOS/Android.
4. **Monospace (`JetBrains Mono`)** is reserved strictly for SKU codes, invoice IDs (`INV-2026-0041`), API keys, webhook signatures, and kitchen ticket elapsed timers (`05:30`).

---

## 4. Responsive Typographic Behavior

| Element | Desktop (`≥ 1024px`) | Tablet (`600–1023px`) | Mobile (`≤ 599px`) |
|---|---|---|---|
| Marketing Hero Display | `56px–64px / 1.08` (`700`) | `40px–44px / 1.12` | `32px / 1.15` |
| App Page Title (`H1`) | `28px / 36px` | `24px / 32px` | `22px / 28px` |
| KPI Value | `32px / 1.1` | `26px / 1.15` | `22px / 1.15` |
| Body Copy | `14px / 22px` | `14px / 22px` | `14px–15px / 22px` |
| Table Cell | `13px / 18px` | `13px / 18px` | Card list layout (`14px` title / `12px` meta) |
