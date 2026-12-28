document.addEventListener('DOMContentLoaded', async () => {
  const user = await initAuthenticatedLayout({
    pageTitle: 'Profile & Security',
    activeNav: 'profile',
  });
  if (!user) return;

  const detailsEl = document.getElementById('profileDetails');
  function renderDetails(u) {
    detailsEl.innerHTML = `
      <dl class="row mb-0">
        <dt class="col-sm-4 text-muted">Full Name</dt>
        <dd class="col-sm-8 fw-semibold">${escapeHtml(u.name)}</dd>
        <dt class="col-sm-4 text-muted">Username</dt>
        <dd class="col-sm-8 font-monospace">${escapeHtml(u.username)}</dd>
        <dt class="col-sm-4 text-muted">Email</dt>
        <dd class="col-sm-8">${escapeHtml(u.email)}</dd>
        <dt class="col-sm-4 text-muted">Role</dt>
        <dd class="col-sm-8"><span class="badge text-bg-primary">${escapeHtml(u.role)}</span></dd>
        <dt class="col-sm-4 text-muted">Assigned Section</dt>
        <dd class="col-sm-8">${u.assignedSection ? escapeHtml(u.assignedSection) : 'All / Department'}</dd>
        <dt class="col-sm-4 text-muted">Last Login</dt>
        <dd class="col-sm-8">${formatDateTimeIST(u.lastLoginAt)}</dd>
      </dl>
    `;
  }
  renderDetails(user);

  if (['TEACHER', 'HOD', 'ADMIN'].includes(user.role)) {
    const usernameCard = document.getElementById('changeUsernameCard');
    const newUsernameInput = document.getElementById('newUsernameInput');
    if (usernameCard && newUsernameInput) {
      usernameCard.classList.remove('d-none');
      newUsernameInput.value = user.username;
    }
  }

  document.getElementById('changeUsernameForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newUsername = document.getElementById('newUsernameInput').value.trim().toLowerCase();
    const currentPassword = document.getElementById('usernameConfirmPassword').value;
    try {
      setLoading(true);
      const res = await apiRequest('/auth/change-username', {
        method: 'PATCH',
        body: { newUsername, currentPassword },
      });
      document.getElementById('usernameConfirmPassword').value = '';
      renderDetails(res.data.user);
      showToast('Username updated successfully.', 'success');
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirm = document.getElementById('confirmNewPassword').value;

    if (newPassword !== confirm) {
      showToast('New passwords do not match.', 'danger');
      return;
    }

    try {
      setLoading(true);
      await apiRequest('/auth/change-password', {
        method: 'PATCH',
        body: { currentPassword, newPassword },
      });
      e.target.reset();
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });
});
