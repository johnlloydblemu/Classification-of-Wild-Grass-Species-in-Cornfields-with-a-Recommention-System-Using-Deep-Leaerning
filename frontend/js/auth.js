const authForm = document.querySelector("#auth-form");
const loginTab = document.querySelector("#login-tab");
const signupTab = document.querySelector("#signup-tab");
const nameField = document.querySelector("#name-field");
const confirmField = document.querySelector("#confirm-field");
const fullNameInput = document.querySelector("#full-name");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const confirmInput = document.querySelector("#confirm-password");
const passwordToggle = document.querySelector("#password-toggle");
const authTitle = document.querySelector("#auth-title");
const authLede = document.querySelector("#auth-lede");
const authKicker = document.querySelector("#auth-kicker");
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

  loginTab.classList.toggle("is-active", !signingUp);
  signupTab.classList.toggle("is-active", signingUp);
  loginTab.setAttribute("aria-selected", String(!signingUp));
  signupTab.setAttribute("aria-selected", String(signingUp));
  authSubmit.querySelector("span").textContent = signingUp ? "Create farmer account" : "Sign in";
  authTitle.textContent = signingUp ? "Create an account." : (adminEntry ? "Open the admin field desk." : "Welcome back.");
  authLede.textContent = signingUp
    ? "Sign up to use the GrassGuard prototype."
    : (adminEntry ? "Use the local administrator account to view system activity." : "Sign in to the GrassGuard prototype.");
  authKicker.textContent = adminEntry && !signingUp ? "Administrator access" : "Farmer access";
  authError.hidden = true;
}

loginTab.addEventListener("click", () => setMode("login"));
signupTab.addEventListener("click", () => setMode("signup"));

passwordToggle.addEventListener("click", () => {
  const showing = passwordInput.type === "text";
  passwordInput.type = showing ? "password" : "text";
  passwordToggle.textContent = showing ? "Show" : "Hide";
  passwordToggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
});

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
