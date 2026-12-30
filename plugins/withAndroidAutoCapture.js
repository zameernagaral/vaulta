const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const PACKAGE_REGISTRATION_MARKER = '// Vaulta Auto-Capture native package';

function buildListenerServiceKotlin(pkg) {
  return `package ${pkg}

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

class VaultaNotificationListenerService : NotificationListenerService() {

  companion object {
    const val PREFS_NAME = "vaulta_auto_capture"
    const val KEY_ENABLED = "enabled"
    const val KEY_PENDING = "pending_events"
    private const val MAX_PENDING = 100
    private val LOCK = Any()

    private val ALLOWED_PACKAGES = setOf(
      "com.google.android.apps.nbu.paisa.user", // Google Pay
      "com.hdfcbank.payzapp", // HDFC PayZapp
      "com.phonepe.app", // PhonePe
      "net.one97.paytm", // Paytm
      "in.amazon.mShop.android.shopping", // Amazon Pay
      "in.org.npci.upiapp", // BHIM
      "com.dreamplug.androidapp", // CRED
      "money.super.payments", // super.money
      "com.fampay.in", // FamPay
      "com.mobikwik_new", // MobiKwik
      "com.freecharge.android", // Freecharge
      "com.google.android.apps.messaging", // Google Messages (Bank SMS)
      "com.samsung.android.messaging", // Samsung Messages (Bank SMS)
      "com.android.mms", // AOSP Messages
      "com.oneplus.mms", // OnePlus Messages
      "com.miui.sms", // Xiaomi Messages
      "com.truecaller", // Truecaller SMS
      "com.sbi.lotusintouch", // YONO SBI
      "com.sbi.SBIFreedomPlus", // YONO Lite SBI
      "com.snapwork.hdfc", // HDFC Bank
      "com.csam.icici.bank.imobile", // ICICI iMobile
      "com.axis.mobile", // Axis Mobile
      "com.msf.kbank.mobile", // Kotak Bank
      "com.indianbank.indsmart", // Indian Bank IndSMART
      "com.canarabank.mobility", // Canara ai1
      "com.fss.pnbpsp", // PNB One
      "com.bankofbaroda.mconnect", // bob World
      "com.unionbank.ecommerce.mobile.android", // Vyom Union Bank
      "com.idfcfirstbank.optimus", // IDFC FIRST
      "com.jupiter.money", // Jupiter
      "com.epifi.paisa", // Fi Money
      "com.slice.pay", // Slice
    )

    private val AMOUNT_REGEX = Regex("(?:₹|\\\\b(?:rs\\\\.?|inr\\\\.?))\\\\s*[0-9][0-9,]*(?:\\\\.[0-9]{1,2})?", RegexOption.IGNORE_CASE)
    private val SIGNAL_REGEX = Regex(
      "\\\\b(?:paid|sent|debited|deducted|received|credited|deposited|spent|withdrawn|charged|added|loaded|topped[ ]up|payment|cashback|refund|trf|transferred|upi|a/c|acct|account|card|salary|neft|imps|rtgs)\\\\b",
      RegexOption.IGNORE_CASE,
    )
    private val NOISE_REGEX = Regex(
      "\\\\b(?:otp|one[\\\\s-]time\\\\s+password|verification\\\\s+code|login\\\\s+code|win\\\\s+up\\\\s*to|pre-approved\\\\s+loan|apply\\\\s+now)\\\\b",
      RegexOption.IGNORE_CASE,
    )

    fun isPackageEligible(packageName: String): Boolean {
      return ALLOWED_PACKAGES.contains(packageName)
    }

    fun clearPendingEvents(context: Context) {
      synchronized(LOCK) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().remove(KEY_PENDING).apply()
      }
    }

    fun drainPendingJson(context: Context): String {
      synchronized(LOCK) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING, "[]") ?: "[]"
        prefs.edit().putString(KEY_PENDING, "[]").apply()
        return raw
      }
    }

    fun peekPendingCount(context: Context): Int {
      synchronized(LOCK) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING, "[]") ?: "[]"
        return try {
          JSONArray(raw).length()
        } catch (_: Exception) {
          0
        }
      }
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val pkg = sbn.packageName ?: return
    if (pkg == applicationContext.packageName) return

    val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    if (!prefs.getBoolean(KEY_ENABLED, false)) return
    if (!isPackageEligible(pkg)) return

    val notification = sbn.notification ?: return
    if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return
    if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val shortText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val body = if (bigText.length >= shortText.length) bigText else shortText
    val combined = listOf(title, body).filter { it.isNotEmpty() }.joinToString(" — ").take(1000)

    if (combined.isEmpty()) return
    if (NOISE_REGEX.containsMatchIn(combined)) return
    if (!AMOUNT_REGEX.containsMatchIn(combined)) return
    if (!SIGNAL_REGEX.containsMatchIn(combined)) return

    val postedAt = if (sbn.postTime > 0L) sbn.postTime else System.currentTimeMillis()
    val bucket = postedAt / 5000L
    val dedupeKey = "\$pkg|\${title.hashCode()}|\${body.hashCode()}|\$bucket"
    val eventId = "ac_\${postedAt}_\${dedupeKey.hashCode().toUInt()}"

    val eventObj = JSONObject().apply {
      put("id", eventId)
      put("packageName", pkg)
      put("title", title.take(200))
      put("text", body.take(900))
      put("postedAt", postedAt)
      put("dedupeKey", dedupeKey)
    }

    synchronized(LOCK) {
      val currentRaw = prefs.getString(KEY_PENDING, "[]") ?: "[]"
      val arr = try {
        JSONArray(currentRaw)
      } catch (_: Exception) {
        JSONArray()
      }

      for (i in 0 until arr.length()) {
        val existing = arr.optJSONObject(i) ?: continue
        if (existing.optString("dedupeKey") == dedupeKey) return
      }

      arr.put(eventObj)
      val trimmed = if (arr.length() > MAX_PENDING) {
        val next = JSONArray()
        for (i in (arr.length() - MAX_PENDING) until arr.length()) {
          next.put(arr.get(i))
        }
        next
      } else {
        arr
      }
      prefs.edit().putString(KEY_PENDING, trimmed.toString()).apply()
    }

    VaultaAutoCaptureModule.emitLiveEvent(eventObj.toString())
  }
}
`;
}

function buildNativeModuleKotlin(pkg) {
  return `package ${pkg}

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.lang.ref.WeakReference

class VaultaAutoCaptureModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  companion object {
    const val MODULE_NAME = "VaultaAutoCapture"
    const val EVENT_NAME = "VaultaAutoCaptureEvent"
    @Volatile
    private var activeContext: WeakReference<ReactApplicationContext>? = null

    fun emitLiveEvent(payloadJson: String) {
      val ctx = activeContext?.get() ?: return
      if (!ctx.hasActiveReactInstance()) return
      try {
        ctx
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit(EVENT_NAME, payloadJson)
      } catch (_: Exception) {
        // Queue in SharedPreferences already holds this event for next foreground drain.
      }
    }
  }

  init {
    activeContext = WeakReference(reactContext)
  }

  override fun getName(): String = MODULE_NAME

  override fun invalidate() {
    if (activeContext?.get() === reactContext) {
      activeContext = null
    }
    super.invalidate()
  }

  @ReactMethod
  fun isNotificationAccessEnabled(promise: Promise) {
    try {
      val flat = Settings.Secure.getString(
        reactContext.contentResolver,
        "enabled_notification_listeners",
      ) ?: ""
      val expected = ComponentName(reactContext, VaultaNotificationListenerService::class.java)
        .flattenToString()
      val shortExpected = ComponentName(reactContext, VaultaNotificationListenerService::class.java)
        .flattenToShortString()
      val enabled = flat.split(":").any { it == expected || it == shortExpected || it.contains(reactContext.packageName) }
      promise.resolve(enabled)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openNotificationAccessSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_OPEN_SETTINGS", e.message, e)
    }
  }

  @ReactMethod
  fun isCaptureEnabled(promise: Promise) {
    val prefs = reactContext.getSharedPreferences(
      VaultaNotificationListenerService.PREFS_NAME,
      Context.MODE_PRIVATE,
    )
    promise.resolve(prefs.getBoolean(VaultaNotificationListenerService.KEY_ENABLED, false))
  }

  @ReactMethod
  fun setCaptureEnabled(enabled: Boolean, promise: Promise) {
    val prefs = reactContext.getSharedPreferences(
      VaultaNotificationListenerService.PREFS_NAME,
      Context.MODE_PRIVATE,
    )
    prefs.edit().putBoolean(VaultaNotificationListenerService.KEY_ENABLED, enabled).apply()
    promise.resolve(enabled)
  }

  @ReactMethod
  fun drainPendingEvents(promise: Promise) {
    try {
      promise.resolve(VaultaNotificationListenerService.drainPendingJson(reactContext))
    } catch (e: Exception) {
      promise.resolve("[]")
    }
  }

  @ReactMethod
  fun peekPendingCount(promise: Promise) {
    try {
      promise.resolve(VaultaNotificationListenerService.peekPendingCount(reactContext))
    } catch (e: Exception) {
      promise.resolve(0)
    }
  }

  @ReactMethod
  fun clearPendingEvents(promise: Promise) {
    try {
      VaultaNotificationListenerService.clearPendingEvents(reactContext)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for NativeEventEmitter compatibility.
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for NativeEventEmitter compatibility.
  }
}
`;
}

function buildPackageKotlin(pkg) {
  return `package ${pkg}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class VaultaAutoCapturePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(VaultaAutoCaptureModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

function injectMainApplicationPackage(src) {
  if (src.includes(PACKAGE_REGISTRATION_MARKER) || src.includes('VaultaAutoCapturePackage()')) {
    return src;
  }
  const replacement = `PackageList(this).packages.apply {\n              ${PACKAGE_REGISTRATION_MARKER}\n              add(VaultaAutoCapturePackage())`;
  if (/PackageList\(this\)\.packages\.apply\s*\{/.test(src)) {
    return src.replace(/PackageList\(this\)\.packages\.apply\s*\{/, replacement);
  }
  return src;
}

function withAndroidAutoCapture(config) {
  const pkg = config.android?.package || 'com.zameerabdulkalamnagaral.vaulta';

  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const javaDir = path.join(
        mod.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...pkg.split('.'),
      );
      fs.mkdirSync(javaDir, { recursive: true });
      fs.writeFileSync(
        path.join(javaDir, 'VaultaNotificationListenerService.kt'),
        buildListenerServiceKotlin(pkg),
        'utf8',
      );
      fs.writeFileSync(
        path.join(javaDir, 'VaultaAutoCaptureModule.kt'),
        buildNativeModuleKotlin(pkg),
        'utf8',
      );
      fs.writeFileSync(
        path.join(javaDir, 'VaultaAutoCapturePackage.kt'),
        buildPackageKotlin(pkg),
        'utf8',
      );
      return mod;
    },
  ]);

  config = withMainApplication(config, (mod) => {
    if (mod.modResults.language === 'kt') {
      mod.modResults.contents = injectMainApplicationPackage(mod.modResults.contents);
    }
    return mod;
  });

  config = withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (!app) return mod;
    app.service = app.service || [];
    const name = '.VaultaNotificationListenerService';
    if (!app.service.some((s) => s.$?.['android:name'] === name)) {
      app.service.push({
        $: {
          'android:name': name,
          'android:label': 'Vaulta Auto-Capture',
          'android:exported': 'true',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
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
    return mod;
  });

  return config;
}

withAndroidAutoCapture.injectMainApplicationPackage = injectMainApplicationPackage;
withAndroidAutoCapture.buildListenerServiceKotlin = buildListenerServiceKotlin;
withAndroidAutoCapture.buildNativeModuleKotlin = buildNativeModuleKotlin;
withAndroidAutoCapture.buildPackageKotlin = buildPackageKotlin;

module.exports = withAndroidAutoCapture;
