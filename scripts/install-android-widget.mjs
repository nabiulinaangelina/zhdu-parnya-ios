import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const androidRoot = path.join(root, 'android');
const config = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
const appId = config.appId;
const appName = config.appName;
const appNameXml = String(appName || 'Жду парня')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;');
const appNameAttribute = appNameXml.replaceAll('"', '&quot;');
const app = path.join(androidRoot, 'app', 'src', 'main');
const javaDir = path.join(app, 'java', ...appId.split('.'));

if (!fs.existsSync(path.join(app, 'AndroidManifest.xml'))) {
  throw new Error('Android-проект ещё не создан. Сначала выполните npx cap add android.');
}

fs.mkdirSync(javaDir, { recursive: true });
for (const file of ['CountdownWidgetPlugin.java', 'CountdownWidgetProvider.java']) {
  fs.copyFileSync(path.join(root, 'android-widget', file), path.join(javaDir, file));
}

const resources = [
  ['countdown_widget.xml', 'res/layout/countdown_widget.xml'],
  ['widget_background.xml', 'res/drawable/widget_background.xml'],
  ['countdown_widget_info.xml', 'res/xml/countdown_widget_info.xml'],
  ['widget_strings.xml', 'res/values/widget_strings.xml'],
];
for (const [source, target] of resources) {
  const destination = path.join(app, target);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, 'android-widget', source), destination);
}

const mainActivity = `package ${appId};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CountdownWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
fs.writeFileSync(path.join(javaDir, 'MainActivity.java'), mainActivity);

const manifestPath = path.join(app, 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
const permissions = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];
const missingPermissions = permissions
  .filter((permission) => !manifest.includes(`android:name="${permission}"`))
  .map((permission) => `    <uses-permission android:name="${permission}" />`);
if (missingPermissions.length) {
  const applicationIndex = manifest.indexOf('<application');
  if (applicationIndex < 0) throw new Error('В AndroidManifest.xml не найден тег application.');
  manifest = manifest.slice(0, applicationIndex) + missingPermissions.join('\n') + '\n' + manifest.slice(applicationIndex);
}

if (!manifest.includes('CountdownWidgetProvider')) {
  const receiver = `        <receiver
            android:name="${appId}.CountdownWidgetProvider"
            android:exported="true"
            android:label="@string/widget_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/countdown_widget_info" />
        </receiver>
`;
  if (!manifest.includes('</application>')) throw new Error('В AndroidManifest.xml не найден закрывающий тег application.');
  manifest = manifest.replace('</application>', `${receiver}    </application>`);
}

const applicationTag = manifest.match(/<application\b[^>]*>/);
if (!applicationTag) throw new Error('В AndroidManifest.xml не найден тег application.');
function setLiteralAndroidLabel(tag) {
  return tag
    .replace(/\s+android:label=(?:"[^"]*"|'[^']*')/, '')
    .replace(/>$/, ` android:label="${appNameAttribute}">`);
}
const updatedApplicationTag = setLiteralAndroidLabel(applicationTag[0]);
manifest = manifest.replace(applicationTag[0], updatedApplicationTag);

const launcherActivity = [...manifest.matchAll(/<activity\b[^>]*>[\s\S]*?<\/activity>/g)]
  .map((match) => match[0])
  .find((block) => {
    const openingTag = block.match(/<activity\b[^>]*>/)?.[0] || '';
    return /android:name\s*=\s*["'][^"']*\.MainActivity["']/.test(openingTag)
      && /android\.intent\.action\.MAIN/.test(block)
      && /android\.intent\.category\.LAUNCHER/.test(block);
  });
if (!launcherActivity) {
  throw new Error('Не найдена MainActivity с фильтром MAIN/LAUNCHER в AndroidManifest.xml.');
}
const launcherActivityTag = launcherActivity.match(/<activity\b[^>]*>/)[0];
const updatedLauncherActivity = launcherActivity.replace(
  launcherActivityTag,
  setLiteralAndroidLabel(launcherActivityTag),
);
manifest = manifest.replace(launcherActivity, updatedLauncherActivity);
fs.writeFileSync(manifestPath, manifest);

const valuesRoot = path.join(app, 'res');
fs.mkdirSync(path.join(valuesRoot, 'values'), { recursive: true });
const valuesDirectories = fs.readdirSync(valuesRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^values(?:-|$)/.test(entry.name))
  .map((entry) => path.join(valuesRoot, entry.name));
const baseStringsPath = path.join(valuesRoot, 'values', 'strings.xml');
if (!valuesDirectories.includes(path.join(valuesRoot, 'values'))) {
  valuesDirectories.push(path.join(valuesRoot, 'values'));
}
const displayNameStrings = [
  { name: 'app_name', value: `<string name="app_name">${appNameXml}</string>` },
  { name: 'title_activity_main', value: `<string name="title_activity_main">${appNameXml}</string>` },
];
for (const directory of valuesDirectories) {
  const stringsPath = path.join(directory, 'strings.xml');
  if (!fs.existsSync(stringsPath) && stringsPath !== baseStringsPath) continue;
  let strings = fs.existsSync(stringsPath)
    ? fs.readFileSync(stringsPath, 'utf8')
    : '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n';
  for (const { name, value } of displayNameStrings) {
    const existingString = new RegExp(`<string\\s+name="${name}"[^>]*>[\\s\\S]*?<\\/string>`);
    if (existingString.test(strings)) {
      strings = strings.replace(existingString, value);
    } else if (strings.includes('</resources>')) {
      strings = strings.replace('</resources>', `    ${value}\n</resources>`);
    } else {
      throw new Error(`В ${stringsPath} не найден тег resources.`);
    }
  }
  fs.writeFileSync(stringsPath, strings);
}
console.log(`Подключён виджет; application и launcher activity: ${config.appName || 'Жду парня'}.`);
