const { withMainActivity } = require('expo/config-plugins');

const MARKER = '// Vaulta FLAG_SECURE privacy protection';

function injectFlagSecure(src) {
  if (src.includes(MARKER)) return src;
  return src.replace(
    /super\.onCreate\(([^)]*)\)/,
    `super.onCreate($1)\n    ${MARKER}\n    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)`,
  );
}

module.exports = function withAndroidFlagSecure(config) {
  return withMainActivity(config, (mod) => {
    if (mod.modResults.language === 'kt') {
      mod.modResults.contents = injectFlagSecure(mod.modResults.contents);
    }
    return mod;
  });
};
