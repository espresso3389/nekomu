addEventListener('DOMContentLoaded', async () => {
  for (const preview of document.querySelectorAll('.preview')) {
    const video = preview.querySelector('video');
    const play = preview.querySelector('button');
    const showPoster = () => {
      video.controls = false;
      play.hidden = false;
    };
    showPoster();
    play.addEventListener('click', () => {
      play.hidden = true;
      video.controls = true;
      video.play().catch(showPoster);
    });
    video.addEventListener('ended', () => {
      video.load();
      showPoster();
    });
    addEventListener('hashchange', () => {
      if (!preview.offsetWidth) video.pause();
    });
  }

  // Keep the unversioned downloads usable even if the update checks fail.
  const releases = [
    ['windows', 'update.json', 'MSIX', 'nekomu.msix'],
    ['windows-arm64', 'update-arm64.json', 'MSIX', 'nekomu-arm64.msix'],
    ['macos', 'update-macos.json', 'DMG', 'nekomu.dmg'],
  ];
  await Promise.all(releases.map(async ([platform, endpoint, format, file]) => {
    try {
      // Bypass versions already cached by browsers before the no-store policy.
      const response = await fetch(endpoint, { credentials: 'omit', cache: 'no-store' });
      if (!response.ok || response.status === 204) return;
      const { version, size } = await response.json();
      if (!/^\d+\.\d+\.\d+$/.test(version) || !Number.isSafeInteger(size) || size <= 0) return;
      for (const item of document.querySelectorAll(`.downloadItem[data-platform="${platform}"]`)) {
        item.querySelector('.release').textContent = `v${version} · ${format} · ${(size / 1e6).toFixed(2)} MB`;
        item.querySelector('.download').href = `${file}?v=${version}`;
        // The ARM64 endpoint goes live before its first signed release.
        item.hidden = false;
      }
    } catch {
      // The app and the link both use the same stable download endpoint.
    }
  }));
});
