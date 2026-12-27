package com.tripmate.app.notifications

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.text.TextUtils
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray

class TripMateNotificationModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "TripMateNotification"

  @ReactMethod
  fun isPermissionGranted(promise: Promise) {
    try {
      val flat = Settings.Secure.getString(
        reactContext.contentResolver,
        "enabled_notification_listeners"
      )
      if (!TextUtils.isEmpty(flat)) {
        val myComponent = ComponentName(reactContext, TripMateNotificationListener::class.java)
        val granted = flat.split(":").any { item ->
          val cn = ComponentName.unflattenFromString(item)
          cn != null && cn == myComponent
        }
        promise.resolve(granted)
        return
      }
      promise.resolve(false)
    } catch (e: Exception) {
      promise.reject("NOTIF_PERMISSION_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun openNotificationListenerSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      val activity = reactContext.currentActivity
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        reactContext.startActivity(intent)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("NOTIF_SETTINGS_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun isEnabledPref(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(
        TripMateNotificationListener.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      promise.resolve(prefs.getBoolean(TripMateNotificationListener.KEY_ENABLED, false))
    } catch (e: Exception) {
      promise.reject("NOTIF_PREF_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun setEnabledPref(enabled: Boolean, promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(
        TripMateNotificationListener.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      prefs.edit().putBoolean(TripMateNotificationListener.KEY_ENABLED, enabled).apply()
      promise.resolve(enabled)
    } catch (e: Exception) {
      promise.reject("NOTIF_PREF_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun drainCapturedNotifications(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(
        TripMateNotificationListener.PREFS_NAME,
        Context.MODE_PRIVATE
      )
      val raw = prefs.getString(TripMateNotificationListener.KEY_BUFFER, "[]") ?: "[]"
      val arr = JSONArray(raw)
      val result = Arguments.createArray()

      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val map = Arguments.createMap().apply {
          putString("id", obj.optString("id", ""))
          putString("packageName", obj.optString("packageName", ""))
          putString("title", obj.optString("title", ""))
          putString("text", obj.optString("text", ""))
          putDouble("postedAt", obj.optLong("postedAt", System.currentTimeMillis()).toDouble())
        }
        result.pushMap(map)
      }

      prefs.edit().putString(TripMateNotificationListener.KEY_BUFFER, "[]").apply()
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("NOTIF_DRAIN_ERROR", e.message, e)
    }
  }
}
