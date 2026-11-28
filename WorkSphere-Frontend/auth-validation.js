(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.WorkSphereAuthValidation = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function evaluatePasswordStrength(password) {
    const value = typeof password === "string" ? password : "";
    const checks = {
      length: value.length >= 8,
      letter: /[a-zA-Z]/.test(value),
      number: /\d/.test(value),
      mixedOrSymbol:
        (/[a-z]/.test(value) && /[A-Z]/.test(value)) || /[^a-zA-Z0-9]/.test(value)
    };

    if (!value) {
      return { score: 0, label: "Enter a password", checks };
    }
    if (!checks.length) {
      return { score: 1, label: "Too short", checks };
    }

    let score = 1;
    if (checks.letter && checks.number) score += 1;
    if (checks.mixedOrSymbol) score += 1;
    if (value.length >= 12) score += 1;

    const labels = ["Enter a password", "Weak", "Fair", "Good", "Strong"];
    return {
      score,
      label: labels[Math.min(4, score)],
      checks
    };
  }

  function validateSignInFields({ email, password } = {}) {
    const errors = {};
    const cleanEmail = String(email || "").trim().toLowerCase();
    const rawPassword = typeof password === "string" ? password : "";

    if (!cleanEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_RE.test(cleanEmail)) {
      errors.email = "Enter a valid email address (e.g. you@domain.com).";
    }

    if (!rawPassword) {
      errors.password = "Password is required.";
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      values: { email: cleanEmail, password: rawPassword }
    };
  }

  function validateSignUpFields({
    name,
    email,
    preferredRole,
    password,
    confirmPassword,
    acceptTerms
  } = {}) {
    const errors = {};
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanRole = String(preferredRole || "").trim();
    const rawPassword = typeof password === "string" ? password : "";
    const rawConfirm = typeof confirmPassword === "string" ? confirmPassword : "";

    if (!cleanName) {
      errors.name = "Full name is required.";
    } else if (cleanName.length < 2) {
      errors.name = "Enter at least 2 characters for your name.";
    }

    if (!cleanEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_RE.test(cleanEmail)) {
      errors.email = "Enter a valid email address (e.g. you@domain.com).";
    }

    if (!rawPassword) {
      errors.password = "Create a password to secure your account.";
    } else if (rawPassword.length < 8) {
      errors.password = "Use at least 8 characters.";
    } else if (!/[a-zA-Z]/.test(rawPassword) || !/\d/.test(rawPassword)) {
      errors.password = "Include at least one letter and one number.";
    }

    if (!rawConfirm) {
      errors.confirmPassword = "Please confirm your password.";
    } else if (rawPassword !== rawConfirm) {
      errors.confirmPassword = "Passwords do not match.";
    }

    if (!acceptTerms) {
      errors.acceptTerms = "Please agree to the workspace terms to continue.";
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      values: {
        name: cleanName,
        email: cleanEmail,
        preferredRole: cleanRole,
        password: rawPassword,
        confirmPassword: rawConfirm
      }
    };
  }

  function resolveInitialAuthRoute({ pathname = "/", search = "" } = {}) {
    const cleanPath = String(pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
    const params = new URLSearchParams(search || "");
    const autostart = params.get("autostart") === "1" || params.get("demo") === "1";
    const queryMode = (params.get("auth") || params.get("mode") || "").toLowerCase();

    let mode = "signin";
    if (
      cleanPath === "/signup" ||
      cleanPath === "/sign-up" ||
      cleanPath === "/register" ||
      queryMode === "signup" ||
      queryMode === "register"
    ) {
      mode = "signup";
    }

    return { autostart, mode };
  }

  return {
    evaluatePasswordStrength,
    validateSignInFields,
    validateSignUpFields,
    resolveInitialAuthRoute
  };
});
