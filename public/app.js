let token = "";
let lastProjects = [];
let currentUser = null;

const output = document.getElementById("output");
const sessionStatus = document.getElementById("sessionStatus");
const navButtons = document.querySelectorAll(".nav-btn");
const tabs = document.querySelectorAll(".tab");
const toast = document.getElementById("toast");
const dashboardRoleHint = document.getElementById("dashboardRoleHint");
const authView = document.getElementById("authView");
const appView = document.getElementById("appView");
const logoutBtn = document.getElementById("logoutBtn");

const createProjectBtn = document.getElementById("createProjectBtn");
const addMemberBtn = document.getElementById("addMemberBtn");
const projectPermissionHint = document.getElementById("projectPermissionHint");
const memberPermissionHint = document.getElementById("memberPermissionHint");
const taskListProjectIdInput = document.getElementById("taskListProjectId");
const routeToTab = {
  dashboard: "dashboardTab",
  projects: "projectsTab",
  tasks: "tasksTab",
  activity: "activityTab"
};

function getRouteFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, "").trim().toLowerCase();
  return raw || "auth";
}

function setHash(routeName) {
  const target = `#/${routeName}`;
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

const print = (label, data) => {
  output.textContent = `${new Date().toLocaleTimeString()} | ${label}\n${JSON.stringify(data, null, 2)}\n\n${output.textContent}`;
};

function showToast(message, type = "success") {
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => {
    toast.className = "toast";
  }, 2400);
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

navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (!token) {
      showToast("Please login first.", "error");
      setHash("auth");
      return;
    }
    switchTab(button.dataset.tab);
  });
});

logoutBtn.addEventListener("click", () => {
  token = "";
  currentUser = null;
  updateSession();
  setHash("auth");
  switchTab("dashboardTab", false);
  showToast("Logged out successfully.", "success");
});

function canManageProjects() {
  return currentUser && currentUser.role === "Admin";
}

function applyRolePermissions() {
  const allowProjectManagement = canManageProjects();
  createProjectBtn.disabled = !allowProjectManagement;
  addMemberBtn.disabled = !allowProjectManagement;
  projectPermissionHint.classList.toggle("hidden", allowProjectManagement);
  memberPermissionHint.classList.toggle("hidden", allowProjectManagement);
  if (!currentUser) {
    dashboardRoleHint.textContent = "Login to view your role dashboard.";
  } else if (currentUser.role === "Admin") {
    dashboardRoleHint.textContent = "Admin view: full project creation and team management access.";
  } else {
    dashboardRoleHint.textContent = "Member view: manage assigned work and project tasks you belong to.";
  }
}

function setAppVisibility(isLoggedIn) {
  authView.classList.toggle("hidden", isLoggedIn);
  appView.classList.toggle("hidden", !isLoggedIn);
  logoutBtn.classList.toggle("hidden", !isLoggedIn);
}

function applyRoute() {
  const route = getRouteFromHash();

  if (!token || !currentUser) {
    setAppVisibility(false);
    if (route !== "auth") setHash("auth");
    return;
  }

  setAppVisibility(true);
  const tabId = routeToTab[route] || "dashboardTab";
  switchTab(tabId, false);
}

function updateSession() {
  if (!token || !currentUser) {
    sessionStatus.textContent = "Not logged in";
  } else {
    sessionStatus.textContent = `${currentUser.name} (${currentUser.role})`;
  }
  applyRolePermissions();
  applyRoute();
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

  tbody.innerHTML = tasks
    .map(
      (task) => `
      <tr>
        <td>${task.title || "-"}</td>
        <td>${task.project_name || "-"}</td>
        <td>${task.status || "-"}</td>
        <td>${task.priority || "-"}</td>
        <td>${task.due_date || "-"}</td>
      </tr>
    `
    )
    .join("");
}

function renderProjects(projects) {
  const list = document.getElementById("projectsList");
  if (!projects || projects.length === 0) {
    list.innerHTML = '<li class="muted">No projects found.</li>';
    return;
  }

  list.innerHTML = projects
    .map((project) => `<li><strong>#${project.id}</strong> ${project.name} <span class="muted">- ${project.description || "No description"}</span></li>`)
    .join("");
}

function renderTasks(tasks) {
  const tbody = document.getElementById("tasksTableBody");
  if (!tasks || tasks.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">No tasks found.</td></tr>';
    return;
  }

  tbody.innerHTML = tasks
    .map(
      (task) => `
      <tr>
        <td>${task.id}</td>
        <td>${task.title || "-"}</td>
        <td>${task.status || "-"}</td>
        <td>${task.priority || "-"}</td>
        <td>${task.assignee_name || "-"}</td>
        <td>${task.due_date || "-"}</td>
      </tr>
    `
    )
    .join("");
}

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...options.headers
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(path, { ...options, headers });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Request failed");
  }
  return data;
}

async function loadCurrentUser() {
  if (!token) {
    currentUser = null;
    updateSession();
    return;
  }

  try {
    currentUser = await api("/api/auth/me");
  } catch (_error) {
    token = "";
    currentUser = null;
    showToast("Session expired. Please login again.", "error");
  }
  updateSession();
}

async function loadTasksForProject(projectId) {
  if (!projectId) {
    showToast("Enter project ID to load tasks.", "error");
    return;
  }
  const data = await api(`/api/tasks/project/${projectId}`);
  renderTasks(data);
  taskListProjectIdInput.value = projectId;
  print("Tasks loaded", data);
}

async function loadDashboard() {
  const data = await api("/api/dashboard");
  setStats(data.stats);
  renderUpcomingTasks(data.upcomingTasks);
  print("Dashboard loaded", data);
}

document.getElementById("signupBtn").onclick = async () => {
  try {
    const data = await api("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("name").value,
        email: document.getElementById("email").value,
        password: document.getElementById("password").value,
        role: document.getElementById("role").value
      })
    });
    token = data.token;
    currentUser = data.user || null;
    await loadCurrentUser();
    print("Signup success", data);
    showToast(`Signup successful. Welcome ${currentUser ? currentUser.name : ""}`.trim(), "success");
    setHash("dashboard");
    await loadDashboard();
  } catch (error) {
    print("Signup error", { message: error.message });
    showToast(`Signup failed: ${error.message}`, "error");
  }
};

document.getElementById("loginBtn").onclick = async () => {
  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("email").value,
        password: document.getElementById("password").value
      })
    });
    token = data.token;
    currentUser = data.user || null;
    await loadCurrentUser();
    print("Login success", data);
    showToast(`Login successful. Hello ${currentUser ? currentUser.name : ""}`.trim(), "success");
    setHash("dashboard");
    await loadDashboard();
  } catch (error) {
    print("Login error", { message: error.message });
    showToast(`Login failed: ${error.message}`, "error");
  }
};

document.getElementById("createProjectBtn").onclick = async () => {
  if (!canManageProjects()) {
    showToast("Only Admin can create projects.", "error");
    return;
  }
  try {
    const data = await api("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("projectName").value,
        description: document.getElementById("projectDescription").value
      })
    });
    print("Project created", data);
    showToast("Project created successfully.", "success");
    document.getElementById("projectName").value = "";
    document.getElementById("projectDescription").value = "";
  } catch (error) {
    print("Project error", { message: error.message });
    showToast(`Project creation failed: ${error.message}`, "error");
  }
};

document.getElementById("loadProjectsBtn").onclick = async () => {
  try {
    const data = await api("/api/projects");
    lastProjects = data;
    renderProjects(data);
    print("Projects loaded", data);
  } catch (error) {
    print("Load projects error", { message: error.message });
    showToast(`Could not load projects: ${error.message}`, "error");
  }
};

document.getElementById("addMemberBtn").onclick = async () => {
  if (!canManageProjects()) {
    showToast("Only Admin can add project members.", "error");
    return;
  }
  try {
    const projectId = document.getElementById("memberProjectId").value;
    const userId = Number(document.getElementById("memberUserId").value);
    const data = await api(`/api/projects/${projectId}/members`, {
      method: "POST",
      body: JSON.stringify({ userId })
    });
    print("Member added", data);
    showToast("Member added successfully.", "success");
  } catch (error) {
    print("Add member error", { message: error.message });
    showToast(`Could not add member: ${error.message}`, "error");
  }
};

document.getElementById("createTaskBtn").onclick = async () => {
  try {
    const data = await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("taskTitle").value,
        details: document.getElementById("taskDetails").value,
        projectId: Number(document.getElementById("taskProjectId").value),
        assignedTo: document.getElementById("taskAssignedTo").value
          ? Number(document.getElementById("taskAssignedTo").value)
          : null,
        priority: document.getElementById("taskPriority").value,
        dueDate: document.getElementById("taskDueDate").value || null
      })
    });
    print("Task created", data);
    showToast("Task created successfully.", "success");
    const projectId = Number(document.getElementById("taskProjectId").value);
    if (projectId) {
      await loadTasksForProject(projectId);
    }
  } catch (error) {
    print("Create task error", { message: error.message });
    showToast(`Task creation failed: ${error.message}`, "error");
  }
};

document.getElementById("loadTasksBtn").onclick = async () => {
  try {
    const projectId = document.getElementById("taskListProjectId").value;
    await loadTasksForProject(projectId);
  } catch (error) {
    print("Load tasks error", { message: error.message });
    showToast(`Could not load tasks: ${error.message}`, "error");
  }
};

document.getElementById("updateStatusBtn").onclick = async () => {
  try {
    const taskId = document.getElementById("statusTaskId").value;
    const status = document.getElementById("statusValue").value;
    const data = await api(`/api/tasks/${taskId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    });
    print("Status updated", data);
    showToast("Task status updated.", "success");
    if (taskListProjectIdInput.value) {
      await loadTasksForProject(taskListProjectIdInput.value);
    }
  } catch (error) {
    print("Update status error", { message: error.message });
    showToast(`Status update failed: ${error.message}`, "error");
  }
};

document.getElementById("loadDashboardBtn").onclick = async () => {
  try {
    await loadDashboard();
  } catch (error) {
    print("Dashboard error", { message: error.message });
    showToast(`Could not load dashboard: ${error.message}`, "error");
  }
};

updateSession();
renderProjects(lastProjects);
loadCurrentUser();
if (!window.location.hash) {
  setHash("auth");
}
window.addEventListener("hashchange", applyRoute);
applyRoute();
