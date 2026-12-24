document.addEventListener('DOMContentLoaded', async () => {
  const user = await initAuthenticatedLayout({
    allowedRoles: ['CR', 'GR'],
    pageTitle: 'CR / GR Attendance Submission',
    activeNav: 'cr-gr',
  });
  if (!user) return;

  const state = {
    sectionCode: user.assignedSection,
    date: null,
    isFinalized: false,
    isEditingOneTime: false,
    roster: [],
  };

  const confirmModal = new bootstrap.Modal(document.getElementById('confirmSubmitModal'));

  async function loadSectionAttendance() {
    try {
      setLoading(true);
      const res = await apiRequest(`/attendance/section?sectionCode=${encodeURIComponent(state.sectionCode)}`);
      const data = res.data;

      state.date = data.date;
      state.isFinalized = data.isFinalized && !data.allowDevResubmission;
      state.roster = data.records.map((r) => ({
        studentId: r.studentId,
        rollNumber: r.rollNumber,
        suffix: r.suffix,
        name: r.name,
        status: r.status,
      }));

      document.getElementById('statSection').textContent = data.section.code;
      document.getElementById('statDate').textContent = `Date (IST): ${data.date}`;
      document.getElementById('totalStudentsHeader').textContent = data.records.length;

      const banner = document.getElementById('finalizedBanner');
      if (data.isFinalized && data.allowDevResubmission) {
        banner.className = 'alert alert-warning mb-4';
        banner.innerHTML = `
          <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <i class="bi bi-wrench-adjustable me-2"></i>
              <strong>Development Mode:</strong> Today's attendance was already submitted, but re-submission is temporarily unlocked for testing (<code>ALLOW_DEV_RESUBMISSION=true</code>).
            </div>
            <span class="badge text-bg-dark">Dev Mode</span>
          </div>
        `;
      } else if (data.isHoliday) {
        state.isFinalized = true;
        banner.classList.remove('d-none', 'alert-info');
        banner.classList.add('alert-warning');
        banner.innerHTML = `<i class="bi bi-calendar-x me-2"></i><strong>Holiday (${escapeHtml(data.holidayReason)}):</strong> Attendance cannot be submitted on a holiday.`;
        document.getElementById('suffixEntryCard').classList.add('d-none');
        document.getElementById('markRemainingPresentBtn').classList.add('d-none');
        document.getElementById('markRemainingAbsentBtn').classList.add('d-none');
        document.getElementById('clearMarksBtn').classList.add('d-none');
        document.getElementById('openConfirmModalBtn').classList.add('d-none');
        document.getElementById('actionColHeader').classList.add('d-none');
      } else if (state.isFinalized) {
        banner.classList.remove('d-none');
        document.getElementById('suffixEntryCard').classList.add('d-none');
        document.getElementById('markRemainingPresentBtn').classList.add('d-none');
        document.getElementById('markRemainingAbsentBtn').classList.add('d-none');
        document.getElementById('clearMarksBtn').classList.add('d-none');
        document.getElementById('openConfirmModalBtn').classList.add('d-none');
        document.getElementById('actionColHeader').classList.add('d-none');
        const metaBadge = document.getElementById('finalizedMetaBadge');
        if (metaBadge && data.submissionMeta) {
          metaBadge.textContent = `Submitted by ${data.submissionMeta.submittedByName} (${data.submissionMeta.submittedByRole})`;
        }

        if (data.canCrGrOneTimeEdit) {
          banner.classList.remove('alert-info');
          banner.classList.add('alert-warning');
          banner.innerHTML = `
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div>
                <i class="bi bi-pencil-square me-2"></i>
                <strong>Attendance Submitted:</strong> You have a <strong>one-time edit</strong> option remaining for today. After saving this edit, you cannot modify it again.
              </div>
              <button type="button" class="btn btn-sm btn-primary fw-semibold" id="startOneTimeEditBtn">
                <i class="bi bi-pencil me-1"></i> Edit Attendance (1 Time Only)
              </button>
            </div>
          `;
          document.getElementById('startOneTimeEditBtn')?.addEventListener('click', () => {
            state.isEditingOneTime = true;
            state.isFinalized = false;
            banner.innerHTML = `
              <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
                <div>
                  <i class="bi bi-exclamation-triangle-fill me-2"></i>
                  <strong>One-Time Edit Mode:</strong> Update Present/Absent below and click <strong>Save One-Time Edit</strong>. This is your only edit for today.
                </div>
                <button type="button" class="btn btn-sm btn-success fw-semibold" id="bannerSaveOneTimeEditBtn">
                  <i class="bi bi-check2-all me-1"></i> Save One-Time Edit
                </button>
              </div>
            `;
            document.getElementById('bannerSaveOneTimeEditBtn')?.addEventListener('click', () => {
              document.getElementById('openConfirmModalBtn')?.click();
            });
            const submitBtn = document.getElementById('openConfirmModalBtn');
            if (submitBtn) {
              submitBtn.classList.remove('d-none');
              submitBtn.disabled = false;
              submitBtn.innerHTML = '<i class="bi bi-check2-all me-1"></i> Save One-Time Edit';
            }
            document.getElementById('actionColHeader')?.classList.remove('d-none');
            renderRoster();
          });
        } else if (data.crGrEditUsed) {
          banner.classList.remove('alert-warning');
          banner.classList.add('alert-info');
          banner.innerHTML = `
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div>
                <i class="bi bi-lock-fill me-2"></i>
                <strong>Attendance Locked (One-Time Edit Used):</strong> You have already used your one-time edit for today. Contact your Class Teacher for any further corrections.
              </div>
            </div>
          `;
        }
      }

      renderRoster();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  function updateCounts() {
    const present = state.roster.filter((r) => r.status === 'PRESENT').length;
    const absent = state.roster.filter((r) => r.status === 'ABSENT').length;
    const notMarked = state.roster.filter((r) => r.status === 'NOT_MARKED').length;

    document.getElementById('statPresent').textContent = present;
    document.getElementById('statAbsent').textContent = absent;
    document.getElementById('statNotMarked').textContent = notMarked;

    const finalizeBtn = document.getElementById('openConfirmModalBtn');
    finalizeBtn.disabled = state.isFinalized || notMarked > 0 || state.roster.length === 0;
  }

  function renderRoster() {
    updateCounts();

    const search = document.getElementById('rosterSearch').value.trim().toLowerCase();
    const filter = document.getElementById('statusFilter').value;

    const filtered = state.roster.filter((r) => {
      const matchesSearch =
        !search ||
        r.rollNumber.toLowerCase().includes(search) ||
        (r.name || '').toLowerCase().includes(search);
      const matchesFilter = filter === 'ALL' || r.status === filter;
      return matchesSearch && matchesFilter;
    });

    const isMobile = window.innerWidth < 768;
    const thead = document.getElementById('rosterTableHead');
    if (thead) {
      const actionCls = state.isFinalized
        ? 'text-end d-none'
        : isMobile
          ? 'text-start'
          : 'text-end';
      thead.innerHTML = isMobile
        ? `<tr>
            <th>Suffix</th>
            <th>Status</th>
            <th class="${actionCls}" id="actionColHeader">Action</th>
            <th>Student Name</th>
            <th>Roll Number</th>
            <th>#</th>
          </tr>`
        : `<tr>
            <th>#</th>
            <th>Roll Number</th>
            <th>Suffix</th>
            <th>Student Name</th>
            <th>Status</th>
            <th class="${actionCls}" id="actionColHeader">Action</th>
          </tr>`;
    }

    const tbody = document.getElementById('rosterTableBody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No matching students found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((student, idx) => {
        const actionCell = state.isFinalized
          ? ''
          : `<td class="${isMobile ? 'text-start' : 'text-end'} text-nowrap">
              <div class="btn-group btn-group-sm">
                <button type="button" class="btn ${student.status === 'PRESENT' ? 'btn-success' : 'btn-outline-success'}" data-roll="${student.rollNumber}" data-set="PRESENT">Present</button>
                <button type="button" class="btn ${student.status === 'ABSENT' ? 'btn-danger' : 'btn-outline-danger'}" data-roll="${student.rollNumber}" data-set="ABSENT">Absent</button>
              </div>
            </td>`;

        if (isMobile) {
          return `
            <tr>
              <td class="font-monospace fw-semibold">${escapeHtml(student.suffix)}</td>
              <td>${renderStatusBadge(student.status)}</td>
              ${actionCell}
              <td class="text-nowrap">${escapeHtml(student.name || '-')}</td>
              <td><span class="roll-chip">${escapeHtml(student.rollNumber)}</span></td>
              <td class="text-muted small">${idx + 1}</td>
            </tr>
          `;
        }

        return `
          <tr>
            <td class="text-muted small">${idx + 1}</td>
            <td><span class="roll-chip">${escapeHtml(student.rollNumber)}</span></td>
            <td class="font-monospace fw-semibold">${escapeHtml(student.suffix)}</td>
            <td>${escapeHtml(student.name || '-')}</td>
            <td>${renderStatusBadge(student.status)}</td>
            ${actionCell}
          </tr>
        `;
      })
      .join('');
  }

  let lastMobileState = window.innerWidth < 768;
  window.addEventListener('resize', () => {
    const nowMobile = window.innerWidth < 768;
    if (nowMobile !== lastMobileState) {
      lastMobileState = nowMobile;
      renderTable();
    }
  });

  document.getElementById('rosterTableBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-roll]');
    if (!btn || state.isFinalized) return;
    const roll = btn.getAttribute('data-roll');
    const newStatus = btn.getAttribute('data-set');
    const item = state.roster.find((r) => r.rollNumber === roll);
    if (item) {
      item.status = newStatus;
      renderRoster();
    }
  });

  document.getElementById('previewBtn').addEventListener('click', async () => {
    const errorBox = document.getElementById('previewErrorBox');
    const previewBox = document.getElementById('generatedPreviewBox');
    errorBox.classList.add('d-none');

    const suffixInput = document.getElementById('suffixTextarea').value;
    const selectedStatus = document.querySelector('input[name="bulkStatus"]:checked').value;

    if (!suffixInput.trim()) {
      errorBox.textContent = 'Please enter at least one 2-character roll suffix.';
      errorBox.classList.remove('d-none');
      return;
    }

    try {
      setLoading(true);
      const res = await apiRequest('/attendance/preview', {
        method: 'POST',
        body: {
          sectionCode: state.sectionCode,
          suffixInput,
          selectedStatus,
        },
      });

      const data = res.data;
      const enteredSet = new Set(data.enteredRollNumbers);
      state.roster.forEach((student) => {
        if (enteredSet.has(student.rollNumber)) {
          student.status = selectedStatus;
        }
      });

      document.getElementById('generatedCount').textContent = data.enteredRollNumbers.length;
      document.getElementById('generatedChips').innerHTML = data.enteredRollNumbers
        .map((rn) => `<span class="roll-chip">${escapeHtml(rn)}</span>`)
        .join('');
      previewBox.classList.remove('d-none');
      document.getElementById('suffixTextarea').value = '';

      renderRoster();
      const remainingNotMarked = state.roster.filter((r) => r.status === 'NOT_MARKED').length;
      showToast(
        `Applied ${selectedStatus} to ${data.enteredRollNumbers.length} student(s). ${remainingNotMarked} student(s) remain Not Marked.`,
        'success'
      );
    } catch (err) {
      previewBox.classList.add('d-none');
      errorBox.textContent = err.message;
      errorBox.classList.remove('d-none');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('markRemainingPresentBtn').addEventListener('click', () => {
    let count = 0;
    state.roster.forEach((r) => {
      if (r.status === 'NOT_MARKED') {
        r.status = 'PRESENT';
        count += 1;
      }
    });
    renderRoster();
    showToast(`Marked ${count} remaining student(s) as Present.`, 'info');
  });

  document.getElementById('markRemainingAbsentBtn').addEventListener('click', () => {
    let count = 0;
    state.roster.forEach((r) => {
      if (r.status === 'NOT_MARKED') {
        r.status = 'ABSENT';
        count += 1;
      }
    });
    renderRoster();
    showToast(`Marked ${count} remaining student(s) as Absent.`, 'info');
  });

  document.getElementById('clearMarksBtn').addEventListener('click', () => {
    state.roster.forEach((r) => {
      r.status = 'NOT_MARKED';
    });
    document.getElementById('suffixTextarea').value = '';
    document.getElementById('previewErrorBox').classList.add('d-none');
    document.getElementById('generatedPreviewBox').classList.add('d-none');
    renderRoster();
    showToast('Cleared all marks. Every student is now Not Marked.', 'info');
  });

  document.getElementById('rosterSearch').addEventListener('input', renderRoster);
  document.getElementById('statusFilter').addEventListener('change', renderRoster);

  document.getElementById('openConfirmModalBtn').addEventListener('click', () => {
    const present = state.roster.filter((r) => r.status === 'PRESENT').length;
    const absent = state.roster.filter((r) => r.status === 'ABSENT').length;
    document.getElementById('modalSectionCode').textContent = state.sectionCode;
    document.getElementById('modalTotal').textContent = state.roster.length;
    document.getElementById('modalPresent').textContent = present;
    document.getElementById('modalAbsent').textContent = absent;
    confirmModal.show();
  });

  document.getElementById('confirmFinalizeBtn').addEventListener('click', async () => {
    try {
      confirmModal.hide();
      setLoading(true);
      const endpoint = state.isEditingOneTime ? '/attendance/cr-gr-edit' : '/attendance/submit';
      const method = state.isEditingOneTime ? 'PATCH' : 'POST';
      await apiRequest(endpoint, {
        method,
        body: {
          sectionCode: state.sectionCode,
          date: state.date,
          records: state.roster.map((r) => ({
            rollNumber: r.rollNumber,
            status: r.status,
          })),
        },
      });
      const wasOneTimeEdit = state.isEditingOneTime;
      state.isEditingOneTime = false;
      showToast(
        wasOneTimeEdit
          ? 'One-time edit saved! Attendance is now permanently locked.'
          : 'Attendance finalized and saved successfully!',
        'success'
      );
      await loadSectionAttendance();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  await loadSectionAttendance();
});
