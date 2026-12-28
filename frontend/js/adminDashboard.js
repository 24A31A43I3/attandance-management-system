document.addEventListener('DOMContentLoaded', async () => {
  const currentUser = await initAuthenticatedLayout({
    allowedRoles: ['ADMIN'],
    pageTitle: 'Admin Console',
    activeNav: 'admin',
  });
  if (!currentUser) return;

  const createUserModal = new bootstrap.Modal(document.getElementById('createUserModal'));
  const addStudentModal = new bootstrap.Modal(document.getElementById('addStudentModal'));
  const importModal = new bootstrap.Modal(document.getElementById('importStudentsModal'));

  async function loadUsers() {
    const role = document.getElementById('adminRoleFilter').value;
    const qs = role ? `?role=${encodeURIComponent(role)}` : '';
    try {
      setLoading(true);
      const res = await apiRequest(`/users${qs}`);
      const tbody = document.getElementById('usersTableBody');
      tbody.innerHTML = res.data.users
        .map(
          (u) => `
        <tr>
          <td class="fw-semibold">${escapeHtml(u.name)}</td>
          <td class="font-monospace small">${escapeHtml(u.username)}</td>
          <td class="small">${escapeHtml(u.email)}</td>
          <td><span class="badge text-bg-primary">${escapeHtml(u.role)}</span></td>
          <td>${u.assignedSection ? escapeHtml(u.assignedSection) : '-'}</td>
          <td>${u.isActive ? '<span class="badge text-bg-success">Active</span>' : '<span class="badge text-bg-secondary">Inactive</span>'}</td>
          <td class="text-end text-nowrap">
            ${
              u._id !== currentUser._id
                ? `<button class="btn btn-sm btn-outline-primary me-1 change-user-pwd-btn" data-id="${u._id}" data-name="${escapeHtml(u.name)}" data-email="${escapeHtml(u.email)}" data-username="${escapeHtml(u.username)}" data-role="${escapeHtml(u.role)}" title="Edit Name, Email, Username & Password">
                    <i class="bi bi-pencil"></i> Edit
                  </button>
                  <button class="btn btn-sm ${u.isActive ? 'btn-outline-warning' : 'btn-outline-success'} me-1 toggle-user-btn" data-id="${u._id}" data-active="${u.isActive}">
                    ${u.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button class="btn btn-sm btn-outline-danger delete-user-btn" data-id="${u._id}" data-name="${escapeHtml(u.name)}" data-role="${escapeHtml(u.role)}" title="Delete User">
                    <i class="bi bi-trash"></i>
                  </button>`
                : '<span class="small text-muted">Current Admin</span>'
            }
          </td>
        </tr>
      `
        )
        .join('');
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('adminRoleFilter').addEventListener('change', loadUsers);

  document.getElementById('uRole').addEventListener('change', (e) => {
    const isRep = e.target.value === 'CR' || e.target.value === 'GR';
    document.getElementById('uSectionWrapper').classList.toggle('d-none', !isRep);
  });

  document.getElementById('createUserForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const role = document.getElementById('uRole').value;
    const payload = {
      name: document.getElementById('uName').value.trim(),
      username: document.getElementById('uUsername').value.trim(),
      email: document.getElementById('uEmail').value.trim(),
      password: document.getElementById('uPassword').value,
      role,
      assignedSection: role === 'CR' || role === 'GR' ? document.getElementById('uSection').value : null,
    };

    try {
      setLoading(true);
      await apiRequest('/users', { method: 'POST', body: payload });
      createUserModal.hide();
      e.target.reset();
      showToast('User created successfully.', 'success');
      await loadUsers();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  const adminUserCredsModalEl = document.getElementById('adminUserCredsModal');
  const adminUserCredsModal = adminUserCredsModalEl ? new bootstrap.Modal(adminUserCredsModalEl) : null;

  document.getElementById('usersTableBody').addEventListener('click', async (e) => {
    const pwdBtn = e.target.closest('.change-user-pwd-btn');
    if (pwdBtn) {
      document.getElementById('adminCredUserId').value = pwdBtn.getAttribute('data-id');
      document.getElementById('adminCredNameLabel').textContent = pwdBtn.getAttribute('data-name') || 'User';
      document.getElementById('adminCredRoleLabel').textContent = pwdBtn.getAttribute('data-role') || '';
      document.getElementById('adminCredName').value = pwdBtn.getAttribute('data-name') || '';
      document.getElementById('adminCredEmail').value = pwdBtn.getAttribute('data-email') || '';
      document.getElementById('adminCredUsername').value = pwdBtn.getAttribute('data-username') || '';
      document.getElementById('adminCredNewPassword').value = '';
      adminUserCredsModal?.show();
      return;
    }

    const delBtn = e.target.closest('.delete-user-btn');
    if (delBtn) {
      const id = delBtn.getAttribute('data-id');
      const name = delBtn.getAttribute('data-name') || 'User';
      const role = delBtn.getAttribute('data-role') || '';
      if (!confirm(`Permanently delete ${name} (${role})?`)) return;
      try {
        setLoading(true);
        const res = await apiRequest(`/users/${id}`, { method: 'DELETE' });
        showToast(res.message || 'User deleted.', 'success');
        await loadUsers();
      } catch (err) {
        showToast(err.message || 'Delete failed.', 'danger');
      } finally {
        setLoading(false);
      }
      return;
    }

    const btn = e.target.closest('.toggle-user-btn');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const currentlyActive = btn.getAttribute('data-active') === 'true';

    try {
      setLoading(true);
      await apiRequest(`/users/${id}`, {
        method: 'PATCH',
        body: { isActive: !currentlyActive },
      });
      showToast('User status updated.', 'success');
      await loadUsers();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('adminUserCredsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('adminCredUserId').value;
    const name = document.getElementById('adminCredName').value.trim();
    const email = document.getElementById('adminCredEmail').value.trim().toLowerCase();
    const username = document.getElementById('adminCredUsername').value.trim().toLowerCase();
    const newPassword = document.getElementById('adminCredNewPassword').value;

    if (newPassword && newPassword.length < 8) {
      showToast('Password must be at least 8 characters.', 'warning');
      return;
    }

    const payload = { name, email, username };
    if (newPassword) payload.password = newPassword;

    try {
      setLoading(true);
      await apiRequest(`/users/${id}`, {
        method: 'PATCH',
        body: payload,
      });
      adminUserCredsModal?.hide();
      showToast('User details updated.', 'success');
      await loadUsers();
    } catch (err) {
      showToast(err.message || 'Failed to update user details.', 'danger');
    } finally {
      setLoading(false);
    }
  });

  async function loadStudents() {
    const sectionCode = document.getElementById('adminStudentSection').value;
    const search = document.getElementById('adminStudentSearch').value.trim();
    const params = new URLSearchParams();
    if (sectionCode) params.set('sectionCode', sectionCode);
    if (search) params.set('search', search);

    try {
      setLoading(true);
      const res = await apiRequest(`/students?${params.toString()}`);
      document.getElementById('studentCountLabel').textContent = res.data.count;
      const tbody = document.getElementById('studentsTableBody');
      tbody.innerHTML = res.data.students
        .slice(0, 250)
        .map(
          (s, i) => `
        <tr>
          <td class="text-muted small">${i + 1}</td>
          <td><span class="roll-chip">${escapeHtml(s.rollNumber)}</span></td>
          <td class="font-monospace">${escapeHtml(s.suffix)}</td>
          <td>${escapeHtml(s.year)}</td>
          <td>${escapeHtml(s.sectionCode)}</td>
          <td>${escapeHtml(s.name || '-')}</td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-warning admin-reset-pwd-btn" data-roll="${escapeHtml(s.rollNumber)}" data-name="${escapeHtml(s.name || s.rollNumber)}" title="Reset to default student password"><i class="bi bi-key"></i> Reset Password</button>
          </td>
        </tr>
      `
        )
        .join('');
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('studentsTabBtn').addEventListener('click', loadStudents);
  document.getElementById('loadStudentsBtn').addEventListener('click', loadStudents);

  document.getElementById('studentsTableBody').addEventListener('click', async (e) => {
    const resetBtn = e.target.closest('.admin-reset-pwd-btn');
    if (!resetBtn) return;
    const roll = resetBtn.getAttribute('data-roll');
    const name = resetBtn.getAttribute('data-name') || roll;
    if (!confirm(`Reset password for ${roll} (${name}) back to default student password?`)) return;
    try {
      setLoading(true);
      const res = await apiRequest(`/hod/students/${encodeURIComponent(roll)}/reset-password`, {
        method: 'PATCH',
      });
      showToast(res.message || `Password for ${roll} reset to default.`, 'success');
    } catch (err) {
      showToast(err.message || 'Password reset failed.', 'danger');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('addStudentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      await apiRequest('/students', {
        method: 'POST',
        body: {
          sectionCode: document.getElementById('sSection').value,
          suffix: document.getElementById('sSuffix').value.trim().toUpperCase(),
          name: document.getElementById('sName').value.trim(),
        },
      });
      addStudentModal.hide();
      e.target.reset();
      showToast('Student registered successfully.', 'success');
      await loadStudents();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('importStudentsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const students = JSON.parse(document.getElementById('importJsonInput').value);
      setLoading(true);
      const res = await apiRequest('/students/import', {
        method: 'POST',
        body: { students },
      });
      importModal.hide();
      showToast(
        `Imported ${res.data.insertedCount} new student(s) (${res.data.alreadyExistedCount} already existed).`,
        'success'
      );
      await loadStudents();
    } catch (err) {
      showToast(err.message || 'Invalid JSON format.', 'danger');
    } finally {
      setLoading(false);
    }
  });

  const adminComplaintsPanel = window.initComplaintsPanel
    ? window.initComplaintsPanel('adminComplaintsContainer')
    : null;

  document.getElementById('adminComplaintsTabBtn')?.addEventListener('click', () => {
    adminComplaintsPanel?.loadComplaints();
  });

  function handleAdminHash() {
    if (window.location.hash === '#complaints') {
      const btn = document.getElementById('adminComplaintsTabBtn');
      if (btn) bootstrap.Tab.getOrCreateInstance(btn).show();
      adminComplaintsPanel?.loadComplaints();
    }
  }

  window.addEventListener('hashchange', handleAdminHash);
  await loadUsers();
  handleAdminHash();
});
