import { createTheater } from "./theater.js";

const theater = createTheater(document.getElementById("stage"), document.getElementById("film-title"));
const form = document.getElementById("form");
const submit = form.querySelector(".submit");
const title = document.getElementById("title");
const authView = document.getElementById("auth");
const signedInView = document.getElementById("signed-in");
const welcome = document.getElementById("welcome");

const MODES = {
  signin: {
    title: "Sign in to book your seats",
    action: "Sign in",
    busy: "Signing in…",
    path: "login",
    password: "current-password",
  },
  signup: {
    title: "Create an account to book seats",
    action: "Create account",
    busy: "Creating account…",
    path: "register",
    password: "new-password",
  },
};
let mode = "signin";

function setMode(next) {
  mode = next;
  const signup = mode === "signup";
  for (const btn of document.querySelectorAll("[data-mode]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
  }
  for (const el of form.querySelectorAll("[data-signup]")) el.hidden = !signup;
  form.elements.userName.disabled = !signup; // disabled fields skip validation and aren't sent
  form.elements.password.autocomplete = MODES[mode].password;
  title.textContent = MODES[mode].title;
  submit.textContent = MODES[mode].action;
  clearErrors();
}

function clearErrors() {
  for (const el of form.querySelectorAll(".error")) el.textContent = "";
  for (const input of form.querySelectorAll("input")) input.removeAttribute("aria-invalid");
}

// Accepts the backend's error.details shape: [{ field, message }].
function showErrors(list) {
  let first;
  for (const { field, message } of list) {
    const input = form.elements[field];
    const slot = input ? document.getElementById(`${field}-error`) : document.getElementById("form-error");
    if (slot.textContent) continue;
    slot.textContent = message;
    if (input) {
      input.setAttribute("aria-invalid", "true");
      first ??= input;
    }
  }
  first?.focus();
}

function showSignedIn(user) {
  authView.hidden = true;
  signedInView.hidden = false;
  welcome.textContent = `Welcome, ${user.username}`;
  document.getElementById("signed-in-as").textContent = `Signed in as ${user.email}.`;
  welcome.focus();
  theater.welcome(user.username); // you take your picked seat, or a default one
}

for (const btn of document.querySelectorAll("[data-mode]")) {
  btn.addEventListener("click", () => {
    if (btn.dataset.mode === mode) return;
    setMode(btn.dataset.mode);
  });
}

for (const input of form.querySelectorAll("input")) {
  input.addEventListener("input", () => {
    input.removeAttribute("aria-invalid");
    document.getElementById(`${input.name}-error`).textContent = "";
  });
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearErrors();
  const invalid = [...form.elements].filter((el) => el.willValidate && !el.validity.valid);
  if (invalid.length) {
    showErrors(invalid.map((el) => ({ field: el.name, message: el.validationMessage })));
    return;
  }

  submit.disabled = true;
  submit.textContent = MODES[mode].busy;
  try {
    const res = await fetch(`/api/auth/${MODES[mode].path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const err = json?.error;
      const message = res.status >= 500 || !err?.message ? "Something went wrong on our side. Try again." : err.message;
      showErrors(err?.details ?? [{ field: res.status === 409 ? "email" : "form", message }]);
      return;
    }
    localStorage.setItem("auth", JSON.stringify(json.data));
    form.reset();
    showSignedIn(json.data.user);
  } catch {
    showErrors([{ field: "form", message: "Can't reach the server. Check your connection and try again." }]);
  } finally {
    submit.disabled = false;
    submit.textContent = MODES[mode].action;
  }
});

document.getElementById("sign-out").addEventListener("click", () => {
  localStorage.removeItem("auth");
  theater.leave();
  signedInView.hidden = true;
  authView.hidden = false;
  form.elements.email.focus();
});

// shortcut: trusts the stored token without checking expiry (1 day); verify it once the backend has a /me endpoint.
const saved = JSON.parse(localStorage.getItem("auth") ?? "null");
if (saved?.user) showSignedIn(saved.user);
