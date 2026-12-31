const fs = require('node:fs');
const path = require('node:path');

const {
  createRunOncePlugin,
  withAndroidManifest,
  withDangerousMod,
  withMainActivity,
} = require('expo/config-plugins');

const RINGTONE_SRC_RELATIVE = path.join('assets', 'sounds', 'ringtone.wav');
const RINGTONE_RES_NAME = 'ringtone.wav';

function withLockScreenManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const application = cfg.modResults.manifest.application?.[0];
    const activities = application?.activity ?? [];
    const mainActivity = activities.find(
      (activity) =>
        activity.$?.['android:name'] === '.MainActivity' ||
        activity.$?.['android:name']?.endsWith('.MainActivity'),
    );

    if (mainActivity) {
      mainActivity.$['android:showWhenLocked'] = 'true';
      mainActivity.$['android:turnScreenOn'] = 'true';
    }

    return cfg;
  });
}

function withRingtoneResource(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const src = path.join(cfg.modRequest.projectRoot, RINGTONE_SRC_RELATIVE);
      const rawDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'raw',
      );
      const dest = path.join(rawDir, RINGTONE_RES_NAME);

      if (fs.existsSync(src)) {
        fs.mkdirSync(rawDir, { recursive: true });
        fs.copyFileSync(src, dest);
      }
      return cfg;
    },
  ]);
}

function withLockScreenMainActivity(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      return cfg;
    }

    let contents = cfg.modResults.contents;
    if (contents.includes('setShowWhenLocked(true)')) {
      return cfg;
    }

    const importsToAdd = [
      'import android.app.KeyguardManager',
      'import android.os.Build',
      'import android.view.WindowManager',
    ];
    for (const imp of importsToAdd) {
      if (!contents.includes(imp)) {
        contents = contents.replace(/(package [^\n]+\n)/, `$1\n${imp}\n`);
      }
    }

    const lockScreenSnippet = `    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
      val keyguardManager = getSystemService(KeyguardManager::class.java)
      keyguardManager?.requestDismissKeyguard(this, null)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      )
    }
`;

    if (/super\.onCreate\([^)]*\)/.test(contents)) {
      contents = contents.replace(
        /(super\.onCreate\([^)]*\)\s*\n)/,
        `$1${lockScreenSnippet}`,
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
}

function withIncomingCallAndroid(config) {
  let next = withLockScreenManifest(config);
  next = withRingtoneResource(next);
  next = withLockScreenMainActivity(next);
  return next;
}

module.exports = createRunOncePlugin(
  withIncomingCallAndroid,
  'with-incoming-call-android',
  '1.0.0',
);
