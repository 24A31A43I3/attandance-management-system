document.addEventListener('DOMContentLoaded', async () => {
  const user = await initAuthenticatedLayout({
    allowedRoles: ['HOD', 'ADMIN'],
    pageTitle: 'HOD Department Analytics',
    activeNav: 'hod',
  });
  if (!user) return;

  const absModal = new bootstrap.Modal(document.getElementById('absenteesModal'));

  async function initDates() {
    const health = await apiRequest('/health');
    const today = health.todayIST;
    document.getElementById('hodDateFilter').value = today;
    document.getElementById('dailyStartDate').value = today;
    document.getElementById('dailyEndDate').value = today;

    try {
      const stuRes = await apiRequest('/students');
      const dl = document.getElementById('hodStudentRollDatalist');
      if (dl && stuRes?.data?.students) {
        dl.innerHTML = stuRes.data.students
          .map((s) => `<option value="${escapeHtml(s.rollNumber)}">${escapeHtml(s.name || '')} (${escapeHtml(s.sectionCode)})</option>`)
          .join('');
      }
    } catch {
      // Non-blocking autocomplete
    }
  }

  function getFilterParams() {
    const params = new URLSearchParams();
    const date = document.getElementById('hodDateFilter').value;
    const year = document.getElementById('hodYearFilter').value;
    const sectionCode = document.getElementById('hodSectionFilter').value;
    if (date) params.set('date', date);
    if (year) params.set('year', year);
    if (sectionCode) params.set('sectionCode', sectionCode);
    return params;
  }

  function renderSectionCardsHtml(sectionsList) {
    const yearThemeMap = {
      II: {
        hex: '#198754',
        badgeStyle: 'background-color: #198754; color: #fff;',
        pillStyle: 'background-color: rgba(25, 135, 84, 0.12); border: 1px solid rgba(25, 135, 84, 0.35); color: #198754;',
      },
      III: {
        hex: '#0d6efd',
        badgeStyle: 'background-color: #0d6efd; color: #fff;',
        pillStyle: 'background-color: rgba(13, 110, 253, 0.12); border: 1px solid rgba(13, 110, 253, 0.35); color: #0d6efd;',
      },
      IV: {
        hex: '#6f42c1',
        badgeStyle: 'background-color: #6f42c1; color: #fff;',
        pillStyle: 'background-color: rgba(111, 66, 193, 0.12); border: 1px solid rgba(111, 66, 193, 0.35); color: #6f42c1;',
      },
    };

    return sectionsList
      .map((sec) => {
        const theme = yearThemeMap[sec.year] || yearThemeMap.II;
        return `
        <div class="col-md-4 col-sm-6">
          <div class="card section-card-clickable h-100" data-section="${escapeHtml(sec.code)}" style="border-top: 3px solid ${theme.hex};">
            <div class="card-body p-3">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h5 class="fw-bold mb-0" style="color: ${theme.hex};">${escapeHtml(sec.code)}</h5>
                ${
                  sec.isFinalized
                    ? `<span class="badge" style="${theme.badgeStyle}">${sec.attendancePercentage}%</span>`
                    : '<span class="badge text-bg-warning">Pending</span>'
                }
              </div>
              <div class="small text-muted text-truncate mb-2" title="Strength: ${sec.totalStudents} Students${sec.classTeacherName ? ` • Class Teacher: ${escapeHtml(sec.classTeacherName)}` : ''}">
                Strength: ${sec.totalStudents}${sec.classTeacherName ? ` &bull; <strong>${escapeHtml(sec.classTeacherName)}</strong>` : ''}
              </div>
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 my-2">
                <div class="px-2 py-1 rounded-2 d-inline-flex align-items-baseline gap-1" style="${theme.pillStyle}">
                  <span class="small fw-semibold">Present:</span>
                  <span class="fs-5 fw-bold lh-1">${sec.presentCount}</span>
                </div>
                <div class="d-flex gap-2 small">
                  <span class="text-danger fw-semibold">Absent: ${sec.absentCount}</span>
                  <span class="text-muted">Not Marked: ${sec.notMarkedCount}</span>
                </div>
              </div>
              <div class="d-flex justify-content-between align-items-center gap-2 small text-muted mt-2 pt-2 border-top">
                <span class="text-truncate" title="${sec.submittedByName ? `Submitted by ${escapeHtml(sec.submittedByName)} (${escapeHtml(sec.submittedByRole)})` : 'Not submitted yet'}">
                  ${
                    sec.submittedByName
                      ? `Submitted by ${escapeHtml(sec.submittedByName)}`
                      : 'Not submitted yet'
                  }
                </span>
                <span class="text-primary text-nowrap"><i class="bi bi-eye me-1"></i>Absentees</span>
              </div>
            </div>
          </div>
        </div>
      `;
      })
      .join('');
  }

  async function openFilteredSectionsView({ year = '', sectionCode = '' } = {}) {
    if (!year && !sectionCode) {
      restoreFullDashboard();
      return;
    }
    const dateVal = document.getElementById('hodDateFilter').value;
    const params = new URLSearchParams({ date: dateVal });
    if (year) params.set('year', year);
    if (sectionCode) params.set('sectionCode', sectionCode);

    try {
      setLoading(true);
      const secRes = await apiRequest(`/hod/overview?${params.toString()}`);
      const secs = secRes.data.sections || [];

      document.getElementById('hodOverviewSection')?.classList.add('d-none');
      document.getElementById('hodMainTabs')?.classList.add('d-none');
      document.getElementById('hodMainTabContent')?.classList.add('d-none');
      document.getElementById('hodFilterBar')?.classList.remove('d-none');
      document.getElementById('hodFilteredView')?.classList.remove('d-none');

      document.getElementById('hodSingleSectionContent').innerHTML = `
        <div class="row g-3">${renderSectionCardsHtml(secs)}</div>
      `;
    } catch (err) {
      showToast(err.message || 'Failed to load section overview.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('hodSingleSectionContent')?.addEventListener('click', async (e) => {
    const card = e.target.closest('[data-section]');
    if (!card) return;
    await openSectionRosterModal(card.getAttribute('data-section'));
  });

  function restoreFullDashboard() {
    document.getElementById('hodFilteredView')?.classList.add('d-none');
    const singleContent = document.getElementById('hodSingleSectionContent');
    if (singleContent) singleContent.innerHTML = '';
    document.getElementById('hodOverviewSection')?.classList.remove('d-none');
    document.getElementById('hodMainTabs')?.classList.remove('d-none');
    document.getElementById('hodMainTabContent')?.classList.remove('d-none');
    document.getElementById('hodFilterBar')?.classList.remove('d-none');
    setActivePaneOnly('hodSectionsTab');
  }

  async function loadOverview() {
    try {
      setLoading(true);
      const params = getFilterParams();
      const dateVal = document.getElementById('hodDateFilter').value;
      const sectionFilterVal = document.getElementById('hodSectionFilter').value;

      const yearFilterVal = document.getElementById('hodYearFilter').value;
      const [res, summaryRes] = await Promise.all([
        apiRequest(`/hod/overview?${params.toString()}`),
        (sectionFilterVal || yearFilterVal)
          ? apiRequest(`/hod/overview?date=${encodeURIComponent(dateVal)}`)
          : Promise.resolve(null),
      ]);

      const { department, sections, date } = res.data;
      const summaryData = summaryRes ? summaryRes.data : res.data;
      const allSections = summaryData.sections;
      const summaryDept = summaryData.department;

      const secondYearSections = allSections.filter((s) => s.year === 'II');
      const thirdYearSections = allSections.filter((s) => s.year === 'III');
      const fourthYearSections = allSections.filter((s) => s.year === 'IV');

      const iiTotal = secondYearSections.reduce((acc, s) => acc + s.totalStudents, 0);
      const iiPres = secondYearSections.reduce((acc, s) => acc + s.presentCount, 0);
      const iiAbs = secondYearSections.reduce((acc, s) => acc + s.absentCount, 0);
      const iiFin = secondYearSections.filter((s) => s.isFinalized).length;
      const iiPct = iiTotal > 0 ? Number(((iiPres / iiTotal) * 100).toFixed(2)) : 0;

      const iiiTotal = thirdYearSections.reduce((acc, s) => acc + s.totalStudents, 0);
      const iiiPres = thirdYearSections.reduce((acc, s) => acc + s.presentCount, 0);
      const iiiAbs = thirdYearSections.reduce((acc, s) => acc + s.absentCount, 0);
      const iiiFin = thirdYearSections.filter((s) => s.isFinalized).length;
      const iiiPct = iiiTotal > 0 ? Number(((iiiPres / iiiTotal) * 100).toFixed(2)) : 0;

      const ivTotal = fourthYearSections.reduce((acc, s) => acc + s.totalStudents, 0);
      const ivPres = fourthYearSections.reduce((acc, s) => acc + s.presentCount, 0);
      const ivAbs = fourthYearSections.reduce((acc, s) => acc + s.absentCount, 0);
      const ivFin = fourthYearSections.filter((s) => s.isFinalized).length;
      const ivPct = ivTotal > 0 ? Number(((ivPres / ivTotal) * 100).toFixed(2)) : 0;

      document.getElementById('hodDeptStrength').textContent = department.totalDepartmentStrength;
      document.getElementById('hodSecondYearPresent').innerHTML = `${iiPres} <span class="fs-6 fw-normal text-muted">/ ${iiTotal}</span>`;
      document.getElementById('hodSecondYearPct').textContent = `${iiPct}%`;
      document.getElementById('hodSecondYearMeta').textContent = `${iiFin} / ${secondYearSections.length} finalized • Absent: ${iiAbs}`;
      document.getElementById('hodThirdYearPresent').innerHTML = `${iiiPres} <span class="fs-6 fw-normal text-muted">/ ${iiiTotal}</span>`;
      document.getElementById('hodThirdYearPct').textContent = `${iiiPct}%`;
      document.getElementById('hodThirdYearMeta').textContent = `${iiiFin} / ${thirdYearSections.length} finalized • Absent: ${iiiAbs}`;
      document.getElementById('hodFourthYearPresent').innerHTML = `${ivPres} <span class="fs-6 fw-normal text-muted">/ ${ivTotal}</span>`;
      document.getElementById('hodFourthYearPct').textContent = `${ivPct}%`;
      document.getElementById('hodFourthYearMeta').textContent = `${ivFin} / ${fourthYearSections.length} finalized • Absent: ${ivAbs}`;

      const renderSectionBlock = (sec) => `
        <div class="col-lg-3 col-md-6">
          <div class="card h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h6 class="fw-bold mb-0">${escapeHtml(sec.code)}</h6>
                ${
                  sec.isFinalized
                    ? `<span class="badge text-bg-success">${sec.attendancePercentage}%</span>`
                    : '<span class="badge text-bg-warning">Pending</span>'
                }
              </div>
              <div class="fs-5 fw-bold text-success mb-1">${sec.presentCount} <span class="fs-6 fw-normal text-muted">/ ${sec.totalStudents}</span></div>
              <div class="progress mb-2" style="height: 8px;">
                <div class="progress-bar bg-success" style="width: ${sec.attendancePercentage}%"></div>
              </div>
              <div class="d-flex justify-content-between small text-muted">
                <span class="text-danger">Absent: <strong>${sec.absentCount}</strong></span>
                <span>${sec.isFinalized ? 'Finalized' : 'Not Submitted'}</span>
              </div>
            </div>
          </div>
        </div>
      `;

      const renderYearTotalBlock = (yearLabel, yearSections) => {
        const totalStu = yearSections.reduce((acc, s) => acc + s.totalStudents, 0);
        const totalPres = yearSections.reduce((acc, s) => acc + s.presentCount, 0);
        const totalAbs = yearSections.reduce((acc, s) => acc + s.absentCount, 0);
        const finalizedCnt = yearSections.filter((s) => s.isFinalized).length;
        const pct = totalStu > 0 ? Number(((totalPres / totalStu) * 100).toFixed(2)) : 0;
        return `
          <div class="col-lg-3 col-md-6">
            <div class="card h-100 border-primary border-opacity-50 bg-primary bg-opacity-10">
              <div class="card-body">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <h6 class="fw-bold mb-0 text-primary">Total ${escapeHtml(yearLabel)}</h6>
                  <span class="badge text-bg-primary">${pct}%</span>
                </div>
                <div class="fs-5 fw-bold text-primary mb-1">${totalPres} <span class="fs-6 fw-normal text-muted">/ ${totalStu}</span></div>
                <div class="progress mb-2" style="height: 8px;">
                  <div class="progress-bar bg-primary" style="width: ${pct}%"></div>
                </div>
                <div class="d-flex justify-content-between small text-muted">
                  <span class="text-danger">Absent: <strong>${totalAbs}</strong></span>
                  <span>Finalized: ${finalizedCnt}/${yearSections.length}</span>
                </div>
              </div>
            </div>
          </div>
        `;
      };

      const deptTotalHtml = `
        <div class="col-12">
          <div class="card border-dark border-opacity-25 bg-light">
            <div class="card-body py-2 px-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div class="fw-bold text-dark">Department Total (II, III &amp; IV Year): <span class="text-primary">${summaryDept.presentCount} / ${summaryDept.totalDepartmentStrength}</span> Present</div>
              <div class="d-flex gap-3 small">
                <span class="text-danger fw-semibold">Absent: ${summaryDept.absentCount}</span>
                <span class="text-muted">Finalized: ${summaryDept.finalizedSectionsCount}/${summaryDept.totalSectionsCount}</span>
                <span class="badge text-bg-dark">${summaryDept.attendancePercentage}%</span>
              </div>
            </div>
          </div>
        </div>
      `;

      const yearCompEl = document.getElementById('yearComparisonRow');
      if (yearCompEl) {
        yearCompEl.innerHTML =
          secondYearSections.map(renderSectionBlock).join('') +
          renderYearTotalBlock('II Year', secondYearSections) +
          thirdYearSections.map(renderSectionBlock).join('') +
          renderYearTotalBlock('III Year', thirdYearSections) +
          fourthYearSections.map(renderSectionBlock).join('') +
          renderYearTotalBlock('IV Year', fourthYearSections) +
          deptTotalHtml;
      }

      // Section cards (filtered by Year / Section dropdowns; shows all 6 II & III Year sections by default)
      document.getElementById('sectionsGrid').innerHTML = renderSectionCardsHtml(sections);
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  let modalRecords = [];

  function renderSectionModalTable(filterStatus = 'ALL') {
    const filtered = modalRecords.filter((r) => filterStatus === 'ALL' || r.status === filterStatus);
    const tbody = document.getElementById('secModalTableBody');
    if (!tbody) return;
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center py-3 text-muted">No students match this filter.</td></tr>';
      return;
    }
    tbody.innerHTML = filtered
      .map(
        (r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><span class="roll-chip">${escapeHtml(r.rollNumber)}</span></td>
        <td>${escapeHtml(r.name || '-')}</td>
        <td>${renderStatusBadge(r.status)}</td>
        <td class="small">${
          r.isModifiedByTeacher
            ? `Modified: ${escapeHtml(r.correctionReason)}`
            : r.submittedByName
              ? `${escapeHtml(r.submittedByName)} (${escapeHtml(r.submittedByRole)})`
              : '-'
        }</td>
      </tr>
    `
      )
      .join('');
  }

  async function openSectionRosterModal(sectionCode) {
    if (!sectionCode) return;
    const date = document.getElementById('hodDateFilter').value;

    try {
      setLoading(true);
      const res = await apiRequest(
        `/attendance/section?sectionCode=${encodeURIComponent(sectionCode)}&date=${encodeURIComponent(date)}`
      );
      const data = res.data;
      modalRecords = data.records;

      document.getElementById('absModalTitle').textContent =
        `${data.section.code} Attendance Roster (${data.date})`;

      const body = document.getElementById('absModalBody');
      body.innerHTML = `
        <div class="mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div class="d-flex gap-3 small text-muted">
            <span>Total: <strong>${data.counts.total}</strong></span>
            <span class="text-success">Present: <strong>${data.counts.present}</strong></span>
            <span class="text-danger">Absent: <strong>${data.counts.absent}</strong></span>
            <span class="text-warning">Not Marked: <strong>${data.counts.notMarked}</strong></span>
          </div>
          <div class="btn-group btn-group-sm" id="secModalFilterGroup">
            <button type="button" class="btn btn-primary active" data-filter="ALL">All (${data.counts.total})</button>
            <button type="button" class="btn btn-outline-success" data-filter="PRESENT">Present (${data.counts.present})</button>
            <button type="button" class="btn btn-outline-danger" data-filter="ABSENT">Absent (${data.counts.absent})</button>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle mb-0">
            <thead class="table-light">
              <tr><th>#</th><th>Roll Number</th><th>Name</th><th>Status</th><th>Origin / Notes</th></tr>
            </thead>
            <tbody id="secModalTableBody"></tbody>
          </table>
        </div>
      `;

      document.getElementById('secModalFilterGroup').addEventListener('click', (ev) => {
        const btn = ev.target.closest('button[data-filter]');
        if (!btn) return;
        renderSectionModalTable(btn.getAttribute('data-filter'));
      });

      renderSectionModalTable('ALL');
      absModal.show();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('sectionsGrid').addEventListener('click', async (e) => {
    const card = e.target.closest('[data-section]');
    if (!card) return;
    await openSectionRosterModal(card.getAttribute('data-section'));
  });

  async function loadDayRecords() {
    const params = getFilterParams();
    const status = document.getElementById('hodDayStatusFilter').value;
    const search = document.getElementById('hodDayRollSearch').value.trim().toUpperCase();
    if (status && status !== 'ALL') params.set('status', status);
    if (search) params.set('search', search);

    try {
      setLoading(true);
      const res = await apiRequest(`/hod/attendance-records?${params.toString()}`);
      const { records, totalCount, presentCount, absentCount, date } = res.data;
      document.getElementById('hodDayRecordsSummary').textContent =
        `${date}: ${totalCount} record(s) (Present: ${presentCount}, Absent: ${absentCount})`;

      const tbody = document.getElementById('hodDayRecordsBody');
      if (records.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No attendance records found for the selected filters.</td></tr>';
        return;
      }

      tbody.innerHTML = records
        .map(
          (r, i) => `
        <tr>
          <td class="text-muted small">${i + 1}</td>
          <td><a href="#roll-history" class="roll-chip text-decoration-none roll-history-link" data-roll="${escapeHtml(r.rollNumber)}" title="View full attendance history">${escapeHtml(r.rollNumber)}</a></td>
          <td>${escapeHtml(r.name || '-')}</td>
          <td>${escapeHtml(r.sectionCode)}</td>
          <td>${escapeHtml(r.date)}</td>
          <td>${renderStatusBadge(r.status)}</td>
          <td class="small">${
            r.isModifiedByTeacher
              ? `Teacher Correction: ${escapeHtml(r.correctionReason)}`
              : `${escapeHtml(r.submittedByName)} (${escapeHtml(r.submittedByRole)})`
          }</td>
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

  document.getElementById('hodDayRecordsTabBtn')?.addEventListener('click', loadDayRecords);
  document.getElementById('loadDayRecordsBtn').addEventListener('click', loadDayRecords);

  async function lookupRollHistory(roll) {
    const query = String(roll || '').trim();
    if (!query) return;
    document.getElementById('hodRollHistoryInput').value = query;
    const container = document.getElementById('hodRollHistoryResult');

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
                <button type="button" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center hod-pick-student-history" data-roll="${escapeHtml(m.rollNumber)}">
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
              <div><div class="small text-muted">Total Days</div><div class="fw-bold fs-5">${summary.totalClasses}</div></div>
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
                <tr><th>Date</th><th>Session</th><th>Status</th><th>Submitted By</th><th>Correction Info</th><th class="text-end">Modify</th></tr>
              </thead>
              <tbody>
                ${
                  records.length === 0
                    ? '<tr><td colspan="6" class="text-center py-4 text-muted">No attendance records found for this roll number yet.</td></tr>'
                    : records
                        .map(
                          (r) => `
                  <tr>
                    <td class="fw-semibold">${escapeHtml(r.date)}</td>
                    <td>${escapeHtml(r.session)}</td>
                    <td>${renderStatusBadge(r.status)}</td>
                    <td>${escapeHtml(r.submittedByName)} (${escapeHtml(r.submittedByRole)})</td>
                    <td>${r.correctionReason ? `<span class="text-info-emphasis">Modified (${escapeHtml(r.lastModifiedByRole || 'TEACHER')}): ${escapeHtml(r.correctionReason)}</span>` : '-'}</td>
                    <td class="text-end">
                      <button type="button" class="btn btn-sm btn-outline-primary hod-modify-att-btn" data-id="${r._id}" data-roll="${escapeHtml(student.rollNumber)}" data-date="${escapeHtml(r.date)}" data-status="${escapeHtml(r.status)}">
                        <i class="bi bi-pencil-square me-1"></i> Modify
                      </button>
                    </td>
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

  document.getElementById('hodDayRecordsBody').addEventListener('click', (e) => {
    const link = e.target.closest('.roll-history-link');
    if (!link) return;
    e.preventDefault();
    const roll = link.getAttribute('data-roll');
    window.location.hash = '#roll-history';
    lookupRollHistory(roll);
  });

  document.getElementById('hodRollHistoryResult').addEventListener('click', (e) => {
    const btn = e.target.closest('.hod-pick-student-history');
    if (btn) {
      lookupRollHistory(btn.getAttribute('data-roll'));
    }
  });

  document.getElementById('hodRollHistoryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const roll = document.getElementById('hodRollHistoryInput').value.trim();
    await lookupRollHistory(roll);
  });

  const hodCorrectionModal = new bootstrap.Modal(document.getElementById('hodCorrectionModal'));

  document.getElementById('hodRollHistoryResult')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.hod-modify-att-btn');
    if (!btn) return;
    document.getElementById('hodCorrAttendanceId').value = btn.getAttribute('data-id');
    document.getElementById('hodCorrRollHidden').value = btn.getAttribute('data-roll');
    document.getElementById('hodCorrRollLabel').textContent = btn.getAttribute('data-roll');
    document.getElementById('hodCorrDateLabel').textContent = btn.getAttribute('data-date');
    const curStatus = btn.getAttribute('data-status');
    document.getElementById('hodCorrCurrentStatus').innerHTML = renderStatusBadge(curStatus);
    document.getElementById('hodCorrNewStatus').value = curStatus === 'PRESENT' ? 'ABSENT' : 'PRESENT';
    document.getElementById('hodCorrReason').value = '';
    hodCorrectionModal.show();
  });

  document.getElementById('hodCorrectionForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const attendanceId = document.getElementById('hodCorrAttendanceId').value;
    const roll = document.getElementById('hodCorrRollHidden').value;
    const newStatus = document.getElementById('hodCorrNewStatus').value;
    const reason = document.getElementById('hodCorrReason').value.trim();
    try {
      setLoading(true);
      await apiRequest(`/attendance/${attendanceId}/correct`, {
        method: 'PATCH',
        body: { newStatus, reason },
      });
      hodCorrectionModal.hide();
      showToast('Past attendance modified and logged.', 'success');
      await lookupRollHistory(roll);
      await loadOverview();
    } catch (err) {
      showToast(err.message || 'Failed to modify attendance.', 'danger');
    } finally {
      setLoading(false);
    }
  });

  async function loadDailyReport() {
    const startDate = document.getElementById('dailyStartDate').value;
    const endDate = document.getElementById('dailyEndDate').value;
    const year = document.getElementById('dailyYearFilter')?.value || '';
    const sectionCode = document.getElementById('dailySectionFilter')?.value || '';

    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (year) params.set('year', year);
    if (sectionCode) params.set('sectionCode', sectionCode);

    try {
      setLoading(true);
      const res = await apiRequest(`/hod/daily-report?${params.toString()}`);
      const tbody = document.getElementById('dailyReportBody');
      if (res.data.records.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No attendance records found for this range.</td></tr>';
        return;
      }

      tbody.innerHTML = res.data.records
        .map(
          (r) => `
        <tr>
          <td class="fw-semibold">${escapeHtml(r.date)}</td>
          <td>${escapeHtml(r.sectionCode)}</td>
          <td>${escapeHtml(r.year)}</td>
          <td>${r.totalMarked}</td>
          <td class="text-success fw-semibold">${r.presentCount}</td>
          <td class="text-danger fw-semibold">${r.absentCount}</td>
          <td><span class="badge text-bg-primary">${r.attendancePercentage}%</span></td>
          <td>${r.teacherCorrections}</td>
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

  function populateSectionSelect(year, sectionSelect) {
    if (!sectionSelect) return;
    const prevValue = sectionSelect.value;

    const yearSectionsMap = {
      II: ['II-A', 'II-B', 'II-C'],
      III: ['III-A', 'III-B', 'III-C'],
      IV: ['IV-A', 'IV-B', 'IV-C'],
    };
    const allowedSections = year
      ? (yearSectionsMap[year] || [])
      : ['II-A', 'II-B', 'II-C', 'III-A', 'III-B', 'III-C', 'IV-A', 'IV-B', 'IV-C'];
    const allLabel = year ? `All ${year} Year Sections` : 'All 9 Sections';

    sectionSelect.innerHTML = [
      `<option value="">${allLabel}</option>`,
      ...allowedSections.map((code) => `<option value="${code}">${code}</option>`),
    ].join('');

    sectionSelect.value = allowedSections.includes(prevValue) ? prevValue : '';
  }

  function syncHodSectionFilterOptions() {
    const year = document.getElementById('hodYearFilter').value;
    const sectionSelect = document.getElementById('hodSectionFilter');
    populateSectionSelect(year, sectionSelect);
  }

  document.getElementById('hodYearFilter').addEventListener('change', async () => {
    syncHodSectionFilterOptions();
    const year = document.getElementById('hodYearFilter').value;
    const sectionCode = document.getElementById('hodSectionFilter').value;
    if (year || sectionCode) {
      await openFilteredSectionsView({ year, sectionCode });
    } else {
      restoreFullDashboard();
      await loadOverview();
    }
    if (document.getElementById('hodDayRecordsTab').classList.contains('active')) {
      await loadDayRecords();
    } else if (document.getElementById('hodDailyTab').classList.contains('active')) {
      await loadDailyReport();
    }
  });

  document.getElementById('hodSectionFilter').addEventListener('change', async () => {
    const sectionCode = document.getElementById('hodSectionFilter').value;
    if (sectionCode.startsWith('II-')) {
      document.getElementById('hodYearFilter').value = 'II';
      syncHodSectionFilterOptions();
      document.getElementById('hodSectionFilter').value = sectionCode;
    } else if (sectionCode.startsWith('III-')) {
      document.getElementById('hodYearFilter').value = 'III';
      syncHodSectionFilterOptions();
      document.getElementById('hodSectionFilter').value = sectionCode;
    }
    const year = document.getElementById('hodYearFilter').value;
    if (year || sectionCode) {
      await openFilteredSectionsView({ year, sectionCode });
    } else {
      restoreFullDashboard();
      await loadOverview();
    }
  });

  document.getElementById('hodApplyFilterBtn').addEventListener('click', async () => {
    const year = document.getElementById('hodYearFilter').value;
    const sectionCode = document.getElementById('hodSectionFilter').value;
    if (year || sectionCode) {
      await openFilteredSectionsView({ year, sectionCode });
      return;
    }
    restoreFullDashboard();
    await loadOverview();
    if (document.getElementById('hodDayRecordsTab').classList.contains('active')) {
      await loadDayRecords();
    } else if (document.getElementById('hodDailyTab').classList.contains('active')) {
      await loadDailyReport();
    }
  });
  async function loadHodYearAllTimePreview() {
    const container = document.getElementById('hodYearAllTimePreviewContainer');
    if (!container) return;
    const year = document.getElementById('hodYearExportSelect')?.value || 'III';
    const startDate = document.getElementById('hodYearExportStart')?.value || '';
    const endDate = document.getElementById('hodYearExportEnd')?.value || '';
    const sectionCodes = ['A', 'B', 'C'].map((l) => `${year}-${l}`);

    const formatDMY = (iso) => {
      const [y, m, d] = String(iso || '').split('-');
      return y && m && d ? `${d}/${m}/${y}` : iso;
    };

    try {
      setLoading(true);
      const responses = await Promise.all(
        sectionCodes.map((sectionCode) => {
          const params = new URLSearchParams({ sectionCode });
          if (startDate) params.set('startDate', startDate);
          if (endDate) params.set('endDate', endDate);
          return apiRequest(`/attendance/section-summary?${params.toString()}`);
        })
      );

      const tabsHtml = sectionCodes
        .map(
          (code, idx) => `
          <li class="nav-item">
            <button class="nav-link ${idx === 0 ? 'active' : ''} fw-semibold" data-bs-toggle="tab" data-bs-target="#hodYearPrev-${code}" type="button">
              ${escapeHtml(code)}
            </button>
          </li>`
        )
        .join('');

      const panesHtml = responses
        .map((res, idx) => {
          const code = sectionCodes[idx];
          const data = res.data;
          const workingDates = data.workingDates || [];
          const records = data.records || [];

          const dateHeaders = workingDates
            .map((d) => `<th class="text-center text-nowrap">${escapeHtml(formatDMY(d))}</th>`)
            .join('');

          const rowsHtml =
            records.length === 0
              ? `<tr><td colspan="${6 + workingDates.length}" class="text-center py-4 text-muted">No students found.</td></tr>`
              : records
                  .map((rec, rIdx) => {
                    const dateCells = workingDates
                      .map((d) => {
                        const st = rec.dailyStatuses ? rec.dailyStatuses[d] : null;
                        if (st === 'PRESENT') {
                          return '<td class="text-center"><span class="badge text-bg-success">P</span></td>';
                        }
                        if (st === 'ABSENT') {
                          return '<td class="text-center"><span class="badge text-bg-danger">AB</span></td>';
                        }
                        return '<td class="text-center text-muted">-</td>';
                      })
                      .join('');
                    return `
                    <tr>
                      <td class="text-muted small">${rIdx + 1}</td>
                      <td><span class="roll-chip">${escapeHtml(rec.rollNumber)}</span></td>
                      <td class="text-nowrap">${escapeHtml(rec.name || '-')}</td>
                      ${dateCells}
                      <td class="text-center fw-semibold text-nowrap">${rec.presentDays} / ${rec.totalDays}</td>
                      <td class="text-center text-danger fw-semibold">${rec.absentDays}</td>
                      <td class="text-center fw-bold">${rec.attendancePercentage}%</td>
                    </tr>`;
                  })
                  .join('');

          return `
          <div class="tab-pane fade ${idx === 0 ? 'show active' : ''}" id="hodYearPrev-${code}">
            <div class="card">
              <div class="card-header bg-light fw-bold text-center">
                CAI-${escapeHtml(code)} <span class="small fw-normal text-muted ms-2">(${workingDates.length} working day(s), ${records.length} students)</span>
              </div>
              <div class="table-responsive">
                <table class="table table-sm table-hover align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>S.No</th>
                      <th>Roll No</th>
                      <th>Name</th>
                      ${dateHeaders}
                      <th class="text-center text-nowrap">Present / Working Days</th>
                      <th class="text-center text-nowrap">Absent Days</th>
                      <th class="text-center">Percentage</th>
                    </tr>
                  </thead>
                  <tbody>${rowsHtml}</tbody>
                </table>
              </div>
            </div>
          </div>`;
        })
        .join('');

      container.innerHTML = `
        <ul class="nav nav-tabs mb-3">${tabsHtml}</ul>
        <div class="tab-content">${panesHtml}</div>
      `;
    } catch (err) {
      showToast(err.message || 'Failed to load year-wise preview.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('hodDailyTabBtn')?.addEventListener('click', loadDailyReport);
  document.getElementById('hodYearPreviewApplyBtn')?.addEventListener('click', loadHodYearAllTimePreview);
  document.getElementById('hodYearExportSelect')?.addEventListener('change', loadHodYearAllTimePreview);
  document.getElementById('hodDownloadYearExcelBtn')?.addEventListener('click', () => {
    const year = document.getElementById('hodYearExportSelect')?.value || 'III';
    const startDate = document.getElementById('hodYearExportStart')?.value || '';
    const endDate = document.getElementById('hodYearExportEnd')?.value || '';
    const params = new URLSearchParams({ year });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    window.location.href = `/api/hod/export/year-all-time/excel?${params.toString()}`;
  });

  const hodComplaintsPanel = window.initComplaintsPanel
    ? window.initComplaintsPanel('hodComplaintsContainer')
    : null;
  document.getElementById('hodComplaintsTabBtn')?.addEventListener('click', () => {
    hodComplaintsPanel?.loadComplaints();
  });

  async function loadHodAuditLogs() {
    const year = document.getElementById('hodAuditYearFilter')?.value || '';
    const sectionCode = document.getElementById('hodAuditSectionFilter')?.value || '';
    const action = document.getElementById('hodAuditActionFilter')?.value || '';
    const status = document.getElementById('hodAuditStatusFilter')?.value || '';
    const performedByRole = document.getElementById('hodAuditRoleFilter')?.value || '';
    const date = document.getElementById('hodAuditDateFilter')?.value || '';
    const rollNumber = (document.getElementById('hodAuditRollFilter')?.value || '').trim().toUpperCase();

    const params = new URLSearchParams({ limit: '500' });
    if (year) params.set('year', year);
    if (sectionCode) params.set('sectionCode', sectionCode);
    if (action) params.set('action', action);
    if (status) params.set('status', status);
    if (performedByRole) params.set('performedByRole', performedByRole);
    if (date) params.set('date', date);
    if (rollNumber) params.set('rollNumber', rollNumber);

    try {
      setLoading(true);
      const res = await apiRequest(`/attendance/audit-logs?${params.toString()}`);
      const logs = res.data.logs || [];
      const countEl = document.getElementById('hodAuditCountLabel');
      if (countEl) countEl.textContent = `Showing ${logs.length} audit log(s)`;

      const tbody = document.getElementById('hodAuditBody');
      if (!tbody) return;
      if (logs.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="8" class="text-center py-4 text-muted">No matching audit logs found.</td></tr>';
        return;
      }

      tbody.innerHTML = logs
        .map(
          (log) => `
          <tr>
            <td class="small text-muted">${formatDateTimeIST(log.timestamp)}</td>
            <td><span class="roll-chip">${escapeHtml(log.rollNumber)}</span></td>
            <td>${escapeHtml(log.sectionCode)}</td>
            <td class="small">${escapeHtml(log.date)}</td>
            <td>
              <span class="badge ${log.action === 'CORRECTION' ? 'text-bg-info text-dark' : 'text-bg-secondary'}">
                ${log.action === 'CORRECTION' ? 'Modified' : 'Initial'}
              </span>
            </td>
            <td class="text-nowrap">
              ${
                log.previousStatus
                  ? `${renderStatusBadge(log.previousStatus)} <i class="bi bi-arrow-right mx-1"></i> `
                  : ''
              }
              ${renderStatusBadge(log.newStatus)}
            </td>
            <td class="small">
              <strong>${escapeHtml(log.performedByName)}</strong>
              <span class="badge text-bg-light border text-dark ms-1">${escapeHtml(log.performedByRole)}</span>
            </td>
            <td class="small">${escapeHtml(log.reason || '-')}</td>
          </tr>
        `
        )
        .join('');
    } catch (err) {
      showToast(err.message || 'Failed to load audit logs.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('hodAuditTabBtn')?.addEventListener('click', loadHodAuditLogs);
  document.getElementById('hodLoadAuditBtn')?.addEventListener('click', loadHodAuditLogs);
  [
    'hodAuditYearFilter',
    'hodAuditSectionFilter',
    'hodAuditActionFilter',
    'hodAuditStatusFilter',
    'hodAuditRoleFilter',
    'hodAuditDateFilter',
  ].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', loadHodAuditLogs);
  });
  document.getElementById('hodClearAuditBtn')?.addEventListener('click', () => {
    [
      'hodAuditYearFilter',
      'hodAuditSectionFilter',
      'hodAuditActionFilter',
      'hodAuditStatusFilter',
      'hodAuditRoleFilter',
      'hodAuditDateFilter',
      'hodAuditRollFilter',
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    loadHodAuditLogs();
  });
  document.getElementById('loadDailyReportBtn').addEventListener('click', loadDailyReport);

  document.getElementById('dailyYearFilter')?.addEventListener('change', () => {
    const year = document.getElementById('dailyYearFilter').value;
    populateSectionSelect(year, document.getElementById('dailySectionFilter'));
    loadDailyReport();
  });

  document.getElementById('dailySectionFilter')?.addEventListener('change', loadDailyReport);
  document.getElementById('dailyStartDate')?.addEventListener('change', loadDailyReport);
  document.getElementById('dailyEndDate')?.addEventListener('change', loadDailyReport);

  document.querySelectorAll('.daily-quick-range').forEach((btn) => {
    btn.addEventListener('click', () => {
      const istNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
      const fmt = (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const end = new Date(istNow);
      const start = new Date(istNow);
      const range = btn.dataset.range;
      if (range === 'yesterday') {
        start.setDate(start.getDate() - 1);
        end.setDate(end.getDate() - 1);
      } else if (range === '7days') {
        start.setDate(start.getDate() - 6);
      } else if (range === 'month') {
        start.setDate(1);
      }
      document.getElementById('dailyStartDate').value = fmt(start);
      document.getElementById('dailyEndDate').value = fmt(end);
      loadDailyReport();
    });
  });

  document.getElementById('downloadCsvBtn').addEventListener('click', () => {
    const params = getFilterParams();
    window.location.href = `/api/hod/export/csv?${params.toString()}`;
  });

  document.getElementById('downloadExcelBtn').addEventListener('click', () => {
    const params = getFilterParams();
    window.location.href = `/api/hod/export/excel?${params.toString()}`;
  });

  await initDates();
  await loadOverview();

  function syncSidebarActive(hash) {
    const sidebar = document.getElementById('appSidebar');
    if (!sidebar) return;
    sidebar.querySelectorAll('.nav-link').forEach((link) => {
      const href = link.getAttribute('href') || '';
      const matches = hash ? href.endsWith(hash) : href === '/hod.html';
      link.classList.toggle('active', matches);
    });
  }

  document.getElementById('hodMainTabs')?.addEventListener('shown.bs.tab', (e) => {
    const target = e.target.getAttribute('data-bs-target');
    if (target === '#hodSectionsTab') syncSidebarActive('');
    else if (target === '#hodDayRecordsTab') syncSidebarActive('#day-records');
    else if (target === '#hodRollHistoryTab') syncSidebarActive('#roll-history');
    else if (target === '#hodDailyTab') syncSidebarActive('#daily-reports');
  });

  function setActivePaneOnly(targetPaneId) {
    document.getElementById('hodFilteredView')?.classList.add('d-none');
    document.getElementById('hodMainTabContent')?.classList.remove('d-none');
    document.querySelectorAll('.tab-content .tab-pane').forEach((pane) => {
      const isTarget = pane.id === targetPaneId;
      pane.classList.toggle('show', isTarget);
      pane.classList.toggle('active', isTarget);
    });
  }

  // Manage Staff & CR/GR
  async function loadStaffManagement() {
    try {
      setLoading(true);
      const res = await apiRequest('/hod/staff');
      const tbody = document.getElementById('hodStaffTableBody');
      tbody.innerHTML = res.data.users
        .map(
          (u) => `
        <tr>
          <td class="fw-semibold">${escapeHtml(u.name)}</td>
          <td class="font-monospace small">${escapeHtml(u.username)}</td>
          <td class="small">${escapeHtml(u.email)}</td>
          <td><span class="badge text-bg-primary">${escapeHtml(u.role)}</span></td>
          <td>${escapeHtml(u.displaySection || u.assignedSection || 'Not Allotted')}</td>
          <td>${u.isActive ? '<span class="badge text-bg-success">Active</span>' : '<span class="badge text-bg-secondary">Inactive</span>'}</td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-primary me-1 change-staff-pwd-btn" data-id="${u._id}" data-name="${escapeHtml(u.name)}" data-email="${escapeHtml(u.email)}" data-username="${escapeHtml(u.username)}" data-role="${escapeHtml(u.role)}" title="Edit Name, Email, Username & Password">
              <i class="bi bi-pencil"></i> Edit
            </button>
            <button class="btn btn-sm ${u.isActive ? 'btn-outline-warning' : 'btn-outline-success'} me-1 toggle-staff-btn" data-id="${u._id}" data-active="${u.isActive}">
              ${u.isActive ? 'Deactivate' : 'Activate'}
            </button>
            <button class="btn btn-sm btn-outline-danger delete-staff-btn" data-id="${u._id}" data-name="${escapeHtml(u.name)}" data-role="${escapeHtml(u.role)}" title="Delete Account">
              <i class="bi bi-trash"></i>
            </button>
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

  document.getElementById('hodAddTeacherForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      await apiRequest('/hod/staff/teacher', {
        method: 'POST',
        body: {
          name: document.getElementById('htName').value.trim(),
          username: document.getElementById('htUsername').value.trim().toLowerCase(),
          email: document.getElementById('htEmail').value.trim().toLowerCase(),
          password: document.getElementById('htPassword').value,
        },
      });
      e.target.reset();
      showToast('Teacher account created successfully.', 'success');
      await loadStaffManagement();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('hodAssignRepForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const res = await apiRequest('/hod/staff/assign-rep', {
        method: 'POST',
        body: {
          role: document.getElementById('hrRole').value,
          rollNumber: document.getElementById('hrRollNumber').value.trim().toUpperCase(),
          name: document.getElementById('hrName').value.trim(),
          password: document.getElementById('hrPassword').value,
        },
      });
      e.target.reset();
      showToast(res.message, 'success');
      await loadStaffManagement();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  const hodStaffCredsModalEl = document.getElementById('hodStaffCredsModal');
  const hodStaffCredsModal = hodStaffCredsModalEl ? new bootstrap.Modal(hodStaffCredsModalEl) : null;

  document.getElementById('hodStaffTableBody').addEventListener('click', async (e) => {
    const pwdBtn = e.target.closest('.change-staff-pwd-btn');
    if (pwdBtn) {
      document.getElementById('hodCredUserId').value = pwdBtn.getAttribute('data-id');
      document.getElementById('hodCredNameLabel').textContent = pwdBtn.getAttribute('data-name') || 'Staff';
      document.getElementById('hodCredRoleLabel').textContent = pwdBtn.getAttribute('data-role') || '';
      document.getElementById('hodCredName').value = pwdBtn.getAttribute('data-name') || '';
      document.getElementById('hodCredEmail').value = pwdBtn.getAttribute('data-email') || '';
      document.getElementById('hodCredUsername').value = pwdBtn.getAttribute('data-username') || '';
      document.getElementById('hodCredNewPassword').value = '';
      hodStaffCredsModal?.show();
      return;
    }

    const delBtn = e.target.closest('.delete-staff-btn');
    if (delBtn) {
      const id = delBtn.getAttribute('data-id');
      const name = delBtn.getAttribute('data-name') || 'Staff';
      const role = delBtn.getAttribute('data-role') || '';
      const confirmMsg =
        role === 'CR' || role === 'GR'
          ? `Remove ${role} access for ${name}? They will only have Student access with the default student password.`
          : `Permanently delete ${name} (${role})?`;
      if (!confirm(confirmMsg)) return;
      try {
        setLoading(true);
        const res = await apiRequest(`/hod/staff/${id}`, { method: 'DELETE' });
        showToast(res.message || 'Account deleted.', 'success');
        await loadStaffManagement();
      } catch (err) {
        showToast(err.message || 'Delete failed.', 'danger');
      } finally {
        setLoading(false);
      }
      return;
    }

    const btn = e.target.closest('.toggle-staff-btn');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const currentlyActive = btn.getAttribute('data-active') === 'true';
    try {
      setLoading(true);
      await apiRequest(`/hod/staff/${id}/status`, {
        method: 'PATCH',
        body: { isActive: !currentlyActive },
      });
      showToast('Account status updated.', 'success');
      await loadStaffManagement();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('hodStaffCredsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('hodCredUserId').value;
    const name = document.getElementById('hodCredName').value.trim();
    const email = document.getElementById('hodCredEmail').value.trim().toLowerCase();
    const username = document.getElementById('hodCredUsername').value.trim().toLowerCase();
    const newPassword = document.getElementById('hodCredNewPassword').value;

    if (newPassword && newPassword.length < 8) {
      showToast('Password must be at least 8 characters.', 'warning');
      return;
    }

    const payload = { name, email, username };
    if (newPassword) payload.newPassword = newPassword;

    try {
      setLoading(true);
      const res = await apiRequest(`/hod/staff/${id}/credentials`, {
        method: 'PATCH',
        body: payload,
      });
      hodStaffCredsModal?.hide();
      showToast(res.message || 'Staff details updated.', 'success');
      await loadStaffManagement();
    } catch (err) {
      showToast(err.message || 'Failed to update staff details.', 'danger');
    } finally {
      setLoading(false);
    }
  });

  // Class Teacher Allotment & Section Student Data
  let manageSecStudentsCache = [];

  async function loadSectionManagement() {
    try {
      setLoading(true);
      const [secRes, staffRes] = await Promise.all([
        apiRequest('/sections'),
        apiRequest('/hod/staff'),
      ]);
      const teachers = staffRes.data.users.filter((u) => u.role === 'TEACHER' && u.isActive);
      const grid = document.getElementById('hodAllotTeacherGrid');

      grid.innerHTML = secRes.data.sections
        .map(
          (sec) => `
        <div class="col-md-4">
          <div class="card h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h5 class="fw-bold mb-0">${escapeHtml(sec.code)}</h5>
                <span class="badge text-bg-light border text-dark">${sec.registeredCount} Students</span>
              </div>
              <div class="small text-muted mb-2">
                Current Class Teacher: <strong>${sec.classTeacherName ? escapeHtml(sec.classTeacherName) : 'Not Allotted'}</strong>
              </div>
              <div class="input-group input-group-sm">
                <select class="form-select allot-teacher-select" data-section="${escapeHtml(sec.code)}">
                  <option value="">-- Any Teacher (Unassigned) --</option>
                  ${teachers
                    .map(
                      (t) =>
                        `<option value="${t._id}" ${sec.classTeacher === t._id ? 'selected' : ''}>${escapeHtml(t.name)} (${escapeHtml(t.username)})</option>`
                    )
                    .join('')}
                </select>
                <button class="btn btn-primary allot-teacher-btn" data-section="${escapeHtml(sec.code)}">Allot</button>
              </div>
            </div>
          </div>
        </div>
      `
        )
        .join('');

      await loadManageSectionStudents();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('hodAllotTeacherGrid').addEventListener('click', async (e) => {
    const btn = e.target.closest('.allot-teacher-btn');
    if (!btn) return;
    const sectionCode = btn.getAttribute('data-section');
    const select = document.querySelector(`.allot-teacher-select[data-section="${sectionCode}"]`);
    const teacherId = select ? select.value : '';

    try {
      setLoading(true);
      const res = await apiRequest(`/hod/sections/${encodeURIComponent(sectionCode)}/allot-teacher`, {
        method: 'PATCH',
        body: { teacherId: teacherId || null },
      });
      showToast(res.message, 'success');
      await loadSectionManagement();
      await loadOverview();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  function renderManageSectionStudents() {
    const q = document.getElementById('manageSecSearch').value.trim().toLowerCase();
    const filtered = manageSecStudentsCache.filter(
      (s) =>
        !q ||
        s.rollNumber.toLowerCase().includes(q) ||
        (s.name || '').toLowerCase().includes(q)
    );
    const tbody = document.getElementById('manageSecStudentsBody');
    tbody.innerHTML = filtered
      .map(
        (s, i) => `
      <tr>
        <td class="text-muted small">${i + 1}</td>
        <td><span class="roll-chip">${escapeHtml(s.rollNumber)}</span></td>
        <td>
          <input type="text" class="form-control form-control-sm student-name-input" data-id="${s._id}" value="${escapeHtml(s.name || '')}" />
        </td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary save-student-btn" data-id="${s._id}">Save</button>
        </td>
      </tr>
    `
      )
      .join('');
  }

  async function loadManageSectionStudents() {
    const sectionCode = document.getElementById('manageSecSelect').value;
    const res = await apiRequest(`/students?sectionCode=${encodeURIComponent(sectionCode)}`);
    manageSecStudentsCache = res.data.students;
    renderManageSectionStudents();
  }

  document.getElementById('manageSecSelect').addEventListener('change', loadManageSectionStudents);
  document.getElementById('manageSecSearch').addEventListener('input', renderManageSectionStudents);

  document.getElementById('manageSecStudentsBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('.save-student-btn');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const input = document.querySelector(`.student-name-input[data-id="${id}"]`);
    try {
      setLoading(true);
      await apiRequest(`/students/${id}`, {
        method: 'PATCH',
        body: { name: input ? input.value.trim() : '' },
      });
      showToast('Student record updated.', 'success');
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  });

  function handleHodHashNavigation() {
    const hash = window.location.hash;
    syncSidebarActive(hash);

    const overviewEl = document.getElementById('hodOverviewSection');
    const filterBarEl = document.getElementById('hodFilterBar');
    const tabsBarEl = document.getElementById('hodMainTabs');

    if (hash === '#day-records') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.remove('d-none');
      setActivePaneOnly('hodDayRecordsTab');
      loadDayRecords();
      return;
    }

    if (hash === '#roll-history') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodRollHistoryTab');
      setTimeout(() => document.getElementById('hodRollHistoryInput')?.focus(), 100);
      return;
    }

    if (hash === '#daily-reports') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodDailyTab');
      loadDailyReport();
      return;
    }

    if (hash === '#all-time-record') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodAllTimeRecordTab');
      loadHodYearAllTimePreview();
      return;
    }

    if (hash === '#manage-staff') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodManageStaffTab');
      loadStaffManagement();
      return;
    }

    if (hash === '#complaints') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodComplaintsTab');
      hodComplaintsPanel?.loadComplaints();
      return;
    }

    if (hash === '#audit-history') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodAuditTab');
      loadHodAuditLogs();
      return;
    }

    if (hash === '#manage-sections') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodManageSectionsTab');
      loadSectionManagement();
      return;
    }

    if (hash === '#manage-students') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodManageStudentsTab');
      loadManageStudents();
      return;
    }

    if (hash === '#bus-students') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodBusStudentsTab');
      loadBusStudents();
      return;
    }

    if (hash === '#hostlers') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodHostlersTab');
      loadHostlers();
      return;
    }

    if (hash === '#holidays') {
      overviewEl?.classList.add('d-none');
      tabsBarEl?.classList.add('d-none');
      filterBarEl?.classList.add('d-none');
      setActivePaneOnly('hodHolidaysTab');
      loadHodHolidays();
      return;
    }

    if (hash.startsWith('#section-')) {
      const secCode = hash.replace('#section-', '');
      openFilteredSectionsView({ sectionCode: secCode });
      return;
    }

    // Default: Overview & Summary
    restoreFullDashboard();
  }

  // --- Management: Manage Students, Bus Students, Hostlers ---
  async function loadManageStudents() {
    const sec = document.getElementById('msSectionFilter').value;
    const fee = document.getElementById('msFeeFilter').value;
    const cat = document.getElementById('msCategoryFilter').value;
    const q = document.getElementById('msSearchInput').value.trim();
    const params = new URLSearchParams();
    if (sec) params.set('sectionCode', sec);
    if (fee) params.set('feeCategory', fee);
    if (cat) params.set('residenceType', cat);
    if (q) params.set('search', q);

    try {
      setLoading(true);
      const res = await apiRequest(`/students?${params.toString()}`);
      const list = res.data.students || [];
      const tbody = document.getElementById('msTableBody');
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No matching students found.</td></tr>';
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
            <select class="form-select form-select-sm ms-fee-select" data-id="${s._id}">
              <option value="UNASSIGNED" ${(s.feeCategory || 'UNASSIGNED') === 'UNASSIGNED' ? 'selected' : ''}>Unassigned</option>
              <option value="PMS" ${s.feeCategory === 'PMS' ? 'selected' : ''}>PMS</option>
              <option value="NON-PMS" ${s.feeCategory === 'NON-PMS' ? 'selected' : ''}>NON-PMS</option>
              <option value="NPMS" ${s.feeCategory === 'NPMS' ? 'selected' : ''}>NPMS</option>
              <option value="MANAGEMENT" ${s.feeCategory === 'MANAGEMENT' ? 'selected' : ''}>Management</option>
            </select>
          </td>
          <td>
            <select class="form-select form-select-sm ms-cat-select" data-id="${s._id}">
              <option value="UNASSIGNED" ${curRes === 'UNASSIGNED' ? 'selected' : ''}>Unassigned</option>
              <option value="BUS" ${isBus ? 'selected' : ''} ${isHostler ? 'disabled' : ''}>Bus Student${isHostler ? ' (Locked)' : ''}</option>
              <option value="COLLEGE_HOSTEL" ${curRes === 'COLLEGE_HOSTEL' ? 'selected' : ''} ${isBus ? 'disabled' : ''}>College Hostler${isBus ? ' (Locked)' : ''}</option>
              <option value="NON_COLLEGE_HOSTEL" ${curRes === 'NON_COLLEGE_HOSTEL' ? 'selected' : ''} ${isBus ? 'disabled' : ''}>Non-College Hostler${isBus ? ' (Locked)' : ''}</option>
              <option value="DAY_SCHOLAR" ${curRes === 'DAY_SCHOLAR' ? 'selected' : ''}>Day Scholar</option>
            </select>
          </td>
          <td>
            <input type="text" class="form-control form-control-sm ms-note-input" data-id="${s._id}" value="${escapeHtml(s.residenceNote || '')}" placeholder="Bus No / Hostel Block..." />
          </td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-primary ms-save-btn" data-id="${s._id}">Save</button>
            <button class="btn btn-sm btn-outline-warning ms-1 ms-reset-pwd-btn" data-roll="${escapeHtml(s.rollNumber)}" data-name="${escapeHtml(s.name || s.rollNumber)}" title="Reset to default student password"><i class="bi bi-key"></i> Reset</button>
          </td>
        </tr>
      `;
        })
        .join('');
    } catch (err) {
      showToast(err.message || 'Failed to load students.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('msLoadBtn')?.addEventListener('click', loadManageStudents);
  document.getElementById('msSectionFilter')?.addEventListener('change', loadManageStudents);
  document.getElementById('msFeeFilter')?.addEventListener('change', loadManageStudents);
  document.getElementById('msCategoryFilter')?.addEventListener('change', loadManageStudents);

  document.getElementById('msTableBody')?.addEventListener('click', async (e) => {
    const resetBtn = e.target.closest('.ms-reset-pwd-btn');
    if (resetBtn) {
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
      return;
    }

    const btn = e.target.closest('.ms-save-btn');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const feeCategory = document.querySelector(`.ms-fee-select[data-id="${id}"]`)?.value;
    const residenceType = document.querySelector(`.ms-cat-select[data-id="${id}"]`)?.value;
    const residenceNote = document.querySelector(`.ms-note-input[data-id="${id}"]`)?.value.trim() || '';
    try {
      await apiRequest(`/students/${id}`, {
        method: 'PATCH',
        body: { feeCategory, residenceType, residenceNote },
      });
      showToast('Student details updated.', 'success');
      await loadManageStudents();
    } catch (err) {
      showToast(err.message || 'Update failed.', 'danger');
    }
  });

  async function loadBusStudents() {
    const sec = document.getElementById('busSectionFilter').value;
    const q = document.getElementById('busSearchInput').value.trim().toLowerCase();
    const params = new URLSearchParams({ residenceType: 'BUS' });
    if (sec) params.set('sectionCode', sec);

    try {
      setLoading(true);
      const res = await apiRequest(`/students?${params.toString()}`);
      const allBus = res.data.students || [];
      document.getElementById('busTotalCount').textContent = allBus.length;
      document.getElementById('busIICount').textContent = allBus.filter((s) => s.year === 'II').length;
      document.getElementById('busIIICount').textContent = allBus.filter((s) => s.year === 'III').length;

      const filtered = allBus.filter(
        (s) =>
          !q ||
          s.rollNumber.toLowerCase().includes(q) ||
          (s.name || '').toLowerCase().includes(q) ||
          (s.residenceNote || '').toLowerCase().includes(q)
      );

      const tbody = document.getElementById('busTableBody');
      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">No bus students found. Assign students via Manage Students.</td></tr>';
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

  document.getElementById('busSectionFilter')?.addEventListener('change', loadBusStudents);
  document.getElementById('busSearchInput')?.addEventListener('input', loadBusStudents);
  document.getElementById('busExportExcelBtn')?.addEventListener('click', () => {
    const params = new URLSearchParams({ residenceType: 'BUS' });
    const sec = document.getElementById('busSectionFilter').value;
    const q = document.getElementById('busSearchInput').value.trim();
    if (sec) params.set('sectionCode', sec);
    if (q) params.set('search', q);
    window.location.href = `/api/students/export/excel?${params.toString()}`;
  });

  async function loadHostlers() {
    const typeFilter = document.getElementById('hostelTypeFilter').value || 'HOSTLERS';
    const sec = document.getElementById('hostelSectionFilter').value;
    const q = document.getElementById('hostelSearchInput').value.trim().toLowerCase();

    const params = new URLSearchParams({ residenceType: 'HOSTLERS' });
    if (sec) params.set('sectionCode', sec);

    try {
      setLoading(true);
      const res = await apiRequest(`/students?${params.toString()}`);
      const allHostlers = res.data.students || [];
      const collegeCount = allHostlers.filter((s) => s.residenceType === 'COLLEGE_HOSTEL').length;
      const nonCollegeCount = allHostlers.filter((s) => s.residenceType === 'NON_COLLEGE_HOSTEL').length;

      document.getElementById('hostelTotalCount').textContent = allHostlers.length;
      document.getElementById('hostelCollegeCount').textContent = collegeCount;
      document.getElementById('hostelNonCollegeCount').textContent = nonCollegeCount;

      const filtered = allHostlers.filter((s) => {
        const okType = typeFilter === 'HOSTLERS' || s.residenceType === typeFilter;
        const okSearch =
          !q ||
          s.rollNumber.toLowerCase().includes(q) ||
          (s.name || '').toLowerCase().includes(q) ||
          (s.residenceNote || '').toLowerCase().includes(q);
        return okType && okSearch;
      });

      const tbody = document.getElementById('hostelTableBody');
      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No hostlers found. Assign students via Manage Students.</td></tr>';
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

  document.getElementById('hostelTypeFilter')?.addEventListener('change', loadHostlers);
  document.getElementById('hostelSectionFilter')?.addEventListener('change', loadHostlers);
  document.getElementById('hostelSearchInput')?.addEventListener('input', loadHostlers);
  document.getElementById('hostelExportExcelBtn')?.addEventListener('click', () => {
    const typeFilter = document.getElementById('hostelTypeFilter').value || 'HOSTLERS';
    const sec = document.getElementById('hostelSectionFilter').value;
    const q = document.getElementById('hostelSearchInput').value.trim();
    const params = new URLSearchParams({ residenceType: typeFilter });
    if (sec) params.set('sectionCode', sec);
    if (q) params.set('search', q);
    window.location.href = `/api/students/export/excel?${params.toString()}`;
  });

  async function loadHodHolidays() {
    try {
      setLoading(true);
      const res = await apiRequest('/hod/holidays');
      const list = res.data.holidays || [];
      const tbody = document.getElementById('hodHolidaysBody');
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">No holiday or working-day overrides set yet.</td></tr>';
        return;
      }
      tbody.innerHTML = list
        .map(
          (h) => `
        <tr>
          <td class="font-monospace fw-semibold">${escapeHtml(h.date)}</td>
          <td>
            <span class="badge ${h.type === 'HOLIDAY' ? 'text-bg-danger' : 'text-bg-success'}">
              ${h.type === 'HOLIDAY' ? 'Holiday' : 'Working Day'}
            </span>
          </td>
          <td class="small">${escapeHtml(h.reason || '-')}</td>
          <td class="small text-muted">${escapeHtml(h.createdByName || '-')}</td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-danger del-holiday-btn" data-id="${h._id}">Remove</button>
          </td>
        </tr>
      `
        )
        .join('');
    } catch (err) {
      showToast(err.message || 'Failed to load holidays.', 'danger');
    } finally {
      setLoading(false);
    }
  }

  document.getElementById('hodHolidayForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/hod/holidays', {
        method: 'POST',
        body: {
          date: document.getElementById('holDateInput').value,
          type: document.getElementById('holTypeInput').value,
          reason: document.getElementById('holReasonInput').value.trim(),
        },
      });
      showToast('Date rule saved.', 'success');
      document.getElementById('hodHolidayForm').reset();
      await loadHodHolidays();
    } catch (err) {
      showToast(err.message || 'Failed to save date rule.', 'danger');
    }
  });

  document.getElementById('hodHolidaysBody')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.del-holiday-btn');
    if (!btn) return;
    try {
      await apiRequest(`/hod/holidays/${btn.getAttribute('data-id')}`, { method: 'DELETE' });
      showToast('Override removed.', 'success');
      await loadHodHolidays();
    } catch (err) {
      showToast(err.message || 'Failed to remove override.', 'danger');
    }
  });

  window.addEventListener('hashchange', handleHodHashNavigation);
  handleHodHashNavigation();
});
