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

  // Keep the unversioned download usable even if the update check fails.
  try {
    const response = await fetch('update.json', { credentials: 'omit' });
    if (!response.ok) return;
    const { version, size } = await response.json();
    if (!/^\d+\.\d+\.\d+$/.test(version) || !Number.isSafeInteger(size) || size <= 0) return;
    for (const intro of document.querySelectorAll('.intro')) {
      intro.querySelector('.release').textContent = `v${version} · MSIX · ${(size / 1e6).toFixed(2)} MB`;
      intro.querySelector('.download').href = 'nekomu.msix?v=' + version;
    }
  } catch {
    // The app and the link both use the same stable download endpoint.
  }
});
