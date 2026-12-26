# Changelog

All notable changes to the TripMate project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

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
