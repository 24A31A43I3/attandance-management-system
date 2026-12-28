document.addEventListener('DOMContentLoaded', async () => {
  const user = await initAuthenticatedLayout({
    allowedRoles: ['TEACHER'],
    pageTitle: 'Teacher Attendance & Corrections',
    activeNav: 'teacher',
  });
  if (!user) return;

  const state = {
    sections: [],
    currentData: null,
    draftRecords: [],
  };

  const correctionModal = new bootstrap.Modal(document.getElementById('correctionModal'));

  async function initSections() {
    const res = await apiRequest('/sections');
    state.sections = res.data.sections;
    const dateInputEl = document.getElementById('teacherDateInput');
    dateInputEl.value = res.data.todayIST;
    dateInputEl.max = res.data.todayIST;

    const auditSelect = document.getElementById('auditSectionFilter');
    const sumSelect = document.getElementById('sumSectionSelect');
    state.sections.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.code;
      opt.textContent = s.code;
      auditSelect.appendChild(opt);

      const sumOpt = document.createElement('option');
      sumOpt.value = s.code;
      sumOpt.textContent = s.code;
      sumSelect.appendChild(sumOpt);
    });

    populateSectionDropdown();

    try {
      const stuRes = await apiRequest('/students');
      const dl = document.getElementById('studentRollDatalist');
      if (dl && stuRes?.data?.students) {
        dl.innerHTML = stuRes.data.students
          .map((s) => `<option value="${escapeHtml(s.rollNumber)}">${escapeHtml(s.name || '')} (${escapeHtml(s.sectionCode)})</option>`)
          .join('');
      }
    } catch {
      // Non-blocking autocomplete
    }
  }

  function populateSectionDropdown() {
    const yearFilter = document.getElementById('teacherYearFilter').value;
    const select = document.getElementById('teacherSectionSelect');
    const filtered = state.sections.filter((s) => !yearFilter || yearFilter === 'ALL' || s.year === yearFilter);
    select.innerHTML = filtered
      .map((s) => `<option value="${s.code}">${s.code} (${s.year} Year)</option>`)
      .join('');
    const labelEl = document.getElementById('teacherAllocatedClassLabel');
    if (labelEl) {
      labelEl.textContent =
        state.sections.length > 0
          ? state.sections.map((s) => `${s.code} (${s.year} Year)`).join(', ')
          : 'Not Allotted';
    }
  }

  async function loadSectionAttendance() {
    const sectionCode = document.getElementById('teacherSectionSelect').value;
    const date = document.getElementById('teacherDateInput').value;
    if (!sectionCode) {
      document.getElementById('tTableTitle').textContent = 'No Class Section Allotted';
      document.getElementById('teacherRosterBody').innerHTML =
        '<tr><td colspan="6" class="text-center py-4 text-muted">You have no allotted Class Teacher section yet. Ask HOD to allot a section.</td></tr>';
      document.getElementById('teacherSubmitControls')?.classList.add('d-none');
      document.getElementById('teacherBulkEntryCard')?.classList.add('d-none');
      return;
    }

    try {
      setLoading(true);
      const res = await apiRequest(
        `/attendance/section?sectionCode=${encodeURIComponent(sectionCode)}&date=${encodeURIComponent(date)}`
      );
      state.currentData = res.data;
      state.draftRecords = res.data.records.map((r) => ({ ...r }));
      renderSectionTable();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  function renderSectionTable() {
    const data = state.currentData;
    if (!data) return;

    const present = state.draftRecords.filter((r) => r.status === 'PRESENT').length;
    const absent = state.draftRecords.filter((r) => r.status === 'ABSENT').length;
    const notMarked = state.draftRecords.filter((r) => r.status === 'NOT_MARKED').length;

    document.getElementById('tTotal').textContent = state.draftRecords.length;
    document.getElementById('tPresent').textContent = present;
    document.getElementById('tAbsent').textContent = absent;
    document.getElementById('tTableTitle').textContent = `${data.section.code} Attendance (${data.date})`;

    const submitControls = document.getElementById('teacherSubmitControls');
    const bulkCard = document.getElementById('teacherBulkEntryCard');
    const submitBtn = document.getElementById('tSubmitBtn');

    if (data.isFinalized) {
      document.getElementById('tStatusLabel').innerHTML = data.isReadOnly
        ? '<span class="badge text-bg-success">Finalized</span> <span class="badge text-bg-secondary">Read Only</span>'
        : '<span class="badge text-bg-success">Finalized</span>';
      document.getElementById('tSubMeta').textContent = data.isHoliday
        ? `Holiday: ${data.holidayReason}`
        : data.isFutureDate
          ? 'Future date attendance is not allowed'
          : data.isPastDate
            ? 'Past date attendance is read-only (contact HOD for corrections)'
            : !data.withinTeacherWindow
              ? 'Edit locked outside 9:00 AM – 4:00 PM IST'
              : data.isReadOnly
                ? `Class Teacher: ${data.section.classTeacherName || 'Not Allotted'}`
                : data.submissionMeta
                  ? `By ${data.submissionMeta.submittedByName} (${data.submissionMeta.submittedByRole})`
                  : '';
      submitControls.classList.add('d-none');
      bulkCard?.classList.add('d-none');
    } else {
      document.getElementById('tStatusLabel').innerHTML = data.isReadOnly
        ? '<span class="badge text-bg-warning">Not Submitted</span> <span class="badge text-bg-secondary">Read Only</span>'
        : '<span class="badge text-bg-warning">Not Submitted</span>';
      document.getElementById('tSubMeta').textContent = data.isHoliday
        ? `Holiday: ${data.holidayReason}`
        : data.isFutureDate
          ? 'Future date attendance is not allowed'
          : data.isPastDate
            ? 'Past date attendance is read-only (contact HOD for corrections)'
            : !data.withinTeacherWindow
              ? 'Add/Edit locked outside 9:00 AM – 4:00 PM IST'
              : data.isReadOnly
                ? `Only allotted Class Teacher (${data.section.classTeacherName || 'None'}) can submit`
                : `${notMarked} Not Marked • Allotted Class Teacher can submit`;
      submitControls.classList.toggle('d-none', Boolean(data.isReadOnly));
      bulkCard?.classList.toggle('d-none', Boolean(data.isReadOnly));
      if (submitBtn) submitBtn.disabled = notMarked > 0 || state.draftRecords.length === 0;
    }

    const rosterQuery = (document.getElementById('tRosterSearch')?.value || '').trim().toLowerCase();
    const visibleRecords = state.draftRecords.filter(
      (rec) =>
        !rosterQuery ||
        rec.rollNumber.toLowerCase().includes(rosterQuery) ||
        (rec.name || '').toLowerCase().includes(rosterQuery)
    );

    const isMobile = window.innerWidth < 768;
    const thead = document.getElementById('teacherRosterHead');
    if (thead) {
      thead.innerHTML = isMobile
        ? `<tr>
            <th>Suffix</th>
            <th>Status</th>
            <th>Action</th>
            <th>Name</th>
            <th>Roll Number</th>
            <th>Origin / Audit</th>
            <th>#</th>
          </tr>`
        : `<tr>
            <th>#</th>
            <th>Roll Number</th>
            <th>Name</th>
            <th>Status</th>
            <th>Origin / Audit</th>
            <th class="text-end">Action</th>
          </tr>`;
    }

    const tbody = document.getElementById('teacherRosterBody');
    if (visibleRecords.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${isMobile ? 7 : 6}" class="text-center py-4 text-muted">No matching student found.</td></tr>`;
      return;
    }

    tbody.innerHTML = visibleRecords
      .map((rec, idx) => {
        let originHtml = '<span class="text-muted small">Pending</span>';
        if (data.isFinalized) {
          originHtml = rec.isModifiedByTeacher
            ? `<span class="badge text-bg-info text-dark">Modified by Teacher</span>
               <div class="small text-muted mt-1">${escapeHtml(rec.lastModifiedByName)} &bull; "${escapeHtml(rec.correctionReason)}"</div>`
            : `<span class="badge text-bg-light border text-dark">Submitted by ${escapeHtml(rec.submittedByRole)}</span>
               <div class="small text-muted mt-1">${escapeHtml(rec.submittedByName)}</div>`;
        }

        const actionHtml = data.isReadOnly
          ? '<span class="badge text-bg-light border text-muted"><i class="bi bi-lock me-1"></i>Read Only</span>'
          : data.isFinalized
            ? `<button class="btn btn-sm btn-outline-primary correct-btn" data-id="${rec.attendanceId}" data-roll="${rec.rollNumber}" data-status="${rec.status}">
                 <i class="bi bi-pencil me-1"></i> Correct
               </button>`
            : `<div class="btn-group btn-group-sm">
                 <button class="btn ${rec.status === 'PRESENT' ? 'btn-success' : 'btn-outline-success'} draft-toggle" data-roll="${rec.rollNumber}" data-set="PRESENT">Present</button>
                 <button class="btn ${rec.status === 'ABSENT' ? 'btn-danger' : 'btn-outline-danger'} draft-toggle" data-roll="${rec.rollNumber}" data-set="ABSENT">Absent</button>
               </div>`;

        if (isMobile) {
          const suffix = escapeHtml(rec.suffix || rec.rollNumber.slice(-2));
          return `
            <tr>
              <td class="font-monospace fw-semibold">${suffix}</td>
              <td>${renderStatusBadge(rec.status)}</td>
              <td class="text-nowrap">${actionHtml}</td>
              <td class="text-nowrap">${escapeHtml(rec.name || '-')}</td>
              <td><span class="roll-chip">${escapeHtml(rec.rollNumber)}</span></td>
              <td class="text-nowrap">${originHtml}</td>
              <td class="text-muted small">${idx + 1}</td>
            </tr>
          `;
        }

        return `
          <tr>
            <td class="text-muted small">${idx + 1}</td>
            <td><span class="roll-chip">${escapeHtml(rec.rollNumber)}</span></td>
            <td>${escapeHtml(rec.name || '-')}</td>
            <td>${renderStatusBadge(rec.status)}</td>
            <td>${originHtml}</td>
            <td class="text-end">${actionHtml}</td>
          </tr>
        `;
      })
      .join('');
  }

  let lastTeacherMobileState = window.innerWidth < 768;
  window.addEventListener('resize', () => {
    const nowMobile = window.innerWidth < 768;
    if (nowMobile !== lastTeacherMobileState) {
      lastTeacherMobileState = nowMobile;
      if (state.currentData) renderSectionTable();
    }
  });

  document.getElementById('teacherYearFilter').addEventListener('change', () => {
    populateSectionDropdown();
    loadSectionAttendance();
  });

  document.getElementById('loadSectionBtn').addEventListener('click', loadSectionAttendance);
  document.getElementById('tExportDayExcelBtn')?.addEventListener('click', () => {
    const sectionCode = document.getElementById('teacherSectionSelect').value;
    const date = document.getElementById('teacherDateInput').value;
    if (!sectionCode) {
      showToast('No allotted section selected.', 'warning');
      return;
    }
    if (!date) {
      showToast('Select a date first.', 'warning');
      return;
    }
    const params = new URLSearchParams({ sectionCode, date });
    window.location.href = `/api/attendance/section/export/excel?${params.toString()}`;
  });
  document.getElementById('tRosterSearch')?.addEventListener('input', renderSectionTable);

  document.getElementById('teacherRosterBody').addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('.draft-toggle');
    if (toggleBtn) {
      const roll = toggleBtn.getAttribute('data-roll');
      const status = toggleBtn.getAttribute('data-set');
      const item = state.draftRecords.find((r) => r.rollNumber === roll);
      if (item) {
        item.status = status;
        renderSectionTable();
      }
      return;
    }

    const corrBtn = e.target.closest('.correct-btn');
    if (corrBtn) {
      const id = corrBtn.getAttribute('data-id');
      const roll = corrBtn.getAttribute('data-roll');
      const currentStatus = corrBtn.getAttribute('data-status');

      document.getElementById('corrAttendanceId').value = id;
      document.getElementById('corrRollLabel').textContent = roll;
      document.getElementById('corrCurrentStatus').innerHTML = renderStatusBadge(currentStatus);
      document.getElementById('corrNewStatus').value = currentStatus === 'PRESENT' ? 'ABSENT' : 'PRESENT';
      document.getElementById('corrReason').value = '';
      correctionModal.show();
    }
  });

  document.getElementById('tPreviewBtn')?.addEventListener('click', async () => {
    if (!state.currentData || state.currentData.isFinalized || state.currentData.isReadOnly) return;
    const suffixInput = document.getElementById('tSuffixTextarea').value;
    const selectedStatus = document.querySelector('input[name="tBulkStatus"]:checked')?.value || 'PRESENT';
    const errorBox = document.getElementById('tPreviewErrorBox');
    const previewBox = document.getElementById('tGeneratedPreviewBox');

    errorBox.classList.add('d-none');
    previewBox.classList.add('d-none');

    if (!suffixInput.trim()) {
      errorBox.textContent = 'Please enter at least one 2-character suffix (e.g., D3, D5) or le-01 for lateral entry.';
      errorBox.classList.remove('d-none');
      return;
    }

    try {
      setLoading(true);
      const res = await apiRequest('/attendance/preview', {
        method: 'POST',
        body: {
          sectionCode: state.currentData.section.code,
          suffixInput,
          selectedStatus,
        },
      });
      const rolls = res.data.enteredRollNumbers || res.data.generatedRollNumbers || [];
      document.getElementById('tGeneratedCount').textContent = rolls.length;
      document.getElementById('tGeneratedChips').innerHTML = rolls
        .map((r) => `<span class="roll-chip">${escapeHtml(r)}</span>`)
        .join('');
      previewBox.classList.remove('d-none');
      document.getElementById('tSuffixTextarea').value = '';

      const rollSet = new Set(rolls);
      state.draftRecords.forEach((rec) => {
        if (rollSet.has(rec.rollNumber)) rec.status = selectedStatus;
      });
      renderSectionTable();
      showToast(`Applied ${selectedStatus} to ${rolls.length} roll numbers. Review remaining students below.`, 'success');
    } catch (err) {
      errorBox.textContent = err.message || 'Invalid suffix input.';
      errorBox.classList.remove('d-none');
    } finally {
      setLoading(false);
    }
  });

  function markRemainingTeacher(targetStatus) {
    let updated = 0;
    state.draftRecords.forEach((r) => {
      if (r.status === 'NOT_MARKED') {
        r.status = targetStatus;
        updated += 1;
      }
    });
    renderSectionTable();
    showToast(
      updated > 0 ? `Marked ${updated} remaining students as ${targetStatus}.` : 'No Not Marked students remaining.',
      updated > 0 ? 'info' : 'warning'
    );
  }

  document.getElementById('tMarkRemainingPresentBtn')?.addEventListener('click', () => markRemainingTeacher('PRESENT'));
  document.getElementById('tMarkRemainingAbsentBtn')?.addEventListener('click', () => markRemainingTeacher('ABSENT'));
  document.getElementById('tClearMarksBtn')?.addEventListener('click', () => {
    state.draftRecords.forEach((r) => {
      r.status = 'NOT_MARKED';
    });
    document.getElementById('tSuffixTextarea').value = '';
    document.getElementById('tPreviewErrorBox')?.classList.add('d-none');
    document.getElementById('tGeneratedPreviewBox')?.classList.add('d-none');
    renderSectionTable();
    showToast('Cleared all marks. All students reset to Not Marked.', 'info');
  });

  document.getElementById('tSubmitBtn').addEventListener('click', async () => {
    const notMarked = state.draftRecords.filter((r) => r.status === 'NOT_MARKED').length;
    if (notMarked > 0) {
      showToast(`${notMarked} student(s) are still Not Marked.`, 'warning');
      return;
    }
    try {
      setLoading(true);
      await apiRequest('/attendance/submit', {
        method: 'POST',
        body: {
          sectionCode: state.currentData.section.code,
          date: state.currentData.date,
          records: state.draftRecords.map((r) => ({
            rollNumber: r.rollNumber,
            status: r.status,
          })),
        },
      });
      showToast('Attendance submitted successfully.', 'success');
      await loadSectionAttendance();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('correctionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const attendanceId = document.getElementById('corrAttendanceId').value;
    const newStatus = document.getElementById('corrNewStatus').value;
    const reason = document.getElementById('corrReason').value.trim();

    try {
      setLoading(true);
      await apiRequest(`/attendance/${attendanceId}/correct`, {
        method: 'PATCH',
        body: { newStatus, reason },
      });
      correctionModal.hide();
      showToast('Attendance corrected and audit log recorded.', 'success');
      await loadSectionAttendance();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  // Section All-Time Cumulative Summary
  let lastSummaryData = null;

  function renderSectionSummaryTable() {
    if (!lastSummaryData) return;
    const query = document.getElementById('sumSearchInput').value.trim().toLowerCase();
    const filtered = lastSummaryData.records.filter(
      (r) =>
        !query ||
        r.rollNumber.toLowerCase().includes(query) ||
        (r.name || '').toLowerCase().includes(query)
    );

    const tbody = document.getElementById('sectionSummaryBody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No matching students found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((r, i) => {
        let pctClass = 'text-bg-success';
        if (r.totalDays === 0) pctClass = 'text-bg-secondary';
        else if (r.attendancePercentage < 65) pctClass = 'text-bg-danger';
        else if (r.attendancePercentage < 75) pctClass = 'text-bg-warning';

        return `
          <tr>
            <td class="text-muted small">${i + 1}</td>
            <td><span class="roll-chip">${escapeHtml(r.rollNumber)}</span></td>
            <td>${escapeHtml(r.name || '-')}</td>
            <td class="text-success fw-semibold">${r.presentDays}</td>
            <td class="text-danger fw-semibold">${r.absentDays}</td>
            <td class="fw-semibold">${r.presentDays} / ${r.totalDays}</td>
            <td><span class="badge ${pctClass}">${r.attendancePercentage}%</span></td>
            <td class="text-end">
              <button class="btn btn-sm btn-outline-primary view-student-days-btn" data-roll="${escapeHtml(r.rollNumber)}">
                View Days
              </button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  async function loadSectionSummary() {
    const sectionCode = document.getElementById('sumSectionSelect').value;
    const startDate = document.getElementById('sumStartDate').value;
    const endDate = document.getElementById('sumEndDate').value;
    if (!sectionCode) return;

    const params = new URLSearchParams({ sectionCode });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);

    try {
      setLoading(true);
      const res = await apiRequest(`/attendance/section-summary?${params.toString()}`);
      lastSummaryData = res.data;

      const rangeText =
        startDate || endDate ? `${startDate || 'Start'} to ${endDate || 'Today'}` : 'All Time';
      document.getElementById('sumHeaderTitle').textContent =
        `${res.data.section.code} Cumulative Record (${rangeText})`;
      document.getElementById('sumWorkingDaysBadge').textContent =
        `${res.data.totalWorkingDays} Working Day(s) Recorded`;

      renderSectionSummaryTable();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('sectionSummaryTabBtn').addEventListener('click', loadSectionSummary);
  document.getElementById('loadSummaryBtn').addEventListener('click', loadSectionSummary);
  document.getElementById('sumSearchInput').addEventListener('input', renderSectionSummaryTable);

  document.getElementById('exportSummaryExcelBtn').addEventListener('click', () => {
    const sectionCode = document.getElementById('sumSectionSelect').value;
    if (!sectionCode) {
      showToast('Select a section first.', 'warning');
      return;
    }
    const startDate = document.getElementById('sumStartDate').value;
    const endDate = document.getElementById('sumEndDate').value;
    const params = new URLSearchParams({ sectionCode });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    window.location.href = `/api/attendance/section-summary/export/excel?${params.toString()}`;
  });

  document.getElementById('exportSummaryCsvBtn').addEventListener('click', () => {
    if (!lastSummaryData || !lastSummaryData.records.length) {
      showToast('Load a section record first before exporting.', 'warning');
      return;
    }
    const lines = ['Roll Number,Name,Present Days,Absent Days,Total Days,Attendance %'];
    for (const r of lastSummaryData.records) {
      lines.push(
        `"${r.rollNumber}","${(r.name || '').replace(/"/g, '""')}",${r.presentDays},${r.absentDays},${r.totalDays},${r.attendancePercentage}%`
      );
    }
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${lastSummaryData.section.code}-all-time-attendance.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  async function loadStudentHistoryByRoll(roll) {
    const query = String(roll || '').trim();
    if (!query) return;
    document.getElementById('historyRollInput').value = query;
    const container = document.getElementById('studentHistoryResult');

    try {
      setLoading(true);
      const res = await apiRequest(`/attendance/student/${encodeURIComponent(query)}`);
      if (res.data.multipleMatches) {
        container.innerHTML = `
          <div class="card">
            <div class="card-header bg-white fw-bold">Select Matching Student (${res.data.matches.length})</div>
            <div class="list-group list-group-flush">
              ${res.data.matches
                .map(
                  (m) => `
                <button type="button" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center pick-student-history" data-roll="${escapeHtml(m.rollNumber)}">
                  <div>
                    <span class="roll-chip me-2">${escapeHtml(m.rollNumber)}</span>
                    <strong>${escapeHtml(m.name)}</strong>
                  </div>
                  <span class="badge text-bg-primary">${escapeHtml(m.sectionCode)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        `;
        return;
      }

      const { student, summary, records } = res.data;

      container.innerHTML = `
        <div class="card mb-3">
          <div class="card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <h5 class="fw-bold mb-1">${escapeHtml(student.rollNumber)} ${student.name ? `- ${escapeHtml(student.name)}` : ''}</h5>
              <span class="badge text-bg-primary">${escapeHtml(student.sectionCode)}</span>
              <span class="badge text-bg-light border text-dark">${escapeHtml(student.year)} Year</span>
            </div>
            <div class="d-flex gap-4 text-center">
              <div><div class="small text-muted">Classes</div><div class="fw-bold fs-5">${summary.totalClasses}</div></div>
              <div><div class="small text-success">Present</div><div class="fw-bold fs-5 text-success">${summary.presentCount}</div></div>
              <div><div class="small text-danger">Absent</div><div class="fw-bold fs-5 text-danger">${summary.absentCount}</div></div>
              <div><div class="small text-primary">Percentage</div><div class="fw-bold fs-5 text-primary">${summary.attendancePercentage}%</div></div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0">
              <thead class="table-light">
                <tr><th>Date</th><th>Session</th><th>Status</th><th>Submitted By</th><th>Correction Info</th></tr>
              </thead>
              <tbody>
                ${
                  records.length === 0
                    ? '<tr><td colspan="5" class="text-center py-4 text-muted">No attendance records found yet.</td></tr>'
                    : records
                        .map(
                          (r) => `
                  <tr>
                    <td class="fw-semibold">${escapeHtml(r.date)}</td>
                    <td>${escapeHtml(r.session)}</td>
                    <td>${renderStatusBadge(r.status)}</td>
                    <td>${escapeHtml(r.submittedByName)} (${escapeHtml(r.submittedByRole)})</td>
                    <td>${r.isModifiedByTeacher ? `<span class="text-info-emphasis">Modified: ${escapeHtml(r.correctionReason)}</span>` : '-'}</td>
                  </tr>
                `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('sectionSummaryBody').addEventListener('click', (e) => {
    const btn = e.target.closest('.view-student-days-btn');
    if (!btn) return;
    const roll = btn.getAttribute('data-roll');
    const tabBtn = document.querySelector('button[data-bs-target="#studentHistoryTab"]');
    if (tabBtn) bootstrap.Tab.getOrCreateInstance(tabBtn).show();
    loadStudentHistoryByRoll(roll);
  });

  // Student History
  document.getElementById('studentHistoryResult').addEventListener('click', (e) => {
    const btn = e.target.closest('.pick-student-history');
    if (btn) {
      loadStudentHistoryByRoll(btn.getAttribute('data-roll'));
    }
  });

  document.getElementById('studentHistoryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const roll = document.getElementById('historyRollInput').value.trim();
    await loadStudentHistoryByRoll(roll);
  });

  // Audit Logs
  async function loadAuditLogs() {
    const sec = document.getElementById('auditSectionFilter').value;
    const action = document.getElementById('auditActionFilter').value;
    const date = document.getElementById('auditDateFilter').value;
    const roll = document.getElementById('auditRollFilter').value.trim().toUpperCase();

    const params = new URLSearchParams();
    if (sec) params.set('sectionCode', sec);
    if (action) params.set('action', action);
    if (date) params.set('date', date);
    if (roll) params.set('rollNumber', roll);

    try {
      setLoading(true);
      const res = await apiRequest(`/attendance/audit-logs?${params.toString()}`);
      const logs = res.data.logs;
      const tbody = document.getElementById('auditTableBody');

      if (logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No audit logs found.</td></tr>';
        return;
      }

      tbody.innerHTML = logs
        .map(
          (l) => `
        <tr>
          <td class="small">${formatDateTimeIST(l.timestamp)}</td>
          <td><span class="badge ${l.action === 'CORRECTION' ? 'text-bg-warning' : 'text-bg-secondary'}">${escapeHtml(l.action)}</span></td>
          <td><span class="roll-chip">${escapeHtml(l.rollNumber)}</span></td>
          <td>${escapeHtml(l.sectionCode)}</td>
          <td>${escapeHtml(l.date)}</td>
          <td class="small">${l.previousStatus ? `${l.previousStatus} &rarr; ` : ''}<strong>${l.newStatus}</strong></td>
          <td class="small">${escapeHtml(l.performedByName)} (${escapeHtml(l.performedByRole)})</td>
          <td class="small">${escapeHtml(l.reason || '-')}</td>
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

  document.getElementById('loadAuditBtn').addEventListener('click', loadAuditLogs);
  document.getElementById('auditSectionFilter').addEventListener('change', loadAuditLogs);
  document.getElementById('auditActionFilter').addEventListener('change', loadAuditLogs);
  document.getElementById('auditDateFilter').addEventListener('change', loadAuditLogs);
  document.getElementById('auditRollFilter').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      loadAuditLogs();
    }
  });
  document.getElementById('auditTabBtn').addEventListener('click', loadAuditLogs);

  await initSections();
  await loadSectionAttendance();

  function syncTeacherSidebarActive(targetHash) {
    const sidebar = document.getElementById('appSidebar');
    if (!sidebar) return;
    sidebar.querySelectorAll('.nav-link').forEach((link) => {
      const href = link.getAttribute('href') || '';
      const isMatch = targetHash ? href.endsWith(targetHash) : href === '/teacher.html';
      link.classList.toggle('active', isMatch);
    });
  }

  document.getElementById('teacherTabs').addEventListener('shown.bs.tab', (e) => {
    const target = e.target.getAttribute('data-bs-target');
    if (target === '#sectionTab') {
      const sec = document.getElementById('teacherSectionSelect').value || 'III-A';
      syncTeacherSidebarActive(`#${sec}`);
    } else if (target === '#sectionSummaryTab') {
      syncTeacherSidebarActive('#section-summary');
    } else if (target === '#studentHistoryTab') {
      syncTeacherSidebarActive('#student-history');
    } else if (target === '#auditTab') {
      syncTeacherSidebarActive('#audit-logs');
    }
  });

  document.getElementById('teacherSectionSelect').addEventListener('change', (e) => {
    syncTeacherSidebarActive(`#${e.target.value}`);
  });

  function handleTeacherHashNavigation() {
    const hash = window.location.hash;
    if (!hash) {
      const tabBtn = document.querySelector('button[data-bs-target="#sectionTab"]');
      if (tabBtn) bootstrap.Tab.getOrCreateInstance(tabBtn).show();
      syncTeacherSidebarActive('');
      return;
    }

    if (['#II-A', '#II-B', '#II-C', '#III-A', '#III-B', '#III-C', '#IV-A', '#IV-B', '#IV-C'].includes(hash)) {
      const secCode = hash.slice(1);
      const tabBtn = document.querySelector('button[data-bs-target="#sectionTab"]');
      if (tabBtn) bootstrap.Tab.getOrCreateInstance(tabBtn).show();
      const yearSelect = document.getElementById('teacherYearFilter');
      if (yearSelect) {
        yearSelect.value = '';
        populateSectionDropdown();
      }
      const select = document.getElementById('teacherSectionSelect');
      if (select) {
        select.value = secCode;
        loadSectionAttendance();
      }
      syncTeacherSidebarActive(hash);
      return;
    }

    if (hash === '#section-summary') {
      const btn = document.querySelector('button[data-bs-target="#sectionSummaryTab"]');
      if (btn) {
        bootstrap.Tab.getOrCreateInstance(btn).show();
        loadSectionSummary();
      }
      syncTeacherSidebarActive('#section-summary');
    } else if (hash === '#student-history') {
      const btn = document.querySelector('button[data-bs-target="#studentHistoryTab"]');
      if (btn) bootstrap.Tab.getOrCreateInstance(btn).show();
      syncTeacherSidebarActive('#student-history');
    } else if (hash === '#audit-logs') {
      const btn = document.querySelector('button[data-bs-target="#auditTab"]');
      if (btn) {
        bootstrap.Tab.getOrCreateInstance(btn).show();
        loadAuditLogs();
      }
      syncTeacherSidebarActive('#audit-logs');
    } else if (hash === '#manage-students') {
      const btn = document.getElementById('tManageStudentsTabBtn');
      if (btn) {
        bootstrap.Tab.getOrCreateInstance(btn).show();
        loadTeacherManageStudents();
      }
      syncTeacherSidebarActive('#manage-students');
    } else if (hash === '#bus-students') {
      const btn = document.getElementById('tBusStudentsTabBtn');
      if (btn) {
        bootstrap.Tab.getOrCreateInstance(btn).show();
        loadTeacherBusStudents();
      }
      syncTeacherSidebarActive('#bus-students');
    } else if (hash === '#hostlers') {
      const btn = document.getElementById('tHostlersTabBtn');
      if (btn) {
        bootstrap.Tab.getOrCreateInstance(btn).show();
        loadTeacherHostlers();
      }
      syncTeacherSidebarActive('#hostlers');
    }
  }

  // --- Class Teacher: Manage Students, Bus Students, Hostlers (Allotted Section Only) ---
  async function loadTeacherManageStudents() {
    const fee = document.getElementById('tMsFeeFilter').value;
    const cat = document.getElementById('tMsCategoryFilter').value;
    const q = document.getElementById('tMsSearchInput').value.trim();
    const params = new URLSearchParams({ assignedOnly: 'true' });
    if (fee) params.set('feeCategory', fee);
    if (cat) params.set('residenceType', cat);
    if (q) params.set('search', q);

    try {
      setLoading(true);
      const res = await apiRequest(`/students?${params.toString()}`);
      const allotted = res.data.allottedSections || [];
      const banner = document.getElementById('tAssignedClassBanner');
      if (banner) {
        banner.innerHTML =
          allotted.length > 0
            ? `<i class="bi bi-shield-check me-1"></i> Showing students from your allotted Class Teacher section(s): <strong>${escapeHtml(allotted.join(', '))}</strong>.`
            : '<i class="bi bi-info-circle me-1"></i> You are not currently allotted as Class Teacher for any section. Ask HOD to allot a section.';
      }

      const list = res.data.students || [];
      const tbody = document.getElementById('tMsTableBody');
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No assigned class students found.</td></tr>';
        return;
      }
      tbody.innerHTML = list
        .map((s, idx) => {
          const curRes = s.residenceType || 'UNASSIGNED';
          const isBus = curRes === 'BUS';
          const isHostler = curRes === 'COLLEGE_HOSTEL' || curRes === 'NON_COLLEGE_HOSTEL';
          return `
        <tr>
          <td class="text-muted small">${idx + 1}</td>
          <td><span class="roll-chip">${escapeHtml(s.rollNumber)}</span></td>
          <td>${escapeHtml(s.name || '-')}</td>
          <td>${escapeHtml(s.sectionCode)}</td>
          <td>
            <select class="form-select form-select-sm t-ms-fee-select" data-id="${s._id}">
              <option value="UNASSIGNED" ${(s.feeCategory || 'UNASSIGNED') === 'UNASSIGNED' ? 'selected' : ''}>Unassigned</option>
              <option value="PMS" ${s.feeCategory === 'PMS' ? 'selected' : ''}>PMS</option>
              <option value="NON-PMS" ${s.feeCategory === 'NON-PMS' ? 'selected' : ''}>NON-PMS</option>
              <option value="NPMS" ${s.feeCategory === 'NPMS' ? 'selected' : ''}>NPMS</option>
              <option value="MANAGEMENT" ${s.feeCategory === 'MANAGEMENT' ? 'selected' : ''}>Management</option>
            </select>
          </td>
          <td>
            <select class="form-select form-select-sm t-ms-cat-select" data-id="${s._id}">
              <option value="UNASSIGNED" ${curRes === 'UNASSIGNED' ? 'selected' : ''}>Unassigned</option>
              <option value="BUS" ${isBus ? 'selected' : ''} ${isHostler ? 'disabled' : ''}>Bus Student${isHostler ? ' (Locked)' : ''}</option>
              <option value="COLLEGE_HOSTEL" ${curRes === 'COLLEGE_HOSTEL' ? 'selected' : ''} ${isBus ? 'disabled' : ''}>College Hostler${isBus ? ' (Locked)' : ''}</option>
              <option value="NON_COLLEGE_HOSTEL" ${curRes === 'NON_COLLEGE_HOSTEL' ? 'selected' : ''} ${isBus ? 'disabled' : ''}>Non-College Hostler${isBus ? ' (Locked)' : ''}</option>
              <option value="DAY_SCHOLAR" ${curRes === 'DAY_SCHOLAR' ? 'selected' : ''}>Day Scholar</option>
            </select>
          </td>
          <td>
            <input type="text" class="form-control form-control-sm t-ms-note-input" data-id="${s._id}" value="${escapeHtml(s.residenceNote || '')}" placeholder="Bus No / Hostel Block..." />
          </td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-primary t-ms-save-btn" data-id="${s._id}">Save</button>
          </td>
        </tr>
      `;
        })
        .join('');
    } catch (err) {
      showToast(err.message || 'Failed to load assigned students.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('tManageStudentsTabBtn')?.addEventListener('click', loadTeacherManageStudents);
  document.getElementById('tMsLoadBtn')?.addEventListener('click', loadTeacherManageStudents);
  document.getElementById('tMsFeeFilter')?.addEventListener('change', loadTeacherManageStudents);
  document.getElementById('tMsCategoryFilter')?.addEventListener('change', loadTeacherManageStudents);
  document.getElementById('tMsTableBody')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.t-ms-save-btn');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const feeCategory = document.querySelector(`.t-ms-fee-select[data-id="${id}"]`)?.value;
    const residenceType = document.querySelector(`.t-ms-cat-select[data-id="${id}"]`)?.value;
    const residenceNote = document.querySelector(`.t-ms-note-input[data-id="${id}"]`)?.value.trim() || '';
    try {
      await apiRequest(`/students/${id}`, {
        method: 'PATCH',
        body: { feeCategory, residenceType, residenceNote },
      });
      showToast('Student details saved.', 'success');
      await loadTeacherManageStudents();
    } catch (err) {
      showToast(err.message || 'Update failed.', 'danger');
    }
  });

  async function loadTeacherBusStudents() {
    const q = document.getElementById('tBusSearchInput').value.trim().toLowerCase();
    try {
      setLoading(true);
      const res = await apiRequest('/students?assignedOnly=true&residenceType=BUS');
      const allBus = res.data.students || [];
      document.getElementById('tBusTotalCount').textContent = allBus.length;
      document.getElementById('tBusIICount').textContent = allBus.filter((s) => s.year === 'II').length;
      document.getElementById('tBusIIICount').textContent = allBus.filter((s) => s.year === 'III').length;

      const filtered = allBus.filter(
        (s) =>
          !q ||
          s.rollNumber.toLowerCase().includes(q) ||
          (s.name || '').toLowerCase().includes(q) ||
          (s.residenceNote || '').toLowerCase().includes(q)
      );
      const tbody = document.getElementById('tBusTableBody');
      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">No bus students found in your allotted class.</td></tr>';
        return;
      }
      tbody.innerHTML = filtered
        .map(
          (s, idx) => `
        <tr>
          <td class="text-muted small">${idx + 1}</td>
          <td><span class="roll-chip">${escapeHtml(s.rollNumber)}</span></td>
          <td>${escapeHtml(s.name || '-')}</td>
          <td>${escapeHtml(s.sectionCode)}</td>
          <td class="small text-muted">${escapeHtml(s.residenceNote || '-')}</td>
        </tr>
      `
        )
        .join('');
    } catch (err) {
      showToast(err.message || 'Failed to load bus students.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('tBusStudentsTabBtn')?.addEventListener('click', loadTeacherBusStudents);
  document.getElementById('tBusSearchInput')?.addEventListener('input', loadTeacherBusStudents);
  document.getElementById('tBusExportExcelBtn')?.addEventListener('click', () => {
    const params = new URLSearchParams({ assignedOnly: 'true', residenceType: 'BUS' });
    const q = document.getElementById('tBusSearchInput').value.trim();
    if (q) params.set('search', q);
    window.location.href = `/api/students/export/excel?${params.toString()}`;
  });

  async function loadTeacherHostlers() {
    const typeFilter = document.getElementById('tHostelTypeFilter').value || 'HOSTLERS';
    const q = document.getElementById('tHostelSearchInput').value.trim().toLowerCase();
    try {
      setLoading(true);
      const res = await apiRequest('/students?assignedOnly=true&residenceType=HOSTLERS');
      const allHostlers = res.data.students || [];
      document.getElementById('tHostelTotalCount').textContent = allHostlers.length;
      document.getElementById('tHostelCollegeCount').textContent = allHostlers.filter(
        (s) => s.residenceType === 'COLLEGE_HOSTEL'
      ).length;
      document.getElementById('tHostelNonCollegeCount').textContent = allHostlers.filter(
        (s) => s.residenceType === 'NON_COLLEGE_HOSTEL'
      ).length;

      const filtered = allHostlers.filter((s) => {
        const okType = typeFilter === 'HOSTLERS' || s.residenceType === typeFilter;
        const okSearch =
          !q ||
          s.rollNumber.toLowerCase().includes(q) ||
          (s.name || '').toLowerCase().includes(q) ||
          (s.residenceNote || '').toLowerCase().includes(q);
        return okType && okSearch;
      });

      const tbody = document.getElementById('tHostelTableBody');
      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No hostlers found in your allotted class.</td></tr>';
        return;
      }
      tbody.innerHTML = filtered
        .map(
          (s, idx) => `
        <tr>
          <td class="text-muted small">${idx + 1}</td>
          <td><span class="roll-chip">${escapeHtml(s.rollNumber)}</span></td>
          <td>${escapeHtml(s.name || '-')}</td>
          <td>${escapeHtml(s.sectionCode)}</td>
          <td>
            <span class="badge ${s.residenceType === 'COLLEGE_HOSTEL' ? 'text-bg-success' : 'text-bg-warning'}">
              ${s.residenceType === 'COLLEGE_HOSTEL' ? 'College Hostler' : 'Non-College Hostler'}
            </span>
          </td>
          <td class="small text-muted">${escapeHtml(s.residenceNote || '-')}</td>
        </tr>
      `
        )
        .join('');
    } catch (err) {
      showToast(err.message || 'Failed to load hostlers.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('tHostlersTabBtn')?.addEventListener('click', loadTeacherHostlers);
  document.getElementById('tHostelTypeFilter')?.addEventListener('change', loadTeacherHostlers);
  document.getElementById('tHostelSearchInput')?.addEventListener('input', loadTeacherHostlers);
  document.getElementById('tHostelExportExcelBtn')?.addEventListener('click', () => {
    const typeFilter = document.getElementById('tHostelTypeFilter').value || 'HOSTLERS';
    const q = document.getElementById('tHostelSearchInput').value.trim();
    const params = new URLSearchParams({ assignedOnly: 'true', residenceType: typeFilter });
    if (q) params.set('search', q);
    window.location.href = `/api/students/export/excel?${params.toString()}`;
  });

  window.addEventListener('hashchange', handleTeacherHashNavigation);
  handleTeacherHashNavigation();
});
