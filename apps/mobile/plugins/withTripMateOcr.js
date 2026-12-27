const {
  withAndroidManifest,
  withAppBuildGradle,
  withMainApplication,
  withDangerousMod,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Expo Config Plugin for TripMate's bundled on-device Google ML Kit OCR module.
 * Ensures that even if `npx expo prebuild` regenerates `android/`, the required
 * permissions, ML Kit Gradle dependencies, MainApplication registration, and
 * ProGuard keep rules are automatically re-applied.
 */
function withTripMateOcr(config) {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    const hasCamera = manifest['uses-permission'].some(
      (p) => p.$ && p.$['android:name'] === 'android.permission.CAMERA'
    );
    if (!hasCamera) {
      manifest['uses-permission'].push({
        $: { 'android:name': 'android.permission.CAMERA' },
      });
    }

    if (!manifest['uses-feature']) {
      manifest['uses-feature'] = [];
    }
    const hasCameraFeature = manifest['uses-feature'].some(
      (f) => f.$ && f.$['android:name'] === 'android.hardware.camera'
    );
    if (!hasCameraFeature) {
      manifest['uses-feature'].push({
        $: {
          'android:name': 'android.hardware.camera',
          'android:required': 'false',
        },
      });
    }

    // Android 11+ package visibility for One-Click UPI payment intents
    if (!manifest.queries) {
      manifest.queries = [{ intent: [] }];
    }
    if (!manifest.queries[0].intent) {
      manifest.queries[0].intent = [];
    }
    for (const scheme of ['upi', 'tez', 'phonepe', 'paytmmp', 'bhim']) {
      const exists = manifest.queries[0].intent.some((it) =>
        (it.data || []).some((d) => d.$ && d.$['android:scheme'] === scheme)
      );
      if (!exists) {
        manifest.queries[0].intent.push({
          action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
          data: [{ $: { 'android:scheme': scheme } }],
        });
      }
    }
    const application = manifest.application && manifest.application[0];
    if (application) {
      if (!application.service) {
        application.service = [];
      }
      const hasNotifListener = application.service.some(
        (s) => s.$ && s.$['android:name'] === '.notifications.TripMateNotificationListener'
      );
      if (!hasNotifListener) {
        application.service.push({
          $: {
            'android:name': '.notifications.TripMateNotificationListener',
            'android:label': 'TripMate UPI Auto-Capture',
            'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
            'android:exported': 'true',
          },
          'intent-filter': [
            {
              action: [
                {
                  $: {
                    'android:name': 'android.service.notification.NotificationListenerService',
                  },
                },
              ],
            },
          ],
        });
      }
    }
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;
    const deps = [
      'implementation("com.google.mlkit:text-recognition:16.0.1")',
      'implementation("com.google.android.gms:play-services-mlkit-document-scanner:16.0.0")',
      'implementation("androidx.exifinterface:exifinterface:1.4.2")',
    ];
    for (const dep of deps) {
      if (!contents.includes(dep)) {
        contents = contents.replace(
          /dependencies\s*\{/,
          `dependencies {\n    ${dep}`
        );
      }
    }
    cfg.modResults.contents = contents;
    const application = manifest.application && manifest.application[0];
    if (application) {
      if (!application.service) {
        application.service = [];
      }
      const hasNotifListener = application.service.some(
        (s) => s.$ && s.$['android:name'] === '.notifications.TripMateNotificationListener'
      );
      if (!hasNotifListener) {
        application.service.push({
          $: {
            'android:name': '.notifications.TripMateNotificationListener',
            'android:label': 'TripMate UPI Auto-Capture',
            'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
            'android:exported': 'true',
          },
          'intent-filter': [
            {
              action: [
                {
                  $: {
                    'android:name': 'android.service.notification.NotificationListenerService',
                  },
                },
              ],
            },
          ],
        });
      }
    }
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    const importLine = 'import com.tripmate.app.ocr.TripMateOcrPackage';
    const notifImportLine = 'import com.tripmate.app.notifications.TripMateNotificationPackage';
    if (!contents.includes(importLine)) {
      contents = contents.replace(
        /import expo\.modules\.ExpoReactHostFactory/,
        `import expo.modules.ExpoReactHostFactory\n${importLine}`
      );
    }
    if (!contents.includes(notifImportLine)) {
      contents = contents.replace(
        /import com\.tripmate\.app\.ocr\.TripMateOcrPackage/,
        `${importLine}\n${notifImportLine}`
      );
    }
    if (!contents.includes('TripMateOcrPackage()')) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n          add(TripMateOcrPackage())`
      );
    }
    if (!contents.includes('TripMateNotificationPackage()')) {
      contents = contents.replace(
        /add\(TripMateOcrPackage\(\)\)/,
        `add(TripMateOcrPackage())\n          add(TripMateNotificationPackage())`
      );
    }
    cfg.modResults.contents = contents;
    const application = manifest.application && manifest.application[0];
    if (application) {
      if (!application.service) {
        application.service = [];
      }
      const hasNotifListener = application.service.some(
        (s) => s.$ && s.$['android:name'] === '.notifications.TripMateNotificationListener'
      );
      if (!hasNotifListener) {
        application.service.push({
          $: {
            'android:name': '.notifications.TripMateNotificationListener',
            'android:label': 'TripMate UPI Auto-Capture',
            'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
            'android:exported': 'true',
          },
          'intent-filter': [
            {
              action: [
                {
                  $: {
                    'android:name': 'android.service.notification.NotificationListenerService',
                  },
                },
              ],
            },
          ],
        });
      }
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const proguardPath = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      if (fs.existsSync(proguardPath)) {
        let proguard = fs.readFileSync(proguardPath, 'utf8');
        const rules = [
          '-keep class com.tripmate.app.ocr.** { *; }',
          '-keep class com.tripmate.app.notifications.** { *; }',
          '-keep class com.google.mlkit.** { *; }',
          '-keep class com.google.android.gms.vision.** { *; }',
          '-dontwarn com.google.mlkit.**',
        ];
        const missing = rules.filter((r) => !proguard.includes(r));
        if (missing.length > 0) {
          proguard += `\n# TripMate ML Kit OCR\n${missing.join('\n')}\n`;
          fs.writeFileSync(proguardPath, proguard, 'utf8');
        }
      }
      return cfg;
    },
  ]);

  return config;
}

module.exports = withTripMateOcr;
