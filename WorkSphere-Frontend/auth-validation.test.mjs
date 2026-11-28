import test from "node:test";
import assert from "node:assert/strict";
import authVal from "./auth-validation.js";

const {
  evaluatePasswordStrength,
  validateSignInFields,
  validateSignUpFields,
  resolveInitialAuthRoute
} = authVal;

test("evaluatePasswordStrength scores empty, short, weak, fair, good, and strong passwords", () => {
  assert.equal(evaluatePasswordStrength("").score, 0);
  assert.equal(evaluatePasswordStrength("abc12").label, "Too short");
  assert.equal(evaluatePasswordStrength("abcdefgh").label, "Weak");
  assert.equal(evaluatePasswordStrength("abcdef12").label, "Fair");
  assert.equal(evaluatePasswordStrength("Abcdef12").label, "Good");
  assert.equal(evaluatePasswordStrength("WorkSphere2026!").label, "Strong");
});

test("validateSignInFields reports missing and malformed fields", () => {
  const empty = validateSignInFields({ email: "", password: "" });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.email);
  assert.ok(empty.errors.password);

  const badEmail = validateSignInFields({ email: "alex@", password: "secret" });
  assert.equal(badEmail.valid, false);
  assert.ok(badEmail.errors.email);
  assert.equal(badEmail.errors.password, undefined);

  const ok = validateSignInFields({ email: "Alex@Example.com", password: "Password1" });
  assert.equal(ok.valid, true);
  assert.equal(ok.values.email, "alex@example.com");
});

test("validateSignUpFields enforces name, email, password rules, confirmation, and terms", () => {
  const bad = validateSignUpFields({
    name: "",
    email: "bad",
    password: "onlyletters",
    confirmPassword: "mismatch",
    acceptTerms: false
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.password);
  assert.ok(bad.errors.confirmPassword);
  assert.ok(bad.errors.acceptTerms);

  const ok = validateSignUpFields({
    name: "Priya Nair",
    email: "priya@worksphere.io",
    preferredRole: "Frontend Developer",
    password: "WorkSphere2026!",
    confirmPassword: "WorkSphere2026!",
    acceptTerms: true
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.values.preferredRole, "Frontend Developer");
});

test("resolveInitialAuthRoute handles paths and query params", () => {
  assert.deepEqual(resolveInitialAuthRoute({ pathname: "/", search: "" }), {
    autostart: false,
    mode: "signin"
  });
  assert.deepEqual(resolveInitialAuthRoute({ pathname: "/signup", search: "" }), {
    autostart: false,
    mode: "signup"
  });
  assert.deepEqual(resolveInitialAuthRoute({ pathname: "/signin", search: "?mode=signup" }), {
    autostart: false,
    mode: "signup"
  });
  assert.deepEqual(resolveInitialAuthRoute({ pathname: "/", search: "?autostart=1" }), {
    autostart: true,
    mode: "signin"
  });
});
