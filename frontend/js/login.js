document.addEventListener('DOMContentLoaded', async () => {
  // Check if already logged in
  try {
    const me = await apiRequest('/auth/me', { skipAuthRedirect: true });
    if (me?.data?.user) {
      window.location.href = getRoleDashboardPath(me.data.user.role);
      return;
    }
  } catch {
    // Not logged in; stay on login page
  }

  const form = document.getElementById('loginForm');
  const errorBox = document.getElementById('loginError');
  const loginBtn = document.getElementById('loginBtn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.classList.add('d-none');

    const identifier = document.getElementById('identifier').value.trim();
    const password = document.getElementById('password').value;

    if (!identifier || !password) {
      errorBox.textContent = 'Please enter both username/email and password.';
      errorBox.classList.remove('d-none');
      return;
    }

    loginBtn.disabled = true;
    loginBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...';

    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: { identifier, password },
        skipAuthRedirect: true,
      });

      const user = res.data.user;
      loginBtn.classList.remove('btn-primary');
      loginBtn.classList.add('btn-success');
      loginBtn.innerHTML = '<i class="bi bi-check-circle-fill me-1"></i> Login Successful!';

      const loginCard = document.getElementById('loginCard');
      if (loginCard) {
        loginCard.classList.add('login-success-exit');
      }

      const safeText = (str) =>
        typeof window.escapeHtml === 'function'
          ? window.escapeHtml(str)
          : String(str || '').replace(/[&<>"']/g, '');

      const overlay = document.createElement('div');
      overlay.className = 'login-transition-overlay';
      overlay.innerHTML = `
        <div class="login-transition-check">
          <i class="bi bi-check-lg"></i>
        </div>
        <h4 class="fw-bold mb-1">Welcome, ${safeText(user.name || user.username)}</h4>
        <p class="text-white-50 mb-3">Opening ${safeText(user.role)} Dashboard...</p>
        <div class="spinner-border spinner-border-sm text-light" role="status"></div>
      `;
      document.body.appendChild(overlay);
      requestAnimationFrame(() => overlay.classList.add('active'));

      setTimeout(() => {
        window.location.href = getRoleDashboardPath(user.role);
      }, 500);
    } catch (err) {
      errorBox.textContent = err.message || 'Login failed.';
      errorBox.classList.remove('d-none');
      loginBtn.disabled = false;
      loginBtn.innerHTML = '<i class="bi bi-box-arrow-in-right me-1"></i> Sign In';
    }
  });
});
