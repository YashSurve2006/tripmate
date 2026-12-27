const fs = require('fs');
const path = require('path');
const https = require('https');
const { execSync } = require('child_process');

function getGitToken() {
  const output = execSync('git credential fill', { input: 'protocol=https\nhost=github.com\n', encoding: 'utf8' });
  const match = output.match(/password=(.+)/);
  if (!match) {
    throw new Error('Could not retrieve GitHub token from git credentials');
  }
  return match[1].trim();
}

async function githubRequest(url, options = {}, data = null) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const reqOptions = {
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      method: options.method || 'GET',
      headers: {
        'User-Agent': 'TripMate-Release-Script',
        'Authorization': `token ${options.token}`,
        'Accept': 'application/vnd.github.v3+json',
        ...(options.headers || {})
      }
    };

    const req = https.request(reqOptions, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            reject(new Error(`GitHub API Error ${res.statusCode}: ${body}`));
          }
        } catch (e) {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(body);
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${body}`));
          }
        }
      });
    });

    req.on('error', reject);

    if (data) {
      if (Buffer.isBuffer(data) || typeof data === 'string') {
        req.write(data);
      } else {
        req.write(JSON.stringify(data));
      }
    }
    req.end();
  });
}

async function uploadAsset(uploadUrlTemplate, filePath, fileName, token) {
  const uploadUrl = uploadUrlTemplate.replace('{?name,label}', `?name=${encodeURIComponent(fileName)}`);
  const parsedUrl = new URL(uploadUrl);
  const fileStat = fs.statSync(filePath);
  const fileSize = fileStat.size;

  console.log(`[Upload] Uploading ${fileName} (${(fileSize / (1024 * 1024)).toFixed(2)} MB)...`);

  return new Promise((resolve, reject) => {
    const reqOptions = {
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'POST',
      headers: {
        'User-Agent': 'TripMate-Release-Script',
        'Authorization': `token ${token}`,
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Length': fileSize
      }
    };

    const req = https.request(reqOptions, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        if (res.statusCode === 201) {
          console.log(`[Upload] Asset uploaded successfully! Status: ${res.statusCode}`);
          resolve(JSON.parse(body));
        } else {
          reject(new Error(`Upload failed with HTTP ${res.statusCode}: ${body}`));
        }
      });
    });

    req.on('error', reject);

    let bytesUploaded = 0;
    let lastLoggedPercent = 0;
    const stream = fs.createReadStream(filePath, { highWaterMark: 1024 * 1024 });
    stream.on('data', chunk => {
      bytesUploaded += chunk.length;
      const percent = Math.floor((bytesUploaded / fileSize) * 100);
      if (percent - lastLoggedPercent >= 10 || percent === 100) {
        console.log(`[Upload Progress] ${percent}% (${(bytesUploaded / (1024 * 1024)).toFixed(1)} / ${(fileSize / (1024 * 1024)).toFixed(1)} MB)`);
        lastLoggedPercent = percent;
      }
    });
    stream.pipe(req);
  });
}

async function main() {
  const token = getGitToken();
  const repo = 'YashSurve2006/tripmate';
  const tag = process.env.RELEASE_TAG || 'v1.4.0';
  const targetCommitish = process.env.RELEASE_BRANCH || 'main';
  const releaseName = 'TripMate v1.4.0 — Smart AI Bill Scanner (On-Device OCR), DB v4 & Enhanced UPI Pay';
  const releaseBody = `## 🚀 TripMate v1.4.0 — Smart AI Bill Scanner (On-Device ML Kit OCR)

Welcome to **TripMate v1.4.0** — introducing **100% offline, on-device Smart Bill Scanning with Google ML Kit OCR**, **Database Schema v4**, and **enhanced One-Click UPI Pay** directly from expenses and balances! Fully backward-compatible with your existing installed app (**zero data loss**).

### ✨ What's New in v1.4.0
- **Smart AI Bill Scanner (Bundled On-Device Google ML Kit OCR)**:
  - Native Android Kotlin module using bundled \`com.google.mlkit:text-recognition:16.0.1\` — runs **100% offline** (~0.5s on device) with zero cloud APIs or mock extraction.
  - **Smart Auto-Scan (Edge Detection)**: Google Play Services ML Kit Document Scanner (\`16.0.0\`) with automatic boundary detection, perspective correction, cropping, and shadow removal.
  - **Live Camera Capture**: Real \`expo-camera\` preview with flash toggle (\`off/on/auto\`), framing guide, capture confirmation, 90° rotation, retake, and permission recovery.
  - **Gallery & PDF Receipt Scanning**: Import \`JPEG/JPG/PNG/WebP\` images or digital **PDF invoices** (offline Android \`PdfRenderer\` up to 3 pages).
  - **Image Quality & Preprocessing**: Real blur (Laplacian variance), brightness, contrast, and resolution checks plus non-destructive enhancement — original receipt image is preserved permanently in \`documentDirectory/receipts/\`.
- **Intelligent Indian Receipt Parser (16 Fields + Confidence Scoring)**:
  - Spatial bounding-box row reconstruction for thermal receipts with separate left/right columns.
  - Extracts Merchant, Grand Total (with ambiguity warnings & ranked candidates), Subtotal, GST, CGST, SGST, IGST, Service Charge, Discount, Round Off, Date (\`DD/MM/YYYY\`, \`DD-MM-YYYY\`, \`DD Mon YYYY\`), Time (12h/24h), Invoice #, Currency (\`₹\`/\`INR\`/\`Rs.\`), GSTIN, Payment Method (\`UPI\`/\`CARD\`/\`CASH\`), auto-suggested category, and individual line items.
  - Never confuses phone numbers, GSTINs, FSSAI numbers, percentages, discounts, \`You Saved\`, \`Cash Tendered\`, or \`Change\` with the payable bill total.
- **Review, Split & Save Flow**:
  - Full-screen pinch-to-zoom receipt preview, editable OCR fields with \`High\` / \`Verify\` / \`Low\` / \`Not found\` badges, searchable SQLite **Group Selector**, explicit **Member Multi-Select** (no auto-select all), exact integer-paise **Equal & Custom Splits**, Final Confirmation modal, duplicate-tap guard, and atomic SQLite rollback.
- **SQLite Upgraded to Schema v4 (Non-Destructive)**:
  - 14 additive OCR columns on \`expenses\` + \`expense_line_items\` table (\`ON DELETE CASCADE\`) + full JSON Backup & Restore support.
- **Enhanced One-Click UPI Pay Everywhere**:
  - Added **\`UPI Pay\`** pill right on **Expense Breakdown** and **\`UPI\`** buttons on every non-payer split row.
  - Updated Group **Balances** buttons to **\`Pay / UPI\`** / **\`Settle / UPI\`**.
  - Added Android 11–16 \`<queries>\` intent visibility (\`upi\`, \`tez\`, \`phonepe\`, \`paytmmp\`, \`bhim\`), direct \`Linking.openURL\` fallback, and fixed member UPI ID pre-fill (\`toId\`).

### 🐛 Fixes
- Fixed pre-existing \`Text strings must be rendered within a <Text> component\` crash on \`GroupCard\`, \`GroupDetailsScreen\`, and \`ExpenseDetailsScreen\` when \`budgetPaise === 0\` or optional text is empty.
- Fixed \`++₹\` double-plus balance sign on \`GroupDetailsScreen\`.
- Fixed Android 3-button navigation bar overlapping bottom content on \`ExpenseDetailsScreen\` and \`ExpenseReviewScreen\`.
- Added thermal OCR trailing decimal typo tolerance (\`400.0e\` → \`400.00\`) verified on live Android 16 hardware (\`I2407\`).

### 📥 Safe Update Instructions (Zero Data Loss)
1. Download **\`TripMate-release.apk\`** (161.9 MB, universal 4-ABI with bundled offline ML Kit model) below.
2. Tap to install over your existing TripMate app — Android prompts **"Update"** and preserves **all** groups, members, expenses, settlements, and uploaded bills via non-destructive migration \`v3 → v4\`.
3. *(Optional extra safety: use **Profile → Export Backup** to save a \`.json\` copy before updating.)*

### 🔒 Binary Verification
- **File Name**: \`TripMate-release.apk\`
- **File Size**: \`169,776,216 bytes (161.9 MB)\`
- **SHA-256**: \`940B4C388E508DE3AC95ED8DB8C14EBBA87A6082489E1D18794A8631D65E4513\`
- **Package Name**: \`com.tripmate.app\`
- **Version Code**: \`5\` *(updates cleanly over v1.3.0 / versionCode 4, v1.2.0 / versionCode 3, and v1.1.0 / versionCode 2)*
- **Version Name**: \`1.4.0\`
- **Signer Cert SHA-256**: \`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c\` *(identical)*
- **ABIs**: \`arm64-v8a\`, \`armeabi-v7a\`, \`x86\`, \`x86_64\`
- **Target OS**: Android 7.0+ (API 24–36)
- **Verified**: **0 TypeScript errors** (\`shared\` & \`mobile\`) • **201/201 executed tests passing** (\`40\` shared + \`97\` E2E + \`64\` OCR parser/split) • **Live Android 16 scan verified**

---
*Built with React Native 0.88 & Expo SDK 58 • Hermes Engine • Bundled Google ML Kit OCR • 100% Offline SQLite v4*`;

  console.log(`[Release] Checking if release ${tag} exists on ${repo}...`);
  let release;
  try {
    release = await githubRequest(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, { token });
    console.log(`[Release] Existing release found (ID: ${release.id})`);
  } catch (err) {
    if (err.message.includes('404')) {
      console.log(`[Release] Release ${tag} does not exist yet. Creating...`);
      release = await githubRequest(`https://api.github.com/repos/${repo}/releases`, {
        method: 'POST',
        token,
        headers: { 'Content-Type': 'application/json' }
      }, {
        tag_name: tag,
        target_commitish: targetCommitish,
        name: releaseName,
        body: releaseBody,
        draft: false,
        prerelease: false
      });
      console.log(`[Release] Created release successfully! ID: ${release.id}`);
    } else {
      throw err;
    }
  }

  const apkPath = path.resolve(__dirname, '..', 'TripMate-release.apk');
  if (!fs.existsSync(apkPath)) {
    throw new Error(`APK not found at ${apkPath}`);
  }

  const existingAsset = (release.assets || []).find(a => a.name === 'TripMate-release.apk');
  if (existingAsset) {
    console.log(`[Release] Existing asset found (ID: ${existingAsset.id}). Deleting to replace with latest build...`);
    await githubRequest(`https://api.github.com/repos/${repo}/releases/assets/${existingAsset.id}`, {
      method: 'DELETE',
      token
    });
    console.log(`[Release] Deleted old asset.`);
  }

  console.log(`[Release] Uploading latest APK to release ${tag}...`);
  const uploaded = await uploadAsset(release.upload_url, apkPath, 'TripMate-release.apk', token);
  console.log(`[Release] Release asset uploaded: ${uploaded.browser_download_url}`);
  console.log(`\n======================================================`);
  console.log(`Release Published Successfully!`);
  console.log(`URL: ${release.html_url}`);
  console.log(`APK Download: ${uploaded.browser_download_url}`);
  console.log(`======================================================\n`);
}

main().catch((err) => {
  console.error('[Release Error]', err);
  process.exit(1);
});
