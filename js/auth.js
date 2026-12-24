import { auth } from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

const form = document.querySelector("#auth-form");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const submitButton = document.querySelector("#submit-btn");
const errorMessage = document.querySelector("#auth-error");
const tabs = document.querySelectorAll(".tab-btn");

let activeMode = "login";

function showError(message) {
  errorMessage.textContent = message.replace(/^Firebase:\s*/, "");
  errorMessage.classList.remove("hidden");
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.classList.add("hidden");
}

function setMode(mode) {
  activeMode = mode;
  clearError();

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
    showError(error.message);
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
  clearError();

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
    showError(error.message || "Something went wrong. Please try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = activeMode === "signup" ? "Create Account" : "Log In";
  }
});
