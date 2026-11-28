// WorkSphere Sign In & Sign Up View Controller
// Manages form validation, password strength feedback, password visibility toggles,
// SPA mode switching (/signin <-> /signup), and backend authentication requests.

window.initWorkSphereAuthUI = function initWorkSphereAuthUI({
  onAuthenticated,
  onSignedOut,
  showToast,
  refreshIcons
}) {
  const validation = window.WorkSphereAuthValidation;
  const authView = document.getElementById("authView");
  const appShell = document.getElementById("appShell");

  const tabSignIn = document.getElementById("authTabSignIn");
  const tabSignUp = document.getElementById("authTabSignUp");
  const signInForm = document.getElementById("signInForm");
  const signUpForm = document.getElementById("signUpForm");
  const authAlert = document.getElementById("authAlert");
  const authAlertText = document.getElementById("authAlertText");
  const authNotice = document.getElementById("authNotice");
  const authNoticeText = document.getElementById("authNoticeText");

  const demoSignInBtn = document.getElementById("demoSignInBtn");
  const switchToSignUpLink = document.getElementById("switchToSignUp");
  const switchToSignInLink = document.getElementById("switchToSignIn");

  const signInSubmitBtn = document.getElementById("signInSubmitBtn");
  const signUpSubmitBtn = document.getElementById("signUpSubmitBtn");

  const strengthMeter = document.getElementById("passwordStrengthMeter");
  const strengthLabel = document.getElementById("passwordStrengthLabel");
  const signupPasswordInput = document.getElementById("signupPassword");

  let activeMode = "signin";
  let isSubmitting = false;

  // Offline demo user store when backend is unreachable
  const offlineUsers = new Map();

  function setAlert(message) {
    if (!authAlert || !authAlertText) return;
    if (message) {
      authAlertText.textContent = message;
      authAlert.hidden = false;
    } else {
      authAlertText.textContent = "";
      authAlert.hidden = true;
    }
  }

  function setNotice(message) {
    if (!authNotice || !authNoticeText) return;
    if (message) {
      authNoticeText.textContent = message;
      authNotice.hidden = false;
    } else {
      authNoticeText.textContent = "";
      authNotice.hidden = true;
    }
  }

  function clearFieldErrors(formEl) {
    if (!formEl) return;
    formEl.querySelectorAll(".auth-field-error").forEach(el => {
      el.textContent = "";
      el.hidden = true;
    });
    formEl.querySelectorAll(".is-invalid").forEach(el => {
      el.classList.remove("is-invalid");
      el.removeAttribute("aria-invalid");
    });
  }

  function applyFieldErrors(formEl, fieldErrors = {}) {
    if (!formEl) return;
    let firstInvalid = null;
    Object.entries(fieldErrors).forEach(([fieldKey, message]) => {
      if (!message) return;
      const errEl = formEl.querySelector(`[data-error-for="${fieldKey}"]`);
      const inputEl = formEl.querySelector(`[data-field="${fieldKey}"]`);
      if (errEl) {
        errEl.textContent = message;
        errEl.hidden = false;
      }
      if (inputEl) {
        inputEl.classList.add("is-invalid");
        inputEl.setAttribute("aria-invalid", "true");
        if (!firstInvalid) firstInvalid = inputEl;
      }
    });
    if (firstInvalid) firstInvalid.focus();
  }

  function updatePasswordStrengthUI(rawPassword) {
    if (!strengthMeter || !strengthLabel) return;
    const result = validation.evaluatePasswordStrength(rawPassword);
    strengthMeter.dataset.score = String(result.score);
    strengthLabel.textContent = result.label;
    const bars = strengthMeter.querySelectorAll(".strength-bar");
    bars.forEach((bar, index) => {
      bar.classList.toggle("active", index < result.score);
    });
  }

  function setButtonBusy(btn, busy, idleLabel, busyLabel) {
    if (!btn) return;
    btn.disabled = busy;
    btn.setAttribute("aria-busy", String(busy));
    const span = btn.querySelector("span");
    if (span) span.textContent = busy ? busyLabel : idleLabel;
  }

  function syncUrlForMode(mode, signedIn) {
    if (!window.history || typeof window.history.replaceState !== "function") return;
    const targetPath = signedIn ? "/" : mode === "signup" ? "/signup" : "/signin";
    if (window.location.pathname !== targetPath) {
      try {
        window.history.replaceState({ authMode: mode, signedIn }, "", targetPath);
      } catch {
        // ignore history restrictions in sandboxed contexts
      }
    }
  }

  function setMode(mode, options = {}) {
    activeMode = mode === "signup" ? "signup" : "signin";
    const isSignIn = activeMode === "signin";

    if (tabSignIn && tabSignUp) {
      tabSignIn.classList.toggle("active", isSignIn);
      tabSignIn.setAttribute("aria-selected", String(isSignIn));
      tabSignUp.classList.toggle("active", !isSignIn);
      tabSignUp.setAttribute("aria-selected", String(!isSignIn));
    }

    if (signInForm && signUpForm) {
      signInForm.hidden = !isSignIn;
      signUpForm.hidden = isSignIn;
      const activeForm = isSignIn ? signInForm : signUpForm;
      activeForm.classList.remove("auth-form-enter");
      void activeForm.offsetWidth;
      activeForm.classList.add("auth-form-enter");
    }

    clearFieldErrors(signInForm);
    clearFieldErrors(signUpForm);
    setAlert("");
    if (!options.keepNotice) setNotice("");

    document.body.dataset.authMode = activeMode;
    if (!options.skipUrl && document.body.dataset.authState !== "signed-in") {
      syncUrlForMode(activeMode, false);
    }

    if (options.focusFirst !== false) {
      const targetInput = isSignIn
        ? document.getElementById("signinEmail")
        : document.getElementById("signupName");
      requestAnimationFrame(() => targetInput?.focus());
    }
  }

  function showAuthScreen({ mode = "signin", notice = "", prefillEmail = "", focusFirst = true } = {}) {
    document.body.dataset.authState = "signed-out";
    if (appShell) appShell.hidden = true;
    if (authView) authView.hidden = false;
    setMode(mode, { keepNotice: Boolean(notice), focusFirst });
    if (notice) setNotice(notice);
    if (prefillEmail) {
      const signinEmail = document.getElementById("signinEmail");
      if (signinEmail) signinEmail.value = prefillEmail;
    }
    window.scrollTo({ top: 0, behavior: "auto" });
    refreshIcons?.();
  }

  function enterWorkspace(authPayload) {
    if (authPayload?.token) {
      setAuthToken(authPayload.token);
    }
    document.body.dataset.authState = "signed-in";
    if (authView) authView.hidden = true;
    if (appShell) appShell.hidden = false;
    syncUrlForMode(activeMode, true);
    setAlert("");
    setNotice("");
    onAuthenticated?.(authPayload.user);
  }

  async function handleSignInSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    clearFieldErrors(signInForm);
    setAlert("");
    setNotice("");

    const email = document.getElementById("signinEmail")?.value || "";
    const password = document.getElementById("signinPassword")?.value || "";
    const check = validation.validateSignInFields({ email, password });

    if (!check.valid) {
      applyFieldErrors(signInForm, check.errors);
      setAlert("Please enter a valid email address and password.");
      return;
    }

    isSubmitting = true;
    setButtonBusy(signInSubmitBtn, true, "Sign in", "Signing in…");

    try {
      const online =
        document.documentElement.dataset.backend === "connected" || (await checkBackend());

      if (online) {
        const result = await apiRequest("/api/auth/signin", {
          method: "POST",
          body: JSON.stringify(check.values)
        });
        document.getElementById("signinPassword").value = "";
        enterWorkspace(result);
        const firstName = (result.user?.name || "there").split(/\s+/)[0];
        showToast?.(`Welcome back, ${firstName}!`);
        return;
      }

      if (window.location.protocol !== "file:") {
        setAlert("Server unavailable. Please check your connection and try again.");
        return;
      }

      // Offline fallback for local static preview only
      const savedUser = offlineUsers.get(check.values.email);
      if (!savedUser || savedUser.password !== check.values.password) {
        setAlert("Invalid email or password. Try creating an account or using the demo workspace.");
        return;
      }
      document.getElementById("signinPassword").value = "";
      enterWorkspace({ token: "", user: savedUser.user });
      showToast?.(`Welcome back, ${savedUser.user.name.split(/\s+/)[0]}!`);
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length) {
        applyFieldErrors(signInForm, err.fieldErrors);
      }
      setAlert(err.message || "Could not sign in. Please try again.");
    } finally {
      isSubmitting = false;
      setButtonBusy(signInSubmitBtn, false, "Sign in", "Signing in…");
    }
  }

  async function handleSignUpSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    clearFieldErrors(signUpForm);
    setAlert("");
    setNotice("");

    const name = document.getElementById("signupName")?.value || "";
    const email = document.getElementById("signupEmail")?.value || "";
    const preferredRole = document.getElementById("signupRole")?.value || "";
    const password = document.getElementById("signupPassword")?.value || "";
    const confirmPassword = document.getElementById("signupConfirmPassword")?.value || "";
    const acceptTerms = Boolean(document.getElementById("signupTerms")?.checked);

    const check = validation.validateSignUpFields({
      name,
      email,
      preferredRole,
      password,
      confirmPassword,
      acceptTerms
    });

    if (!check.valid) {
      applyFieldErrors(signUpForm, check.errors);
      setAlert("Please review the highlighted fields before creating your account.");
      return;
    }

    isSubmitting = true;
    setButtonBusy(signUpSubmitBtn, true, "Create account", "Creating account…");

    try {
      const online =
        document.documentElement.dataset.backend === "connected" || (await checkBackend());

      if (online) {
        const result = await apiRequest("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify(check.values)
        });
        signUpForm.reset();
        updatePasswordStrengthUI("");
        enterWorkspace(result);
        const firstName = (result.user?.name || "there").split(/\s+/)[0];
        showToast?.(`Account created — welcome to WorkSphere, ${firstName}!`);
        return;
      }

      if (offlineUsers.has(check.values.email)) {
        applyFieldErrors(signUpForm, { email: "This email is already registered." });
        setAlert("An account with this email already exists.");
        return;
      }
      const roleLabel = check.values.preferredRole || "Software & Product Specialist";
      const offlineUser = {
        id: `offline_${Date.now()}`,
        name: check.values.name,
        email: check.values.email,
        isDemo: false,
        profile: {
          name: check.values.name,
          email: check.values.email,
          education: "Add your education",
          preferredRole: roleLabel,
          skills: ["JavaScript", "SQL", "Product Strategy"],
          about: `${check.values.name} is building their next chapter on WorkSphere as a ${roleLabel}.`
        }
      };
      offlineUsers.set(check.values.email, { password: check.values.password, user: offlineUser });
      signUpForm.reset();
      updatePasswordStrengthUI("");
      enterWorkspace({ token: "", user: offlineUser });
      showToast?.(`Account created — welcome, ${offlineUser.name.split(/\s+/)[0]}!`);
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length) {
        applyFieldErrors(signUpForm, err.fieldErrors);
      }
      setAlert(err.message || "Could not create account. Please try again.");
    } finally {
      isSubmitting = false;
      setButtonBusy(signUpSubmitBtn, false, "Create account", "Creating account…");
    }
  }

  async function signInWithDemo({ silent = false } = {}) {
    if (isSubmitting) return;
    isSubmitting = true;
    setAlert("");
    setNotice("");
    if (demoSignInBtn) {
      demoSignInBtn.disabled = true;
    }

    try {
      const online =
        document.documentElement.dataset.backend === "connected" || (await checkBackend());

      if (online) {
        const result = await apiRequest("/api/auth/demo", { method: "POST" });
        enterWorkspace(result);
        if (!silent) showToast?.("Signed in to demo workspace");
        return;
      }

      enterWorkspace({
        token: "",
        user: {
          id: "user_demo_alex",
          name: "Alex Kumar",
          email: "alex@example.com",
          isDemo: true,
          profile: {
            name: "Alex Kumar",
            email: "alex@example.com",
            education: "B.Tech Computer Science",
            preferredRole: "Data Analyst / Python Developer",
            skills: ["Python", "SQL", "Data Analysis", "Excel", "React", "Power BI"],
            about: "Curious B.Tech student interested in building useful products and solving problems with data and technology."
          }
        }
      });
      if (!silent) showToast?.("Signed in to demo workspace");
    } catch (err) {
      setAlert(err.message || "Could not open demo workspace.");
    } finally {
      isSubmitting = false;
      if (demoSignInBtn) demoSignInBtn.disabled = false;
    }
  }

  async function signOut(currentEmail) {
    const token = getAuthToken();
    if (token && document.documentElement.dataset.backend === "connected") {
      apiRequest("/api/auth/signout", { method: "POST" }).catch(() => {});
    }
    clearAuthToken();
    onSignedOut?.();
    showAuthScreen({
      mode: "signin",
      notice: "You’ve been signed out safely. Sign in or create a new account anytime.",
      prefillEmail: currentEmail || ""
    });
    showToast?.("Signed out of your workspace");
  }

  // Bind UI controls
  tabSignIn?.addEventListener("click", () => setMode("signin"));
  tabSignUp?.addEventListener("click", () => setMode("signup"));
  switchToSignUpLink?.addEventListener("click", () => setMode("signup"));
  switchToSignInLink?.addEventListener("click", () => setMode("signin"));
  signInForm?.addEventListener("submit", handleSignInSubmit);
  signUpForm?.addEventListener("submit", handleSignUpSubmit);
  demoSignInBtn?.addEventListener("click", () => signInWithDemo({ silent: false }));

  // Clear field error on input
  [signInForm, signUpForm].forEach(formEl => {
    formEl?.addEventListener("input", e => {
      const target = e.target;
      if (!target?.dataset?.field) return;
      target.classList.remove("is-invalid");
      target.removeAttribute("aria-invalid");
      const errEl = formEl.querySelector(`[data-error-for="${target.dataset.field}"]`);
      if (errEl) {
        errEl.textContent = "";
        errEl.hidden = true;
      }
    });
  });

  signupPasswordInput?.addEventListener("input", e => {
    updatePasswordStrengthUI(e.target.value);
  });

  // Password visibility toggles
  authView?.querySelectorAll("[data-toggle-password]").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.togglePassword;
      const input = document.getElementById(targetId);
      if (!input) return;
      const reveal = input.type === "password";
      input.type = reveal ? "text" : "password";
      btn.setAttribute("aria-pressed", String(reveal));
      btn.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
      btn.innerHTML = reveal ? '<i data-lucide="eye-off"></i>' : '<i data-lucide="eye"></i>';
      refreshIcons?.();
    });
  });

  // Initial route setup
  const route = validation.resolveInitialAuthRoute({
    pathname: window.location.pathname,
    search: window.location.search
  });

  updatePasswordStrengthUI("");

  if (route.autostart) {
    signInWithDemo({ silent: true });
  } else if (typeof getAuthToken === "function" && getAuthToken()) {
    (async () => {
      try {
        const online =
          document.documentElement.dataset.backend === "connected" || (await checkBackend());
        if (online) {
          const res = await apiRequest("/api/auth/me");
          if (res?.user) {
            enterWorkspace({ token: getAuthToken(), user: res.user });
            return;
          }
        }
      } catch {
        clearAuthToken();
      }
      showAuthScreen({ mode: route.mode, focusFirst: false });
    })();
  } else {
    showAuthScreen({ mode: route.mode, focusFirst: false });
  }

  return {
    setMode,
    showAuthScreen,
    signOut,
    signInWithDemo
  };
};
