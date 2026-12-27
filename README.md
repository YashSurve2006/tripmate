<div align="center">

<img src="./docs/assets/logo.png" alt="TripMate Logo" width="120" style="border-radius: 28px;" />

# TripMate

### Shared Expenses & Epic Trips, Perfectly Sorted ✨

**100% Offline SQLite • Zero Rounding Errors • Minor-Unit Paise Precision**

<br/>

[![GitHub Release](https://img.shields.io/github/v/release/YashSurve2006/tripmate?style=for-the-badge&color=7C3AED&labelColor=1E1B4B&logo=github)](https://github.com/YashSurve2006/tripmate/releases/tag/v1.4.0)
[![Download APK](https://img.shields.io/badge/Download_APK-v1.4.0-10B981?style=for-the-badge&logo=android&logoColor=white&labelColor=064E3B)](https://github.com/YashSurve2006/tripmate/releases/download/v1.4.0/TripMate-release.apk)
[![Tests](https://img.shields.io/badge/Tests-201_Passing-0D9488?style=for-the-badge&logo=jest&logoColor=white&labelColor=042F2E)](.)
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge&labelColor=1E1B4B)](./LICENSE)

<br/>

[![React Native](https://img.shields.io/badge/React_Native-0.88-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://reactnative.dev)
[![Expo](https://img.shields.io/badge/Expo_SDK-58-000020?style=flat-square&logo=expo&logoColor=white)](https://expo.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Google ML Kit](https://img.shields.io/badge/Google_ML_Kit-On--Device_OCR-4285F4?style=flat-square&logo=google&logoColor=white)](https://developers.google.com/ml-kit/vision/text-recognition/v2)
[![SQLite](https://img.shields.io/badge/SQLite-Schema_v4-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://docs.expo.dev/versions/latest/sdk/sqlite)
[![Android](https://img.shields.io/badge/Android-API_24+-3DDC84?style=flat-square&logo=android&logoColor=white)](https://www.android.com)
[![Hermes](https://img.shields.io/badge/Hermes-AOT_Compiled-E8272E?style=flat-square&logo=javascript&logoColor=white)](https://hermesengine.dev)

</div>

---

## 📥 Download & Release

The production Android APK is built, tested, and available directly from GitHub Releases. **Updates cleanly in-place over `v1.3.0`, `v1.2.0`, and `v1.1.0` with zero data loss.**

| Item | Details |
|:---|:---|
| 📦 **Release Tag** | [**`v1.4.0` Production Release**](https://github.com/YashSurve2006/tripmate/releases/tag/v1.4.0) |
| 🚀 **Direct Download** | [**`TripMate-release.apk` (161.9 MB)**](https://github.com/YashSurve2006/tripmate/releases/download/v1.4.0/TripMate-release.apk) |
| 🔐 **SHA-256 Checksum** | `940B4C388E508DE3AC95ED8DB8C14EBBA87A6082489E1D18794A8631D65E4513` |
| 🔑 **Signer Cert SHA-256** | `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` |
| 📱 **Target OS** | Android 7.0+ (API 24–36) • `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64` |
| 🔒 **Privacy Guarantee** | 100% Offline • Bundled On-Device ML Kit OCR • Zero tracking |

### ⚡ Quick Install or Safe In-Place Update on Phone
1. Download [**`TripMate-release.apk`**](https://github.com/YashSurve2006/tripmate/releases/download/v1.4.0/TripMate-release.apk) on your Android device.
2. If prompted, enable **Install Unknown Apps** in Android settings for your browser or file manager.
3. Tap the APK to install — existing users see **"Update"** and keep all SQLite groups, expenses, balances, and attached receipts intact (non-destructive migration `v3 → v4`).

---

## 📱 App Screenshots

<div align="center">

<table>
  <tr>
    <td align="center">
      <a href="./docs/screenshots/01_dashboard.jpg">
        <img src="./docs/screenshots/01_dashboard.jpg" width="230" alt="Dashboard" />
      </a>
      <br />
      <b>Live Dashboard</b>
      <br />
      <sub>Filters · Spending KPIs · Budget ring</sub>
    </td>
    <td align="center">
      <a href="./docs/screenshots/02_group_details.jpg">
        <img src="./docs/screenshots/02_group_details.jpg" width="230" alt="Group Details" />
      </a>
      <br />
      <b>Group Hub</b>
      <br />
      <sub>2×2 action grid · Balances · Excel export</sub>
    </td>
    <td align="center">
      <a href="./docs/screenshots/03_documents_vault.jpg">
        <img src="./docs/screenshots/03_documents_vault.jpg" width="230" alt="Documents Vault" />
      </a>
      <br />
      <b>Bills & Docs Vault</b>
      <br />
      <sub>Camera · Gallery · PDF attachments</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="./docs/screenshots/04_add_expense.jpg">
        <img src="./docs/screenshots/04_add_expense.jpg" width="230" alt="Add Expense" />
      </a>
      <br />
      <b>Add Expense</b>
      <br />
      <sub>Unified currency input · Exact paise splits</sub>
    </td>
    <td align="center">
      <a href="./docs/screenshots/05_insights_analytics.jpg">
        <img src="./docs/screenshots/05_insights_analytics.jpg" width="230" alt="Analytics" />
      </a>
      <br />
      <b>Analytics & Insights</b>
      <br />
      <sub>Category breakdowns · Debt flow graphs</sub>
    </td>
    <td align="center">
      <a href="./docs/screenshots/06_dark_mode_profile.jpg">
        <img src="./docs/screenshots/06_dark_mode_profile.jpg" width="230" alt="Dark Mode Profile" />
      </a>
      <br />
      <b>Dark Mode & Profile</b>
      <br />
      <sub>OLED theme · UPI ID · Local DB status</sub>
    </td>
  </tr>
</table>

</div>

---

## ⚡ Core Features

- **Smart AI Bill Scanner (On-Device Google ML Kit OCR)**: 100% offline receipt scanning powered by bundled `com.google.mlkit:text-recognition:16.0.1` + Google Play Services **ML Kit Document Scanner** (`edge detection`, perspective crop & shadow removal). Capture via live camera (`expo-camera` with flash & rotate), Gallery (`JPEG/PNG/WebP`), or digital **PDF invoices** (offline Android `PdfRenderer` up to 3 pages).
- **Intelligent Indian Receipt Parser**: Spatial bounding-box row reconstruction extracting **16 fields** — Merchant, Grand Total (with ambiguity warning & ranked candidates), Subtotal, GST, CGST, SGST, IGST, Service Charge, Discount, Round Off, Date (`DD/MM/YYYY`, `DD-MM-YYYY`, `DD Mon YYYY`), Time (12h/24h), Invoice #, Currency (`₹`/`INR`/`Rs.`), GSTIN, Payment Method (`UPI`/`CARD`/`CASH`), and individual line items — with field-level confidence badges (`High`, `Verify`, `Low`, `Not found`) and arithmetic cross-verification.
- **Seamless Scan → Split → Save Flow**: Review & edit extracted values, pinch-to-zoom the preserved original receipt stored in `documentDirectory/receipts/`, select a real SQLite group, explicitly multi-select **only** participating members (no auto-select all), split equally or custom in exact integer paise, confirm, and persist atomically into SQLite v4.
- **100% Offline SQLite (Schema v4)**: Zero cloud sync required. Non-destructive versioned `PRAGMA user_version` migrations with 14 additive OCR columns + `expense_line_items` table, `WAL` mode, foreign keys, and 18+ indexes.
- **One-Tap JSON Backup & Restore**: Export a full snapshot of your SQLite database as `.json` (including scanned OCR metadata and line items) and safely merge-restore it anytime without deleting existing records.
- **Exact Minor-Unit Math**: Calculates every transaction in integer **paise** to eliminate floating-point drift.
- **Full Expense CRUD & Splitting**: Create, **edit**, and delete expenses with Equal or Custom exact-paise allocations, live remaining indicators, and zero-share member exclusion.
- **Partial Settlements & Enhanced One-Click UPI Pay**: Pay debts incrementally (custom amounts or 25% / 50% / 75% / Full) with Instant or Request-Confirmation modes, debt reservation, Android 11–16 `<queries>` intent visibility, and one-tap **`upi://pay`** deep-linking to GPay, PhonePe, Paytm, or BHIM directly from **Expense Breakdown**, per-member split pills, **Group Balances (`Pay / UPI`)**, and Home's **Quick Settle via UPI** card.
- **Two-Way Bills & Receipts Vault**: Attach bills directly inside Expense Details or from the group Documents tab (Camera / Gallery / PDF), jump between Bills and Expenses both ways, and safely preserve unlinked files.
- **Interactive Insights & Analytics**: Date-range (`7 Days` / `This Month` / `Last Month` / `All Time`) and group filters, gradient hero KPIs, tap-to-inspect Spending Trend bar chart, stacked Category Distribution chart, Spend by Group comparison, and Top Contributors leaderboard.
- **Styled 10-Sheet Excel Export (`xlsx-js-style`)**: Export executive-ready `.xlsx` workbooks with colored sheet headers, zebra rows, crisp borders, currency formatting, bold `=SUM()` totals, and color-coded status pills.
- **Slate Blue Dark Theme & Glassmorphism**: Balanced mid-dark Slate Blue palette, frosted `GlassCard` surfaces, floating glass pill tab bar, drifting ambient hero orbs, and iOS-style fluid spring animations.
- **Safe Group Management**: Live search & category filters across Groups and Expenses, manual member management & archival, one-tap **Clear Bills & Expenses**, and **Delete Group** with safe cascade cleanup.
- **Direct WhatsApp Reminders**: Direct `https://wa.me/` deep-linking with international phone number normalization (e.g. `+91 88507 06982` → `918850706982`) and dynamic, pre-filled split and settlement messages.
- **Smart Settle-Up**: Greedy debt simplification reduces complex group debts into the fewest possible bilateral transfers.

---

## 🧾 Smart Bill Scanner (On-Device OCR)

```text
Home Dashboard → Smart Bill Scanner
  ├── Smart Auto-Scan (ML Kit Document Scanner: edge detection & perspective crop)
  ├── Live Camera Capture (expo-camera preview, flash toggle, rotate)
  ├── Upload from Gallery (JPEG / JPG / PNG / WebP)
  └── Import PDF Receipt (offline Android PdfRenderer → ML Kit OCR)
        ↓
Native Image Quality Check (blur, lighting, contrast, resolution) + Enhancement
        ↓
Bundled Google ML Kit Text Recognition (100% offline, ~0.5s on device)
        ↓
Spatial Row Reconstruction & Intelligent Receipt Parser (16 fields + confidence)
        ↓
Review & Edit (pinch-to-zoom original bill, multi-total picker, line items)
        ↓
Group Selector → Explicit Member Multi-Select → Payer & Category → Equal/Custom Split
        ↓
Final Confirmation → Atomic SQLite v4 Transaction (balances, history & dashboard updated)
```

---

## 🧮 Paise-Precision & Settle-Up Engine

TripMate stores all monetary values in integer minor units (**paise**), eliminating JavaScript floating-point errors.

### Exact Paise Split Flow

<div align="center">

<img src="./docs/assets/exact-paise-split.svg" alt="Exact paise split: ₹100 becomes 10,000 paise and is allocated as 3,334, 3,333, and 3,333 paise, totaling exactly 10,000 paise." width="100%" />

</div>

### Settle-Up Debt Simplification

The greedy `simplifyDebts()` algorithm simplifies multi-party debt networks:

| Before Settlement | After One-Tap Settlement |
|:---|:---|
| 🔴 **Rahul** owes Yash: **₹1,200** | ✅ Transfer card removed |
| 🔴 **Anisha** owes Yash: **₹800** | ✅ Net balances recalculate immediately |
| 🔴 **Priya** owes Rahul: **₹600** | ✅ Transaction recorded to history |
| **Sum of balances = ₹0** | ✅ Displays *"All Settled Up!"* when debts reach zero |

$$\text{Net Balance} = (\text{Total Paid} - \text{Fair Share}) + \text{Settlements Received} - \text{Settlements Paid}$$

### ⚖️ Custom Amount-Wise Expense Splitting

TripMate supports both **Equal Split** and **Custom Amount Split** modes in the Add/Edit Expense workflow:
- **Eligible Member List**: Displays every participant with currency-formatted numeric inputs.
- **₹0 Non-Payer Support**: Tap **₹0** to exempt non-consuming members from an expense.
- **Live Allocation Counters**: Real-time Allocated Total and Remaining balance calculations.
- **Status Badges**:
  - 🟢 `BALANCED` (Allocated matches total exactly — saving enabled)
  - 🟡 `UNDER-ALLOCATED` (Remaining amount displayed)
  - 🔴 `OVER-ALLOCATED` (Exceeded amount highlighted)
- **Decimal Precision**: Accurate integer paise handling for amounts like ₹123.45 with zero float rounding errors.

### 🛡️ Group Management & Financial Reset

Accessible via the group header menu (`⋮`) and the Group Overview hub:
- **Clear Bills & Expenses**: Clears all expenses, splits, payment records, settlements, and expense-linked receipt files. Retains the group, all members, and settings. Resets member balances to ₹0.00 instantly.
- **Delete Group**: Safe SQLite transaction that cascades through all group-specific tables (`expenses`, `expense_splits`, `expense_payments`, `settlements`, `activities`, `group_documents`, `group_members`, and `groups`) while cleaning up physical receipt files from disk. Never deletes shared user profiles or data from other groups.

### 💬 WhatsApp Integration & Smart Deep-Linking

Send dynamic expense splits and settlement debt reminders straight into WhatsApp chats via official `wa.me` deep-linking:
- **Phone Normalization**: Accepts raw formatted inputs (e.g. `+91 88507 06982`) and normalizes to E.164 without spaces or plus signs (`918850706982`). Automatically adds India `91` country code for 10-digit domestic numbers.
- **Dynamic Pre-Filled Messages**: Fully dynamic messages generated with actual group names, expense titles, total bill amounts, payer names, and the recipient's individual fair share.
- **Settlement Reminders**: Accessible from member profiles and the Balances tab to remind debtors with minimal transfers.

---

## 📊 10-Sheet Excel Export Engine

TripMate generates native OpenXML spreadsheets via SheetJS (`xlsx`) without cloud servers:

<div align="center">

<img src="./docs/assets/excel-export-flow.svg" alt="TripMate Excel export pipeline from the local SQLite ledger through the workbook builder and ten worksheets to the Android native share sheet." width="100%" />

</div>

| # | Sheet | Content |
|:---:|:---|:---|
| 1 | **Executive Summary** | Group totals, date range, budget variance, zero-sum verification |
| 2 | **Expense Ledger** | Itemized expenses with real numeric cells and `=SUM()` formulas |
| 3 | **Member Summary** | Total paid, fair share, repayments, net balances |
| 4 | **Payment Records** | Multi-payer contribution breakdown |
| 5 | **Split Details** | Exact paise allocation per participant |
| 6 | **Settlement History** | Recorded debt settlements with timestamps |
| 7 | **Outstanding Balances**| Minimal bilateral settlement recommendations |
| 8 | **Category Analysis** | Spending distribution by category |
| 9 | **Daily Spending** | Chronological daily burn rate |
| 10 | **Receipts & Documents**| Document catalog with filenames and file sizes |

---

## 🏗️ System Architecture

<div align="center">

<img src="./docs/assets/system-architecture.svg" alt="TripMate system architecture showing the Expo React Native mobile app, local SQLite, Excel export, shared paise and debt calculation core, and optional Prisma/PostgreSQL backend." width="100%" />

</div>

---

## 📁 Repository Structure

```
📦 TRIPMATE/
│
├── 📸 docs/                                  ← Brand assets & native screenshots
│   ├── assets/logo.png
│   └── screenshots/ (01_dashboard → 06_dark_mode_profile)
│
├── 📱 apps/mobile/                           ← Expo SDK 58 React Native application
│   ├── android/                              ← Bare Android build configuration & Gradle scripts
│   ├── app/                                  ← Expo Router screens (Tabs, Groups, Add Expense)
│   ├── assets/                               ← App icons, splash screens, fonts
│   ├── components/                           ← Common modals & UI components
│   └── src/                                  ← SQLite database, 10-sheet Excel builder, tokens
│
├── 🧮 packages/shared/                       ← Shared financial engine, paise math & unit tests
│   ├── src/finance.ts                        ← Zero-sum balance & greedy debt simplification
│   ├── src/finance.test.ts                   ← Financial arithmetic unit tests
│   └── src/persistence.test.ts               ← Offline SQLite lifecycle tests
│
├── 🌐 apps/backend/                          ← Optional Prisma & Express API
│   ├── prisma/schema.prisma
│   └── src/ (routes, middleware, utils)
│
├── ⚙️ docker-compose.yml                     ← Local PostgreSQL configuration
├── 📄 package.json                           ← Monorepo workspace scripts
└── 📘 README.md                              ← Complete project documentation
```

---

## 🛠️ Local Development & Build Setup

### Prerequisites
- **Node.js**: `≥ 20`
- **JDK**: `21`
- **Android SDK**: `API 26–36`

### Commands

```bash
# 1. Install monorepo dependencies
npm install

# 2. Run TypeScript checks across all workspaces (mobile, shared, backend)
npm run typecheck

# 3. Run all test suites (40 shared + 97 E2E + 64 OCR = 201 tests, plus backend when installed)
npm run test:shared && npm run test:e2e && npm run test:ocr

# 4. Start local development Metro bundler
npm run start:mobile

# 5. Build standalone release APK (portable across Windows, Linux, macOS)
npm run build:apk
# → Output: apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

---

## 🔧 Troubleshooting

| Issue | Cause & Resolution |
|:---|:---|
| `Unsupported class file major version` | Gradle requires **JDK 21**. Verify `java -version` returns `openjdk version "21.x.x"`. Set `JAVA_HOME` to your JDK 21 installation path. |
| `SDK location not found` | Set `ANDROID_HOME` or `ANDROID_SDK_ROOT` environment variable pointing to your Android SDK directory (e.g. `%LOCALAPPDATA%\Android\Sdk` on Windows or `~/Library/Android/sdk` on macOS). |
| `EADDRINUSE: address already in use 8081` | Metro bundler port conflict. Terminate existing Node/Metro processes or launch with `npx expo start --port 8082`. |

---

## 💾 Data Privacy & Backup

- **Zero Cloud Dependence**: No external accounts, trackers, or background telemetry.
- **On-Device Storage**: Data stays on your phone within the sandboxed application directory (`expo-sqlite`).
- **Easy Backup**: Export any group as a complete **10-Sheet Excel (.xlsx)** workbook anytime and share it via WhatsApp, Google Drive, or email.

---

## 📜 Documentation & Policies

- 📝 [**Changelog (CHANGELOG.md)**](./CHANGELOG.md) — Detailed version release notes.
- 🤝 [**Contributing Guide (CONTRIBUTING.md)**](./CONTRIBUTING.md) — Guidelines for code, tests, and pull requests.
- 🔒 [**Security Policy (SECURITY.md)**](./SECURITY.md) — Vulnerability reporting and data protection policy.
- 📄 [**License (LICENSE)**](./LICENSE) — TripMate is open source under the **MIT License**.

