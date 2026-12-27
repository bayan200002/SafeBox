
"use strict";

// ==========================================
// CONFIGURATION
// ==========================================

const API_URL = "http://localhost:3000/api";

const usersContainer = document.getElementById("usersContainer");
const logsContainer = document.getElementById("logsContainer");
const adminInfo = document.getElementById("adminInfo");

// ==========================================
// OUTPUT ENCODING & SAFE DISPLAY
// ==========================================

function safeDisplayValue(value, maxLength = 1000) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).slice(0, maxLength);
}

function createCell(value) {
  const cell = document.createElement("td");
  cell.textContent = safeDisplayValue(value);
  return cell;
}

function showMessage(container, message, type = "error") {
  container.replaceChildren();

  const paragraph = document.createElement("p");
  paragraph.textContent = safeDisplayValue(message);

  paragraph.className =
    type === "success" ? "success-message" : "error-message";

  container.appendChild(paragraph);
}

// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  const contentType = response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (response.status === 401) {
    window.location.href = "index.html";
    throw new Error("Session expired. Please sign in again.");
  }

  if (response.status === 403) {
    throw new Error("Administrator access required.");
  }

  if (!response.ok) {
    throw new Error(
      data?.message || `Request failed (${response.status}).`
    );
  }

  return data;
}

// ==========================================
// INPUT VALIDATION
// ==========================================

function isValidUser(user) {
  return (
    user &&
    Number.isSafeInteger(user.UserID) &&
    user.UserID > 0 &&
    typeof user.FirstName === "string" &&
    typeof user.LastName === "string" &&
    typeof user.Email === "string" &&
    ["Admin", "User"].includes(user.Role) &&
    [0, 1].includes(user.AccountStatus)
  );
}

function isValidLog(log) {
  return (
    log &&
    Number.isSafeInteger(log.LogID) &&
    typeof log.Action === "string" &&
    typeof log.EntityType === "string"
  );
}

// ==========================================
// ADMIN INFORMATION
// ==========================================

async function loadAdminInfo() {
  const data = await apiRequest("/auth/me");

  if (data.user?.role !== "Admin") {
    throw new Error("Administrator access required.");
  }

  const name = [
    data.user.firstName,
    data.user.lastName
  ].filter(Boolean).join(" ");

  adminInfo.textContent =
    `Welcome, ${safeDisplayValue(name || data.user.email, 150)}.`;

  return data.user;
}

// ==========================================
// LOAD USERS
// ==========================================

async function loadUsers() {
  usersContainer.textContent = "Loading users...";

  try {
    const data = await apiRequest("/admin/users");

    if (!Array.isArray(data.users)) {
      throw new Error("Invalid users response.");
    }

    usersContainer.replaceChildren();

    const table = document.createElement("table");

    const header = document.createElement("tr");

    [
      "ID",
      "First Name",
      "Last Name",
      "Email",
      "Role",
      "Status",
      "Action"
    ].forEach(label => {
      const th = document.createElement("th");
      th.textContent = label;
      header.appendChild(th);
    });

    table.appendChild(header);

    data.users.forEach(user => {
      if (!isValidUser(user)) {
        return;
      }

      const row = document.createElement("tr");

      [
        user.UserID,
        user.FirstName,
        user.LastName,
        user.Email,
        user.Role,
        user.AccountStatus === 1 ? "Active" : "Disabled"
      ].forEach(value => {
        row.appendChild(createCell(value));
      });

      const actionCell = document.createElement("td");

      if (user.Role !== "Admin") {
        const button = document.createElement("button");

        button.type = "button";

        button.textContent =
          user.AccountStatus === 1 ? "Disable" : "Enable";

        button.addEventListener("click", async () => {
          await changeUserStatus(user, button);
        });

        actionCell.appendChild(button);
      } else {
        actionCell.textContent = "Administrator";
      }

      row.appendChild(actionCell);
      table.appendChild(row);
    });

    usersContainer.appendChild(table);

  } catch (error) {
    showMessage(usersContainer, error.message);

    if (error.message === "Administrator access required.") {
      window.location.href = "index.html";
    }
  }
}

// ==========================================
// CHANGE USER STATUS
// ==========================================

async function changeUserStatus(user, button) {
  if (!isValidUser(user)) {
    return alert("Invalid user information.");
  }

  const newStatus = user.AccountStatus === 1 ? 0 : 1;

  const action = newStatus === 0 ? "disable" : "enable";

  if (!confirm(`Are you sure you want to ${action} this account?`)) {
    return;
  }

  button.disabled = true;

  try {
    await apiRequest(`/admin/users/${user.UserID}/status`, {
      method: "PATCH",
      body: JSON.stringify({
        accountStatus: newStatus
      })
    });

    await loadUsers();

    alert("Account status updated successfully.");

  } catch (error) {
    alert(error.message);
    button.disabled = false;
  }
}

// ==========================================
// LOAD AUDIT LOGS
// ==========================================

async function loadAuditLogs() {
  logsContainer.textContent = "Loading audit logs...";

  try {
    const data = await apiRequest("/admin/audit-logs?limit=100");

    if (!Array.isArray(data.logs)) {
      throw new Error("Invalid audit logs response.");
    }

    logsContainer.replaceChildren();

    const table = document.createElement("table");

    const header = document.createElement("tr");

    [
      "Log ID",
      "User ID",
      "Action",
      "Entity Type",
      "Entity ID",
      "IP Address",
      "Details",
      "Date"
    ].forEach(label => {
      const th = document.createElement("th");
      th.textContent = label;
      header.appendChild(th);
    });

    table.appendChild(header);

    data.logs.forEach(log => {
      if (!isValidLog(log)) {
        return;
      }

      const row = document.createElement("tr");

      [
        log.LogID,
        log.UserID,
        log.Action,
        log.EntityType,
        log.EntityID,
        log.IPAddress,
        log.Details,
        log.CreatedAt
      ].forEach(value => {
        row.appendChild(createCell(value));
      });

      table.appendChild(row);
    });

    logsContainer.appendChild(table);

  } catch (error) {
    showMessage(logsContainer, error.message);
  }
}

// ==========================================
// LOGOUT
// ==========================================

const logoutButton = document.getElementById("logoutBtn");

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    if (!confirm("Are you sure you want to log out?")) {
      return;
    }

    logoutButton.disabled = true;

    try {
      await apiRequest("/auth/logout", {
        method: "POST"
      });

      window.location.href = "index.html";

    } catch (error) {
      alert(error.message);
      logoutButton.disabled = false;
    }
  });
}

// ==========================================
// INITIALIZE ADMIN DASHBOARD
// ==========================================

async function initializeAdmin() {
  try {
    await loadAdminInfo();

    await Promise.all([
      loadUsers(),
      loadAuditLogs()
    ]);

  } catch (error) {
    showMessage(adminInfo, error.message);

    if (
      error.message.includes("Administrator access required") ||
      error.message.includes("Session expired") ||
      error.message.includes("Authentication required")
    ) {
      window.location.href = "index.html";
    }
  }
}

document.addEventListener("DOMContentLoaded", initializeAdmin);
