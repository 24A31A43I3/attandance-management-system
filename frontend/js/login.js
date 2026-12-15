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

      const role = res.data.user.role;
      window.location.href = getRoleDashboardPath(role);
    } catch (err) {
      errorBox.textContent = err.message || 'Login failed.';
      errorBox.classList.remove('d-none');
    } finally {
      loginBtn.disabled = false;
      loginBtn.innerHTML = '<i class="bi bi-box-arrow-in-right me-1"></i> Sign In';
    }
  });
});
