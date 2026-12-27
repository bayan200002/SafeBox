# SafeBox Backend – extended build

This build continues the existing SafeBox SQLite database. It does **not** recreate tables.
It supports account registration/login, server-side sessions, folders, encrypted file upload/download,
share links, basic administrator endpoints, and audit logging.

## Keep your existing data
1. Back up `database/data.db` before first run.
2. Copy your existing `.env` into this project folder. Keep it private.
3. Keep `DB_PATH=./database/data.db` if that is where your database is located.
4. Add the two settings described below to `.env`.

## Required encryption key
`FILE_ENCRYPTION_KEY` must be 64 hexadecimal characters (32 random bytes). In PowerShell run:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Copy the generated value into `.env`:
```env
FILE_ENCRYPTION_KEY=PASTE_THE_GENERATED_64_HEX_CHARACTERS_HERE
```
Back up this key securely. **If it is lost, encrypted files cannot be decrypted.** Do not commit `.env`.

`SESSION_SECRET` must remain at least 32 characters. `STORAGE_PATH=./storage` is recommended.
Do not change `DB_PATH` if you are reusing the current database.

## Install and run
```bash
npm install
npm run dev
```
Then open `http://localhost:3000/api/health`. Expected response:
```json
{"status":"ok","database":"connected"}
```

## API routes

All authenticated routes use the `safebox_session` HttpOnly cookie. Send requests with credentials enabled.
For a browser frontend, use `credentials: "include"` in fetch and the exact `FRONTEND_ORIGIN` in `.env`.

### Authentication
- `POST /api/auth/register` – `{ "firstName", "lastName", "email", "password" }`
- `POST /api/auth/login` – `{ "email", "password" }`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Registration requires at least 10 password characters with uppercase, lowercase and a number.
Public registration always creates a User, never an Admin.

### Folders (authenticated)
- `GET /api/folders`
- `POST /api/folders` – `{ "folderName": "Study" }`
- `PATCH /api/folders/:id` – `{ "folderName": "New name" }`
- `DELETE /api/folders/:id` – empty folders only; `My Files` is protected.

### Files (authenticated)
- `GET /api/files`
- `POST /api/files/upload` – multipart/form-data, field name `file`, optional `folderId`
- `GET /api/files/:id/download`
- `PATCH /api/files/:id/move` – `{ "folderId": 2 }` or `{ "folderId": null }`
- `DELETE /api/files/:id`

Allowed types: PDF, DOCX, XLSX, JPG, PNG. Maximum size: 10 MB.
The server checks the extension and file signature, encrypts bytes with AES-256-GCM, and stores ciphertext under `storage/`.
The database stores the IV and authentication tag. Storage is outside the public web root.

### Share links (authenticated)
- `POST /api/share-links` – `{ "fileId": 1, "permission": "VIEW", "expiryHours": 24 }`
- `GET /api/share-links`
- `DELETE /api/share-links/:id`

The create response contains a one-time raw token. Save the URL; only its SHA-256 hash is stored.
`VIEW` serves content inline; `DOWNLOAD` permits download. Expiry is 1–720 hours.

### Public share access (no login)
- `GET /api/shares/:token` – share metadata
- `GET /api/shares/:token/content` – content according to permission

### Admin (authenticated Admin role only)
- `GET /api/admin/users`
- `PATCH /api/admin/users/:id/status` – `{ "accountStatus": 0 }` or `{ "accountStatus": 1 }`
- `GET /api/admin/audit-logs?limit=100`

The first Admin must be created manually by a trusted database administrator. Do not expose an Admin registration endpoint.

## Security notes and limitations
- Password hashing: bcrypt.
- Session IDs: cryptographically random; only SHA-256 hashes are stored.
- Cookie: HttpOnly, SameSite=Lax; Secure in production.
- Unsafe browser requests are checked against the configured Origin when an Origin header is present. This is not a substitute for a full CSRF-token workflow in a production deployment.
- File encryption: AES-256-GCM. Keep the encryption key safe and backed up.
- File signature checks are basic allow-list checks; DOCX/XLSX ZIP package structure and malware scanning are not deeply inspected.
- VIEW for DOCX/XLSX may be handled as a download by the browser; there is no document-rendering service.
- No antivirus scanning, MFA, password reset/email verification, or production deployment configuration is included.
- Admin APIs list users, change account status and view audit logs; Admin cannot decrypt/read users' files through these APIs.
- Test thoroughly with a disposable account and non-sensitive sample files before real use.
