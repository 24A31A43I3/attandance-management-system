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
    document.getElementById('teacherDateInput').value = res.data.todayIST;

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
  }

  async function loadSectionAttendance() {
    const sectionCode = document.getElementById('teacherSectionSelect').value;
    const date = document.getElementById('teacherDateInput').value;
    if (!sectionCode) return;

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

    document.getElementById('tTotal').textContent = state.draftRecords.length;
    document.getElementById('tPresent').textContent = present;
    document.getElementById('tAbsent').textContent = absent;
    document.getElementById('tTableTitle').textContent = `${data.section.code} Attendance (${data.date})`;

    const submitControls = document.getElementById('teacherSubmitControls');

    if (data.isFinalized) {
      document.getElementById('tStatusLabel').innerHTML = data.isReadOnly
        ? '<span class="badge text-bg-success">Finalized</span> <span class="badge text-bg-secondary">Read Only</span>'
        : '<span class="badge text-bg-success">Finalized</span>';
      document.getElementById('tSubMeta').textContent = data.isReadOnly
        ? `Class Teacher: ${data.section.classTeacherName || 'Not Allotted'}`
        : data.submissionMeta
          ? `By ${data.submissionMeta.submittedByName} (${data.submissionMeta.submittedByRole})`
          : '';
      submitControls.classList.add('d-none');
    } else {
      document.getElementById('tStatusLabel').innerHTML = data.isReadOnly
        ? '<span class="badge text-bg-warning">Not Submitted</span> <span class="badge text-bg-secondary">Read Only</span>'
        : '<span class="badge text-bg-warning">Not Submitted</span>';
      document.getElementById('tSubMeta').textContent = data.isReadOnly
        ? `Only allotted Class Teacher (${data.section.classTeacherName || 'None'}) can submit`
        : 'Allotted Class Teacher can submit complete attendance';
      submitControls.classList.toggle('d-none', Boolean(data.isReadOnly));
    }

    const rosterQuery = (document.getElementById('tRosterSearch')?.value || '').trim().toLowerCase();
    const visibleRecords = state.draftRecords.filter(
      (rec) =>
        !rosterQuery ||
        rec.rollNumber.toLowerCase().includes(rosterQuery) ||
        (rec.name || '').toLowerCase().includes(rosterQuery)
    );

    const tbody = document.getElementById('teacherRosterBody');
    if (visibleRecords.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No matching student found.</td></tr>';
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

  document.getElementById('teacherYearFilter').addEventListener('change', () => {
    populateSectionDropdown();
    loadSectionAttendance();
  });

  document.getElementById('loadSectionBtn').addEventListener('click', loadSectionAttendance);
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

  document.getElementById('tMarkAllPresentBtn').addEventListener('click', () => {
    state.draftRecords.forEach((r) => {
      r.status = 'PRESENT';
    });
    renderSectionTable();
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
      link.classList.toggle('active', Boolean(targetHash && href.endsWith(targetHash)));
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
      const sec = document.getElementById('teacherSectionSelect').value || 'III-A';
      syncTeacherSidebarActive(`#${sec}`);
      return;
    }

    if (['#II-A', '#II-B', '#II-C', '#III-A', '#III-B', '#III-C'].includes(hash)) {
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
    }
  }

  window.addEventListener('hashchange', handleTeacherHashNavigation);
  handleTeacherHashNavigation();
});
