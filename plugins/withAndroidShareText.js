const { withMainActivity } = require('expo/config-plugins');

const MARKER = '// Vaulta ACTION_SEND text/plain bridge';

const HELPER_METHOD = `
  ${MARKER}
  private fun rewriteSharedTextIntent(incoming: android.content.Intent?) {
    if (incoming?.action != android.content.Intent.ACTION_SEND) return
    if (incoming.type?.startsWith("text/plain") != true) return
    val shared = incoming.getStringExtra(android.content.Intent.EXTRA_TEXT)?.trim() ?: return
    if (shared.isEmpty()) return
    val clipped = if (shared.length > 1000) shared.substring(0, 1000) else shared
    incoming.action = android.content.Intent.ACTION_VIEW
    incoming.data = android.net.Uri.parse("vaulta://upi-quick-fill?text=" + android.net.Uri.encode(clipped))
  }
`;

function injectShareBridge(src) {
  if (src.includes(MARKER)) return src;
  let out = src;

  // Rewrite incoming ACTION_SEND before super.onCreate so Linking.getInitialURL sees vaulta://
  out = out.replace(
    /super\.onCreate\(/,
    'rewriteSharedTextIntent(intent)\n    super.onCreate(',
  );

  // Also rewrite onNewIntent for warm-start shares when Vaulta is already running.
  if (/override fun onNewIntent\(/.test(out)) {
    out = out.replace(
      /(override fun onNewIntent\(\s*intent:\s*android\.content\.Intent\??\s*\)\s*\{|override fun onNewIntent\(\s*intent:\s*Intent\??\s*\)\s*\{)/,
      '$1\n    rewriteSharedTextIntent(intent)',
    );
  } else {
    out = out.replace(
      /\n\}\s*$/,
      `\n  override fun onNewIntent(intent: android.content.Intent) {\n    rewriteSharedTextIntent(intent)\n    super.onNewIntent(intent)\n  }\n${HELPER_METHOD}\n}\n`,
    );
    return out;
  }

  out = out.replace(/\n\}\s*$/, `\n${HELPER_METHOD}\n}\n`);
  return out;
}

module.exports = function withAndroidShareText(config) {
  return withMainActivity(config, (mod) => {
    if (mod.modResults.language === 'kt') {
      mod.modResults.contents = injectShareBridge(mod.modResults.contents);
    }
    return mod;
  });
};
