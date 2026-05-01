const toast = document.getElementById("toast");
const sessionStatus = document.getElementById("sessionStatus");
const TOKEN_KEY = "ttm_token";
const loginTab = document.getElementById("loginTab");
const signupTab = document.getElementById("signupTab");
const forgotTab = document.getElementById("forgotTab");
const resetTokenHint = document.getElementById("resetTokenHint");
const showLoginTabBtn = document.getElementById("showLoginTabBtn");
const showSignupTabBtn = document.getElementById("showSignupTabBtn");
const showForgotTabBtn = document.getElementById("showForgotTabBtn");

function showToast(message, type = "success") {
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => {
    toast.className = "toast";
  }, 2400);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Request failed");
  return data;
}

function goToDashboard() {
  window.location.href = "/dashboard.html#/dashboard";
}

function showTab(tab) {
  loginTab.classList.toggle("hidden", tab !== "login");
  signupTab.classList.toggle("hidden", tab !== "signup");
  forgotTab.classList.toggle("hidden", tab !== "forgot");
  showLoginTabBtn.classList.toggle("active", tab === "login");
  showSignupTabBtn.classList.toggle("active", tab === "signup");
  showForgotTabBtn.classList.toggle("active", tab === "forgot");
}

if (localStorage.getItem(TOKEN_KEY)) {
  sessionStatus.textContent = "Session found";
  goToDashboard();
}

showLoginTabBtn.onclick = () => showTab("login");
showSignupTabBtn.onclick = () => showTab("signup");
showForgotTabBtn.onclick = () => showTab("forgot");

document.getElementById("signupBtn").onclick = async () => {
  try {
    const data = await api("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("signupName").value,
        email: document.getElementById("signupEmail").value,
        password: document.getElementById("signupPassword").value,
        role: document.getElementById("signupRole").value
      })
    });
    localStorage.setItem(TOKEN_KEY, data.token);
    showToast("Signup successful. Opening dashboard...", "success");
    setTimeout(goToDashboard, 400);
  } catch (error) {
    showToast(`Signup failed: ${error.message}`, "error");
  }
};

document.getElementById("loginBtn").onclick = async () => {
  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("loginEmail").value,
        password: document.getElementById("loginPassword").value
      })
    });
    localStorage.setItem(TOKEN_KEY, data.token);
    showToast("Login successful. Opening dashboard...", "success");
    setTimeout(goToDashboard, 400);
  } catch (error) {
    showToast(`Login failed: ${error.message}`, "error");
  }
};

document.getElementById("requestResetBtn").onclick = async () => {
  try {
    const data = await api("/api/auth/forgot-password/request", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("forgotEmail").value
      })
    });
    resetTokenHint.textContent = data.resetToken
      ? `Reset token (dev): ${data.resetToken}`
      : "If email exists, reset token generated.";
    showToast("Reset token request successful.", "success");
  } catch (error) {
    showToast(`Request failed: ${error.message}`, "error");
  }
};

document.getElementById("resetPasswordBtn").onclick = async () => {
  try {
    await api("/api/auth/forgot-password/reset", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("forgotEmail").value,
        resetToken: document.getElementById("resetToken").value,
        newPassword: document.getElementById("newPassword").value
      })
    });
    showToast("Password reset successful. Please login.", "success");
    showTab("login");
  } catch (error) {
    showToast(`Reset failed: ${error.message}`, "error");
  }
};
