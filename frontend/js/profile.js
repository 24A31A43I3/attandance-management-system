document.addEventListener('DOMContentLoaded', async () => {
  const user = await initAuthenticatedLayout({
    pageTitle: 'Profile & Security',
    activeNav: 'profile',
  });
  if (!user) return;

  const detailsEl = document.getElementById('profileDetails');
  detailsEl.innerHTML = `
    <dl class="row mb-0">
      <dt class="col-sm-4 text-muted">Full Name</dt>
      <dd class="col-sm-8 fw-semibold">${escapeHtml(user.name)}</dd>
      <dt class="col-sm-4 text-muted">Username</dt>
      <dd class="col-sm-8">${escapeHtml(user.username)}</dd>
      <dt class="col-sm-4 text-muted">Email</dt>
      <dd class="col-sm-8">${escapeHtml(user.email)}</dd>
      <dt class="col-sm-4 text-muted">Role</dt>
      <dd class="col-sm-8"><span class="badge text-bg-primary">${escapeHtml(user.role)}</span></dd>
      <dt class="col-sm-4 text-muted">Assigned Section</dt>
      <dd class="col-sm-8">${user.assignedSection ? escapeHtml(user.assignedSection) : 'All / Department'}</dd>
      <dt class="col-sm-4 text-muted">Last Login</dt>
      <dd class="col-sm-8">${formatDateTimeIST(user.lastLoginAt)}</dd>
    </dl>
  `;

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
