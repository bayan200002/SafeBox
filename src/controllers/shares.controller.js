
const crypto = require("crypto");
const db = require("../config/database");
const { randomToken, hashToken, readDecrypted } = require("../utils/security");
const { ownedFile } = require("./files.controller");
const audit = require("../utils/audit");

const shareKey = Buffer.from(process.env.FILE_ENCRYPTION_KEY, "hex");

function encryptShareToken(token) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", shareKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final()
  ]);

  return [
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    encrypted.toString("hex")
  ].join(":");
}

function decryptShareToken(value) {
  if (!value) return null;

  const [iv, tag, encrypted] = value.split(":");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    shareKey,
    Buffer.from(iv, "hex")
  );

  decipher.setAuthTag(Buffer.from(tag, "hex"));

  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, "hex")),
    decipher.final()
  ]).toString("utf8");
}

function create(req, res, next) {
  try {
    const fileId = Number(req.body.fileId);
    const permission = req.body.permission;
    const hours = Number(req.body.expiryHours || 24);

    if (
      !Number.isInteger(fileId) ||
      !["VIEW", "DOWNLOAD"].includes(permission) ||
      !Number.isInteger(hours) ||
      hours < 1 ||
      hours > 720
    ) {
      return res.status(400).json({
        message: "Provide fileId, VIEW or DOWNLOAD, and expiryHours from 1 to 720."
      });
    }

    const f = ownedFile(fileId, req.user.userId);
    if (!f) return res.status(404).json({ message: "File not found." });

    const token = randomToken(32);
    const encryptedToken = encryptShareToken(token);
    const expiry = new Date(Date.now() + hours * 3600000).toISOString();

    const r = db.prepare(`
      INSERT INTO SHARE_LINKS
      (FileID, TokenHash, Permission, ExpiryDate, IsActive, TokenEncrypted)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(
      fileId,
      hashToken(token),
      permission,
      expiry,
      encryptedToken
    );

    audit(req, req.user.userId, "CREATE_SHARE", "SHARE", r.lastInsertRowid, permission);

    res.status(201).json({
      shareId: Number(r.lastInsertRowid),
      shareToken: token,
      shareUrl: `/api/shares/${token}`,
      permission,
      expiresAt: expiry
    });
  } catch (e) {
    next(e);
  }
}

function list(req, res, next) {
  try {
    const rows = db.prepare(`
      SELECT
        S.ShareID,
        S.FileID,
        F.OriginalName,
        S.Permission,
        S.ExpiryDate,
        S.IsActive,
        S.CreatedAt,
        S.TokenEncrypted
      FROM SHARE_LINKS S
      JOIN FILES F ON F.FileID = S.FileID
      JOIN USERS U ON U.UserID = F.UserID
      WHERE U.UserID = ?
      ORDER BY S.CreatedAt DESC
    `).all(req.user.userId);

    const shares = rows.map(share => {
      const encryptedToken = share.TokenEncrypted;
      const result = { ...share };

      delete result.TokenEncrypted;

      if (share.IsActive && encryptedToken) {
        const token = decryptShareToken(encryptedToken);
        result.shareUrl = `/api/shares/${token}`;
      } else {
        result.shareUrl = null;
      }

      return result;
    });

    res.json({ shares });
  } catch (e) {
    next(e);
  }
}

function revoke(req, res, next) {
  try {
    const id = Number(req.params.id);

    const r = db.prepare(`
      UPDATE SHARE_LINKS
      SET IsActive = 0
      WHERE ShareID = ?
      AND FileID IN (
        SELECT FileID FROM FILES WHERE UserID = ?
      )
    `).run(id, req.user.userId);

    if (!r.changes) {
      return res.status(404).json({ message: "Share link not found." });
    }

    audit(req, req.user.userId, "REVOKE_SHARE", "SHARE", id);
    res.json({ message: "Share link revoked." });
  } catch (e) {
    next(e);
  }
}

function resolve(token) {
  return db.prepare(`
    SELECT
      S.*,
      F.OriginalName,
      F.StoredName,
      F.FileType,
      F.FileSize,
      F.IV,
      F.AuthTag,
      F.EncryptionAlgorithm
    FROM SHARE_LINKS S
    JOIN FILES F ON F.FileID = S.FileID
    WHERE S.TokenHash = ? AND S.IsActive = 1
  `).get(hashToken(token));
}

function info(req, res) {
  const s = resolve(req.params.token);

  if (!s || new Date(s.ExpiryDate) <= new Date()) {
    return res.status(404).json({
      message: "Share link is invalid or expired."
    });
  }

  // Record public share link information access
  audit(
    req,
    null,
    "ACCESS_SHARE_INFO",
    "SHARE",
    s.ShareID,
    "Public share link information viewed"
  );

  res.json({
    fileName: s.OriginalName,
    fileType: s.FileType,
    fileSize: s.FileSize,
    permission: s.Permission,
    expiresAt: s.ExpiryDate
  });
}

function access(req, res, next) {
  try {
    const s = resolve(req.params.token);

    if (!s || new Date(s.ExpiryDate) <= new Date()) {
      return res.status(404).json({
        message: "Share link is invalid or expired."
      });
    }

    // VIEW permission
    if (req.method === "GET" && s.Permission === "VIEW") {
      const data = readDecrypted(s);

      // Record file viewing
      audit(
        req,
        null,
        "VIEW_SHARED_FILE",
        "SHARE",
        s.ShareID,
        "File viewed through public share link"
      );

      const mime = {
        pdf: "application/pdf",
        jpg: "image/jpeg",
        png: "image/png",
        docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }[s.FileType];

      res.setHeader("Content-Type", mime);
      res.setHeader(
        "Content-Disposition",
        `inline; filename*=UTF-8''${encodeURIComponent(s.OriginalName)}`
      );
      res.setHeader("X-Content-Type-Options", "nosniff");

      return res.send(data);
    }

    // DOWNLOAD permission
    if (s.Permission !== "DOWNLOAD") {
      return res.status(403).json({
        message: "This link does not permit downloading."
      });
    }

    const data = readDecrypted(s);

    // Record file downloading
    audit(
      req,
      null,
      "DOWNLOAD_SHARED_FILE",
      "SHARE",
      s.ShareID,
      "File downloaded through public share link"
    );

    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(s.OriginalName)}`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");

    res.send(data);

  } catch (e) {
    next(e);
  }
}

module.exports = { create, list, revoke, info, access };
