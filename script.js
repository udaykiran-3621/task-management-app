/* ==========================================
   TASKY — script.js
   All app logic: Auth, Tasks, UI, LocalStorage
   ========================================== */

// ==========================================
// STATE
// ==========================================
let currentUser  = null;   // { name, email }
let tasks        = [];     // Array of task objects
let currentFilter = 'all';
let currentSort   = 'created';
let editingId     = null;

// ==========================================
// LOCALSTORAGE HELPERS
// ==========================================
const LS = {
  getUsers()        { return JSON.parse(localStorage.getItem('tasky_users') || '[]'); },
  saveUsers(users)  { localStorage.setItem('tasky_users', JSON.stringify(users)); },

  getSession()      { return JSON.parse(localStorage.getItem('tasky_session') || 'null'); },
  saveSession(user) { localStorage.setItem('tasky_session', JSON.stringify(user)); },
  clearSession()    { localStorage.removeItem('tasky_session'); },

  getTasks(email)   {
    return JSON.parse(localStorage.getItem(`tasky_tasks_${email}`) || '[]');
  },
  saveTasks(email, tasks) {
    localStorage.setItem(`tasky_tasks_${email}`, JSON.stringify(tasks));
  },
};

// ==========================================
// INIT
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  // Set today's date in date inputs
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('taskDue').setAttribute('min', today);

  // Show current date in topbar
  document.getElementById('pageDate').textContent = formatDateDisplay(new Date());

  // Keyboard shortcut: Enter to add task
  document.getElementById('taskInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') addTask();
  });

  // Check existing session
  const session = LS.getSession();
  if (session) {
    currentUser = session;
    startApp();
  }
});

// ==========================================
// AUTH — TAB SWITCHING
// ==========================================
function switchTab(tab) {
  const loginTab   = document.getElementById('loginTab');
  const signupTab  = document.getElementById('signupTab');
  const loginForm  = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const slider     = document.getElementById('tabSlider');

  clearAuthErrors();

  if (tab === 'login') {
    loginTab.classList.add('active');
    signupTab.classList.remove('active');
    loginForm.classList.remove('hidden');
    signupForm.classList.add('hidden');
    slider.classList.remove('right');
  } else {
    signupTab.classList.add('active');
    loginTab.classList.remove('active');
    signupForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    slider.classList.add('right');
  }
}

function clearAuthErrors() {
  ['loginEmailErr','loginPassErr','loginError',
   'signupNameErr','signupEmailErr','signupPassErr','signupError'].forEach(id => {
    const el = document.getElementById(id);
    el.textContent = '';
    el.classList.remove('show');
  });
}

// ==========================================
// AUTH — SIGN UP
// ==========================================
function handleSignup() {
  clearAuthErrors();
  const name  = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim().toLowerCase();
  const pass  = document.getElementById('signupPass').value;

  let valid = true;

  if (!name) {
    showFieldErr('signupNameErr', 'Name is required');
    valid = false;
  }
  if (!email || !isValidEmail(email)) {
    showFieldErr('signupEmailErr', 'Enter a valid email');
    valid = false;
  }
  if (pass.length < 6) {
    showFieldErr('signupPassErr', 'Password must be at least 6 characters');
    valid = false;
  }
  if (!valid) return;

  const users = LS.getUsers();
  if (users.find(u => u.email === email)) {
    showAuthErr('signupError', 'An account with this email already exists.');
    return;
  }

  // Save new user
  users.push({ name, email, pass });
  LS.saveUsers(users);

  currentUser = { name, email };
  LS.saveSession(currentUser);
  startApp();
  showToast('Account created! Welcome to Tasky 🎉', 'success');
}

// ==========================================
// AUTH — SIGN IN
// ==========================================
function handleLogin() {
  clearAuthErrors();
  const email = document.getElementById('loginEmail').value.trim().toLowerCase();
  const pass  = document.getElementById('loginPass').value;

  let valid = true;
  if (!email || !isValidEmail(email)) {
    showFieldErr('loginEmailErr', 'Enter a valid email');
    valid = false;
  }
  if (!pass) {
    showFieldErr('loginPassErr', 'Password is required');
    valid = false;
  }
  if (!valid) return;

  const users = LS.getUsers();
  const user  = users.find(u => u.email === email && u.pass === pass);

  if (!user) {
    showAuthErr('loginError', 'Incorrect email or password. Please try again.');
    return;
  }

  currentUser = { name: user.name, email: user.email };
  LS.saveSession(currentUser);
  startApp();
  showToast(`Welcome back, ${user.name.split(' ')[0]}! 👋`, 'success');
}

// ==========================================
// AUTH — LOGOUT
// ==========================================
function handleLogout() {
  LS.clearSession();
  currentUser = null;
  tasks = [];
  currentFilter = 'all';
  currentSort   = 'created';
  document.getElementById('appScreen').classList.add('hidden');
  document.getElementById('authScreen').classList.remove('hidden');
  // Reset forms
  ['loginEmail','loginPass','signupName','signupEmail','signupPass']
    .forEach(id => document.getElementById(id).value = '');
  switchTab('login');
  showToast('Signed out successfully', 'success');
}

// ==========================================
// APP START
// ==========================================
function startApp() {
  // Load this user's tasks
  tasks = LS.getTasks(currentUser.email);

  // Update UI with user info
  const initial = currentUser.name.charAt(0).toUpperCase();
  document.getElementById('sidebarAvatar').textContent  = initial;
  document.getElementById('topbarAvatar').textContent   = initial;
  document.getElementById('sidebarName').textContent    = currentUser.name;
  document.getElementById('sidebarEmail').textContent   = currentUser.email;

  // Show app
  document.getElementById('authScreen').classList.add('hidden');
  document.getElementById('appScreen').classList.remove('hidden');

  renderTasks();
  updateStats();
}

// ==========================================
// TASK — ADD
// ==========================================
function addTask() {
  const input    = document.getElementById('taskInput');
  const priority = document.getElementById('taskPriority').value;
  const due      = document.getElementById('taskDue').value;

  const title = input.value.trim();
  if (!title) {
    input.focus();
    showToast('Please enter a task title', 'warning');
    return;
  }

  const task = {
    id:        Date.now().toString(),
    title,
    notes:     '',
    priority,
    due,
    completed: false,
    createdAt: new Date().toISOString(),
  };

  tasks.unshift(task);
  saveTasks();
  input.value = '';
  document.getElementById('taskDue').value = '';
  renderTasks();
  updateStats();
  showToast('Task added!', 'success');
}

// ==========================================
// TASK — TOGGLE COMPLETE
// ==========================================
function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  saveTasks();
  renderTasks();
  updateStats();
  showToast(task.completed ? 'Task completed! ✓' : 'Task reopened', task.completed ? 'success' : '');
}

// ==========================================
// TASK — DELETE
// ==========================================
function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  renderTasks();
  updateStats();
  showToast('Task deleted', 'error');
}

// ==========================================
// TASK — EDIT (open modal)
// ==========================================
function openEdit(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  editingId = id;

  document.getElementById('editTitle').value    = task.title;
  document.getElementById('editNotes').value    = task.notes || '';
  document.getElementById('editPriority').value = task.priority;
  document.getElementById('editDue').value      = task.due || '';

  document.getElementById('editModal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('editModal').classList.add('hidden');
  editingId = null;
}

function saveEdit() {
  const title = document.getElementById('editTitle').value.trim();
  if (!title) {
    showToast('Task title cannot be empty', 'warning');
    return;
  }

  const task = tasks.find(t => t.id === editingId);
  if (!task) return;

  task.title    = title;
  task.notes    = document.getElementById('editNotes').value.trim();
  task.priority = document.getElementById('editPriority').value;
  task.due      = document.getElementById('editDue').value;

  saveTasks();
  closeModal();
  renderTasks();
  showToast('Task updated!', 'success');
}

// Close modal on overlay click
document.getElementById('editModal').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});

// ==========================================
// CLEAR COMPLETED
// ==========================================
function clearCompleted() {
  const count = tasks.filter(t => t.completed).length;
  if (count === 0) { showToast('No completed tasks to clear', 'warning'); return; }
  tasks = tasks.filter(t => !t.completed);
  saveTasks();
  renderTasks();
  updateStats();
  showToast(`${count} completed task${count > 1 ? 's' : ''} removed`, 'success');
}

// ==========================================
// FILTER & SORT
// ==========================================
function setFilter(filter, btn) {
  currentFilter = filter;

  // Update nav
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  btn.classList.add('active');

  // Update page title
  const titles = { all: 'All Tasks', active: 'Active Tasks', completed: 'Completed', high: 'High Priority' };
  document.getElementById('pageTitle').textContent = titles[filter] || 'Tasks';

  // Close sidebar on mobile
  closeSidebar();
  renderTasks();
}

function setSort(sort, btn) {
  currentSort = sort;
  document.querySelectorAll('.sort-btn').forEach(el => el.classList.remove('active'));
  btn.classList.add('active');
  renderTasks();
}

// ==========================================
// RENDER TASKS
// ==========================================
function renderTasks() {
  const search = document.getElementById('searchInput').value.toLowerCase().trim();

  // 1. Filter by category
  let filtered = tasks.filter(t => {
    if (currentFilter === 'active')    return !t.completed;
    if (currentFilter === 'completed') return t.completed;
    if (currentFilter === 'high')      return t.priority === 'high';
    return true;
  });

  // 2. Filter by search
  if (search) {
    filtered = filtered.filter(t =>
      t.title.toLowerCase().includes(search) ||
      (t.notes && t.notes.toLowerCase().includes(search))
    );
  }

  // 3. Sort
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  filtered.sort((a, b) => {
    if (currentSort === 'priority') return priorityOrder[a.priority] - priorityOrder[b.priority];
    if (currentSort === 'due') {
      if (!a.due && !b.due) return 0;
      if (!a.due) return 1;
      if (!b.due) return -1;
      return new Date(a.due) - new Date(b.due);
    }
    if (currentSort === 'alpha') return a.title.localeCompare(b.title);
    // created (default): newest first
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  // 4. Render
  const list  = document.getElementById('taskList');
  const empty = document.getElementById('emptyState');

  if (filtered.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  list.innerHTML = filtered.map(task => buildTaskCard(task)).join('');
}

function buildTaskCard(task) {
  const isOverdue  = task.due && !task.completed && new Date(task.due) < new Date().setHours(0,0,0,0);
  const dueDisplay = task.due ? formatDateDisplay(new Date(task.due + 'T00:00:00')) : '';

  return `
    <div class="task-card priority-${task.priority} ${task.completed ? 'completed' : ''}">
      <div class="task-check ${task.completed ? 'checked' : ''}"
           onclick="toggleTask('${task.id}')"
           title="${task.completed ? 'Mark incomplete' : 'Mark complete'}">
      </div>
      <div class="task-body">
        <div class="task-title">${escHtml(task.title)}</div>
        ${task.notes ? `<div class="task-notes">${escHtml(task.notes)}</div>` : ''}
        <div class="task-meta">
          <span class="task-priority ${task.priority}">${task.priority}</span>
          ${dueDisplay ? `
          <span class="task-due ${isOverdue ? 'overdue' : ''}">
            <i class="fas fa-calendar-alt"></i>
            ${isOverdue ? '⚠ Overdue · ' : ''}${dueDisplay}
          </span>` : ''}
          <span class="task-created">${timeAgo(task.createdAt)}</span>
        </div>
      </div>
      <div class="task-actions">
        <button class="task-btn btn-edit" onclick="openEdit('${task.id}')" title="Edit task">
          <i class="fas fa-pen"></i>
        </button>
        <button class="task-btn btn-delete" onclick="deleteTask('${task.id}')" title="Delete task">
          <i class="fas fa-trash"></i>
        </button>
      </div>
    </div>
  `;
}

// ==========================================
// UPDATE STATS & BADGES
// ==========================================
function updateStats() {
  const total     = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const active    = total - completed;
  const high      = tasks.filter(t => t.priority === 'high' && !t.completed).length;
  const pct       = total === 0 ? 0 : Math.round((completed / total) * 100);

  document.getElementById('statTotal').textContent     = total;
  document.getElementById('statActive').textContent    = active;
  document.getElementById('statDone').textContent      = completed;
  document.getElementById('progressFill').style.width  = pct + '%';
  document.getElementById('progressPct').textContent   = pct + '%';

  document.getElementById('badgeAll').textContent       = total;
  document.getElementById('badgeActive').textContent    = active;
  document.getElementById('badgeCompleted').textContent = completed;
  document.getElementById('badgeHigh').textContent      = high;
}

// ==========================================
// SIDEBAR
// ==========================================
function openSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('overlay').classList.add('show');
  document.body.style.overflow = 'hidden';
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('overlay').classList.remove('show');
  document.body.style.overflow = '';
}
document.getElementById('sidebarClose').addEventListener('click', closeSidebar);

// ==========================================
// TOGGLE PASSWORD VISIBILITY
// ==========================================
function togglePass(inputId, btn) {
  const input = document.getElementById(inputId);
  const icon  = btn.querySelector('i');
  if (input.type === 'password') {
    input.type = 'text';
    icon.classList.replace('fa-eye', 'fa-eye-slash');
  } else {
    input.type = 'password';
    icon.classList.replace('fa-eye-slash', 'fa-eye');
  }
}

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================
function showToast(message, type = '') {
  const container = document.getElementById('toastContainer');
  const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle' };
  const icon  = icons[type] || 'fa-info-circle';

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="fas ${icon}"></i> ${message}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ==========================================
// HELPERS
// ==========================================
function saveTasks() {
  LS.saveTasks(currentUser.email, tasks);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showFieldErr(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.classList.add('show');
}

function showAuthErr(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.classList.add('show');
}

function escHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatDateDisplay(date) {
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function timeAgo(iso) {
  const now   = Date.now();
  const diff  = now - new Date(iso).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 1)   return 'just now';
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7)   return `${days}d ago`;
  return formatDateDisplay(new Date(iso));
}
