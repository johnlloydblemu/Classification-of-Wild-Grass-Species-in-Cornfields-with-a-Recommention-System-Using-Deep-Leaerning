const authForm = document.querySelector("#auth-form");
const loginTab = document.querySelector("#login-tab");
const signupTab = document.querySelector("#signup-tab");
const switchModeBtn = document.querySelector("#switch-mode-btn");
const switchPrompt = document.querySelector("#switch-prompt");
const nameField = document.querySelector("#name-field");
const confirmField = document.querySelector("#confirm-field");
const fullNameInput = document.querySelector("#full-name");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const confirmInput = document.querySelector("#confirm-password");
const authTitle = document.querySelector("#auth-title");
const authSubmit = document.querySelector("#auth-submit");
const authError = document.querySelector("#auth-error");
const adminDemoNote = document.querySelector("#admin-demo-note");

const query = new URLSearchParams(window.location.search);
const adminEntry = query.get("role") === "admin";
let mode = window.location.pathname === "/signup" ? "signup" : "login";

function safeNextPath() {
  const next = query.get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

function setMode(nextMode) {
  mode = nextMode;
  const signingUp = mode === "signup";
  nameField.hidden = !signingUp;
  confirmField.hidden = !signingUp;
  fullNameInput.required = signingUp;
  confirmInput.required = signingUp;
  passwordInput.autocomplete = signingUp ? "new-password" : "current-password";

  if (loginTab && signupTab) {
    loginTab.classList.toggle("is-active", !signingUp);
    signupTab.classList.toggle("is-active", signingUp);
    loginTab.setAttribute("aria-selected", String(!signingUp));
    signupTab.setAttribute("aria-selected", String(signingUp));
  }

  if (switchModeBtn && switchPrompt) {
    switchPrompt.textContent = signingUp ? "Already have an account?" : "Don't have an account?";
    switchModeBtn.textContent = signingUp ? "Sign in" : "Sign up";
  }
  authSubmit.querySelector("span").textContent = signingUp ? "Create farmer account" : "Sign in";
  authTitle.textContent = signingUp ? "Sign up" : (adminEntry ? "Admin desk" : "Sign in");
  authError.hidden = true;
}

if (switchModeBtn) {
  switchModeBtn.addEventListener("click", () => {
    setMode(mode === "signup" ? "login" : "signup");
  });
}

if (loginTab && signupTab) {
  loginTab.addEventListener("click", () => setMode("login"));
  signupTab.addEventListener("click", () => setMode("signup"));
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authError.hidden = true;

  if (mode === "signup" && passwordInput.value !== confirmInput.value) {
    authError.textContent = "Passwords do not match.";
    authError.hidden = false;
    confirmInput.focus();
    return;
  }

  const payload = {
    email: emailInput.value.trim(),
    password: passwordInput.value,
  };
  if (mode === "signup") payload.full_name = fullNameInput.value.trim();

  authSubmit.disabled = true;
  authSubmit.classList.add("is-busy");
  authSubmit.querySelector("span").textContent = mode === "signup" ? "Creating account…" : "Signing in…";

  try {
    const response = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Account access failed.");

    const next = safeNextPath();
    window.location.assign(next || (result.user?.role === "admin" ? "/admin" : "/"));
  } catch (error) {
    authError.textContent = error.message || "Please try again.";
    authError.hidden = false;
    authSubmit.disabled = false;
    authSubmit.classList.remove("is-busy");
    authSubmit.querySelector("span").textContent = mode === "signup" ? "Create farmer account" : "Sign in";
  }
});

if (adminEntry) {
  adminDemoNote.hidden = false;
  setMode("login");
} else {
  setMode(mode);
}
