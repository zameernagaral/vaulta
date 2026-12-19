const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const WIDGET_LAYOUT = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/vaulta_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#0B0E14"
    android:gravity="center_vertical"
    android:orientation="vertical"
    android:padding="14dp">

    <TextView
        android:id="@+id/vaulta_widget_brand"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="VAULTA"
        android:textColor="#D4AF37"
        android:textSize="11sp"
        android:textStyle="bold" />

    <TextView
        android:id="@+id/vaulta_widget_title"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:text="Safe to spend today"
        android:textColor="#F5F3EE"
        android:textSize="15sp"
        android:textStyle="bold" />

    <TextView
        android:id="@+id/vaulta_widget_cta"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:background="#D4AF37"
        android:paddingLeft="12dp"
        android:paddingTop="6dp"
        android:paddingRight="12dp"
        android:paddingBottom="6dp"
        android:text="+ Quick Add"
        android:textColor="#0B0E14"
        android:textSize="12sp"
        android:textStyle="bold" />
</LinearLayout>
`;

const WIDGET_INFO = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:initialLayout="@layout/vaulta_widget"
    android:minWidth="180dp"
    android:minHeight="84dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="3"
    android:targetCellHeight="1"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`;

function buildProviderKotlin(pkg) {
  return `package ${pkg}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

class VaultaWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray,
  ) {
    for (widgetId in appWidgetIds) {
      val views = RemoteViews(context.packageName, R.layout.vaulta_widget)
      val quickAdd = Intent(
        Intent.ACTION_VIEW,
        Uri.parse("vaulta://quick-add?type=expense&source=shortcut"),
      ).apply {
        setPackage(context.packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pending = PendingIntent.getActivity(
        context,
        widgetId,
        quickAdd,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      views.setOnClickPendingIntent(R.id.vaulta_widget_root, pending)
      views.setOnClickPendingIntent(R.id.vaulta_widget_cta, pending)
      appWidgetManager.updateAppWidget(widgetId, views)
    }
  }
}
`;
}

module.exports = function withAndroidWidget(config) {
  const pkg = config.android?.package || 'com.zameerabdulkalamnagaral.vaulta';

  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const mainDir = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main');
      const layoutDir = path.join(mainDir, 'res', 'layout');
      const xmlDir = path.join(mainDir, 'res', 'xml');
      const javaDir = path.join(mainDir, 'java', ...pkg.split('.'));

      fs.mkdirSync(layoutDir, { recursive: true });
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.mkdirSync(javaDir, { recursive: true });

      fs.writeFileSync(path.join(layoutDir, 'vaulta_widget.xml'), WIDGET_LAYOUT, 'utf8');
      fs.writeFileSync(path.join(xmlDir, 'vaulta_widget_info.xml'), WIDGET_INFO, 'utf8');
      fs.writeFileSync(path.join(javaDir, 'VaultaWidgetProvider.kt'), buildProviderKotlin(pkg), 'utf8');
      return mod;
    },
  ]);

  config = withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (!app) return mod;
    app.receiver = app.receiver || [];
    const name = '.VaultaWidgetProvider';
    if (!app.receiver.some((r) => r.$?.['android:name'] === name)) {
      app.receiver.push({
        $: {
          'android:name': name,
          'android:exported': 'true',
          'android:label': 'Vaulta Quick Add',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/vaulta_widget_info',
            },
          },
        ],
      });
    }
    return mod;
  });

  return config;
};
