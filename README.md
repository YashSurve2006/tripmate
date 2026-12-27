<div align="center">

<img src="./docs/assets/hero-banner.png" alt="TripMate v1.4.0 — Smart Bill Scanner (On-Device ML Kit OCR), Exact Paise Splits & One-Click UPI Pay" width="100%" />

<br/><br/>

[![GitHub Release](https://img.shields.io/github/v/release/YashSurve2006/tripmate?style=for-the-badge&color=7C3AED&labelColor=1E1B4B&logo=github)](https://github.com/YashSurve2006/tripmate/releases/tag/v1.5.0)
[![Download APK](https://img.shields.io/badge/Download_APK-v1.5.0_(29.5_MB)-10B981?style=for-the-badge&logo=android&logoColor=white&labelColor=064E3B)](https://github.com/YashSurve2006/tripmate/releases/download/v1.5.0/TripMate-release.apk)
[![Tests](https://img.shields.io/badge/Tests-211_Passing-0D9488?style=for-the-badge&logo=jest&logoColor=white&labelColor=042F2E)](.)
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge&labelColor=1E1B4B)](./LICENSE)

<br/>

[![React Native](https://img.shields.io/badge/React_Native-0.88-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://reactnative.dev)
[![Expo](https://img.shields.io/badge/Expo_SDK-58-000020?style=flat-square&logo=expo&logoColor=white)](https://expo.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Google ML Kit](https://img.shields.io/badge/Google_ML_Kit-On--Device_OCR-4285F4?style=flat-square&logo=google&logoColor=white)](https://developers.google.com/ml-kit/vision/text-recognition/v2)
[![SQLite](https://img.shields.io/badge/SQLite-Schema_v5-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://docs.expo.dev/versions/latest/sdk/sqlite)
[![Android](https://img.shields.io/badge/Android-API_24+-3DDC84?style=flat-square&logo=android&logoColor=white)](https://www.android.com)
[![Hermes](https://img.shields.io/badge/Hermes-AOT_Compiled-E8272E?style=flat-square&logo=javascript&logoColor=white)](https://hermesengine.dev)

<p>
  <strong>Shared expenses &amp; epic trips, perfectly sorted.</strong><br/>
  100% Offline SQLite · Bundled On-Device OCR · Zero Rounding Errors · Minor-Unit Paise Precision
</p>

</div>

---

## 📥 Download & Release

The slim **`arm64-v8a` Android APK** is compiled, R8-minified, resource-shrunk, and native-library-compressed — **81.8% smaller** (`161.9 MB → 29.5 MB`) with **every single feature intact**!  
**Updates cleanly in-place over `v1.4.0`, `v1.3.0`, `v1.2.0`, and `v1.1.0` with zero data loss.**

| Item | Details |
|:---|:---|
| 📦 **Release Tag** | [**`v1.5.0` Production Release**](https://github.com/YashSurve2006/tripmate/releases/tag/v1.5.0) |
| 🚀 **Direct Download** | [**`TripMate-release.apk` (29.5 MB · `arm64-v8a`)**](https://github.com/YashSurve2006/tripmate/releases/download/v1.5.0/TripMate-release.apk) |
| 🔐 **SHA-256 Checksum** | `CF84B239BDE48F83DFD2DA24E2714E20856CC52982F62969977FA4C7B35E4041` |
| 🔑 **Signer Cert SHA-256** | `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` |
| 📱 **Target OS & ABI** | Android 7.0+ (API 24–36) · `arm64-v8a` (64-bit modern Android phones) |
| 🔒 **Privacy Guarantee** | 100% Offline · Bundled On-Device ML Kit OCR & Local AI · Zero cloud calls |

> **Quick Install / Safe Update:** Download [**`TripMate-release.apk`**](https://github.com/YashSurve2006/tripmate/releases/download/v1.5.0/TripMate-release.apk) → allow *Install Unknown Apps* if prompted → tap to install. Existing users see **"Update"** and keep all SQLite groups, expenses, balances, and attached receipts intact (non-destructive migration `v4 → v5`).

---

## 🧠 New in `v1.5.0` — 4 Offline Local-Run AI Features + 81.8% Smaller APK

| Feature | How It Works (100% On-Device) |
|:---|:---|
| 🔔 **UPI Notification Auto-Capture (Opt-In)** | Native Android `NotificationListenerService` reads incoming GPay, PhonePe, Paytm, BHIM, **BHIM DNS Pay / DNS Bank**, HDFC, ICICI, SBI, Axis & Kotak debit alerts locally → pops a one-tap *"Add ₹650 at Blue Tokai?"* card on Home. Ignores OTPs, credits, refunds & promos. |
| 🍽️ **Line-Item Smart Split** | Auto-tags OCR receipt line items as **Veg / Non-Veg / Drinks / Dessert / Shared**. Tap members to assign individual dishes — GST, service charge & discount auto-prorate using Hamilton largest-remainder math in **exact integer paise**. |
| 🔍 **Natural-Language Smart Search** | Type *"food over 500 in Goa last week"* or *"who paid for hotel?"* on Home → local parser translates straight into strictly parameterized SQLite queries with instant answer cards & filter chips. |
| 🛡️ **Duplicate Bill & Anomaly Detector** | Automatically flags **duplicate invoice numbers**, **possible duplicate bills** (±₹1 within 24–48h or similar merchant), and **unusual spending spikes** (≥ 2.5× group/category average) before you save. |
| 🏦 **BHIM & DNS Bank (`@okdnsbank`) Fix** | Fixed UPI URI encoding (literal `@` in `pa=`, standard `upi://pay` scheme, sanitized `pn`/`tn`, plus one-tap **Copy** fallback). |
| 📦 **Slim `arm64-v8a` APK (29.5 MB)** | `reactNativeArchitectures=arm64-v8a`, `enableShrinkResourcesInReleaseBuilds=true`, and `expo.useLegacyPackaging=true` cut APK size from **161.9 MB → 29.5 MB** (81.8% reduction). |

---

## ✨ Smart Bill Scanner & One-Click UPI Pay (`v1.4.0+`)

<div align="center">

<table>
  <tr>
    <td align="center" width="25%">
      <a href="./docs/screenshots/07_smart_bill_scanner.jpg">
        <img src="./docs/screenshots/07_smart_bill_scanner.jpg" width="195" alt="Smart Bill Scanner Hub" />
      </a>
      <br />
      <b>Smart Bill Scanner</b>
      <br />
      <sub>Auto-scan · Camera · Gallery · PDF</sub>
    </td>
    <td align="center" width="25%">
      <a href="./docs/screenshots/08_camera_ocr_scan.jpg">
        <img src="./docs/screenshots/08_camera_ocr_scan.jpg" width="195" alt="Live Camera OCR Scan" />
      </a>
      <br />
      <b>Live Camera OCR</b>
      <br />
      <sub>Flash · Framing guide · Rotate</sub>
    </td>
    <td align="center" width="25%">
      <a href="./docs/screenshots/09_ocr_review_split.jpg">
        <img src="./docs/screenshots/09_ocr_review_split.jpg" width="195" alt="OCR Review and Exact Split" />
      </a>
      <br />
      <b>Review &amp; Exact Split</b>
      <br />
      <sub>Confidence badges · Multi-select</sub>
    </td>
    <td align="center" width="25%">
      <a href="./docs/screenshots/10_upi_pay_settlement.jpg">
        <img src="./docs/screenshots/10_upi_pay_settlement.jpg" width="195" alt="One-Click UPI Pay" />
      </a>
      <br />
      <b>One-Click UPI Pay</b>
      <br />
      <sub>GPay · PhonePe · Paytm · BHIM</sub>
    </td>
  </tr>
</table>

</div>

---

## 📱 Complete App Showcase

<div align="center">

<table>
  <tr>
    <td align="center" width="33%">
      <a href="./docs/screenshots/01_dashboard.jpg">
        <img src="./docs/screenshots/01_dashboard.jpg" width="225" alt="Live Dashboard" />
      </a>
      <br />
      <b>Live Dashboard</b>
      <br />
      <sub>Date filters · Spending KPIs · Budget ring</sub>
    </td>
    <td align="center" width="33%">
      <a href="./docs/screenshots/02_group_details.jpg">
        <img src="./docs/screenshots/02_group_details.jpg" width="225" alt="Group Hub" />
      </a>
      <br />
      <b>Group Hub</b>
      <br />
      <sub>2×2 action grid · Balances · Excel export</sub>
    </td>
    <td align="center" width="33%">
      <a href="./docs/screenshots/03_documents_vault.jpg">
        <img src="./docs/screenshots/03_documents_vault.jpg" width="225" alt="Bills and Documents Vault" />
      </a>
      <br />
      <b>Bills &amp; Docs Vault</b>
      <br />
      <sub>Camera · Gallery · PDF attachments</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <a href="./docs/screenshots/04_add_expense.jpg">
        <img src="./docs/screenshots/04_add_expense.jpg" width="225" alt="Add Expense" />
      </a>
      <br />
      <b>Add Expense</b>
      <br />
      <sub>Unified ₹ input · Exact paise splits</sub>
    </td>
    <td align="center" width="33%">
      <a href="./docs/screenshots/05_insights_analytics.jpg">
        <img src="./docs/screenshots/05_insights_analytics.jpg" width="225" alt="Analytics and Insights" />
      </a>
      <br />
      <b>Analytics &amp; Insights</b>
      <br />
      <sub>Category breakdowns · Trend charts</sub>
    </td>
    <td align="center" width="33%">
      <a href="./docs/screenshots/06_dark_mode_profile.jpg">
        <img src="./docs/screenshots/06_dark_mode_profile.jpg" width="225" alt="Dark Mode and Profile" />
      </a>
      <br />
      <b>Dark Mode &amp; Profile</b>
      <br />
      <sub>Slate Blue theme · UPI ID · JSON backup</sub>
    </td>
  </tr>
</table>

</div>

---

## ⚡ Feature Highlights

| Category | Capabilities |
|:---|:---|
| 🧾 **Smart Bill Scanner (OCR)** | Bundled **Google ML Kit Text Recognition (`16.0.1`)** + **Document Scanner (`16.0.0`)** edge detection, live `expo-camera`, Gallery (`JPEG/PNG/WebP`), and offline PDF OCR (`PdfRenderer`, up to 3 pages) |
| 🧠 **Intelligent Receipt Parser** | Spatial bounding-box row reconstruction across left/right columns, **16 extracted fields**, ambiguity warnings with multi-total picker, field confidence pills (`High` / `Verify` / `Low` / `Not found`), and arithmetic cross-verification |
| 🗄️ **Offline SQLite v4** | 100% local `expo-sqlite` with `WAL` mode, foreign keys, versioned `PRAGMA user_version` migrations, 14 additive OCR columns, `expense_line_items` table, and one-tap **JSON Backup & Restore** |
| 🧮 **Exact Paise Math** | Every transaction calculated in integer **paise** (zero IEEE-754 float drift) with **Equal**, **Custom Amount**, and **₹0 non-payer** splits plus greedy `simplifyDebts()` minimal transfers |
| 💸 **One-Click UPI Pay** | Deep-links into **Google Pay, PhonePe, Paytm, BHIM**, or any UPI app directly from **Expense Breakdown (`UPI Pay`)**, per-member split pills, **Group Balances (`Pay / UPI`)**, and Home's **Quick Settle via UPI** card |
| 📊 **10-Sheet Excel Export** | Styled OpenXML `.xlsx` workbooks (`xlsx-js-style`) with colored headers, merged Executive Summary banner, zebra rows, `#,##0.00` formatting, bold `=SUM()` formulas, and status pills |
| 💬 **WhatsApp Reminders** | Official `wa.me/` deep-linking with E.164 phone normalization (`+91 88507 06982` → `918850706982`) and dynamic pre-filled expense split & settlement reminder messages |
| 🎨 **Premium UX & Themes** | Balanced Slate Blue dark theme (`#192231` / `#222E42` / `#60A5FA`), crisp Light mode, frosted `GlassCard` surfaces, floating pill tab bar, spring animations, shimmer glow, and glass toasts |
| 🛡️ **Safe Group Management** | Manual member management & archival, live search & category filters, two-way Bills ↔ Expenses linking, **Clear Bills & Expenses**, and atomic cascading **Delete Group** |

---

## 🧾 On-Device OCR Pipeline

<div align="center">

<img src="./docs/assets/ocr-pipeline-flow.svg" alt="Smart Bill Scanner on-device OCR pipeline from four capture sources through Kotlin preprocessing, bundled Google ML Kit text recognition, 16-field spatial receipt parsing, review and splitting, to an atomic SQLite v4 transaction." width="100%" />

</div>

### Extracted Receipt Fields & Smart Guardrails

| Group | Fields Extracted | Noise & Trap Guards |
|:---|:---|:---|
| **Identity & Timing** | Merchant Name, Expense Title, Bill Date (`DD/MM/YYYY`, `DD-MM-YYYY`, `DD Mon YYYY`, ISO), Bill Time (12h & 24h), Invoice / Receipt # | Never confuses `GSTIN`, `PAN`, `FSSAI`, phone numbers, or header slogans with merchant or invoice # |
| **Financial Breakdown** | Grand Total / Net Payable, Subtotal, GST / Tax, CGST, SGST, IGST, Service Charge, Discount, Round Off, Currency (`₹`/`INR`/`Rs.`) | Never picks `Cash Tendered`, `Change`, `You Saved`, `Total Qty`, `PIN` codes, or tax percentages (`2.5%`, `18%`) as the total |
| **Context & Items** | Individual line items (name, qty, unit price, total), Payment Method (`UPI`/`CARD`/`CASH`), GSTIN, Auto-Suggested Category | Missing fields stay **empty** (`Not found`) — never invented; tolerates thermal decimal typos (`400.0e` → `400.00`) |

---

## 🧮 Paise-Precision & Settle-Up Engine

<div align="center">

<img src="./docs/assets/exact-paise-split.svg" alt="Exact paise split: ₹100 becomes 10,000 paise and is allocated as 3,334, 3,333, and 3,333 paise, totaling exactly 10,000 paise." width="100%" />

</div>

$$\text{Net Balance} = (\text{Total Paid} - \text{Fair Share}) + \text{Settlements Received} - \text{Settlements Paid}$$

| Before Settlement | After One-Tap Settlement |
|:---|:---|
| 🔴 **Rahul** owes Yash: **₹1,200** | ✅ Transfer card removed |
| 🔴 **Anisha** owes Yash: **₹800** | ✅ Net balances recalculate immediately |
| 🔴 **Priya** owes Rahul: **₹600** | ✅ Transaction recorded to history |
| **Sum of balances = ₹0** | ✅ Displays *"All Settled Up!"* when debts reach zero |

---

## 📊 10-Sheet Excel Export Engine

<div align="center">

<img src="./docs/assets/excel-export-flow.svg" alt="TripMate Excel export pipeline from the local SQLite ledger through the workbook builder and ten worksheets to the Android native share sheet." width="100%" />

</div>

| # | Sheet | Content | # | Sheet | Content |
|:---:|:---|:---|:---:|:---|:---|
| 1 | **Executive Summary** | Totals, date range, budget variance, zero-sum check | 6 | **Settlement History** | Recorded & pending repayments with timestamps |
| 2 | **Expense Ledger** | Itemized bills with real numeric cells & `=SUM()` | 7 | **Outstanding Balances** | Minimal bilateral settlement transfers |
| 3 | **Member Summary** | Total paid, fair share, repayments, net balance | 8 | **Category Analysis** | Spending share & averages by category |
| 4 | **Payment Records** | Payer contribution breakdown | 9 | **Daily Spending** | Chronological daily burn rate & cumulative spend |
| 5 | **Split Details** | Exact paise allocation per participant | 10 | **Receipts & Documents** | Bill vault index with filenames & sizes |

---

## 🏗️ System Architecture

<div align="center">

<img src="./docs/assets/system-architecture.svg" alt="TripMate v1.4.0 system architecture showing Expo SDK 58 / React Native 0.88 mobile app, native Kotlin Google ML Kit OCR module, One-Click UPI Pay launcher, 10-sheet Excel export, local SQLite Schema v4, shared TypeScript finance core, and optional Prisma/PostgreSQL backend." width="100%" />

</div>

---

## 📁 Repository Structure

```text
📦 TRIPMATE/
│
├── 📸 docs/                                  ← Hero banner, SVG diagrams & 10 mockups
│   ├── assets/                               ← hero-banner.png, logo.png & 4 vector SVGs
│   └── screenshots/                          ← 01_dashboard.jpg → 10_upi_pay_settlement.jpg
│
├── 📱 apps/mobile/                           ← Expo SDK 58 / React Native 0.88 app
│   ├── android/                              ← Gradle project + native Kotlin OCR module
│   │   └── app/src/main/java/com/tripmate/app/ocr/
│   │       ├── TripMateOcrModule.kt          ← Bundled ML Kit OCR, Doc Scanner & PdfRenderer
│   │       └── TripMateOcrPackage.kt
│   ├── plugins/withTripMateOcr.js            ← Expo config plugin (permissions, ML Kit, UPI)
│   ├── app/                                  ← Expo Router screens
│   │   ├── (tabs)/                           ← Home, Groups, Insights, Profile
│   │   ├── bill-scanner/                     ← index (hub/processing), camera, review
│   │   ├── expenses/[id].tsx                 ← Breakdown, OCR details, UPI Pay & receipts
│   │   └── groups/[id].tsx                   ← Group hub, balances, Excel & management
│   └── src/
│       ├── components/scanner/               ← 8 modular scanner & review components
│       ├── services/ocr/                     ← OCRService, ReceiptParser, ImageProcessor, tests
│       ├── services/database.ts              ← SQLite Schema v4 + atomic transactions
│       ├── services/export/                  ← 10-sheet xlsx-js-style workbook builder
│       └── utils/                            ← finance.ts, upi.ts, whatsapp.ts, documentPicker.ts
│
├── 🧮 packages/shared/                       ← Shared TypeScript finance engine & Jest tests
├── 🌐 apps/backend/                          ← Optional Node / Express / Prisma API
├── 🛠️ scripts/                               ← build-apk.js, publish-github-release.js
├── 📄 package.json                           ← Monorepo workspace scripts
└── 📘 README.md                              ← Documentation
```

---

## 🛠️ Local Development & Build

### Prerequisites
- **Node.js** `≥ 20` · **JDK** `21` · **Android SDK** `API 24–36`

```bash
# 1. Install dependencies
npm --prefix packages/shared install && npm --prefix apps/mobile install

# 2. Typecheck TypeScript across workspaces
npm run typecheck:shared && npm run typecheck:mobile

# 3. Run test suites (40 shared + 97 E2E + 64 OCR = 201 verified tests)
npm run test:shared && npm run test:e2e && npm run test:ocr

# 4. Run locally on a connected Android device (needed for native ML Kit OCR)
npm run android

# 5. Build universal standalone release APK (arm64-v8a, armeabi-v7a, x86, x86_64)
npm run build:apk
# → Output: TripMate-release.apk
```

---

## 🔧 Troubleshooting

| Issue | Resolution |
|:---|:---|
| `Unsupported class file major version` | Gradle requires **JDK 21**. Verify `java -version` and set `JAVA_HOME` to your JDK 21 path. |
| `SDK location not found` | Set `ANDROID_HOME` or create `apps/mobile/android/local.properties` with `sdk.dir=<path-to-sdk>`. |
| `EADDRINUSE: address already in use 8081` | Stop the existing Metro/Node process or launch with `npx expo start --port 8082`. |
| OCR says *Native module missing* | On-device Google ML Kit runs only inside the Android dev/release build — not in Expo Go or Web. |

---

## 📜 Documentation & Policies

- 📝 [**Changelog (CHANGELOG.md)**](./CHANGELOG.md) — Detailed version release notes (`v1.0.0` → `v1.4.0`).
- 🤝 [**Contributing Guide (CONTRIBUTING.md)**](./CONTRIBUTING.md) — Code, tests, and pull request guidelines.
- 🔒 [**Security Policy (SECURITY.md)**](./SECURITY.md) — Vulnerability reporting and offline-first data protection.
- 📄 [**License (LICENSE)**](./LICENSE) — Open source under the **MIT License**.

<div align="center">
  <br/>
  <sub>Made with ❤️ by <a href="https://github.com/YashSurve2006">Yash Surve</a> · 100% Offline · Zero Tracking · Exact Paise Math</sub>
</div>
