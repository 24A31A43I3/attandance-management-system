async function initAuthenticatedLayout({ allowedRoles = [], pageTitle = 'Dashboard', activeNav = '' }) {
  try {
    const res = await apiRequest('/auth/me');
    const user = res.data.user;

    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      window.location.href = '/unauthorized.html';
      return null;
    }

    renderSidebarAndTopbar(user, pageTitle, activeNav);
    return user;
  } catch {
    return null;
  }
}

function renderSidebarAndTopbar(user, pageTitle, activeNav) {
  const sidebarEl = document.getElementById('appSidebar');
  const topbarEl = document.getElementById('appTopbar');
  const mainContentEl = document.querySelector('.main-content');
  if (mainContentEl) {
    mainContentEl.classList.add('dashboard-enter');
  }

  const navGroups = [];
  if (user.role === 'ADMIN') {
    navGroups.push({
      heading: 'Administration',
      items: [
        { id: 'admin', href: '/admin.html', icon: 'bi-shield-lock', label: 'User Accounts & Roles' },
        { id: 'admin-complaints', href: '/admin.html#complaints', icon: 'bi-chat-left-text', label: 'Student Complaints' },
        { id: 'hod', href: '/hod.html', icon: 'bi-bar-chart-line', label: 'Dept. Analytics' },
      ],
    });
  }
  if (user.role === 'STUDENT') {
    navGroups.push({
      heading: 'Student Portal',
      items: [
        { id: 'student', href: '/student.html#attendance', icon: 'bi-calendar-check', label: 'My Attendance' },
        { id: 'student-details', href: '/student.html#details', icon: 'bi-person-vcard', label: 'My Details' },
        { id: 'student-marks', href: '/student.html#marks', icon: 'bi-award', label: 'Marks History' },
        { id: 'student-complaints', href: '/student.html#complaints', icon: 'bi-chat-left-text', label: 'Complaint History' },
      ],
    });
  }
  if (user.role === 'CR' || user.role === 'GR') {
    navGroups.push({
      heading: 'Attendance',
      items: [
        { id: 'cr-gr', href: '/cr-gr.html', icon: 'bi-clipboard-check', label: `Section ${user.assignedSection}` },
        { id: 'student', href: '/student.html#attendance', icon: 'bi-calendar-check', label: 'My Attendance & Complaints' },
      ],
    });
  }
  if (user.role === 'TEACHER') {
    navGroups.push({
      heading: 'II Year Sections',
      items: [
        { id: 'teacher-2a', href: '/teacher.html#II-A', icon: 'bi-journal-check', label: 'II-A Attendance' },
        { id: 'teacher-2b', href: '/teacher.html#II-B', icon: 'bi-journal-check', label: 'II-B Attendance' },
        { id: 'teacher-2c', href: '/teacher.html#II-C', icon: 'bi-journal-check', label: 'II-C Attendance' },
      ],
    });
    navGroups.push({
      heading: 'III Year Sections',
      items: [
        { id: 'teacher', href: '/teacher.html#III-A', icon: 'bi-journal-check', label: 'III-A Attendance' },
        { id: 'teacher-3b', href: '/teacher.html#III-B', icon: 'bi-journal-check', label: 'III-B Attendance' },
        { id: 'teacher-3c', href: '/teacher.html#III-C', icon: 'bi-journal-check', label: 'III-C Attendance' },
      ],
    });
    navGroups.push({
      heading: 'Records & Audit',
      items: [
        { id: 'teacher-summary', href: '/teacher.html#section-summary', icon: 'bi-bar-chart-steps', label: 'Section All-Time Record' },
        { id: 'teacher-history', href: '/teacher.html#student-history', icon: 'bi-person-lines-fill', label: 'Student History' },
        { id: 'teacher-audit', href: '/teacher.html#audit-logs', icon: 'bi-shield-check', label: 'Audit History' },
      ],
    });
    navGroups.push({
      heading: 'Class Management',
      items: [
        { id: 'teacher-manage-students', href: '/teacher.html#manage-students', icon: 'bi-people-fill', label: 'Manage Students' },
        { id: 'teacher-bus-students', href: '/teacher.html#bus-students', icon: 'bi-bus-front', label: 'Bus Students' },
        { id: 'teacher-hostlers', href: '/teacher.html#hostlers', icon: 'bi-building', label: 'Hostlers' },
      ],
    });
  }
  if (user.role === 'HOD') {
    navGroups.push({
      heading: 'Dashboard',
      items: [
        { id: 'hod', href: '/hod.html', icon: 'bi-graph-up-arrow', label: 'Overview & Summary' },
      ],
    });
    navGroups.push({
      heading: 'II Year Sections',
      items: [
        { id: 'hod-2a', href: '/hod.html#section-II-A', icon: 'bi-people', label: 'II-A Section' },
        { id: 'hod-2b', href: '/hod.html#section-II-B', icon: 'bi-people', label: 'II-B Section' },
        { id: 'hod-2c', href: '/hod.html#section-II-C', icon: 'bi-people', label: 'II-C Section' },
      ],
    });
    navGroups.push({
      heading: 'III Year Sections',
      items: [
        { id: 'hod-3a', href: '/hod.html#section-III-A', icon: 'bi-people', label: 'III-A Section' },
        { id: 'hod-3b', href: '/hod.html#section-III-B', icon: 'bi-people', label: 'III-B Section' },
        { id: 'hod-3c', href: '/hod.html#section-III-C', icon: 'bi-people', label: 'III-C Section' },
      ],
    });
    navGroups.push({
      heading: 'Reports & Lookup',
      items: [
        { id: 'hod-day', href: '/hod.html#day-records', icon: 'bi-check2-square', label: 'All Present (Day)' },
        { id: 'hod-roll', href: '/hod.html#roll-history', icon: 'bi-person-vcard', label: 'Roll No History' },
        { id: 'hod-daily', href: '/hod.html#daily-reports', icon: 'bi-calendar3', label: 'Daily Reports' },
      ],
    });
    navGroups.push({
      heading: 'Management',
      items: [
        { id: 'hod-staff', href: '/hod.html#manage-staff', icon: 'bi-person-plus', label: 'Teachers & CR/GR' },
        { id: 'hod-sections', href: '/hod.html#manage-sections', icon: 'bi-diagram-3', label: 'Class Teachers & Data' },
        { id: 'hod-manage-students', href: '/hod.html#manage-students', icon: 'bi-people-fill', label: 'Manage Students' },
        { id: 'hod-bus-students', href: '/hod.html#bus-students', icon: 'bi-bus-front', label: 'Bus Students' },
        { id: 'hod-hostlers', href: '/hod.html#hostlers', icon: 'bi-building', label: 'Hostlers' },
        { id: 'hod-complaints', href: '/hod.html#complaints', icon: 'bi-chat-left-text', label: 'Student Complaints' },
      ],
    });
  }
  navGroups.push({
    heading: 'Account',
    items: [
      { id: 'profile', href: '/profile.html', icon: 'bi-person-circle', label: 'Profile & Security' },
    ],
  });

  if (sidebarEl) {
    sidebarEl.innerHTML = `
      <div class="sidebar-brand flex-shrink-0">
        <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
          <div class="bg-white rounded-3 px-2 py-2 shadow-sm flex-grow-1 text-center">
            <img src="/assets/pragati-logo.png" alt="Pragati University" class="img-fluid" style="max-height: 40px; object-fit: contain;" />
          </div>
          <button class="btn btn-sm btn-outline-light d-lg-none" id="closeSidebarBtn">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
        <div>
          <h6 class="text-white mb-0">AI Dept. Attendance</h6>
          <small class="text-light opacity-75">II &amp; III Year Portal</small>
        </div>
      </div>
      <nav class="sidebar-nav flex-column">
        ${navGroups
          .map(
            (group) => `
          <div class="sidebar-section-label">${escapeHtml(group.heading)}</div>
          ${group.items
            .map(
              (item) => `
            <a class="nav-link ${activeNav === item.id ? 'active' : ''}" href="${item.href}">
              <i class="bi ${item.icon}"></i>
              <span>${escapeHtml(item.label)}</span>
            </a>
          `
            )
            .join('')}
        `
          )
          .join('')}
      </nav>
      <div class="p-3 border-top border-light border-opacity-10 flex-shrink-0">
        <div class="small text-light opacity-75 mb-1">Signed in as</div>
        <div class="fw-semibold text-white text-truncate">${escapeHtml(user.name)}</div>
        <div class="small text-warning mb-2">
          ${escapeHtml(user.role)}${user.assignedSection ? ` (${escapeHtml(user.assignedSection)})` : ''}
        </div>
        <button class="btn btn-outline-light btn-sm w-100" id="logoutBtn">
          <i class="bi bi-box-arrow-right me-1"></i> Sign Out
        </button>
      </div>
    `;
  }

  if (topbarEl) {
    topbarEl.innerHTML = `
      <div class="d-flex align-items-center gap-2 gap-sm-3 flex-grow-1" style="min-width: 0;">
        <button class="btn btn-outline-secondary btn-sm d-lg-none flex-shrink-0" id="openSidebarBtn">
          <i class="bi bi-list fs-5"></i>
        </button>
        <div style="min-width: 0; flex: 1 1 auto;">
          <h5 class="mb-0 fw-bold text-truncate">${escapeHtml(pageTitle)}</h5>
          <small class="text-muted d-block text-truncate">Department of Artificial Intelligence</small>
        </div>
      </div>
      <div class="d-flex align-items-center gap-2 gap-sm-3 flex-shrink-0">
        <span class="badge text-bg-light border text-dark d-none d-md-inline-block">
          <i class="bi bi-clock me-1"></i> IST (Asia/Kolkata)
        </span>
        <a href="/profile.html" class="btn btn-sm btn-outline-primary text-nowrap">
          <i class="bi bi-person me-1"></i>${escapeHtml(user.username)}
        </a>
      </div>
    `;
  }

  let backdrop = document.getElementById('sidebarBackdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'sidebarBackdrop';
    backdrop.className = 'sidebar-backdrop';
    document.body.appendChild(backdrop);
  }

  const openMobileSidebar = () => {
    sidebarEl?.classList.add('show');
    backdrop.classList.add('show');
  };
  const closeMobileSidebar = () => {
    sidebarEl?.classList.remove('show');
    backdrop.classList.remove('show');
  };

  document.getElementById('openSidebarBtn')?.addEventListener('click', openMobileSidebar);
  document.getElementById('closeSidebarBtn')?.addEventListener('click', closeMobileSidebar);
  backdrop.addEventListener('click', closeMobileSidebar);
  sidebarEl?.addEventListener('click', (e) => {
    const link = e.target.closest('.nav-link');
    if (!link) return;
    sidebarEl.querySelectorAll('.nav-link').forEach((el) => el.classList.remove('active'));
    link.classList.add('active');
    closeMobileSidebar();
  });
  document.getElementById('logoutBtn')?.addEventListener('click', async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRedirect: true });
    } finally {
      window.location.href = '/index.html';
    }
  });
}

window.initAuthenticatedLayout = initAuthenticatedLayout;
