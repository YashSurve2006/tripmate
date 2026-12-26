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
  const tag = process.env.RELEASE_TAG || 'v1.3.0';
  const targetCommitish = process.env.RELEASE_BRANCH || 'main';
  const releaseName = 'TripMate v1.3.0 — UI/UX Overhaul, Glassmorphism, UPI Pay & DB v3';
  const releaseBody = `## 🚀 TripMate v1.3.0 — Production Android Release

Welcome to **TripMate v1.3.0** — the biggest visual, usability, and engineering upgrade yet! Fully backward-compatible with your existing installed app (**zero data loss**).

### ✨ What's New in v1.3.0
- **Balanced Slate Blue Dark Theme & Glassmorphism**: Comfort-tuned dark palette (\`#192231\` / \`#222E42\` / \`#60A5FA\`), frosted \`GlassCard\` surfaces, floating glass pill bottom tab bar, and animated drifting ambient orbs.
- **iOS-Style Fluid Animations & Glass Toasts**: Spring-physics \`FadeSlideIn\`, \`ScalePressable\`, \`PulseDot\`, \`AnimatedCounter\`, \`AnimatedProgressBar\`, metallic \`ShimmerGlow\`, native iOS screen transitions, and floating frosted Toast notifications.
- **One-Click UPI Pay (\`upi://pay\`)**: Redirect directly into **Google Pay, PhonePe, Paytm, BHIM**, or any UPI app with exact partial amount, payee UPI ID, and trip note pre-filled. Save friend UPI IDs when adding or editing members, plus a **Quick Settle via UPI** card on Home.
- **Reframed Insights & Analytics**: Date-range (\`7 Days\`, \`This Month\`, \`Last Month\`, \`All Time\`) & group filters, gradient hero card, 3-column glass KPI strip, interactive **Spending Trend** bar chart, **Category Distribution** stacked chart, **Spend by Group** bars, and **Top Contributors** leaderboard.
- **Styled 10-Sheet Excel Export (\`xlsx-js-style\`)**: Colored sheet headers, merged Executive Summary banner, zebra rows, thin borders, \`#,##0.00\` currency formatting, bold \`=SUM()\` totals, and automatic green/amber/red status pills.
- **Full Edit Expense & Two-Way Bill Linking**: Edit any expense transactionally, attach bills directly inside Expense Details, safely unlink receipts without deleting files, and jump seamlessly between Bills and Expenses.
- **One-Tap JSON Backup & Restore**: Export a full snapshot of your SQLite database as \`.json\` and safely merge-restore it anytime without deleting existing records.
- **Database Upgraded to Schema v3 (Non-Destructive)**: Proper \`PRAGMA user_version\` + \`schema_migrations\` tracking, \`WAL\` journal mode, \`foreign_keys = ON\`, **17 performance indexes**, and additive audit/UPI columns (\`rejected_at\`, \`payment_method\`, \`reference_id\`, \`updated_at\`).
- **Faster UX & Quality**: Quick amount preset chips (₹100–₹5,000), live search & category filters on Groups & Expenses, Edit Profile modal, persisted Base Currency, dynamic version display, and \`useFocusEffect\` auto-refresh across all screens.
- **Verified**: **0 TypeScript errors** across mobile/backend/shared & **141/141 tests passing**.

### 📥 Safe Update Instructions (Zero Data Loss)
1. Download **\`TripMate-release.apk\`** (99.6 MB) below.
2. Tap to install over your existing TripMate app — Android prompts **"Update"** and preserves **all** groups, members, expenses, settlements, and uploaded bills.
3. *(Optional extra safety: use **Profile → Export Backup** to save a \`.json\` copy before updating.)*

### 🔒 Binary Verification
- **File Name**: \`TripMate-release.apk\`
- **File Size**: \`104,411,935 bytes (99.6 MB)\`
- **SHA-256**: \`5895DACC959053BB61C889AF9B74EDF210328546200EE30E576EE0BA45572D89\`
- **Package Name**: \`com.tripmate.app\`
- **Version Code**: \`4\` *(updates cleanly over v1.2.0 / versionCode 3 and v1.1.0 / versionCode 2)*
- **Version Name**: \`1.3.0\`
- **Signer Cert SHA-256**: \`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c\` *(identical)*
- **Target OS**: Android 8.0+ (API 26–36)

---
*Built with React Native 0.88 & Expo SDK 58 • Hermes Engine • 100% Offline SQLite v3*`;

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
