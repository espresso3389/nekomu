// Build the Windows app, and with --msix its installer. Needs CMake and Visual
// Studio with the C++ workload. The cats (scripts/lab.mjs, then scripts/bake.mjs)
// and the settings page (scripts/desktop.mjs) come first.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import './pets.mjs';

const root = new URL('../', import.meta.url);
const path = (name) => fileURLToPath(new URL(name, root));
const run = (file, args, quiet) => execFileSync(file, args, { stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit'] });
const arch = process.argv.includes('--arm64') ? 'arm64' : 'x64';
const out = `dist/desktop/${arch}/`;

// A release takes its version from the tag.
const version = (process.env.NEKOMU_VERSION || JSON.parse(await readFile(path('package.json'), 'utf8')).version).replace(/-.*/, '');
if (!/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(version) || version.split('.').some(n => Number(n) > 65535))
  throw new Error('Not an MSIX release version: ' + version);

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

  const installer = path(out + 'nekomu.msix');
  run(kit('makeappx.exe'), ['pack', '/o', '/d', layout, '/p', installer], true);
  if (!unsigned) {
    const stamp = own ? ['/tr', 'http://timestamp.digicert.com', '/td', 'SHA256'] : [];
    run(kit('signtool.exe'), ['sign', '/q', '/fd', 'SHA256', '/f', pfx, '/p', password, ...stamp, installer]);
  }
  console.log(`Built ${out}nekomu.msix ${version}, ${unsigned ? 'unsigned, for' : 'signed by'} ${publisher}`);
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
