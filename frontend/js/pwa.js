(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  let deferredPrompt = null;

  function isStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function createOrShowInstallButton() {
    if (isStandalone() || !deferredPrompt) return;

    let btn = document.getElementById('pwaInstallBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'pwaInstallBtn';
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm shadow d-flex align-items-center gap-2';
      btn.style.cssText =
        'position:fixed;bottom:16px;right:16px;z-index:1060;border-radius:999px;padding:8px 16px;';
      btn.innerHTML = '<i class="bi bi-download"></i><span>Install App</span>';
      document.body.appendChild(btn);
    } else {
      btn.classList.remove('d-none');
    }

    if (!btn.dataset.pwaBound) {
      btn.dataset.pwaBound = 'true';
      btn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice.catch(() => null);
        if (choice && choice.outcome === 'accepted') {
          btn.classList.add('d-none');
        }
        deferredPrompt = null;
      });
    }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    createOrShowInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    const btn = document.getElementById('pwaInstallBtn');
    if (btn) btn.classList.add('d-none');
  });
})();
