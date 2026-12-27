package com.tripmate.app.notifications

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * 100% On-Device, Opt-In UPI / Bank Debit Notification Listener.
 * - Disabled by default until the user explicitly enables it in TripMate Profile.
 * - Never performs network calls. Everything stays in app-private SharedPreferences
 *   until drained locally into SQLite by TripMate's JS engine.
 */
class TripMateNotificationListener : NotificationListenerService() {

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return

    val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    if (!prefs.getBoolean(KEY_ENABLED, false)) return

    val pkg = sbn.packageName ?: return
    if (pkg == applicationContext.packageName) return

    val extras = sbn.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val body = if (bigText.length >= text.length) bigText else text

    if (title.isEmpty() && body.isEmpty()) return

    val combinedLower = "$title $body".lowercase()
    val isKnownSource = KNOWN_PAYMENT_PACKAGES.any { pkg.contains(it, ignoreCase = true) }
    val hasDebitSignal =
      (combinedLower.contains("debited") ||
        combinedLower.contains("paid") ||
        combinedLower.contains("sent") ||
        combinedLower.contains("spent") ||
        combinedLower.contains("purchase")) &&
        (combinedLower.contains("rs") ||
          combinedLower.contains("inr") ||
          combinedLower.contains("₹") ||
          combinedLower.contains("upi"))

    if (!isKnownSource && !hasDebitSignal) return

    // Quick local ignore for OTP / login verification messages
    if (combinedLower.contains("otp") || combinedLower.contains("one time password")) return

    try {
      val existingRaw = prefs.getString(KEY_BUFFER, "[]") ?: "[]"
      val queue = JSONArray(existingRaw)

      val item = JSONObject().apply {
        put("id", "${pkg}_${sbn.id}_${sbn.postTime}")
        put("packageName", pkg)
        put("title", title)
        put("text", body)
        put("postedAt", sbn.postTime)
      }
      queue.put(item)

      // Cap local buffer at 50 items to keep SharedPreferences tiny
      val trimmed = JSONArray()
      val start = if (queue.length() > MAX_BUFFER_SIZE) queue.length() - MAX_BUFFER_SIZE else 0
      for (i in start until queue.length()) {
        trimmed.put(queue.get(i))
      }

      prefs.edit().putString(KEY_BUFFER, trimmed.toString()).apply()
    } catch (_: Exception) {
      // Never crash the system notification listener
    }
  }

  companion object {
    const val PREFS_NAME = "tripmate_notif_capture"
    const val KEY_ENABLED = "enabled"
    const val KEY_BUFFER = "buffered_notifications"
    const val MAX_BUFFER_SIZE = 50

    private val KNOWN_PAYMENT_PACKAGES = listOf(
      "com.google.android.apps.nbu.paisa.user", // Google Pay
      "com.phonepe.app",                        // PhonePe
      "net.one97.paytm",                        // Paytm
      "in.org.npci.upiapp",                     // BHIM
      "com.infrasoft.dnsbank",                  // BHIM DNS Pay (DNS Bank)
      "com.snapwork.hdfc",                      // HDFC
      "com.csam.icici.bank.imobile",            // ICICI iMobile
      "com.sbi.lotusintouch",                   // SBI YONO
      "com.axis.mobile",                        // Axis
      "com.msf.kbank.mobile",                   // Kotak
      "com.google.android.apps.messaging",      // Google Messages (SMS)
      "com.android.mms",                        // System SMS
      "com.samsung.android.messaging",          // Samsung SMS
      "com.vivo.message"                        // Vivo/iQOO SMS
    )
  }
}
