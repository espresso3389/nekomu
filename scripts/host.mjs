// Build the desktop app (Windows .exe/.msix or macOS .app/.dmg).
// The cats (scripts/lab.mjs, then scripts/bake.mjs) and the settings page
// (scripts/desktop.mjs) come first.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { cp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import './pets.mjs';

const execFileAsync = promisify(execFile);
const root = new URL('../', import.meta.url);
const path = (name) => fileURLToPath(new URL(name, root));
const run = (file, args, quiet) => execFileSync(file, args, { stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit'] });

// A release takes its version from the tag.
const version = (process.env.NEKOMU_VERSION || JSON.parse(await readFile(path('package.json'), 'utf8')).version).replace(/-.*/, '');
if (!/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(version) || version.split('.').some(n => Number(n) > 65535))
  throw new Error('Not a release version: ' + version);

if (process.platform === 'darwin') {
  // Match LSMinimumSystemVersion even when the build runs on a newer Mac.
  const target = 'arm64-apple-macosx13.0';
  const out = 'dist/desktop/macos/';
  const build = path(out + 'build');
  const objDir = build + '/obj';
  await mkdir(objDir, { recursive: true });

  const coreNames = ['cat', 'desktop', 'groom', 'hold', 'leap', 'mesh', 'painter', 'perch', 'pets', 'play', 'rest', 'scruff', 'stage', 'wardrobe'];
  const cppSources = [
    ...coreNames.map((n) => [path(`core/${n}.cpp`), `${objDir}/${n}.o`]),
    [path('desktop/macos/bridge.cpp'), `${objDir}/bridge.o`],
  ];
  await Promise.all(cppSources.map(async ([src, obj]) => {
    await execFileAsync('clang++', [
      '-target', target, '-std=c++20', '-O2', '-c', src, '-o', obj,
      '-I' + path('core'), '-I' + path('dist/core'), '-I' + path('desktop/macos'),
      '-Wall', '-Wextra', '-Wno-unused-parameter', '-Wno-missing-field-initializers',
    ]);
  }));
  const coreLib = `${build}/libnekomu_core.a`;
  run('ar', ['rcs', coreLib, ...cppSources.map(([, obj]) => obj)], true);

  const swiftFiles = ['Desk', 'Home', 'MacUpdate', 'MetalGpu', 'Motion', 'Overlay', 'Screen', 'Settings', 'Updates', 'Visitors', 'main']
    .map((n) => path(`desktop/macos/${n}.swift`));
  const app = path(out + 'NekomuPerch.app');
  const macosDir = `${app}/Contents/MacOS`;
  const resDir = `${app}/Contents/Resources`;
  await rm(app, { recursive: true, force: true });
  await mkdir(macosDir, { recursive: true });
  await mkdir(resDir, { recursive: true });

  run('swiftc', [
    '-target', target, '-O',
    '-import-objc-header', path('desktop/macos/bridge.h'),
    ...swiftFiles,
    coreLib, '-lc++',
    '-framework', 'AppKit',
    '-framework', 'CoreGraphics',
    '-framework', 'CoreVideo',
    '-framework', 'CryptoKit',
    '-framework', 'Foundation',
    '-framework', 'IOSurface',
    '-framework', 'Metal',
    '-framework', 'QuartzCore',
    '-framework', 'Security',
    '-framework', 'ServiceManagement',
    '-framework', 'WebKit',
    '-o', `${macosDir}/NekomuPerch`,
  ]);

  const plist = (await readFile(path('desktop/macos/Info.plist.in'), 'utf8')).replaceAll('@APP_VERSION@', version);
  await writeFile(`${app}/Contents/Info.plist`, plist);
  await cp(path('dist/core/scene.bin'), `${resDir}/scene.bin`);
  await cp(path('dist/desktop/settings.html'), `${resDir}/settings.html`);

  // Generate .icns and menu bar icon from desktop/windows/assets/app.png.
  const srcPng = path('desktop/windows/assets/app.png');
  if (existsSync(srcPng)) {
    const iconset = path(out + 'build/nekomu.iconset');
    await rm(iconset, { recursive: true, force: true });
    await mkdir(iconset, { recursive: true });
    for (const [name, px] of [
      ['icon_16x16.png', 16], ['icon_16x16@2x.png', 32],
      ['icon_32x32.png', 32], ['icon_32x32@2x.png', 64],
      ['icon_128x128.png', 128], ['icon_128x128@2x.png', 256],
      ['icon_256x256.png', 256],
    ]) {
      run('sips', ['-z', String(px), String(px), srcPng, '--out', `${iconset}/${name}`], true);
    }
    run('iconutil', ['-c', 'icns', iconset, '-o', `${resDir}/nekomu.icns`], true);
  }

  run('codesign', ['--force', '--deep', '--sign', process.env.NEKOMU_MAC_SIGN || '-', app], true);
  console.log(`Built ${out}NekomuPerch.app`);

  if (process.argv.includes('--dmg')) {
    const dmg = path(out + 'nekomu.dmg');
    const staging = path(out + 'build/dmg-staging');
    await rm(dmg, { force: true });
    await rm(staging, { recursive: true, force: true });
    await mkdir(staging, { recursive: true });
    run('cp', ['-R', app, `${staging}/NekomuPerch.app`], true);
    await symlink('/Applications', `${staging}/Applications`);
    run('hdiutil', ['create', '-volname', 'nekomu', '-srcfolder', staging, '-ov', '-format', 'UDZO', dmg], true);
    console.log(`Built ${out}nekomu.dmg ${version}`);
  }
  process.exit(0);
}

const arch = process.argv.includes('--arm64') ? 'arm64' : 'x64';
const out = `dist/desktop/${arch}/`;

run('cmake', ['-S', path('desktop/windows'), '-B', path(out + 'build'), '-A', arch, '-DAPP_VERSION=' + version], true);
run('cmake', ['--build', path(out + 'build'), '--config', 'Release', '--', '-v:minimal', '-nologo']);
await cp(path(out + 'build/Release/NekomuPerch.exe'), path(out + 'NekomuPerch.exe'));
console.log(`Built ${out}NekomuPerch.exe`);

if (process.argv.includes('--msix')) {
  // A certificate to sign with, or one made here that is only good for trying
  // out the installer. The publisher has to match the subject of the certificate.
  // With only the publisher given, the package is left for someone else to sign.
  const own = process.env.NEKOMU_PFX;
  const publisher = process.env.NEKOMU_PUBLISHER || (own ? '' : 'CN=nekomu test');
  const unsigned = !own && !!process.env.NEKOMU_PUBLISHER;
  if (!publisher) throw new Error('Set NEKOMU_PUBLISHER to the subject of the certificate in NEKOMU_PFX');
  const pfx = own ?? path('dist/desktop/nekomu-test.pfx'), password = own ? process.env.NEKOMU_PFX_PASSWORD ?? '' : 'nekomu';
  if (!own && !unsigned && !existsSync(pfx)) makeTestCertificate(publisher, pfx, password);

  const layout = path(out + 'package/');
  await rm(layout, { recursive: true, force: true });
  await mkdir(layout, { recursive: true });
  const escape = (text) => text.replace(/[&"<]/g, (s) => `&#${s.charCodeAt()};`);
  const fields = { publisher: escape(publisher), name: escape(process.env.NEKOMU_PUBLISHER_NAME || 'nekomu'), version: version + '.0', arch };
  await writeFile(layout + 'AppxManifest.xml',
    (await readFile(path('desktop/windows/AppxManifest.xml'), 'utf8')).replace(/\{(\w+)\}/g, (_, key) => fields[key]));
  await cp(path(out + 'NekomuPerch.exe'), layout + 'NekomuPerch.exe');
  await cp(path('desktop/windows/assets'), layout + 'assets', { recursive: true });
  await cp(path('LICENSE'), layout + 'LICENSE.txt');
  await cp(path(out + 'build/_deps/webview2-src/LICENSE.txt'), layout + 'WebView2-LICENSE.txt');

  const file = arch === 'arm64' ? 'nekomu-arm64.msix' : 'nekomu.msix';
  const installer = path(out + file);
  run(kit('makeappx.exe'), ['pack', '/o', '/d', layout, '/p', installer], true);
  if (!unsigned) {
    const stamp = own ? ['/tr', 'http://timestamp.digicert.com', '/td', 'SHA256'] : [];
    run(kit('signtool.exe'), ['sign', '/q', '/fd', 'SHA256', '/f', pfx, '/p', password, ...stamp, installer]);
  }
  console.log(`Built ${out}${file} ${version}, ${unsigned ? 'unsigned, for' : 'signed by'} ${publisher}`);
}

function kit(tool) {
  const base = 'C:/Program Files (x86)/Windows Kits/10/bin/';
  const found = readdirSync(base).filter((v) => existsSync(`${base}${v}/x64/${tool}`))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  if (!found) throw new Error(tool + ' not found. Install the Windows SDK.');
  return `${base}${found}/x64/${tool}`;
}

// Made in memory. Nothing is added to a certificate store.
function makeTestCertificate(subject, file, password) {
  run('powershell', ['-NoProfile', '-Command', `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Core
    $x = 'System.Security.Cryptography.X509Certificates.'
    $rsa = New-Object System.Security.Cryptography.RSACng 3072
    $request = New-Object ($x + 'CertificateRequest') -ArgumentList '${subject}', $rsa, ([System.Security.Cryptography.HashAlgorithmName]::SHA256), ([System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $uses = New-Object System.Security.Cryptography.OidCollection
    [void]$uses.Add((New-Object System.Security.Cryptography.Oid '1.3.6.1.5.5.7.3.3'))
    $request.CertificateExtensions.Add((New-Object ($x + 'X509EnhancedKeyUsageExtension') -ArgumentList $uses, $true))
    $request.CertificateExtensions.Add((New-Object ($x + 'X509BasicConstraintsExtension') -ArgumentList $false, $false, 0, $true))
    $request.CertificateExtensions.Add((New-Object ($x + 'X509KeyUsageExtension') -ArgumentList 'DigitalSignature', $true))
    $made = $request.CreateSelfSigned([DateTimeOffset]::Now.AddDays(-1), [DateTimeOffset]::Now.AddYears(1))
    [IO.File]::WriteAllBytes('${file}', $made.Export('Pfx', '${password}'))
    [IO.File]::WriteAllBytes('${file.replace(/pfx$/, 'cer')}', $made.Export('Cert'))`]);
}
