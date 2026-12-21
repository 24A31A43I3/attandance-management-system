document.addEventListener('DOMContentLoaded', async () => {
  const user = await initAuthenticatedLayout({
    allowedRoles: ['STUDENT', 'CR', 'GR'],
    pageTitle: 'Student Portal',
    activeNav: 'student',
  });
  if (!user) return;

  let allRecords = [];

  function renderComplaintStatus(status) {
    if (status === 'RESOLVED') return '<span class="badge text-bg-success">Resolved</span>';
    if (status === 'IN_REVIEW') return '<span class="badge text-bg-warning">In Review</span>';
    if (status === 'REJECTED') return '<span class="badge text-bg-danger">Rejected</span>';
    return '<span class="badge text-bg-primary">Open</span>';
  }

  function renderAttendanceTable() {
    const statusVal = document.getElementById('stuAttStatusFilter').value;
    const dateVal = document.getElementById('stuAttDateFilter').value;

    const filtered = allRecords.filter((r) => {
      const okStatus = statusVal === 'ALL' || r.status === statusVal;
      const okDate = !dateVal || r.date === dateVal;
      return okStatus && okDate;
    });

    const tbody = document.getElementById('stuAttendanceBody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-muted">No attendance records found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((rec) => {
        const actor = rec.lastModifiedByName
          ? `${rec.lastModifiedByName} (${rec.lastModifiedByRole || 'TEACHER'})`
          : rec.submittedByName
            ? `${rec.submittedByName} (${rec.submittedByRole || ''})`
            : rec.submittedBy
              ? `${rec.submittedBy.name} (${rec.submittedBy.role})`
              : '-';
        return `
          <tr>
            <td class="font-monospace">${escapeHtml(rec.date)}</td>
            <td>${renderStatusBadge(rec.status)}</td>
            <td class="small">${escapeHtml(actor)}</td>
            <td class="small text-muted">${escapeHtml(rec.lastCorrectionReason || '-')}</td>
          </tr>
        `;
      })
      .join('');
  }

  async function loadMyAttendance() {
    try {
      setLoading(true);
      const res = await apiRequest('/student-portal/my-attendance');
      const { student, summary, records } = res.data;
      allRecords = records || [];

      document.getElementById('stuRoll').textContent = student.rollNumber;
      document.getElementById('stuSection').textContent = `Section: ${student.sectionCode} (${student.name || ''})`;
      document.getElementById('stuPresent').textContent = summary.presentCount;
      document.getElementById('stuTotal').textContent = `Out of ${summary.totalMarked} working days`;
      document.getElementById('stuAbsent').textContent = summary.absentCount;
      document.getElementById('stuPct').textContent = `${summary.attendancePercentage}%`;
      document.getElementById('stuMarksMeta').textContent = `Roll No: ${student.rollNumber} • Section: ${student.sectionCode}`;

      const formatResidence = (val) => {
        if (val === 'BUS') return 'Bus Student';
        if (val === 'COLLEGE_HOSTEL') return 'College Hostler';
        if (val === 'NON_COLLEGE_HOSTEL') return 'Non-College Hostler';
        if (val === 'DAY_SCHOLAR') return 'Day Scholar';
        return 'Not Assigned';
      };

      const detailsEl = document.getElementById('stuDetailsGrid');
      if (detailsEl) {
        const fields = [
          { label: 'Full Name', value: student.name || '-' },
          { label: 'Roll Number', value: student.rollNumber, mono: true },
          { label: 'Roll Suffix', value: student.suffix || '-', mono: true },
          { label: 'Institutional Email', value: student.email || '-' },
          { label: 'Year & Section', value: `${student.year} Year — ${student.sectionCode}` },
          { label: 'Class Teacher', value: student.section?.classTeacher?.name || 'Not Assigned' },
          { label: 'PMS / Fee Category', value: student.feeCategory && student.feeCategory !== 'UNASSIGNED' ? student.feeCategory : 'Not Assigned' },
          { label: 'Transport / Hostel', value: formatResidence(student.residenceType) },
          { label: 'Bus Route / Hostel Details', value: student.residenceNote || '-' },
          { label: 'Account Status', value: student.isActive ? 'Active' : 'Inactive' },
        ];
        detailsEl.innerHTML = fields
          .map(
            (f) => `
          <div class="col-md-6">
            <div class="p-3 bg-light rounded border h-100">
              <div class="small text-muted fw-semibold text-uppercase mb-1" style="font-size: 0.72rem;">${escapeHtml(f.label)}</div>
              <div class="fw-semibold ${f.mono ? 'font-monospace text-primary' : ''}">${escapeHtml(f.value)}</div>
            </div>
          </div>
        `
          )
          .join('');
      }

      renderAttendanceTable();
    } catch (err) {
      showToast(err.message || 'Failed to load attendance history.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  async function loadMyComplaints() {
    try {
      const res = await apiRequest('/complaints/my');
      const list = res.data.complaints || [];
      const tbody = document.getElementById('stuComplaintsBody');
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-muted">No complaints submitted yet.</td></tr>';
        return;
      }

      tbody.innerHTML = list
        .map(
          (c) => `
        <tr>
          <td class="small text-nowrap">${formatDateTimeIST(c.createdAt)}</td>
          <td>
            <span class="badge text-bg-light border text-dark mb-1">${escapeHtml(c.category)}</span>
            <div class="fw-semibold small">${escapeHtml(c.subject)}</div>
            <div class="small text-muted">${escapeHtml(c.description)}</div>
          </td>
          <td>${renderComplaintStatus(c.status)}</td>
          <td class="small">
            ${c.adminRemarks ? `<div>${escapeHtml(c.adminRemarks)}</div>` : '<span class="text-muted">Pending review</span>'}
            ${c.resolvedByName ? `<div class="text-muted" style="font-size:0.75rem;">— ${escapeHtml(c.resolvedByName)} (${escapeHtml(c.resolvedByRole)})</div>` : ''}
          </td>
        </tr>
      `
        )
        .join('');
    } catch (err) {
      showToast(err.message || 'Failed to load complaints.', 'danger');
    }
  }

  document.getElementById('stuAttStatusFilter').addEventListener('change', renderAttendanceTable);
  document.getElementById('stuAttDateFilter').addEventListener('change', renderAttendanceTable);
  document.getElementById('stuAttClearFilter').addEventListener('click', () => {
    document.getElementById('stuAttStatusFilter').value = 'ALL';
    document.getElementById('stuAttDateFilter').value = '';
    renderAttendanceTable();
  });

  document.getElementById('refreshComplaintsBtn').addEventListener('click', loadMyComplaints);
  document.getElementById('stuComplaintsTabBtn').addEventListener('click', loadMyComplaints);

  document.getElementById('complaintForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('compSubmitBtn');
    btn.disabled = true;
    try {
      await apiRequest('/complaints', {
        method: 'POST',
        body: {
          category: document.getElementById('compCategory').value,
          subject: document.getElementById('compSubject').value.trim(),
          description: document.getElementById('compDescription').value.trim(),
        },
      });
      showToast('Complaint submitted to HOD & Admin.', 'success');
      document.getElementById('complaintForm').reset();
      await loadMyComplaints();
    } catch (err) {
      showToast(err.message || 'Failed to submit complaint.', 'danger');
    } finally {
      btn.disabled = false;
    }
  });

  function handleHashNav() {
    const hash = window.location.hash;
    if (hash === '#details') {
      bootstrap.Tab.getOrCreateInstance(document.getElementById('stuDetailsTabBtn')).show();
    } else if (hash === '#marks') {
      bootstrap.Tab.getOrCreateInstance(document.getElementById('stuMarksTabBtn')).show();
    } else if (hash === '#complaints') {
      bootstrap.Tab.getOrCreateInstance(document.getElementById('stuComplaintsTabBtn')).show();
      loadMyComplaints();
    } else {
      bootstrap.Tab.getOrCreateInstance(document.getElementById('stuAttendanceTabBtn')).show();
    }
  }

  window.addEventListener('hashchange', handleHashNav);
  await Promise.all([loadMyAttendance(), loadMyComplaints()]);
  handleHashNav();
});
