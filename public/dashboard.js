const TOKEN_KEY = "ttm_token";
let token = localStorage.getItem(TOKEN_KEY) || "";
let currentUser = null;
let autoRefreshTimer = null;
const AUTO_REFRESH_MS = 8000;

const sessionStatus = document.getElementById("sessionStatus");
const navButtons = document.querySelectorAll(".nav-btn");
const tabs = document.querySelectorAll(".tab");
const toast = document.getElementById("toast");
const dashboardRoleHint = document.getElementById("dashboardRoleHint");
const logoutBtn = document.getElementById("logoutBtn");

const createProjectBtn = document.getElementById("createProjectBtn");
const addMemberBtn = document.getElementById("addMemberBtn");
const createTaskBtn = document.getElementById("createTaskBtn");
const projectsNavBtn = document.getElementById("projectsNavBtn");
const createTaskCard = document.getElementById("createTaskCard");
const taskUpdatesCard = document.getElementById("taskUpdatesCard");
const projectPermissionHint = document.getElementById("projectPermissionHint");
const memberPermissionHint = document.getElementById("memberPermissionHint");
const taskCreatePermissionHint = document.getElementById("taskCreatePermissionHint");
const taskListProjectIdInput = document.getElementById("taskListProjectId");
const memberUserSelect = document.getElementById("memberUserId");
const registeredMembersList = document.getElementById("registeredMembersList");
const myProjectsList = document.getElementById("myProjectsList");

const routeToTab = {
  dashboard: "dashboardTab",
  projects: "projectsTab",
  tasks: "tasksTab"
};

function showToast(message, type = "success") {
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => {
    toast.className = "toast";
  }, 2400);
}

function getRouteFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, "").trim().toLowerCase();
  return raw || "dashboard";
}

function setHash(routeName) {
  const target = `#/${routeName}`;
  if (window.location.hash !== target) window.location.hash = target;
}

function switchTab(tabId, updateHash = true) {
  navButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tabId);
  });
  tabs.forEach((tab) => {
    tab.classList.toggle("active", tab.id === tabId);
  });
  if (updateHash) {
    const routeName = Object.keys(routeToTab).find((key) => routeToTab[key] === tabId);
    if (routeName) setHash(routeName);
  }
}

function logout() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  localStorage.removeItem(TOKEN_KEY);
  token = "";
  currentUser = null;
  window.location.href = "/";
}

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...options.headers
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(path, { ...options, headers });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Request failed");
  return data;
}

function canManageProjects() {
  return currentUser && currentUser.role === "Admin";
}

function canCreateTasks() {
  return currentUser && currentUser.role === "Admin";
}

function applyRolePermissions() {
  const allowProjects = canManageProjects();
  const allowTaskCreate = canCreateTasks();
  const isMember = currentUser && currentUser.role === "Member";

  createProjectBtn.disabled = !allowProjects;
  addMemberBtn.disabled = !allowProjects;
  memberUserSelect.disabled = !allowProjects;
  createTaskBtn.disabled = !allowTaskCreate;

  projectPermissionHint.classList.toggle("hidden", allowProjects);
  memberPermissionHint.classList.toggle("hidden", allowProjects);
  taskCreatePermissionHint.classList.toggle("hidden", allowTaskCreate);
  projectsNavBtn.classList.toggle("hidden", isMember);
  createTaskCard.classList.toggle("hidden", isMember);
  taskUpdatesCard.classList.remove("hidden");

  if (isMember && getRouteFromHash() === "projects") {
    switchTab("tasksTab");
  }

  if (!currentUser) {
    dashboardRoleHint.textContent = "Loading role...";
  } else if (currentUser.role === "Admin") {
    dashboardRoleHint.textContent = "Admin view: full project and team management access.";
  } else {
    dashboardRoleHint.textContent = "Member view: you can view tasks and update status of tasks assigned to you.";
  }
}

function updateSession() {
  sessionStatus.textContent = currentUser ? `${currentUser.name} (${currentUser.role})` : "Not logged in";
  applyRolePermissions();
}

function renderRegisteredMembers(users) {
  if (!users || users.length === 0) {
    memberUserSelect.innerHTML = '<option value="">No members found</option>';
    registeredMembersList.innerHTML = '<li class="muted">No registered members yet.</li>';
    return;
  }

  memberUserSelect.innerHTML = ['<option value="">Select member</option>', ...users.map((user) => `<option value="${user.id}">${user.name} (${user.email})</option>`)].join("");
  registeredMembersList.innerHTML = users.map((user) => `<li><strong>${user.name}</strong> <span class="muted">(${user.email})</span></li>`).join("");
}

function setStats(stats) {
  const safe = stats || {};
  document.getElementById("statTotal").textContent = safe.totalTasks || 0;
  document.getElementById("statTodo").textContent = safe.todoCount || 0;
  document.getElementById("statInProgress").textContent = safe.inProgressCount || 0;
  document.getElementById("statDone").textContent = safe.doneCount || 0;
  document.getElementById("statOverdue").textContent = safe.overdueCount || 0;
}

function renderUpcomingTasks(tasks) {
  const tbody = document.getElementById("upcomingTasksBody");
  if (!tasks || tasks.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="muted">No upcoming tasks.</td></tr>';
    return;
  }
  tbody.innerHTML = tasks.map((task) => `<tr><td>${task.title || "-"}</td><td>${task.project_name || "-"}</td><td>${task.status || "-"}</td><td>${task.priority || "-"}</td><td>${task.due_date || "-"}</td></tr>`).join("");
}

function renderProjects(projects) {
  const list = document.getElementById("projectsList");
  if (!projects || projects.length === 0) {
    list.innerHTML = '<li class="muted">No projects found.</li>';
    return;
  }
  list.innerHTML = projects.map((project) => `<li><strong>#${project.id}</strong> ${project.name} <span class="muted">- ${project.description || "No description"}</span></li>`).join("");
}

function renderMyProjects(projects) {
  if (!projects || projects.length === 0) {
    myProjectsList.innerHTML = '<li class="muted">No assigned projects yet.</li>';
    return;
  }
  myProjectsList.innerHTML = projects
    .map((project) => `<li><strong>#${project.id}</strong> ${project.name} <span class="muted">- ${project.description || "No description"}</span></li>`)
    .join("");
}

function renderTasks(tasks) {
  const tbody = document.getElementById("tasksTableBody");
  if (!tasks || tasks.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">No tasks found.</td></tr>';
    return;
  }
  tbody.innerHTML = tasks.map((task) => `<tr><td>${task.id}</td><td>${task.title || "-"}</td><td>${task.status || "-"}</td><td>${task.priority || "-"}</td><td>${task.assignee_name || "-"}</td><td>${task.due_date || "-"}</td></tr>`).join("");
}

async function loadDashboard() {
  const data = await api("/api/dashboard");
  setStats(data.stats);
  renderUpcomingTasks(data.upcomingTasks);
}

async function loadMyProjects() {
  const projects = await api("/api/projects");
  renderMyProjects(projects);
}

async function loadTasksForProject(projectId) {
  if (!projectId) {
    showToast("Enter project ID to load tasks.", "error");
    return;
  }
  const data = await api(`/api/tasks/project/${projectId}`);
  renderTasks(data);
  taskListProjectIdInput.value = projectId;
}

async function refreshVisibleData() {
  if (!token || !currentUser) return;

  const route = getRouteFromHash();
  try {
    if (route === "dashboard") {
      const dashboardData = await api("/api/dashboard");
      setStats(dashboardData.stats);
      renderUpcomingTasks(dashboardData.upcomingTasks);
    }

    if (route === "tasks" && taskListProjectIdInput.value) {
      const tasksData = await api(`/api/tasks/project/${taskListProjectIdInput.value}`);
      renderTasks(tasksData);
    }
  } catch (_error) {
    // Silent auto-refresh; explicit actions show errors.
  }
}

function startAutoRefresh() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(refreshVisibleData, AUTO_REFRESH_MS);
}

async function bootstrap() {
  if (!token) {
    window.location.href = "/";
    return;
  }
  try {
    currentUser = await api("/api/auth/me");
    updateSession();
    if (canManageProjects()) {
      const members = await api("/api/users?role=Member");
      renderRegisteredMembers(members);
    }
    await loadDashboard();
    await loadMyProjects();
    startAutoRefresh();
  } catch (_error) {
    logout();
  }
}

navButtons.forEach((button) => {
  button.addEventListener("click", () => switchTab(button.dataset.tab));
});

window.addEventListener("hashchange", () => {
  const route = getRouteFromHash();
  switchTab(routeToTab[route] || "dashboardTab", false);
});

logoutBtn.onclick = () => logout();

document.getElementById("loadDashboardBtn").onclick = async () => {
  try {
    await loadDashboard();
  } catch (error) {
    showToast(`Could not load dashboard: ${error.message}`, "error");
  }
};

document.getElementById("loadProjectsBtn").onclick = async () => {
  try {
    const data = await api("/api/projects");
    renderProjects(data);
    renderMyProjects(data);
  } catch (error) {
    showToast(`Could not load projects: ${error.message}`, "error");
  }
};

document.getElementById("refreshMyProjectsBtn").onclick = async () => {
  try {
    await loadMyProjects();
  } catch (error) {
    showToast(`Could not load assigned projects: ${error.message}`, "error");
  }
};

document.getElementById("createProjectBtn").onclick = async () => {
  if (!canManageProjects()) return showToast("Only Admin can create projects.", "error");
  try {
    await api("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("projectName").value,
        description: document.getElementById("projectDescription").value
      })
    });
    showToast("Project created successfully.", "success");
  } catch (error) {
    showToast(`Project creation failed: ${error.message}`, "error");
  }
};

document.getElementById("addMemberBtn").onclick = async () => {
  if (!canManageProjects()) return showToast("Only Admin can add project members.", "error");
  try {
    const projectId = document.getElementById("memberProjectId").value;
    const selectedUserId = memberUserSelect.value;
    if (!selectedUserId) {
      showToast("Please select a registered member.", "error");
      return;
    }
    const userId = Number(selectedUserId);
    const selectedMemberName = memberUserSelect.options[memberUserSelect.selectedIndex]?.text || `User ${userId}`;
    await api(`/api/projects/${projectId}/members`, {
      method: "POST",
      body: JSON.stringify({ userId })
    });
    showToast(`${selectedMemberName} added to project ${projectId}.`, "success");
    await loadMyProjects();
  } catch (error) {
    showToast(`Could not add member: ${error.message}`, "error");
  }
};

document.getElementById("createTaskBtn").onclick = async () => {
  if (!canCreateTasks()) return showToast("Only Admin can create tasks.", "error");
  try {
    await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("taskTitle").value,
        details: document.getElementById("taskDetails").value,
        projectId: Number(document.getElementById("taskProjectId").value),
        assignedTo: document.getElementById("taskAssignedTo").value ? Number(document.getElementById("taskAssignedTo").value) : null,
        priority: document.getElementById("taskPriority").value,
        dueDate: document.getElementById("taskDueDate").value || null
      })
    });
    showToast("Task created successfully.", "success");
    const projectId = Number(document.getElementById("taskProjectId").value);
    if (projectId) await loadTasksForProject(projectId);
  } catch (error) {
    showToast(`Task creation failed: ${error.message}`, "error");
  }
};

document.getElementById("loadTasksBtn").onclick = async () => {
  try {
    await loadTasksForProject(document.getElementById("taskListProjectId").value);
  } catch (error) {
    showToast(`Could not load tasks: ${error.message}`, "error");
  }
};

document.getElementById("updateStatusBtn").onclick = async () => {
  try {
    const taskId = document.getElementById("statusTaskId").value;
    const status = document.getElementById("statusValue").value;
    await api(`/api/tasks/${taskId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    });
    showToast("Task status updated.", "success");
    if (taskListProjectIdInput.value) await loadTasksForProject(taskListProjectIdInput.value);
  } catch (error) {
    showToast(`Status update failed: ${error.message}`, "error");
  }
};

if (!window.location.hash) setHash("dashboard");
const initialRoute = getRouteFromHash();
switchTab(routeToTab[initialRoute] || "dashboardTab", false);
bootstrap();
