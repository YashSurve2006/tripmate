# Changelog

All notable changes to the TripMate project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.5.0] - 2026-12-27

### Added
- **4 100% Offline Local-Run AI Features** (zero cloud APIs, zero data leaves the device):
  - **UPI SMS / Notification Auto-Capture (Opt-In)**: Native Android Kotlin `TripMateNotificationListener` (`NotificationListenerService`) reads incoming debit alerts from GPay, PhonePe, Paytm, BHIM, **BHIM DNS Pay / DNS Bank**, HDFC, ICICI, SBI, Axis, and Kotak locally, rejects OTPs/credits/refunds/promos, and displays a one-tap *"Add ₹X at Merchant?"* prompt card on the Home Dashboard. Opt-in toggle and Android Notification Access shortcut added in Profile.
  - **Line-Item Smart Split**: Automatically tags OCR-extracted line items as `Veg`, `Non-Veg`, `Drinks`, `Dessert`, or `Shared`. Tap items to assign specific members; GST, service charge, and discount auto-prorate via Hamilton largest-remainder apportionment in exact integer paise.
  - **Smart Search / Natural-Language Filter**: Home Dashboard search bar translates phrases like `"food over 500 in Goa last week"` or `"who paid for hotel?"` into strictly parameterized SQLite queries with parsed filter chips, instant summary answers, and tappable expense results.
  - **Duplicate Bill & Anomaly Detector**: Live warning banner on both `ExpenseReviewScreen` and `AddExpenseScreen` flagging exact invoice # duplicates, possible duplicates (±₹1 within 24–48h or similar merchant/title), and unusual spending spikes (≥ 2.5× group/category average).
- **Database Upgraded to Schema v5 (Non-Destructive)**: Added `captured_transactions` table with status/date indexes, added `dietary_tag` & `assigned_user_ids_json` columns to `expense_line_items`, and updated JSON Backup & Restore.
- **Local AI Unit Test Suite (`npm run test:ai`)**: Added **10 tests** verifying dietary tagging, exact-paise Hamilton apportionment, duplicate/anomaly detection, natural-language query parsing, and UPI debit/OTP/credit notification parsing (**211/211 total tests passing**, **0 TypeScript errors**).

### Changed
- **Slim `arm64-v8a` Release APK (81.8% Smaller)**: Configured `reactNativeArchitectures=arm64-v8a`, `android.enableShrinkResourcesInReleaseBuilds=true`, and `expo.useLegacyPackaging=true` in `gradle.properties`, shrinking the release APK from **161.9 MB → 29.5 MB** (`30,924,319 bytes`, `SHA-256: CF84B239BDE48F83DFD2DA24E2714E20856CC52982F62969977FA4C7B35E4041`) with zero features removed.

## [1.4.0] - 2026-12-27

### Added
- **Smart AI Bill Scanner (100% On-Device Google ML Kit OCR)**:
  - Native Android Kotlin module (`TripMateOcrModule.kt` / `TripMateOcrPackage.kt`) using bundled `com.google.mlkit:text-recognition:16.0.1` — runs completely offline with zero cloud APIs or mock data.
  - **Smart Auto-Scan** powered by Google Play Services ML Kit Document Scanner (`16.0.0`) for automatic bill boundary detection, perspective correction, cropping, and shadow removal.
  - **Live Camera Capture** screen (`expo-camera` SDK 58) with live preview, flash control (`off`/`on`/`auto`), receipt framing overlay, capture confirmation, 90° rotation, retake, and permission-denied recovery.
  - **Gallery & PDF Receipt Support**: Import JPEG/JPG/PNG/WebP photos or digital PDF receipts (rendered offline up to 3 pages via Android `PdfRenderer` + ML Kit OCR).
  - **Native Image Quality & Preprocessing Pipeline**: Real Laplacian sharpness/blur, brightness, contrast, and resolution analysis plus non-destructive EXIF rotation, resize, contrast/brightness normalization, and optional grayscale enhancement (`documentDirectory/receipts/` permanently preserves the untouched original image).
  - **Expo Config Plugin (`withTripMateOcr.js`)**: Re-applies `CAMERA` permissions, ML Kit Gradle dependencies, `MainApplication` registration, ProGuard keep rules, and Android 11–16 UPI `<queries>` schemes on `expo prebuild`.
- **Intelligent Indian Receipt Parser & Confidence Engine**:
  - Spatial bounding-box row reconstruction aligning separate left/right columns on thermal receipts.
  - Extracts Merchant Name, Grand Total (with ambiguity detection & ranked candidates), Subtotal, GST, CGST, SGST, IGST, Service Charge, Discount, Round Off, Bill Date (`DD/MM/YYYY`, `DD-MM-YYYY`, `DD Mon YYYY`, ISO), Bill Time (12h/24h), Invoice #, Currency (`₹`/`INR`/`Rs.`), GSTIN, Payment Method (`UPI`/`CARD`/`CASH`), suggested category, and individual line items.
  - Guards against confusing phone numbers, GSTINs, FSSAI numbers, percentages, PIN codes, discounts, `You Saved`, `Total Qty`, `Cash Tendered`, or `Change` with the payable bill total.
  - Field-level confidence indicators (`High`, `Verify`, `Low`, `Not found`), arithmetic cross-verification, recoverable mid-scan session (`AsyncStorage`), and collapsible Raw OCR Text viewer.
- **Smart Expense Review, Group & Explicit Member Multi-Select Flow**:
  - Full-screen pinch-to-zoom & pan `BillImagePreview` with Rotate, Retake, Replace, and Remove controls.
  - Searchable `GroupSelector` loading live SQLite groups, `MemberMultiSelector` starting with **no** members auto-selected (`Select All` / `Clear`), payer selector, auto-suggested editable category chips, `ExpenseSplitPreview` (exact paise Equal & Custom splits), and `ScanConfirmationModal` with duplicate-tap protection and atomic rollback.
- **Database Upgraded to Schema v4 (Non-Destructive)**:
  - Added 14 additive OCR metadata columns to `expenses` (`merchant_name`, `bill_time`, `invoice_number`, `subtotal_paise`, `tax_paise`, `cgst_paise`, `sgst_paise`, `igst_paise`, `service_charge_paise`, `discount_paise`, `ocr_raw_text`, `ocr_metadata_json`, `ocr_confidence`, `scan_source`).
  - Added `expense_line_items` table (`ON DELETE CASCADE` + index) and updated `getExpenses`, `createExpense` (atomic document + expense + splits + line items transaction), `deleteExpense`, `clearGroupExpenses`, and JSON Backup & Restore.
- **Enhanced One-Click UPI Pay Everywhere**:
  - Added **`UPI Pay`** pill button right on **Expense Breakdown** hero card and **`UPI`** pill button on every non-payer member split row.
  - Updated Group **Balances** buttons to **`Pay / UPI`** / **`Settle / UPI`**.
  - Added Android 11–16 `<queries>` intent visibility (`upi`, `tez`, `phonepe`, `paytmmp`, `bhim`) and direct `Linking.openURL` fallback inside `src/utils/upi.ts`.
- **OCR Test Suite & Verification**: Added `npm run test:ocr` with **64 unit & integration tests** covering Indian GST restaurants, hotel invoices, cafes, supermarkets, spatial bounding-box reconstruction, ambiguous totals, fuel receipts, sparse blurry receipts, and exact paise split invariants (**201/201 executed tests passing**, **0 TypeScript errors**).
- **Production Android Release v1.4.0 (versionCode 5)**: Universal R8-minified APK across all 4 ABIs (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`), verified identical signing certificate for zero-data-loss in-place updates (`SHA-256: 940B4C388E508DE3AC95ED8DB8C14EBBA87A6082489E1D18794A8631D65E4513`, `169,776,216 bytes` / `161.9 MB`).

### Fixed
- Fixed pre-existing React Native crash (`Text strings must be rendered within a <Text> component.`) when `budgetPaise === 0` or empty description/notes rendered inside `<View>` across `GroupCard`, `GroupDetailsScreen`, and `ExpenseDetailsScreen`.
- Fixed `++₹` double-plus balance display on `GroupDetailsScreen`.
- Fixed `selectedTransfer.toUserId` → `selectedTransfer.toId` bug in `GroupDetailsScreen` so saved member UPI IDs properly pre-fill in `PartialSettlementModal`.
- Fixed Android 3-button navigation bar overlapping bottom content on `ExpenseDetailsScreen` and `ExpenseReviewScreen` using `useSafeAreaInsets()`.
- Added thermal OCR trailing decimal typo tolerance (`400.0e` → `400.00`) in line-item `qty × rate` extraction, caught during live on-device testing on Android 16 (`I2407`, 495 ms scan, 90% confidence).

## [1.3.0] - 2026-12-26

### Added
- **Balanced Slate Blue Dark Theme & Glassmorphism**: Refined dark theme (`#192231` / `#222E42` / `#60A5FA`), cross-platform `GlassCard` frosted surfaces, floating glass pill bottom tab bar, and animated ambient hero orbs.
- **iOS-Style Fluid Animations**: Added reusable `FadeSlideIn`, `ScalePressable`, and `PulseDot` motion primitives with spring physics plus native iOS-style screen and modal transitions.
- **Reframed Insights & Analytics Screen**: Added date-range (`7 Days`, `This Month`, `Last Month`, `All Time`) and group filters, gradient hero summary, 3-column glass KPI strip, interactive **Spending Trend** bar chart, **Category Distribution** stacked chart, **Spend by Group** comparison chart, and **Top Contributors** leaderboard.
- **Styled 10-Sheet Excel Export (`xlsx-js-style`)**: Upgraded `.xlsx` export with colored sheet-specific headers, merged Executive Summary banner, zebra rows, borders, right-aligned `#,##0.00` currency formatting, bold Totals rows, and automatic green/amber/red status pills.
- **Full Edit Expense Flow**: Added transactional `updateExpense()` with safe receipt linking/unlinking and pre-filled edit mode from Expense Details.
- **Two-Way Bill & Expense Linking**: Added direct **Attach Bill** upload inside Expense Details (`defaultExpenseId` pre-link) alongside Bill → Expense navigation and safe unlinking.
- **UPI One-Tap Payment Links (`upi://pay`)**: Launch GPay / PhonePe / Paytm / BHIM directly from `PartialSettlementModal` with pre-filled payee UPI ID, exact partial amount, and note.
- **One-Tap JSON Backup & Restore**: Added non-destructive full SQLite snapshot export and transactional `INSERT OR REPLACE` restore directly inside Profile.
- **Persisted Profile & Search Filters**: Added Edit Profile modal (name, email, UPI ID), SQLite-persisted base currency, dynamic app version display, `useFocusEffect` auto-refresh across all screens, and live search + category filters on Groups and Group Expenses.
- **Modular Code Refactor**: Extracted shared `constants/categories.ts`, group tab components (`ExpensesTab`, `DocumentsTab`, `ActivityTab`), and `ReceiptAttachmentSection`.
- **Database Upgraded to Schema v3**: Implemented versioned `PRAGMA user_version` + `schema_migrations` tracking, `WAL` mode, `foreign_keys = ON`, 17 performance indexes, and additive audit/UPI columns (`rejected_at`, `payment_method`, `reference_id`, `updated_at`) with zero data loss.
- **One-Click UPI App Launcher & Quick Settle**: Added `src/utils/upi.ts` supporting GPay, PhonePe, Paytm, BHIM, and generic `upi://pay`, `UPI ID` field in Add/Edit Member modals, and a **Quick Settle via UPI** banner on Home.
- **Shimmer Effects, Live Counters, Glass Toasts & Quick Presets**: Added `AnimatedCounter`, `ShimmerGlow`, `AnimatedProgressBar`, floating glass `Toast` notifications, and quick amount preset chips (`₹100`–`₹5,000`).
- **Production Android Release v1.3.0 (versionCode 4)**: Compiled and cryptographically verified matching `com.tripmate.app` identity & signing certificate for zero-data-loss in-place updates (`SHA-256: 5895DACC959053BB61C889AF9B74EDF210328546200EE30E576EE0BA45572D89`).

### Fixed
- Fixed Home quick-action buttons (`Add Expense` / `New Group`) layout so both fill the row evenly 50/50.
- Fixed missing `SHOPPING` and `FLIGHTS` categories in Insights and Expenses.
- Fixed dark-mode contrast on Home budget alert cards using theme tokens.
- Fixed `?groupId=` vs `?defaultGroupId=` pre-selection bug when adding an expense from inside a group.

## [1.2.0] - 2026-11-02

### Added
- **Partial Settlement Support**: Enter custom repayment amounts or use quick percentage presets (25%, 50%, 75%, Full) to settle debts incrementally without requiring all-at-once payment.
- **Instant & Confirmation Settlement Modes**: Option to instantly apply payments or send formal confirmation requests requiring recipient verification before updating ledger balances.
- **Debt Reservation Engine**: Atomic reservation of pending debt amounts to mathematically prevent duplicate, overlapping, or exceeding settlement requests.
- **Recipient Decision Controls**: Secure recipient-only action sheet to review, confirm, or reject pending settlement requests with audit activity logging.
- **Production Android Release v1.2.0 (versionCode 3)**: Standalone release APK built and verified with exact package name (`com.tripmate.app`) and identical certificate fingerprint for zero-data-loss in-place updates.
- **Full Test Suite & Validation**: 141 passing tests (40 shared, 4 backend, 97 E2E) and clean TypeScript type checks across all workspaces.

## [1.1.0] - 2026-10-24

### Added
- **Custom Amount-Wise Expense Splitting**: Full support for custom split allocations across members with real-time paise balance validation, visual remaining indicator badges, percentage / shares breakdown, and zero-share member exclusion.
- **Dynamic Group Member Management**: Add members on-the-fly directly by name without invite codes or phone barriers; edit roles, nicknames, and contact info; and safely archive historical transaction participants without corrupting balance audits.
- **Safe Group Deletion & Record Cleanup**: Cascading deletion dialog allowing users to wipe group expenses, splits, and attached documents while strictly safeguarding global user profiles and other groups.
- **WhatsApp Bill Splitting & Settlement Reminders**: One-tap WhatsApp breakdown sharing (`wa.me/` deep linking) with dynamic emoji formatting, amount calculations, and international phone number normalization (E.164 and Indian 10-digit formats).
- **Official Brand App Launcher Icons**: High-resolution branded Android adaptive launcher icons (foreground + background layers) and iOS icons configured from official brand assets.
- **Production Android Build v1.1.0 (versionCode 2)**: Recompiled standalone universal release APK with brand launcher icon, updated manifest, and offline performance optimizations.
- **Comprehensive 97-Test Suite**: 40 shared unit tests, 4 backend financial reconciliation tests, and 53 end-to-end integration tests validating financial invariants and zero-sum balances.

## [1.0.0] - 2026-10-23

### Added
- **100% Offline SQLite Architecture**: On-device database schema using `expo-sqlite` with zero mandatory cloud accounts or external dependencies.
- **Exact Minor-Unit Arithmetic**: Paise-precision calculations across split algorithms preventing IEEE-754 floating-point rounding errors.
- **Greedy Debt Simplification**: `simplifyDebts()` algorithm to reduce multi-party debt networks into the minimum bilateral transfers.
- **10-Sheet Excel Workbook Export**: Comprehensive OpenXML `.xlsx` export featuring executive KPIs, expense ledgers with genuine `=SUM()` formulas, member balance sheets, and receipt indices.
- **Bills & Documents Vault**: Local file vault supporting Camera capture, Image Gallery pick, and PDF attachments isolated per group.
- **Responsive 2×2 Quick-Action Grid**: Redesigned mobile touch targets for Add Expense, Add Member, Excel Export, and Bill Upload.
- **Unified Currency Input**: Horizontally and vertically aligned ₹ currency symbol and amount field with Android `decimal-pad` keypad.
- **Dynamic Theme Engine**: Persistent Light, Dark, and OLED Dark Navy theme modes.
- **Standalone Android Release Build**: Configured Gradle 9 and Kotlin toolchain generating standalone APK for ARM64, ARMv7, x86, and x86_64 architectures.
- **Full Test Suite**: 27 unit & integration tests covering financial calculations, document isolation, and offline persistence, plus 40 Excel & member management E2E tests.
