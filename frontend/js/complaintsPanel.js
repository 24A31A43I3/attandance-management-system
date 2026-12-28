window.initComplaintsPanel = function initComplaintsPanel(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return null;

  container.innerHTML = `
    <div class="row g-3 mb-3">
      <div class="col-md-3 col-6"><div class="stat-card"><div class="stat-label">Total Complaints</div><div class="stat-value text-primary" id="cpTotal">0</div></div></div>
      <div class="col-md-3 col-6"><div class="stat-card"><div class="stat-label">Open</div><div class="stat-value text-danger" id="cpOpen">0</div></div></div>
      <div class="col-md-3 col-6"><div class="stat-card"><div class="stat-label">In Review</div><div class="stat-value text-warning" id="cpReview">0</div></div></div>
      <div class="col-md-3 col-6"><div class="stat-card"><div class="stat-label">Resolved</div><div class="stat-value text-success" id="cpResolved">0</div></div></div>
    </div>

    <div class="card mb-3">
      <div class="card-body">
        <div class="row g-2 align-items-end">
          <div class="col-md-3 col-6">
            <label class="form-label small fw-semibold">Status</label>
            <select id="cpStatusFilter" class="form-select form-select-sm">
              <option value="">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="RESOLVED">Resolved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          <div class="col-md-3 col-6">
            <label class="form-label small fw-semibold">Section</label>
            <select id="cpSectionFilter" class="form-select form-select-sm">
              <option value="">All Sections</option>
              <option value="II-A">II-A</option>
              <option value="II-B">II-B</option>
              <option value="II-C">II-C</option>
              <option value="III-A">III-A</option>
              <option value="III-B">III-B</option>
              <option value="III-C">III-C</option>
              <option value="IV-A">IV-A</option>
              <option value="IV-B">IV-B</option>
              <option value="IV-C">IV-C</option>
            </select>
          </div>
          <div class="col-md-4 col-8">
            <label class="form-label small fw-semibold">Search</label>
            <input type="text" id="cpSearchInput" class="form-control form-control-sm" placeholder="Roll no, student name, or subject..." />
          </div>
          <div class="col-md-2 col-4">
            <button id="cpFilterBtn" class="btn btn-sm btn-primary w-100 fw-semibold">Filter</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th>Submitted</th>
              <th>Student</th>
              <th>Category &amp; Complaint</th>
              <th>Status</th>
              <th>Remarks</th>
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody id="cpTableBody">
            <tr><td colspan="6" class="text-center py-4 text-muted">Loading complaints...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="modal fade" id="cpUpdateModal" tabindex="-1">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content">
          <form id="cpUpdateForm">
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Update Student Complaint</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <input type="hidden" id="cpEditId" />
              <div class="mb-2 small text-muted" id="cpEditSummary"></div>
              <div class="mb-3">
                <label class="form-label small fw-semibold">Status</label>
                <select id="cpEditStatus" class="form-select form-select-sm" required>
                  <option value="OPEN">Open</option>
                  <option value="IN_REVIEW">In Review</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
              <div class="mb-2">
                <label class="form-label small fw-semibold">HOD / Admin Remarks</label>
                <textarea id="cpEditRemarks" class="form-control form-control-sm" rows="3" maxlength="500" placeholder="Add action taken or remarks visible to the student..."></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-sm btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="submit" class="btn btn-sm btn-primary fw-semibold">Save Update</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;

  const modal = new bootstrap.Modal(document.getElementById('cpUpdateModal'));
  let complaintsCache = [];

  function badge(status) {
    if (status === 'RESOLVED') return '<span class="badge text-bg-success">Resolved</span>';
    if (status === 'IN_REVIEW') return '<span class="badge text-bg-warning">In Review</span>';
    if (status === 'REJECTED') return '<span class="badge text-bg-danger">Rejected</span>';
    return '<span class="badge text-bg-primary">Open</span>';
  }

  async function loadComplaints() {
    const params = new URLSearchParams();
    const st = document.getElementById('cpStatusFilter').value;
    const sec = document.getElementById('cpSectionFilter').value;
    const q = document.getElementById('cpSearchInput').value.trim();
    if (st) params.set('status', st);
    if (sec) params.set('sectionCode', sec);
    if (q) params.set('search', q);

    try {
      const res = await apiRequest(`/complaints?${params.toString()}`);
      const { counts, complaints } = res.data;
      complaintsCache = complaints || [];

      document.getElementById('cpTotal').textContent = counts.total;
      document.getElementById('cpOpen').textContent = counts.open;
      document.getElementById('cpReview').textContent = counts.inReview;
      document.getElementById('cpResolved').textContent = counts.resolved;

      const tbody = document.getElementById('cpTableBody');
      if (complaintsCache.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No complaints found.</td></tr>';
        return;
      }

      tbody.innerHTML = complaintsCache
        .map(
          (c) => `
        <tr>
          <td class="small text-nowrap">${formatDateTimeIST(c.createdAt)}</td>
          <td>
            <span class="roll-chip">${escapeHtml(c.rollNumber)}</span>
            <div class="small fw-semibold mt-1">${escapeHtml(c.studentName || '-')}</div>
            <div class="small text-muted">${escapeHtml(c.sectionCode)}</div>
          </td>
          <td>
            <span class="badge text-bg-light border text-dark mb-1">${escapeHtml(c.category)}</span>
            <div class="fw-semibold small">${escapeHtml(c.subject)}</div>
            <div class="small text-muted">${escapeHtml(c.description)}</div>
          </td>
          <td>${badge(c.status)}</td>
          <td class="small">
            ${c.adminRemarks ? `<div>${escapeHtml(c.adminRemarks)}</div>` : '<span class="text-muted">-</span>'}
            ${c.resolvedByName ? `<div class="text-muted" style="font-size:0.75rem;">— ${escapeHtml(c.resolvedByName)} (${escapeHtml(c.resolvedByRole)})</div>` : ''}
          </td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-primary cp-edit-btn" data-id="${escapeHtml(c._id)}">Update</button>
          </td>
        </tr>
      `
        )
        .join('');
    } catch (err) {
      showToast(err.message || 'Failed to load complaints.', 'danger');
    }
  }

  document.getElementById('cpFilterBtn').addEventListener('click', loadComplaints);
  document.getElementById('cpStatusFilter').addEventListener('change', loadComplaints);
  document.getElementById('cpSectionFilter').addEventListener('change', loadComplaints);

  document.getElementById('cpTableBody').addEventListener('click', (e) => {
    const btn = e.target.closest('.cp-edit-btn');
    if (!btn) return;
    const item = complaintsCache.find((c) => c._id === btn.getAttribute('data-id'));
    if (!item) return;

    document.getElementById('cpEditId').value = item._id;
    document.getElementById('cpEditSummary').textContent = `${item.rollNumber} (${item.sectionCode}) — ${item.subject}`;
    document.getElementById('cpEditStatus').value = item.status;
    document.getElementById('cpEditRemarks').value = item.adminRemarks || '';
    modal.show();
  });

  document.getElementById('cpUpdateForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('cpEditId').value;
    try {
      await apiRequest(`/complaints/${id}`, {
        method: 'PATCH',
        body: {
          status: document.getElementById('cpEditStatus').value,
          adminRemarks: document.getElementById('cpEditRemarks').value.trim(),
        },
      });
      modal.hide();
      showToast('Complaint updated.', 'success');
      await loadComplaints();
    } catch (err) {
      showToast(err.message || 'Failed to update complaint.', 'danger');
    }
  });

  return { loadComplaints };
};
