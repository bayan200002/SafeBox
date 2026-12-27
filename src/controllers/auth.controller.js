const crypto = require("crypto");
const { hashToken } = require("../utils/security");
const audit = require("../utils/audit");
const bcrypt = require("bcrypt");
const validator = require("validator");
const db = require("../config/database");
function sanitizeName(value) {
  return value.trim().replace(/\s+/g, " ");
}

function isValidName(value) {
  return /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(value);
}

const SESSION_COOKIE = "safebox_session";
const sessionHours = Number(process.env.SESSION_DURATION_HOURS || 8);

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionHours * 60 * 60 * 1000
  };
}

const createAccount = db.transaction((data) => {
  const passwordHash = bcrypt.hashSync(data.password, 12);

  const result = db.prepare(`
    INSERT INTO USERS (FirstName, LastName, Email, PasswordHash, Role)
    VALUES (?, ?, ?, ?, 'User')
  `).run(data.firstName, data.lastName, data.email, passwordHash);

  db.prepare(`
    INSERT INTO FOLDERS (UserID, FolderName)
    VALUES (?, 'My Files')
  `).run(result.lastInsertRowid);

  return Number(result.lastInsertRowid);
});

function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + sessionHours * 60 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO SESSIONS (UserID, TokenHash, ExpiresAt, IsActive)
    VALUES (?, ?, ?, 1)
  `).run(userId, tokenHash, expiresAt);

  return token;
}

function register(req, res, next) {
  try {
    const { firstName, lastName, email, password } = req.body || {};

    if (![firstName, lastName, email, password].every(v => typeof v === "string" && v.trim())) {
      return res.status(400).json({ message: "All fields are required." });
    }
    const cleanFirstName = sanitizeName(firstName);
const cleanLastName = sanitizeName(lastName);

if (
  cleanFirstName.length < 2 ||
  cleanFirstName.length > 50 ||
  !isValidName(cleanFirstName) ||
  cleanLastName.length < 2 ||
  cleanLastName.length > 50 ||
  !isValidName(cleanLastName)
) {
  return res.status(400).json({
    message: "Names must contain 2-50 letters and may include spaces or hyphens."
  });
}
    if (!validator.isEmail(email.trim())) {
      return res.status(400).json({ message: "Enter a valid email address." });
    }
    if (password.length < 10 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      return res.status(400).json({
        message: "Password must be at least 10 characters and include uppercase, lowercase, and a number."
      });
    }

    const userId = createAccount({
  firstName: cleanFirstName,
  lastName: cleanLastName,
  email: validator.normalizeEmail(email.trim()),
  password
});

    audit(req, userId, "REGISTER", "USER", userId, "New user registered");
    return res.status(201).json({
      message: "Account created. You can now log in.",
      userId
    });
  } catch (error) {
    if (String(error.message).includes("UNIQUE constraint failed: USERS.Email")) {
      return res.status(409).json({ message: "Email is already registered." });
    }
    return next(error);
  }
}

function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const user = db.prepare(`
      SELECT UserID, FirstName, LastName, Email, PasswordHash, Role, AccountStatus
      FROM USERS WHERE Email = ?
    `).get(email.trim().toLowerCase());

    if (!user || !bcrypt.compareSync(password, user.PasswordHash) || user.AccountStatus !== 1) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const token = createSession(user.UserID);
    audit(req, user.UserID, "LOGIN", "USER", user.UserID, "User logged in");
    res.cookie(SESSION_COOKIE, token, cookieOptions());

    return res.json({
      message: "Login successful.",
      user: {
        userId: user.UserID,
        firstName: user.FirstName,
        lastName: user.LastName,
        email: user.Email,
        role: user.Role
      }
    });
  } catch (error) {
    return next(error);
  }
}

function logout(req, res, next) {
  try {
    db.prepare("UPDATE SESSIONS SET IsActive = 0 WHERE SessionID = ?")
      .run(req.session.SessionID);

    audit(req, req.user.userId, "LOGOUT", "USER", req.user.userId, "User logged out");
    res.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/"
    });

    return res.json({ message: "Logged out successfully." });
  } catch (error) {
    return next(error);
  }
}

function me(req, res) {
  return res.json({ user: req.user });
}

module.exports = { register, login, logout, me, hashToken, SESSION_COOKIE };
