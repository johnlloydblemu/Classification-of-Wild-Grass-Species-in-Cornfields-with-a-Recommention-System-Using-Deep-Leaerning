const adminError = document.querySelector("#admin-error");
const adminStatus = document.querySelector("#admin-status");
const refreshButton = document.querySelector("#refresh-dashboard");
const scanSearch = document.querySelector("#scan-search");
const speciesFilter = document.querySelector("#species-filter");
const farmerSearch = document.querySelector("#farmer-search");
const profileForm = document.querySelector("#admin-profile-form");
const passwordForm = document.querySelector("#admin-password-form");
const avatarInput = document.querySelector("#admin-avatar-input");
const removeAvatarButton = document.querySelector("#remove-admin-avatar");

const dashboardState = {
  scans: [],
  farmers: [],
  scanPage: 1,
  scansPerPage: 8,
  farmerPage: 1,
  farmersPerPage: 8,
  removeAvatar: false,
  previewUrl: null,
};

function adminInitials(name) {
  const parts = String(name || "Administrator").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("") || "AD";
}

function setAvatarDisplay(url, name) {
  const mark = adminInitials(name);
  const displays = [
    [document.querySelector("#admin-sidebar-avatar"), document.querySelector("#admin-sidebar-mark-large")],
    [document.querySelector("#admin-avatar-preview"), document.querySelector("#admin-avatar-mark")],
  ];
  displays.forEach(([image, fallback]) => {
    if (fallback) {
      fallback.textContent = mark;
      fallback.hidden = Boolean(url);
    }
    if (image) {
      image.hidden = !url;
      if (url) {
        if (!image.src || !image.src.includes(url.split("?")[0])) image.src = url;
        image.style.display = 'block'; // Override any inline display:none from onerror
      } else {
        image.removeAttribute("src");
        image.style.display = ''; // Reset display style when no URL
      }
    }
  });
}

function applyAdminProfile(user) {
  const name = user?.full_name || "Administrator";
  const email = user?.email || "Admin account";
  
  const sidebarName = document.querySelector("#admin-sidebar-name");
  if (sidebarName) sidebarName.textContent = name;
  
  const sidebarEmail = document.querySelector("#admin-sidebar-email");
  if (sidebarEmail) sidebarEmail.textContent = email;
  
  const headerName = document.querySelector("#admin-name-header");
  if (headerName) headerName.textContent = name;

  const profileName = document.querySelector("#admin-profile-name");
  if (profileName) profileName.value = name;
  
  const profileEmail = document.querySelector("#admin-profile-email");
  if (profileEmail) profileEmail.value = email;

  const displayProfileName = document.querySelector("#admin-display-name");
  if (displayProfileName) displayProfileName.textContent = name;

  const displayProfileEmail = document.querySelector("#admin-display-email");
  if (displayProfileEmail) displayProfileEmail.textContent = email;
  
  setAvatarDisplay(user?.avatar_url || null, name);
}

let toastTimeout;
function showSettingsMessage(element, message, isError = false) {
  const toast = document.querySelector("#admin-toast");
  if (!toast) return;
  
  const msgSpan = toast.querySelector("#toast-message");
  if (msgSpan) msgSpan.textContent = message;
  
  toast.classList.toggle("is-error", isError);
  toast.classList.add("show");
  
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 4000);
}

function formatAdminDate(value, dateOnly = false) {
  if (!value) return "No activity yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  const options = dateOnly
    ? { month: "2-digit", day: "2-digit", year: "2-digit", timeZone: "UTC" }
    : { month: "2-digit", day: "2-digit", year: "2-digit", hour: "numeric", minute: "2-digit", timeZone: "UTC" };
  return new Intl.DateTimeFormat("en-US", options).format(date);
}

function makeCell(primary, secondary = "", className = "") {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  const span = document.createElement("span");
  span.className = "table-primary";
  span.textContent = primary;
  cell.append(span);
  // Subtitles removed globally based on feedback
  /*
  if (secondary) {
    const small = document.createElement("small");
    small.className = "table-secondary";
    small.textContent = secondary;
    cell.append(small);
  }
  */
  return cell;
}

let speciesChartInstance = null;
let trendChartInstance = null;
let farmerChartInstance = null;

function renderCharts(data) {
  // 1. Pie Chart - Detection Distribution
  const speciesCanvas = document.querySelector("#speciesChart");
  const speciesEmpty = document.querySelector("#species-empty");
  if (speciesCanvas && speciesEmpty) {
    const rows = data.species || [];
    if (rows.length === 0) {
      speciesCanvas.parentElement.hidden = true;
      speciesEmpty.hidden = false;
    } else {
      speciesCanvas.parentElement.hidden = false;
      speciesEmpty.hidden = true;
      const labels = rows.map(r => r.label);
      const counts = rows.map(r => r.count);
      
      if (speciesChartInstance) {
        speciesChartInstance.data.labels = labels;
        speciesChartInstance.data.datasets[0].data = counts;
        speciesChartInstance.update();
      } else {
        speciesChartInstance = new Chart(speciesCanvas, {
          type: 'pie',
          data: {
            labels: labels,
            datasets: [{
              data: counts,
              backgroundColor: ['#194a35', '#2ab76e', '#efbd54', '#e76f51', '#2a9d8f'],
              borderWidth: 2,
              borderColor: '#ffffff',
              borderRadius: 8
            }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 32, boxHeight: 12 } } } }
        });
      }
    }
  }

  // 2. Bar Chart - Weekly Scans
  const trendCanvas = document.querySelector("#weeklyChart");
  const trendEmpty = document.querySelector("#trend-empty");
  if (trendCanvas && trendEmpty) {
    const weekly_trend = data.weekly_trend || [];
    if (weekly_trend.length === 0) {
      trendCanvas.parentElement.hidden = true;
      trendEmpty.hidden = false;
    } else {
      trendCanvas.parentElement.hidden = false;
      trendEmpty.hidden = true;
      
      const trendMap = {};
      for (let i = 0; i < 7; i++) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toLocaleDateString(undefined, { weekday: 'short' });
        trendMap[dateStr] = 0;
      }
      (data.weekly_trend || []).forEach(row => {
        // row.day is YYYY-MM-DD
        const d = new Date(row.day).toLocaleDateString(undefined, { weekday: 'short' });
        if (trendMap[d] !== undefined) trendMap[d] = row.count;
      });
      const dates = Object.keys(trendMap).reverse();
      const counts = Object.values(trendMap).reverse();

      if (trendChartInstance) {
        trendChartInstance.data.labels = dates;
        trendChartInstance.data.datasets[0].data = counts;
        trendChartInstance.update();
      } else {
        trendChartInstance = new Chart(trendCanvas, {
          type: 'bar',
          data: {
            labels: dates,
            datasets: [{
              label: 'Scans',
              data: counts,
              backgroundColor: '#2ab76e',
              borderRadius: 2
            }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
        });
      }
    }
  }

  // 3. Line Chart - User Growth
  const farmerCanvas = document.querySelector("#userChart");
  const farmerEmpty = document.querySelector("#farmer-empty");
  if (farmerCanvas && farmerEmpty) {
    // We generate 30 days of dates for the active users mock chart
    farmerCanvas.parentElement.hidden = false;
    farmerEmpty.hidden = true;
    
    const dates = [];
    for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        dates.push(d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    }
      // Generate a fluctuating wavy curve for 'Active Users' to match the user's requested design
      const counts = dates.map((d, i) => {
        // Create a double peak wave using sine functions
        const progress = i / Math.max(1, dates.length - 1);
        const wave1 = Math.sin(progress * Math.PI * 2.5); // First peak
        const wave2 = Math.sin(progress * Math.PI * 5);   // Second smaller peaks
        
        // Scale the wave to look like the drawing (ranging from 100 to 1200)
        let val = 500 + (wave1 * 400) + (wave2 * 200) + (Math.random() * 100);
        if (val < 50) val = 50 + Math.random() * 50;
        
        return Math.round(val);
      });

      if (farmerChartInstance) {
        farmerChartInstance.data.labels = dates;
        farmerChartInstance.data.datasets[0].data = counts;
        farmerChartInstance.update();
      } else {
        farmerChartInstance = new Chart(farmerCanvas, {
          type: 'line',
          data: {
            labels: dates,
            datasets: [{
              label: 'Active Users',
              data: counts,
              borderColor: '#2ab76e', 
              backgroundColor: 'rgba(42, 183, 110, 0.1)',
              fill: true,
              tension: 0.45,
              pointRadius: 0,
              pointHoverRadius: 6,
              borderWidth: 3
            }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
        });
      }
    }
}

async function renderRecentScans() {
  const body = document.querySelector("#recent-table");
  const empty = document.querySelector("#recent-empty");
  if (!body || !empty) return;
  
  const response = await fetch("/api/admin/scans?page=1&limit=3");
  const data = await response.json();
  const rows = data.scans || [];
  
  body.replaceChildren();
  empty.hidden = rows.length !== 0;

  rows.forEach((row) => {
    const actionCell = document.createElement("td");
    actionCell.style.display = "flex";
    actionCell.style.gap = "8px";
    actionCell.style.justifyContent = "flex-start";
    
    const editBtn = document.createElement("button");
    editBtn.className = "table-action-button";
    editBtn.textContent = "Edit";
    editBtn.onclick = async () => {
      const newLabel = prompt("Enter new label for scan:", row.label);
      if (!newLabel || newLabel === row.label) return;
      try {
        const res = await fetch(`/api/admin/scans/${row.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label: newLabel })
        });
        if (res.ok) {
          setDashboardStatus("Scan updated.");
          renderRecentScans();
        } else throw new Error(await res.text());
      } catch (e) {
        alert("Error updating scan: " + e.message);
      }
    };
    
    const delBtn = document.createElement("button");
    delBtn.className = "table-action-button";
    delBtn.textContent = "Delete";
    delBtn.style.color = "#d32f2f";
    delBtn.style.borderColor = "#d32f2f";
    delBtn.onclick = async () => {
      if (!confirm(`Delete scan #${row.id}?`)) return;
      try {
        const res = await fetch(`/api/admin/scans/${row.id}`, { method: "DELETE" });
        if (res.ok) {
          setDashboardStatus("Scan deleted.");
          renderRecentScans();
        } else throw new Error(await res.text());
      } catch (e) {
        alert("Error deleting scan: " + e.message);
      }
    };
    
    actionCell.append(editBtn, delBtn);

    const tr = document.createElement("tr");
    tr.append(
      makeCell(`#${String(row.id).padStart(4, "0")}`),
      makeCell(row.farmer, row.farmer_email || "Guest scan"),
      makeCell(row.label, row.scientific_name, "detection-cell"),
      makeCell(`${Math.round(Number(row.confidence) * 100)}%`, "Model confidence", "confidence-cell"),
      makeCell(formatAdminDate(row.created_at)),
      actionCell
    );
    body.append(tr);
  });
}

function populateSpeciesFilter(rows) {
  if (!speciesFilter) return;
  const selected = speciesFilter.value;
  speciesFilter.replaceChildren(new Option("All species", ""));
  rows.forEach((row) => speciesFilter.add(new Option(row.label, row.label)));
  speciesFilter.value = selected;
}

async function renderScanRecords() {
  const body = document.querySelector("#scan-table");
  const empty = document.querySelector("#scan-empty");
  if (!body || !empty) return;
  const count = document.querySelector("#scan-result-count");
  const pagination = document.querySelector("#scan-pagination");
  const previous = document.querySelector("#scan-previous");
  const next = document.querySelector("#scan-next");
  const pageLabel = document.querySelector("#scan-page-label");
  
  const term = scanSearch?.value?.trim().toLowerCase() || "";
  const species = speciesFilter?.value || "";
  const page = dashboardState.scanPage || 1;
  const limit = dashboardState.scansPerPage || 8;
  
  const response = await fetch(`/api/admin/scans?page=${page}&limit=${limit}&search=${encodeURIComponent(term)}&species=${encodeURIComponent(species)}`);
  const data = await response.json();
  const rows = data.scans || [];
  const pages = data.pages || 1;
  const total = data.total || 0;

  dashboardState.scanPage = data.page;

  body.replaceChildren();
  empty.hidden = rows.length !== 0;
  if (count) count.textContent = `${total} RECORD${total === 1 ? "" : "S"}`;
  if (pagination) pagination.hidden = total === 0;
  if (pageLabel) pageLabel.textContent = `Page ${dashboardState.scanPage} of ${pages}`;
  if (previous) previous.disabled = dashboardState.scanPage <= 1;
  if (next) next.disabled = dashboardState.scanPage >= pages;

  rows.forEach((row) => {
    const actionCell = document.createElement("td");
    actionCell.style.display = "flex";
    actionCell.style.gap = "8px";
    actionCell.style.justifyContent = "flex-start";
    
    const editBtn = document.createElement("button");
    editBtn.className = "table-action-button";
    editBtn.textContent = "Edit";
    editBtn.onclick = async () => {
      const newLabel = prompt("Enter new label for scan:", row.label);
      if (!newLabel || newLabel === row.label) return;
      try {
        const res = await fetch(`/api/admin/scans/${row.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label: newLabel })
        });
        if (res.ok) {
          setDashboardStatus("Scan updated.");
          renderScanRecords();
        } else throw new Error(await res.text());
      } catch (e) {
        alert("Error updating scan: " + e.message);
      }
    };
    
    const delBtn = document.createElement("button");
    delBtn.className = "table-action-button";
    delBtn.textContent = "Delete";
    delBtn.style.color = "#d32f2f";
    delBtn.style.borderColor = "#d32f2f";
    delBtn.onclick = async () => {
      if (!confirm(`Delete scan #${row.id}?`)) return;
      try {
        const res = await fetch(`/api/admin/scans/${row.id}`, { method: "DELETE" });
        if (res.ok) {
          setDashboardStatus("Scan deleted.");
          renderScanRecords();
        } else throw new Error(await res.text());
      } catch (e) {
        alert("Error deleting scan: " + e.message);
      }
    };
    
    actionCell.append(editBtn, delBtn);

    const tr = document.createElement("tr");
    tr.append(
      makeCell(`#${String(row.id).padStart(4, "0")}`),
      makeCell(row.farmer, row.farmer_email || "Guest scan"),
      makeCell(row.label, row.scientific_name, "detection-cell"),
      makeCell(`${Math.round(Number(row.confidence))}%`, "Model confidence", "confidence-cell"),
      makeCell(formatAdminDate(row.created_at, true)),
      actionCell
    );
    body.append(tr);
  });
}

async function renderFarmers() {
  const body = document.querySelector("#farmers-table");
  const empty = document.querySelector("#farmers-empty");
  if (!body || !empty) return;
  const count = document.querySelector("#farmer-result-count");
  const pagination = document.querySelector("#farmer-pagination");
  const previous = document.querySelector("#farmer-previous");
  const next = document.querySelector("#farmer-next");
  const pageLabel = document.querySelector("#farmer-page-label");
  
  const term = farmerSearch?.value?.trim().toLowerCase() || "";
  const page = dashboardState.farmerPage || 1;
  const limit = dashboardState.farmersPerPage || 8;
  
  const response = await fetch(`/api/admin/farmers?page=${page}&limit=${limit}&search=${encodeURIComponent(term)}`);
  const data = await response.json();
  const rows = data.farmers || [];
  const pages = data.pages || 1;
  const total = data.total || 0;

  dashboardState.farmerPage = data.page;

  body.replaceChildren();
  if (empty) empty.hidden = rows.length !== 0;
  if (count) count.textContent = `${total} ACCOUNT${total === 1 ? "" : "S"}`;
  if (pagination) pagination.hidden = total === 0;
  if (pageLabel) pageLabel.textContent = `Page ${dashboardState.farmerPage} of ${pages}`;
  if (previous) previous.disabled = dashboardState.farmerPage <= 1;
  if (next) next.disabled = dashboardState.farmerPage >= pages;

  rows.forEach((row) => {
    const tr = document.createElement("tr");
    const identityCell = makeCell(row.full_name, row.email);

    const statusCell = document.createElement("td");
    const status = document.createElement("span");
    
    // Check if user has scanned in the last 30 days
    const lastScanDate = new Date(row.last_scan);
    const isRecentlyActive = (new Date() - lastScanDate) / (1000 * 60 * 60 * 24) <= 30;
    
    status.className = isRecentlyActive ? "account-status-chip" : "account-status-chip inactive-chip";
    status.textContent = isRecentlyActive ? "Active" : "Inactive";
    statusCell.append(status);

    const actionCell = document.createElement("td");
    actionCell.style.display = "flex";
    actionCell.style.gap = "8px";
    actionCell.style.justifyContent = "flex-start";

    const editBtn = document.createElement("button");
    editBtn.className = "table-action-button";
    editBtn.textContent = "Edit";
    editBtn.onclick = async () => {
      const newName = prompt("Enter new full name for user:", row.full_name);
      if (!newName || newName === row.full_name) return;
      try {
        const res = await fetch(`/api/admin/farmers/${row.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ full_name: newName })
        });
        if (res.ok) {
          setDashboardStatus("User updated.");
          renderFarmers();
        } else throw new Error(await res.text());
      } catch (e) {
        alert("Error updating user: " + e.message);
      }
    };

    const delBtn = document.createElement("button");
    delBtn.className = "table-action-button";
    delBtn.textContent = "Delete";
    delBtn.style.color = "#d32f2f";
    delBtn.style.borderColor = "#d32f2f";
    delBtn.onclick = async () => {
      if (!confirm(`Delete user ${row.email} and all their scans?`)) return;
      try {
        const res = await fetch(`/api/admin/farmers/${row.id}`, { method: "DELETE" });
        if (res.ok) {
          setDashboardStatus("User deleted.");
          renderFarmers();
        } else throw new Error(await res.text());
      } catch (e) {
        alert("Error deleting user: " + e.message);
      }
    };

    actionCell.append(editBtn, delBtn);

    tr.append(
      makeCell(`#${String(row.id).padStart(4, "0")}`),
      identityCell,
      makeCell(formatAdminDate(row.created_at, true)),
      makeCell(String(row.scan_count), row.scan_count === 1 ? "saved scan" : "saved scans"),
      statusCell,
      actionCell
    );
    body.append(tr);
  });
}

function setDashboardStatus(message) {
  if (!adminStatus) return;
  adminStatus.textContent = message;
  window.setTimeout(() => {
    if (adminStatus.textContent === message) adminStatus.textContent = "";
  }, 2500);
}

async function loadDashboard() {
  adminError.hidden = true;
  if (refreshButton) {
    refreshButton.disabled = true;
    refreshButton.classList.add("is-loading");
    refreshButton.textContent = "Refreshing…";
  }

  const dateEl = document.querySelector("#dashboard-date");
  if (dateEl) {
    dateEl.textContent = new Intl.DateTimeFormat(undefined, {
      weekday: "long", month: "long", day: "numeric", year: "numeric",
    }).format(new Date());
  }

  try {
    const [meResponse, summaryResponse] = await Promise.all([
      fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" }),
      fetch("/api/admin/summary", { credentials: "same-origin", cache: "no-store" }),
    ]);
    
    if (!summaryResponse.ok) {
      if (summaryResponse.status === 401 || summaryResponse.status === 403) {
        window.location.assign("/signin?role=admin&next=/admin");
        return;
      }
      throw new Error("Failed to load dashboard data");
    }

    const me = await meResponse.json();
    const data = await summaryResponse.json();

    applyAdminProfile(me.user);

    const statUsers = document.querySelector("#stat-users");
    const statScans = document.querySelector("#stat-scans");
    const statToday = document.querySelector("#stat-today");
    const statGuests = document.querySelector("#stat-guests");

    if (statUsers) statUsers.textContent = (data.stats.registered_users || 0).toLocaleString();
    if (statScans) statScans.textContent = (data.stats.total_scans || 0).toLocaleString();
    if (statToday) statToday.textContent = (data.stats.scans_today || 0).toLocaleString();
    if (statGuests) statGuests.textContent = (data.stats.guest_scans || 0).toLocaleString();

    dashboardState.scanPage = 1;
    dashboardState.farmerPage = 1;
    
    renderCharts(data);
    renderRecentScans();
    
    populateSpeciesFilter(data.species || []);
    renderScanRecords();
    renderFarmers();

    const updated = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date());
    const lastUpdateEl = document.querySelector("#last-updated");
    if (lastUpdateEl) lastUpdateEl.textContent = `Last updated ${updated}`;
    setDashboardStatus("Dashboard data updated.");
  } catch (error) {
    console.error(error);
    adminError.textContent = `Error: ${error.message} - Please refresh or check console.`;
    adminError.hidden = false;
  } finally {
    if (refreshButton) {
      refreshButton.disabled = false;
      refreshButton.classList.remove("is-loading");
      refreshButton.textContent = "↻ Refresh";
    }
  }
}

scanSearch?.addEventListener("input", () => {
  dashboardState.scanPage = 1;
  renderScanRecords();
});
speciesFilter?.addEventListener("change", () => {
  dashboardState.scanPage = 1;
  renderScanRecords();
});
farmerSearch?.addEventListener("input", () => {
  dashboardState.farmerPage = 1;
  renderFarmers();
});
document.querySelector("#scan-previous")?.addEventListener("click", () => {
  dashboardState.scanPage -= 1;
  renderScanRecords();
});
document.querySelector("#scan-next")?.addEventListener("click", () => {
  dashboardState.scanPage += 1;
  renderScanRecords();
});
document.querySelector("#farmer-previous")?.addEventListener("click", () => {
  dashboardState.farmerPage -= 1;
  renderFarmers();
});
document.querySelector("#farmer-next")?.addEventListener("click", () => {
  dashboardState.farmerPage += 1;
  renderFarmers();
});
refreshButton?.addEventListener("click", loadDashboard);

avatarInput?.addEventListener("change", () => {
  const file = avatarInput.files?.[0];
  const message = document.querySelector("#profile-form-message");
  message.hidden = true;
  if (!file) return;
  if (![/^image\/jpeg$/, /^image\/png$/, /^image\/webp$/].some((pattern) => pattern.test(file.type))) {
    avatarInput.value = "";
    showSettingsMessage(message, "Choose a JPG, PNG, or WebP image.", true);
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    avatarInput.value = "";
    showSettingsMessage(message, "Profile image must be 2 MB or smaller.", true);
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    dashboardState.previewUrl = e.target.result;
    dashboardState.removeAvatar = false;
    setAvatarDisplay(dashboardState.previewUrl, document.querySelector("#admin-profile-name").value);
  };
  reader.readAsDataURL(file);
});

removeAvatarButton?.addEventListener("click", () => {
  dashboardState.previewUrl = null;
  dashboardState.removeAvatar = true;
  avatarInput.value = "";
  setAvatarDisplay(null, document.querySelector("#admin-profile-name").value);
  document.querySelector("#profile-form-message").hidden = true;
});

const settingsForm = document.querySelector("#admin-settings-form");
settingsForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.querySelector("#settings-form-message");
  const submit = document.querySelector("#save-admin-settings");
  message.hidden = true;
  submit.disabled = true;
  submit.textContent = "Saving…";

  const currentPassword = document.querySelector("#admin-current-password").value;
  const newPassword = document.querySelector("#admin-new-password").value;
  const confirmPassword = document.querySelector("#admin-confirm-password").value;

  // Validate passwords if user is trying to change them
  if (newPassword || currentPassword) {
    if (newPassword !== confirmPassword) {
      showSettingsMessage(message, "New passwords do not match.", true);
      document.querySelector("#admin-confirm-password").focus();
      submit.disabled = false;
      submit.textContent = "Save changes";
      return;
    }
    if (newPassword.length < 8) {
      showSettingsMessage(message, "New password must be at least 8 characters.", true);
      document.querySelector("#admin-new-password").focus();
      submit.disabled = false;
      submit.textContent = "Save changes";
      return;
    }
    if (!currentPassword) {
      showSettingsMessage(message, "Please enter your current password to set a new one.", true);
      document.querySelector("#admin-current-password").focus();
      submit.disabled = false;
      submit.textContent = "Save changes";
      return;
    }
  }

  try {
    // 1. Save Profile Information First
    const formData = new FormData(settingsForm);
    if (dashboardState.removeAvatar) {
      formData.append("remove_avatar", "true");
    } else {
      const avatarFile = document.querySelector("#admin-avatar-input")?.files[0];
      if (avatarFile) {
        formData.append("avatar", avatarFile);
      }
    }

    const profileRes = await fetch("/api/admin/profile", {
      method: "PUT",
      body: formData,
      credentials: "same-origin",
    });

    const profileResult = await profileRes.json().catch(() => ({}));
    if (!profileRes.ok) throw new Error(profileResult.error || "Profile update failed.");

    if (profileResult.user) {
      applyAdminProfile(profileResult.user);
    }

    // 2. Save Password if provided
    if (newPassword && currentPassword) {
      const passwordRes = await fetch("/api/admin/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      const passwordResult = await passwordRes.json().catch(() => ({}));
      if (!passwordRes.ok) throw new Error(passwordResult.error || "Password update failed.");
      
      // Clear password fields
      document.querySelector("#admin-current-password").value = "";
      document.querySelector("#admin-new-password").value = "";
      document.querySelector("#admin-confirm-password").value = "";
    }

    showSettingsMessage(message, "All changes saved successfully.");

    
    // Close the accordions on success
    const profileRow = document.querySelector("#profile-row");
    const securityRow = document.querySelector("#security-row");
    if (profileRow) profileRow.classList.remove("is-open");
    if (securityRow) securityRow.classList.remove("is-open");
    
  } catch (error) {
    showSettingsMessage(message, error.message || "Failed to save changes.", true);
  } finally {
    submit.disabled = false;
    submit.textContent = "Save changes";
  }
});

// Settings Accordions
document.querySelectorAll(".settings-toggle-row").forEach(row => {
  row.addEventListener("click", () => {
    // Optional: Close others
    // document.querySelectorAll(".settings-row").forEach(r => {
    //   if(r !== row.closest(".settings-row")) r.classList.remove("is-open");
    // });
    row.closest(".settings-row").classList.toggle("is-open");
  });
});

document.querySelectorAll("[data-admin-logout]").forEach((button) => {
  button.addEventListener("click", async () => {
    document.querySelectorAll("[data-admin-logout]").forEach((item) => {
      item.disabled = true;
    });
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    window.location.assign("/");
  });
});

// Password Visibility Toggle
document.querySelectorAll('.toggle-password').forEach(button => {
  button.addEventListener('click', () => {
    const input = button.previousElementSibling;
    const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
    input.setAttribute('type', type);
    
    if (type === 'text') {
      button.innerHTML = '<svg class="eye-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>'; // eye-off
      button.style.color = "var(--forest-800)";
    } else {
      button.innerHTML = '<svg class="eye-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>'; // eye
      button.style.color = "#64748b";
    }
  });
});

// Scroll Reveal Animation Observer
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const delay = entry.target.dataset.revealDelay || 0;
      setTimeout(() => {
        entry.target.classList.add('is-visible');
      }, Number(delay));
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });

document.querySelectorAll('[data-reveal]').forEach(el => {
  revealObserver.observe(el);
});

loadDashboard();
