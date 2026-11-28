import test from "node:test";
import assert from "node:assert/strict";
import authModule from "./auth.js";

const {
  validateSignUpInput,
  validateSignInInput,
  hashPassword,
  verifyPassword,
  createAuthService
} = authModule;

test("hashPassword uses unique random salts and verifies matching passwords only", () => {
  const h1 = hashPassword("WorkSphere2026!");
  const h2 = hashPassword("WorkSphere2026!");
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword("WorkSphere2026!", h1), true);
  assert.equal(verifyPassword("WrongPassword1", h1), false);
  assert.equal(verifyPassword("WorkSphere2026!", "malformed-hash"), false);
});

test("validateSignUpInput rejects invalid fields and accepts valid registrations", () => {
  const invalid = validateSignUpInput({
    name: "A",
    email: "not-an-email",
    password: "short",
    confirmPassword: "different"
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.password);
  assert.ok(invalid.errors.confirmPassword);

  const valid = validateSignUpInput({
    name: "Priya Nair",
    email: "Priya@Example.COM ",
    password: "SecurePassword9",
    confirmPassword: "SecurePassword9",
    preferredRole: "Frontend Engineer"
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.data.email, "priya@example.com");
});

test("validateSignInInput checks email format and non-empty password", () => {
  assert.equal(validateSignInInput({ email: "", password: "" }).valid, false);
  assert.equal(validateSignInInput({ email: "alex@example.com", password: "x" }).valid, true);
});

test("auth service supports signUp, duplicate check, signIn, token verification, tampering, and signOut", () => {
  let now = 1_700_000_000_000;
  const auth = createAuthService({ secret: "test-signing-key", nowFn: () => now });

  const created = auth.signUp({
    name: "Priya Nair",
    email: "priya@worksphere.io",
    password: "StrongPassword123",
    confirmPassword: "StrongPassword123",
    preferredRole: "Product Designer"
  });
  assert.equal(created.ok, true);
  assert.equal(created.status, 201);
  assert.equal(created.user.name, "Priya Nair");
  assert.equal(created.user.email, "priya@worksphere.io");
  assert.equal("passwordHash" in created.user, false);

  const dup = auth.signUp({
    name: "Priya Duplicate",
    email: "PRIYA@worksphere.io",
    password: "StrongPassword123",
    confirmPassword: "StrongPassword123"
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.status, 409);

  const verified = auth.verifyToken(created.token);
  assert.ok(verified);
  assert.equal(verified.user.email, "priya@worksphere.io");

  // Tampered token must fail
  assert.equal(auth.verifyToken(`${created.token}tamper`), null);

  // Sign out revokes the token immediately
  const out = auth.signOut(created.token);
  assert.equal(out.revoked, true);
  assert.equal(auth.verifyToken(created.token), null);

  // Wrong password fails with 401
  const badSignIn = auth.signIn({ email: "priya@worksphere.io", password: "WrongPassword99" });
  assert.equal(badSignIn.ok, false);
  assert.equal(badSignIn.status, 401);

  // Correct password succeeds with fresh token
  const goodSignIn = auth.signIn({ email: "priya@worksphere.io", password: "StrongPassword123" });
  assert.equal(goodSignIn.ok, true);
  assert.equal(goodSignIn.status, 200);
  assert.ok(auth.verifyToken(goodSignIn.token));

  // Expired token fails
  now += 25 * 60 * 60 * 1000;
  assert.equal(auth.verifyToken(goodSignIn.token), null);
});

test("auth service isolates per-user profiles and supports demo workspace sign-in", () => {
  const auth = createAuthService({ secret: "test-signing-key-2" });
  const demo = auth.signInDemo();
  assert.equal(demo.ok, true);
  assert.equal(demo.user.email, "alex@example.com");
  assert.equal(demo.user.isDemo, true);

  const created = auth.signUp({
    name: "Rohan Verma",
    email: "rohan@example.com",
    password: "Password2026",
    confirmPassword: "Password2026"
  });
  const updated = auth.updateUserProfile(created.user.id, {
    preferredRole: "Data Engineer",
    skills: ["Python", "Airflow", "SQL"]
  });
  assert.equal(updated.preferredRole, "Data Engineer");
  assert.deepEqual(updated.skills, ["Python", "Airflow", "SQL"]);

  // Demo profile remains untouched
  assert.equal(auth.getUserProfile(demo.user.id).name, "Alex Kumar");
});
