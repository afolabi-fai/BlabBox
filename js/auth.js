import { auth } from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

const form = document.querySelector("#auth-form");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const submitButton = document.querySelector("#submit-btn");
const errorMessage = document.querySelector("#auth-error");
const statusMessage = document.querySelector("#auth-status");
const forgotPasswordButton = document.querySelector("#forgot-password");
const tabs = document.querySelectorAll(".tab-btn");
const passwordResetStatus =
  "If an account exists with this email, a reset link will be sent shortly.";

let activeMode = "login";

const authErrorMessages = {
  "auth/invalid-credential": "Incorrect email or password. Please try again.",
  "auth/wrong-password": "Incorrect email or password. Please try again.",
  "auth/user-not-found": "Incorrect email or password. Please try again.",
  "auth/email-already-in-use": "An account with this email already exists.",
  "auth/weak-password": "Password should be at least 6 characters.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/user-disabled": "This account has been disabled. Please contact support.",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/network-request-failed": "A network error occurred. Check your connection and try again.",
};

function getAuthErrorMessage(error, fallback) {
  if (
    error &&
    typeof error.code === "string" &&
    Object.prototype.hasOwnProperty.call(authErrorMessages, error.code)
  ) {
    return authErrorMessages[error.code];
  }
  if (error instanceof Error && error.message) {
    return error.message.replace(/^Firebase:\s*/, "");
  }
  return fallback;
}

function showError(message) {
  errorMessage.textContent = message.replace(/^Firebase:\s*/, "");
  errorMessage.classList.remove("hidden");
}

function showStatus(message) {
  statusMessage.textContent = message;
  statusMessage.classList.remove("hidden");
}

function clearMessages() {
  errorMessage.textContent = "";
  errorMessage.classList.add("hidden");
  statusMessage.textContent = "";
  statusMessage.classList.add("hidden");
}

function setMode(mode) {
  activeMode = mode;
  clearMessages();
  forgotPasswordButton.classList.toggle("hidden", mode !== "login");

  tabs.forEach((tab) => {
    const isActive = tab.dataset.mode === mode;
    tab.setAttribute("aria-selected", String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
  });

  const activeTab = document.querySelector(`[data-mode="${mode}"]`);
  form.setAttribute("aria-labelledby", activeTab.id);
  passwordInput.autocomplete = mode === "signup" ? "new-password" : "current-password";
  submitButton.textContent = mode === "signup" ? "Create Account" : "Log In";
}

// Firebase's auth observer keeps already signed-in users out of the auth page.
onAuthStateChanged(
  auth,
  (user) => {
    if (user) {
      window.location.replace("dashboard.html");
    }
  },
  (error) => {
    showError(getAuthErrorMessage(error, "Your account could not be checked."));
  },
);

tabs.forEach((tab) => {
  tab.addEventListener("click", () => setMode(tab.dataset.mode));
});

// Support switching tabs with the keyboard as well as a pointer.
document.querySelector('[role="tablist"]').addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
    return;
  }

  event.preventDefault();
  const nextMode = activeMode === "login" ? "signup" : "login";
  setMode(nextMode);
  document.querySelector(`[data-mode="${nextMode}"]`).focus();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessages();

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const modeAtSubmit = activeMode;
  submitButton.disabled = true;
  submitButton.textContent = modeAtSubmit === "signup" ? "Creating account…" : "Logging in…";

  // Use the Firebase operation selected by the active tab and restore the button on failure.
  try {
    if (modeAtSubmit === "signup") {
      await createUserWithEmailAndPassword(auth, email, password);
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }

    window.location.replace("dashboard.html");
  } catch (error) {
    showError(getAuthErrorMessage(error, "Something went wrong. Please try again."));
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = activeMode === "signup" ? "Create Account" : "Log In";
  }
});

forgotPasswordButton.addEventListener("click", async () => {
  clearMessages();
  const email = emailInput.value.trim();
  emailInput.value = email;
  if (!email || !emailInput.checkValidity()) {
    showError("Enter a valid email address to reset your password.");
    emailInput.focus();
    return;
  }

  forgotPasswordButton.disabled = true;
  forgotPasswordButton.textContent = "Sending…";
  try {
    await sendPasswordResetEmail(auth, email);
    showStatus(passwordResetStatus);
  } catch (error) {
    if (error && error.code === "auth/user-not-found") {
      showStatus(passwordResetStatus);
      return;
    }
    showError(
      getAuthErrorMessage(error, "A password reset email could not be sent. Please try again."),
    );
  } finally {
    forgotPasswordButton.disabled = false;
    forgotPasswordButton.textContent = "Forgot password?";
  }
});
