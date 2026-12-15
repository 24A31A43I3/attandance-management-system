function ensureToastContainer() {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container position-fixed top-0 end-0 p-3';
    container.style.zIndex = '2100';
    document.body.appendChild(container);
  }
  return container;
}

function showToast(message, type = 'info') {
  const container = ensureToastContainer();
  const bgMap = {
    success: 'text-bg-success',
    danger: 'text-bg-danger',
    warning: 'text-bg-warning',
    info: 'text-bg-primary',
  };
  const cls = bgMap[type] || 'text-bg-primary';

  const toastEl = document.createElement('div');
  toastEl.className = `toast align-items-center ${cls} border-0`;
  toastEl.setAttribute('role', 'alert');
  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>
  `;
  container.appendChild(toastEl);

  const toast = new bootstrap.Toast(toastEl, { delay: 4500 });
  toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
  toast.show();
}

function setLoading(isLoading) {
  let overlay = document.getElementById('globalLoadingOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'globalLoadingOverlay';
    overlay.className = 'loading-overlay d-none-important';
    overlay.innerHTML = `
      <div class="bg-white p-4 rounded-3 shadow d-flex align-items-center gap-3">
        <div class="spinner-border text-primary" role="status"></div>
        <span class="fw-semibold">Processing...</span>
      </div>
    `;
    document.body.appendChild(overlay);
  }
  overlay.classList.toggle('d-none-important', !isLoading);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderStatusBadge(status) {
  if (status === 'PRESENT') {
    return '<span class="status-badge status-present"><i class="bi bi-check-circle-fill"></i> Present</span>';
  }
  if (status === 'ABSENT') {
    return '<span class="status-badge status-absent"><i class="bi bi-x-circle-fill"></i> Absent</span>';
  }
  return '<span class="status-badge status-not-marked"><i class="bi bi-hourglass-split"></i> Not Marked</span>';
}

function formatDateTimeIST(isoStr) {
  if (!isoStr) return '-';
  return new Date(isoStr).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

window.showToast = showToast;
window.setLoading = setLoading;
window.escapeHtml = escapeHtml;
window.renderStatusBadge = renderStatusBadge;
window.formatDateTimeIST = formatDateTimeIST;
