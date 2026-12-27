"use strict";

const API_URL = "http://localhost:3000/api";
const API_PUBLIC_URL =
  "https://fifty-comfort-wildlife-bookmarks.trycloudflare.com";

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    ...options
  });
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (response.status === 401) {
    window.location.href = "index.html";
    throw new Error("Your session has expired. Please sign in again.");
  }
  if (!response.ok) {
    throw new Error(data?.message || `Request failed (${response.status}).`);
  }
  return { response, data };
}

function showMessage(message) {
  window.alert(message);
}

function makeButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.className = className || "file-action-btn";
  button.addEventListener("click", onClick);
  return button;
}

// ---------------- AUTH: LOGIN / REGISTER ----------------
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  const loginButton = document.getElementById("loginButton");
  const message = document.getElementById("message");

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";
    message.textContent = "";

    try {
      const { data } = await apiRequest("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: document.getElementById("email").value.trim(),
          password: document.getElementById("password").value
        })
      });
      message.textContent = `Welcome, ${data.user.firstName}!`;
      message.style.color = "#86efac";
setTimeout(() => {
  if (data.user.role === "Admin") {
    window.location.href = "admin.html";
  } else {
    window.location.href = "dashboard.html";
  }
}, 500);    } catch (error) {
      message.textContent = error.message;
      message.style.color = "#fca5a5";
      loginButton.disabled = false;
      loginButton.textContent = "Sign In";
    }
  });
}

const registerForm = document.getElementById("registerForm");
if (registerForm) {
  const registerButton = document.getElementById("registerButton");
  const message = document.getElementById("message");

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    message.textContent = "";

    if (password !== confirmPassword) {
      message.textContent = "Passwords do not match.";
      message.style.color = "#fca5a5";
      return;
    }

    registerButton.disabled = true;
    registerButton.textContent = "Creating account...";
    try {
      await apiRequest("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: document.getElementById("firstName").value.trim(),
          lastName: document.getElementById("lastName").value.trim(),
          email: document.getElementById("email").value.trim(),
          password
        })
      });
      message.textContent = "Account created successfully! You can sign in now.";
      message.style.color = "#86efac";
      registerForm.reset();
    } catch (error) {
      message.textContent = error.message;
      message.style.color = "#fca5a5";
    } finally {
      registerButton.disabled = false;
      registerButton.textContent = "Create Account";
    }
  });
}

// ---------------- DASHBOARD ----------------
const filesContainer = document.getElementById("filesContainer");
const foldersContainer = document.getElementById("foldersContainer");
const sharedContainer = document.getElementById("sharedContainer");
const uploadFolderSelect = document.getElementById("uploadFolderSelect");

let cachedFolders = [];
let cachedFiles = [];
let activeFolder = null;
let currentUser = null;

async function loadCurrentUser() {
  if (!document.getElementById("userName")) return;
  const { data } = await apiRequest("/auth/me");
  const user = data.user;
  currentUser = user;
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
  document.getElementById("userName").textContent = fullName || user.email;
  document.getElementById("welcomeMessage").textContent = `Welcome, ${user.firstName}!`;
  document.getElementById("userAvatar").textContent =
    (user.firstName || user.email || "U").charAt(0).toUpperCase();
}

async function loadDashboardFolders() {
  if (!foldersContainer) return;
  const { data } = await apiRequest("/folders");
  cachedFolders = data.folders || [];
  document.getElementById("totalFolders").textContent = cachedFolders.length;

  if (uploadFolderSelect) {
    const previous = uploadFolderSelect.value || "all";
    uploadFolderSelect.replaceChildren();

    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.textContent = "All Folders";
    uploadFolderSelect.appendChild(allOption);

    const rootOption = document.createElement("option");
    rootOption.value = "";
    rootOption.textContent = "My Files";
    uploadFolderSelect.appendChild(rootOption);

    cachedFolders
      .filter(folder => folder.FolderName !== "My Files")
      .forEach(folder => {
        const option = document.createElement("option");
        option.value = String(folder.FolderID);
        option.textContent = folder.FolderName;
        uploadFolderSelect.appendChild(option);
      });

    if ([...uploadFolderSelect.options].some(option => option.value === previous)) {
      uploadFolderSelect.value = previous;
    } else {
      uploadFolderSelect.value = "all";
    }
    applyFolderFilter(uploadFolderSelect.value, false);
  }

  foldersContainer.replaceChildren();
  if (!cachedFolders.length) {
    foldersContainer.textContent = "No folders found.";
    return;
  }

  cachedFolders.forEach(folder => {
    const card = document.createElement("div");
    card.className = "folder-card";
    const title = document.createElement("h3");
    title.textContent = folder.FolderName;
    const date = document.createElement("p");
    date.textContent = `Created: ${new Date(folder.CreatedAt).toLocaleDateString()}`;
    card.append(title, date);
    card.classList.add("folder-card-clickable");
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-label", `Open ${folder.FolderName} folder`);
    const openFolder = () => {
      activeFolder = folder;
      if (uploadFolderSelect) uploadFolderSelect.value = folder.FolderName === "My Files" ? "" : String(folder.FolderID);
      document.getElementById("myFiles")?.scrollIntoView({ behavior: "smooth" });
      loadDashboardFiles().catch(error => showMessage(error.message));
    };
    card.addEventListener("click", openFolder);
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openFolder();
      }
    });

    if (folder.FolderName !== "My Files") {
      const actions = document.createElement("div");
      actions.className = "file-actions";
      const openButton = makeButton("Open Folder", "file-action-btn", () => openFolder());
      const renameButton = makeButton("Rename", "file-action-btn", () => renameFolder(folder));
      const deleteButton = makeButton("Delete", "file-action-btn danger-button", () => deleteFolder(folder));
      [openButton, renameButton, deleteButton].forEach(button => {
        button.addEventListener("click", event => event.stopPropagation());
      });
      actions.append(openButton, renameButton, deleteButton);
      card.appendChild(actions);
    } else {
      const note = document.createElement("p");
      note.textContent = "Default folder";
      card.appendChild(note);
    }
    foldersContainer.appendChild(card);
  });
}


function applyFolderFilter(value, reload = true) {
  if (value === "all") {
    activeFolder = null;
  } else if (value === "") {
    activeFolder = cachedFolders.find(folder => folder.FolderName === "My Files") || {
      FolderID: null,
      FolderName: "My Files"
    };
  } else {
    activeFolder = cachedFolders.find(folder => String(folder.FolderID) === String(value)) || null;
  }
  if (reload && filesContainer) {
    loadDashboardFiles().catch(error => showMessage(error.message));
  }
}

if (uploadFolderSelect) {
  uploadFolderSelect.addEventListener("change", () => {
    applyFolderFilter(uploadFolderSelect.value);
  });
}

function updateFolderViewHeader() {
  const heading = document.querySelector("#myFiles .section-header h2");
  const description = document.querySelector("#myFiles .section-header p");
  let backButton = document.getElementById("backToAllFilesButton");
  if (!heading || !description) return;

  if (activeFolder) {
    heading.textContent = activeFolder.FolderName;
    description.textContent = `Files inside ${activeFolder.FolderName}`;
    if (!backButton) {
      backButton = makeButton("← All Files", "file-action-btn", () => {
        activeFolder = null;
        loadDashboardFiles().catch(error => showMessage(error.message));
      });
      backButton.id = "backToAllFilesButton";
      document.querySelector("#myFiles .section-header")?.appendChild(backButton);
    }
  } else {
    heading.textContent = "My Files";
    description.textContent = "Your uploaded files";
    backButton?.remove();
  }
}

function showAccountDetails() {
  if (!currentUser) return showMessage("Account details are still loading.");
  document.getElementById("accountModal")?.remove();

  const modal = document.createElement("div");
  modal.id = "accountModal";
  modal.className = "account-modal-overlay";
  const panel = document.createElement("section");
  panel.className = "account-modal";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "accountModalTitle");

  const heading = document.createElement("h2");
  heading.id = "accountModalTitle";
  heading.textContent = "My Account";
  const close = makeButton("×", "account-close", () => modal.remove());
  close.setAttribute("aria-label", "Close account details");

  const fullName = [currentUser.firstName, currentUser.lastName].filter(Boolean).join(" ");
  const details = [
    ["First Name", currentUser.firstName || "—"],
    ["Last Name", currentUser.lastName || "—"],
    ["Email", currentUser.email || "—"],
    ["Account Status", currentUser.accountStatus ?? currentUser.isActive ?? "Active"]
  ];
  const detailList = document.createElement("div");
  detailList.className = "account-details";
  details.forEach(([label, value]) => {
    const row = document.createElement("div");
    row.className = "account-detail-row";
    const key = document.createElement("span");
    key.textContent = label;
    const val = document.createElement("strong");
    val.textContent = typeof value === "boolean" ? (value ? "Active" : "Disabled") : String(value);
    row.append(key, val);
    detailList.appendChild(row);
  });

  const top = document.createElement("div");
  top.className = "account-modal-header";
  top.append(heading, close);
  const avatar = document.createElement("div");
  avatar.className = "account-large-avatar";
  avatar.textContent = (currentUser.firstName || currentUser.email || "U").charAt(0).toUpperCase();
  const name = document.createElement("h3");
  name.textContent = fullName || currentUser.email || "User";
  panel.append(top, avatar, name, detailList);
  modal.appendChild(panel);
  modal.addEventListener("click", event => {
    if (event.target === modal) modal.remove();
  });
  document.addEventListener("keydown", function escapeHandler(event) {
    if (event.key === "Escape" && document.getElementById("accountModal")) {
      modal.remove();
      document.removeEventListener("keydown", escapeHandler);
    }
  });
  document.body.appendChild(modal);
}

async function loadDashboardFiles() {
  if (!filesContainer) return;
  const { data } = await apiRequest("/files");
  cachedFiles = data.files || [];
  document.getElementById("totalFiles").textContent = cachedFiles.length;
  filesContainer.replaceChildren();

  const visibleFiles = !activeFolder
    ? cachedFiles
    : activeFolder.FolderName === "My Files"
      ? cachedFiles.filter(file => !file.FolderID || file.FolderName === "My Files")
      : cachedFiles.filter(file => Number(file.FolderID) === Number(activeFolder.FolderID));

  updateFolderViewHeader();

  if (!visibleFiles.length) {
    filesContainer.textContent = activeFolder
      ? "This folder is empty. Upload a file into this folder to see it here."
      : "No files uploaded yet.";
    return;
  }

  visibleFiles.forEach(file => {
    const card = document.createElement("div");
    card.className = "file-card";

    const name = document.createElement("h3");
    name.textContent = file.OriginalName;
    const type = document.createElement("p");
    type.textContent = `Type: ${String(file.FileType).toUpperCase()}`;
    const size = document.createElement("p");
    size.textContent = `Size: ${(file.FileSize / 1024).toFixed(2)} KB`;
    const folder = document.createElement("p");
    folder.textContent = `Folder: ${file.FolderName || "My Files"}`;

    const moveLabel = document.createElement("label");
    moveLabel.className = "small-label";
    moveLabel.textContent = "Move to";
    const moveSelect = document.createElement("select");
    moveSelect.className = "card-select";
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "My Files";
    moveSelect.appendChild(defaultOpt);
    cachedFolders.filter(f => f.FolderName !== "My Files").forEach(f => {
      const option = document.createElement("option");
      option.value = String(f.FolderID);
      option.textContent = f.FolderName;
      moveSelect.appendChild(option);
    });
    moveSelect.value = file.FolderID ? String(file.FolderID) : "";
    moveLabel.appendChild(moveSelect);

    const actions = document.createElement("div");
    actions.className = "file-actions";
    actions.append(
      makeButton("Download", "file-action-btn", () => downloadFile(file)),
      makeButton("Move", "file-action-btn", () => moveFile(file, moveSelect.value)),
      makeButton("Share", "file-action-btn", () => createShareLink(file)),
      makeButton("Delete", "file-action-btn danger-button", () => deleteFile(file))
    );

    card.append(name, type, size, folder, moveLabel, actions);
    filesContainer.appendChild(card);
  });
}

async function loadSharedLinks() {
  if (!sharedContainer) return;

  const { data } = await apiRequest("/share-links");
  const shares = data.shares || [];

  const totalShared = document.getElementById("totalShared");
  if (totalShared) {
    totalShared.textContent = shares.filter(s => s.IsActive).length;
  }

  sharedContainer.replaceChildren();

  if (!shares.length) {
    sharedContainer.textContent = "No shared links created yet.";
    return;
  }

  shares.forEach(share => {
    const card = document.createElement("div");
    card.className = "file-card";

    const name = document.createElement("h3");
    name.textContent = share.OriginalName;

    const permission = document.createElement("p");
    permission.textContent = `Permission: ${share.Permission}`;

    const expiry = document.createElement("p");
    expiry.textContent = `Expires: ${new Date(share.ExpiryDate).toLocaleString()}`;

    const status = document.createElement("p");
    status.textContent = share.IsActive ? "Status: Active" : "Status: Revoked";
    status.className = share.IsActive ? "status-active" : "status-revoked";

    card.append(name, permission, expiry, status);

    if (share.IsActive && share.shareUrl) {
      const fullUrl = `${API_PUBLIC_URL}${share.shareUrl}/content`;

      const copy = makeButton("Copy Link", "file-action-btn", async () => {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(fullUrl);
          } else {
            const temp = document.createElement("textarea");
            temp.value = fullUrl;
            temp.style.position = "fixed";
            temp.style.opacity = "0";
            document.body.appendChild(temp);
            temp.focus();
            temp.select();
            const copied = document.execCommand("copy");
            temp.remove();

            if (!copied) {
              prompt("Copy this sharing link:", fullUrl);
              return;
            }
          }

          showMessage("Sharing link copied successfully.");
        } catch (error) {
          prompt("Copy this sharing link:", fullUrl);
        }
      });

      const revoke = makeButton(
        "Revoke Link",
        "file-action-btn danger-button",
        async () => {
          if (!confirm("Revoke this sharing link?")) return;

          try {
            await apiRequest(`/share-links/${share.ShareID}`, {
              method: "DELETE"
            });
            await loadSharedLinks();
            showMessage("Sharing link revoked.");
          } catch (error) {
            showMessage(error.message);
          }
        }
      );

      card.append(copy, revoke);
    }

    sharedContainer.appendChild(card);
  });
}
async function downloadFile(file) {
  try {
    const { response } = await apiRequest(`/files/${file.FileID}/download`);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.OriginalName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) { showMessage(error.message); }
}

async function deleteFile(file) {
  if (!confirm(`Are you sure you want to delete "${file.OriginalName}"?`)) return;
  try {
    await apiRequest(`/files/${file.FileID}`, { method: "DELETE" });
    await Promise.all([loadDashboardFiles(), loadSharedLinks()]);
    showMessage("File deleted successfully.");
  } catch (error) { showMessage(error.message); }
}

async function moveFile(file, folderId) {
  try {
    await apiRequest(`/files/${file.FileID}/move`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderId: folderId ? Number(folderId) : null })
    });
    await loadDashboardFiles();
    showMessage("File moved successfully.");
  } catch (error) { showMessage(error.message); }
}

async function createShareLink(file) {
  const permission = prompt("Enter permission: VIEW or DOWNLOAD", "VIEW");
  if (permission === null) return;
  const normalizedPermission = permission.trim().toUpperCase();
  if (!["VIEW", "DOWNLOAD"].includes(normalizedPermission)) {
    showMessage("Permission must be VIEW or DOWNLOAD.");
    return;
  }
  const hoursInput = prompt("Link expiry in hours (1-720):", "24");
  if (hoursInput === null) return;
  const expiryHours = Number(hoursInput);
  if (!Number.isInteger(expiryHours) || expiryHours < 1 || expiryHours > 720) {
    showMessage("Expiry must be a whole number from 1 to 720.");
    return;
  }

  try {
    const { data } = await apiRequest("/share-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId: file.FileID, permission: normalizedPermission, expiryHours })
    });
    const fullUrl = `${API_PUBLIC_URL}${data.shareUrl}/content`;
    await loadSharedLinks();
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(fullUrl);
      showMessage(`Share link created and copied:\n${fullUrl}`);
    } else {
      prompt("Copy this share link:", fullUrl);
    }
  } catch (error) { showMessage(error.message); }
}

async function renameFolder(folder) {
  const folderName = prompt("Enter the new folder name:", folder.FolderName);
  if (folderName === null) return;
  if (!folderName.trim()) return showMessage("Folder name cannot be empty.");
  try {
    await apiRequest(`/folders/${folder.FolderID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderName: folderName.trim() })
    });
    await Promise.all([loadDashboardFolders(), loadDashboardFiles()]);
    showMessage("Folder renamed successfully.");
  } catch (error) { showMessage(error.message); }
}

async function deleteFolder(folder) {
  if (!confirm(`Delete folder "${folder.FolderName}"? It must be empty first.`)) return;
  try {
    await apiRequest(`/folders/${folder.FolderID}`, { method: "DELETE" });
    await loadDashboardFolders();
    showMessage("Folder deleted successfully.");
  } catch (error) { showMessage(error.message); }
}

const createFolderButton = document.getElementById("createFolderButton");
if (createFolderButton) {
  createFolderButton.addEventListener("click", async () => {
    const folderName = prompt("Enter the new folder name:");
    if (folderName === null) return;
    if (!folderName.trim()) return showMessage("Folder name cannot be empty.");
    try {
      await apiRequest("/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderName: folderName.trim() })
      });
      await loadDashboardFolders();
      showMessage("Folder created successfully.");
    } catch (error) { showMessage(error.message); }
  });
}

const uploadButton = document.getElementById("uploadButton");
const fileInput = document.getElementById("fileInput");
if (uploadButton && fileInput) {
  uploadButton.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    const selectedFolder = uploadFolderSelect?.value;
    if (selectedFolder && selectedFolder !== "all") formData.append("folderId", selectedFolder);

    uploadButton.disabled = true;
    uploadButton.textContent = "Uploading...";
    try {
      await apiRequest("/files/upload", { method: "POST", body: formData });
      fileInput.value = "";
      await loadDashboardFiles();
      showMessage("File uploaded and encrypted successfully.");
    } catch (error) {
      showMessage(error.message);
      fileInput.value = "";
    } finally {
      uploadButton.disabled = false;
      uploadButton.textContent = "+ Upload File";
    }
  });
}

const logoutButton = document.getElementById("logoutButton");
if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    if (!confirm("Are you sure you want to log out?")) return;
    try {
      await apiRequest("/auth/logout", { method: "POST" });
      window.location.href = "index.html";
    } catch (error) { showMessage(error.message); }
  });
}

// Account details are opened by clicking the avatar or account name.
const userAvatar = document.getElementById("userAvatar");
const userNameElement = document.getElementById("userName");
[userAvatar, userNameElement].filter(Boolean).forEach(element => {
  element.classList.add("account-trigger");
  element.setAttribute("role", "button");
  element.setAttribute("tabindex", "0");
  element.setAttribute("aria-label", "Open account details");
  element.addEventListener("click", showAccountDetails);
  element.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      showAccountDetails();
    }
  });
});

// Start dashboard data loading only on dashboard.html.
if (filesContainer) {
  (async () => {
    try {
      await loadCurrentUser();
      await loadDashboardFolders();
      await loadDashboardFiles();
      await loadSharedLinks();
    } catch (error) {
      showMessage(error.message);
    }
  })();
}
