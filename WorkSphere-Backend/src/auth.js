const crypto = require("crypto");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const SCRYPT_KEYLEN = 64;

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function validateSignUpInput({ name, email, password, confirmPassword, preferredRole } = {}) {
  const errors = {};
  const cleanName = String(name || "").trim();
  const cleanEmail = normalizeEmail(email);
  const rawPassword = typeof password === "string" ? password : "";
  const cleanRole = String(preferredRole || "").trim();

  if (cleanName.length < 2) {
    errors.name = "Please enter your full name (at least 2 characters).";
  } else if (cleanName.length > 80) {
    errors.name = "Name must be 80 characters or fewer.";
  }

  if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
    errors.email = "Please enter a valid email address.";
  } else if (cleanEmail.length > 160) {
    errors.email = "Email address is too long.";
  }

  if (rawPassword.length < 8) {
    errors.password = "Password must be at least 8 characters long.";
  } else if (rawPassword.length > 128) {
    errors.password = "Password must be 128 characters or fewer.";
  } else if (!/[a-zA-Z]/.test(rawPassword) || !/\d/.test(rawPassword)) {
    errors.password = "Password must include at least one letter and one number.";
  }

  if (confirmPassword !== undefined && rawPassword !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (cleanRole.length > 100) {
    errors.preferredRole = "Preferred role must be 100 characters or fewer.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      name: cleanName,
      email: cleanEmail,
      password: rawPassword,
      preferredRole: cleanRole
    }
  };
}

function validateSignInInput({ email, password } = {}) {
  const errors = {};
  const cleanEmail = normalizeEmail(email);
  const rawPassword = typeof password === "string" ? password : "";

  if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
    errors.email = "Please enter a valid email address.";
  }
  if (!rawPassword) {
    errors.password = "Please enter your password.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      email: cleanEmail,
      password: rawPassword
    }
  };
}

function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isDemo: Boolean(user.isDemo),
    createdAt: user.createdAt,
    profile: { ...user.profile, skills: [...(user.profile?.skills || [])] }
  };
}

function createAuthService({ secret, nowFn = () => Date.now(), demoProfile, stateless = false } = {}) {
  const signingKey = secret || crypto.randomBytes(32).toString("hex");
  const usersByEmail = new Map();
  const usersById = new Map();
  const activeSessions = new Map();
  const revokedSessions = new Set();

  const initialDemoProfile = demoProfile || {
    name: "Alex Kumar",
    email: "alex@example.com",
    education: "B.Tech Computer Science",
    preferredRole: "Data Analyst / Python Developer",
    skills: ["Python", "SQL", "Data Analysis", "Excel", "React", "Power BI"],
    about: "Curious B.Tech student interested in building useful products and solving problems with data and technology."
  };

  const demoUser = {
    id: "user_demo_alex",
    name: initialDemoProfile.name,
    email: normalizeEmail(initialDemoProfile.email),
    passwordHash: null, // Demo workspace enters via dedicated demo endpoint; no hardcoded password
    isDemo: true,
    createdAt: new Date(nowFn()).toISOString(),
    profile: { ...initialDemoProfile, skills: [...initialDemoProfile.skills] }
  };
  usersByEmail.set(demoUser.email, demoUser);
  usersById.set(demoUser.id, demoUser);

  function signPayload(payloadB64) {
    return crypto.createHmac("sha256", signingKey).update(payloadB64).digest("base64url");
  }

  function issueToken(user) {
    const sid = crypto.randomBytes(16).toString("hex");
    const iat = nowFn();
    const exp = iat + TOKEN_TTL_MS;
    const payload = {
      sid,
      sub: user.id,
      email: user.email,
      name: user.name,
      isDemo: Boolean(user.isDemo),
      iat,
      exp
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = signPayload(payloadB64);
    const token = `${payloadB64}.${sig}`;
    activeSessions.set(sid, { userId: user.id, exp });
    return { token, expiresAt: new Date(exp).toISOString() };
  }

  function verifyToken(token) {
    if (typeof token !== "string" || !token.includes(".")) return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, sig] = parts;
    const expectedSig = signPayload(payloadB64);
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (!payload || !payload.sid || !payload.sub || typeof payload.exp !== "number") return null;
      if (nowFn() > payload.exp) {
        activeSessions.delete(payload.sid);
        return null;
      }
      if (revokedSessions.has(payload.sid)) return null;

      if (!stateless) {
        const session = activeSessions.get(payload.sid);
        if (!session || session.userId !== payload.sub) return null;
        const user = usersById.get(payload.sub);
        if (!user) return null;
        return { sessionId: payload.sid, user: sanitizeUser(user) };
      }

      const cachedUser = usersById.get(payload.sub);
      if (cachedUser) {
        return { sessionId: payload.sid, user: sanitizeUser(cachedUser) };
      }
      return {
        sessionId: payload.sid,
        user: {
          id: payload.sub,
          name: payload.name || "WorkSphere User",
          email: payload.email || "",
          isDemo: Boolean(payload.isDemo),
          profile: null
        }
      };
    } catch {
      return null;
    }
  }

  function buildNewUserRecord({ name, email, password, preferredRole }) {
    const id = `user_${crypto.randomBytes(8).toString("hex")}`;
    const roleLabel = preferredRole || "Software & Product Specialist";
    return {
      id,
      name,
      email,
      passwordHash: hashPassword(password),
      isDemo: false,
      createdAt: new Date(nowFn()).toISOString(),
      profile: {
        name,
        email,
        education: "Add your education",
        preferredRole: roleLabel,
        skills: ["JavaScript", "SQL", "Product Strategy"],
        about: `${name} is building their next chapter on WorkSphere as a ${roleLabel}.`
      }
    };
  }

  function signUp(input) {
    const validation = validateSignUpInput(input);
    if (!validation.valid) {
      return { ok: false, status: 400, error: "Please fix the highlighted fields.", fieldErrors: validation.errors };
    }
    const { name, email, password, preferredRole } = validation.data;
    if (usersByEmail.has(email)) {
      return {
        ok: false,
        status: 409,
        error: "An account with this email already exists. Try signing in instead.",
        fieldErrors: { email: "This email is already registered." }
      };
    }

    const newUser = buildNewUserRecord({ name, email, password, preferredRole });
    usersByEmail.set(email, newUser);
    usersById.set(newUser.id, newUser);

    const session = issueToken(newUser);
    return {
      ok: true,
      status: 201,
      token: session.token,
      expiresAt: session.expiresAt,
      user: sanitizeUser(newUser)
    };
  }

  function signIn(input) {
    const validation = validateSignInInput(input);
    if (!validation.valid) {
      return { ok: false, status: 400, error: "Please enter a valid email and password.", fieldErrors: validation.errors };
    }
    const { email, password } = validation.data;
    const user = usersByEmail.get(email);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return {
        ok: false,
        status: 401,
        error: "Invalid email or password. Please check your credentials and try again."
      };
    }

    const session = issueToken(user);
    return {
      ok: true,
      status: 200,
      token: session.token,
      expiresAt: session.expiresAt,
      user: sanitizeUser(user)
    };
  }

  function signInDemo() {
    const session = issueToken(demoUser);
    return {
      ok: true,
      status: 200,
      token: session.token,
      expiresAt: session.expiresAt,
      user: sanitizeUser(demoUser)
    };
  }

  function signOut(token) {
    const verified = verifyToken(token);
    if (verified) {
      activeSessions.delete(verified.sessionId);
      revokedSessions.add(verified.sessionId);
      return { ok: true, revoked: true };
    }
    return { ok: true, revoked: false };
  }

  function getUserProfile(userId) {
    const user = usersById.get(userId);
    return user ? sanitizeUser(user).profile : null;
  }

  function updateUserProfile(userId, body = {}) {
    const user = usersById.get(userId);
    if (!user) return null;
    const current = user.profile;
    const nextSkills = Array.isArray(body.skills)
      ? body.skills.map(s => String(s).trim()).filter(Boolean).slice(0, 20)
      : current.skills;

    const updatedProfile = {
      ...current,
      ...(typeof body.name === "string" && body.name.trim() ? { name: body.name.trim().slice(0, 80) } : {}),
      ...(typeof body.email === "string" && body.email.trim() ? { email: body.email.trim().slice(0, 160) } : {}),
      ...(typeof body.education === "string" ? { education: body.education.trim().slice(0, 140) } : {}),
      ...(typeof body.preferredRole === "string" ? { preferredRole: body.preferredRole.trim().slice(0, 120) } : {}),
      ...(typeof body.about === "string" ? { about: body.about.trim().slice(0, 1000) } : {}),
      skills: nextSkills
    };

    user.profile = updatedProfile;
    user.name = updatedProfile.name;
    return sanitizeUser(user).profile;
  }

  return {
    signUp,
    signIn,
    signInDemo,
    issueToken,
    verifyToken,
    signOut,
    getUserProfile,
    updateUserProfile,
    buildNewUserRecord,
    sanitizeUser
  };
}

module.exports = {
  normalizeEmail,
  validateSignUpInput,
  validateSignInInput,
  hashPassword,
  verifyPassword,
  createAuthService
};
