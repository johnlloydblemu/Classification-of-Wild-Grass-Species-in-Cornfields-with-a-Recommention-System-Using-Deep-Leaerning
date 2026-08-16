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
    [document.querySelector("#admin-sidebar-avatar"), document.querySelector("#admin-sidebar-mark")],
    [document.querySelector("#admin-avatar-preview"), document.querySelector("#admin-avatar-mark")],
  ];
  displays.forEach(([image, fallback]) => {
    fallback.textContent = mark;
    fallback.hidden = Boolean(url);
    image.hidden = !url;
    if (url) image.src = url;
    else image.removeAttribute("src");
  });
}

function applyAdminProfile(user) {
  const name = user?.full_name || "Administrator";
  const email = user?.email || "Admin account";
  document.querySelector("#admin-name").textContent = name;
  document.querySelector("#admin-email").textContent = email;
  document.querySelector("#admin-profile-name").value = name;
  document.querySelector("#admin-profile-email").value = email;
  setAvatarDisplay(user?.avatar_url || null, name);
}

function showSettingsMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("is-error", isError);
  element.hidden = false;
}

function formatAdminDate(value, dateOnly = false) {
  if (!value) return "No activity yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return new Intl.DateTimeFormat(undefined, dateOnly
    ? { month: "short", day: "numeric", year: "numeric" }
    : { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }
  ).format(date);
}

function makeCell(primary, secondary = "", className = "") {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  const strong = document.createElement("strong");
  strong.className = "table-primary";
  strong.textContent = primary;
  cell.append(strong);
  if (secondary) {
    const small = document.createElement("small");
    small.className = "table-secondary";
    small.textContent = secondary;
    cell.append(small);
  }
  return cell;
}

function renderSpecies(rows, total) {
  const container = document.querySelector("#species-bars");
  const empty = document.querySelector("#species-empty");
  container.replaceChildren();
  empty.hidden = rows.length !== 0;

  rows.forEach((row, index) => {
    const percent = total ? Math.round((row.count / total) * 100) : 0;
    const item = document.createElement("div");
    item.className = "species-bar-item";

    const labelRow = document.createElement("div");
    const label = document.createElement("span");
    label.textContent = `${String(index + 1).padStart(2, "0")} · ${row.label}`;
    const value = document.createElement("strong");
    value.textContent = `${row.count} scan${row.count === 1 ? "" : "s"} · ${percent}%`;
    labelRow.append(label, value);

    const track = document.createElement("div");
    track.className = "species-bar-track";
    const fill = document.createElement("i");
    fill.style.width = row.count ? `${Math.max(4, percent)}%` : "0%";
    track.append(fill);
    item.append(labelRow, track);
    container.append(item);
  });
}

function populateSpeciesFilter(rows) {
  const selected = speciesFilter.value;
  speciesFilter.replaceChildren(new Option("All species", ""));
  rows.forEach((row) => speciesFilter.add(new Option(row.label, row.label)));
  speciesFilter.value = selected;
}

function filteredScans() {
  const term = scanSearch.value.trim().toLowerCase();
  const species = speciesFilter.value;
  return dashboardState.scans.filter((scan) => {
    const matchesSpecies = !species || scan.label === species;
    const searchText = [scan.id, scan.farmer, scan.farmer_email, scan.label, scan.scientific_name]
      .join(" ")
      .toLowerCase();
    return matchesSpecies && (!term || searchText.includes(term));
  });
}

function renderScanRecords() {
  const body = document.querySelector("#recent-table");
  const empty = document.querySelector("#recent-empty");
  const count = document.querySelector("#scan-result-count");
  const pagination = document.querySelector("#scan-pagination");
  const previous = document.querySelector("#scan-previous");
  const next = document.querySelector("#scan-next");
  const pageLabel = document.querySelector("#scan-page-label");
  const rows = filteredScans();
  const pages = Math.max(1, Math.ceil(rows.length / dashboardState.scansPerPage));

  dashboardState.scanPage = Math.min(dashboardState.scanPage, pages);
  const start = (dashboardState.scanPage - 1) * dashboardState.scansPerPage;
  const visibleRows = rows.slice(start, start + dashboardState.scansPerPage);

  body.replaceChildren();
  empty.hidden = rows.length !== 0;
  count.textContent = `${rows.length} RECORD${rows.length === 1 ? "" : "S"}`;
  pagination.hidden = rows.length === 0;
  pageLabel.textContent = `Page ${dashboardState.scanPage} of ${pages}`;
  previous.disabled = dashboardState.scanPage <= 1;
  next.disabled = dashboardState.scanPage >= pages;

  visibleRows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.append(
      makeCell(`#${String(row.id).padStart(4, "0")}`),
      makeCell(row.farmer, row.farmer_email || "Guest scan"),
      makeCell(row.label, row.scientific_name, "detection-cell"),
      makeCell(`${Math.round(Number(row.confidence) * 100)}%`, "Model confidence", "confidence-cell"),
      makeCell(formatAdminDate(row.created_at))
    );
    body.append(tr);
  });
}

function filteredFarmers() {
  const term = farmerSearch.value.trim().toLowerCase();
  return dashboardState.farmers.filter((farmer) => (
    !term || `${farmer.full_name} ${farmer.email}`.toLowerCase().includes(term)
  ));
}

function renderFarmers() {
  const body = document.querySelector("#farmers-table");
  const empty = document.querySelector("#farmers-empty");
  const count = document.querySelector("#farmer-result-count");
  const rows = filteredFarmers();

  body.replaceChildren();
  empty.hidden = rows.length !== 0;
  count.textContent = `${rows.length} ACCOUNT${rows.length === 1 ? "" : "S"}`;

  rows.forEach((row) => {
    const tr = document.createElement("tr");
    const identityCell = makeCell(row.full_name, row.email, "farmer-identity-cell");
    const mark = document.createElement("span");
    mark.className = "farmer-table-mark";
    mark.textContent = row.full_name.trim().charAt(0).toUpperCase() || "F";
    identityCell.prepend(mark);

    const statusCell = document.createElement("td");
    const status = document.createElement("span");
    status.className = "account-status-chip";
    status.textContent = "Active";
    statusCell.append(status);

    const actionCell = document.createElement("td");
    const viewScans = document.createElement("button");
    viewScans.className = "table-action-button";
    viewScans.type = "button";
    viewScans.textContent = "View scans";
    viewScans.addEventListener("click", () => {
      scanSearch.value = row.email;
      speciesFilter.value = "";
      dashboardState.scanPage = 1;
      renderScanRecords();
      document.querySelector("#recent").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    actionCell.append(viewScans);

    tr.append(
      identityCell,
      makeCell(formatAdminDate(row.created_at, true)),
      makeCell(String(row.scan_count), row.scan_count === 1 ? "saved scan" : "saved scans"),
      makeCell(formatAdminDate(row.last_scan)),
      statusCell,
      actionCell
    );
    body.append(tr);
  });
}

function setDashboardStatus(message) {
  adminStatus.textContent = message;
  window.setTimeout(() => {
    if (adminStatus.textContent === message) adminStatus.textContent = "";
  }, 2500);
}

async function loadDashboard() {
  adminError.hidden = true;
  refreshButton.disabled = true;
  refreshButton.classList.add("is-loading");
  refreshButton.textContent = "Refreshing…";

  document.querySelector("#dashboard-date").textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  }).format(new Date());

  try {
    const [meResponse, summaryResponse] = await Promise.all([
      fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" }),
      fetch("/api/admin/summary", { credentials: "same-origin", cache: "no-store" }),
    ]);
    const me = await meResponse.json();
    const data = await summaryResponse.json();
    if (!summaryResponse.ok) {
      window.location.assign("/signin?role=admin&next=/admin");
      return;
    }

    applyAdminProfile(me.user);
    document.querySelector("#stat-users").textContent = data.stats.registered_users;
    document.querySelector("#stat-scans").textContent = data.stats.total_scans;
    document.querySelector("#stat-today").textContent = data.stats.scans_today;
    document.querySelector("#stat-guests").textContent = data.stats.guest_scans;

    dashboardState.scans = Array.isArray(data.recent_scans) ? data.recent_scans : [];
    dashboardState.farmers = Array.isArray(data.farmers) ? data.farmers : [];
    dashboardState.scanPage = 1;
    renderSpecies(data.species || [], data.stats.total_scans);
    populateSpeciesFilter(data.species || []);
    renderScanRecords();
    renderFarmers();

    const updated = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date());
    document.querySelector("#last-updated").textContent = `Last updated ${updated}`;
    setDashboardStatus("Dashboard data updated.");
  } catch (_error) {
    adminError.textContent = "Dashboard data could not be loaded. Refresh and try again.";
    adminError.hidden = false;
  } finally {
    refreshButton.disabled = false;
    refreshButton.classList.remove("is-loading");
    refreshButton.textContent = "↻ Refresh";
  }
}

scanSearch.addEventListener("input", () => {
  dashboardState.scanPage = 1;
  renderScanRecords();
});
speciesFilter.addEventListener("change", () => {
  dashboardState.scanPage = 1;
  renderScanRecords();
});
farmerSearch.addEventListener("input", renderFarmers);
document.querySelector("#scan-previous").addEventListener("click", () => {
  dashboardState.scanPage -= 1;
  renderScanRecords();
});
document.querySelector("#scan-next").addEventListener("click", () => {
  dashboardState.scanPage += 1;
  renderScanRecords();
});
refreshButton.addEventListener("click", loadDashboard);

avatarInput.addEventListener("change", () => {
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
  if (dashboardState.previewUrl) URL.revokeObjectURL(dashboardState.previewUrl);
  dashboardState.previewUrl = URL.createObjectURL(file);
  dashboardState.removeAvatar = false;
  setAvatarDisplay(dashboardState.previewUrl, document.querySelector("#admin-profile-name").value);
});

removeAvatarButton.addEventListener("click", () => {
  if (dashboardState.previewUrl) URL.revokeObjectURL(dashboardState.previewUrl);
  dashboardState.previewUrl = null;
  dashboardState.removeAvatar = true;
  avatarInput.value = "";
  setAvatarDisplay(null, document.querySelector("#admin-profile-name").value);
  document.querySelector("#profile-form-message").hidden = true;
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.querySelector("#profile-form-message");
  const submit = document.querySelector("#save-admin-profile");
  message.hidden = true;
  submit.disabled = true;
  submit.textContent = "Saving…";

  const formData = new FormData(profileForm);
  if (dashboardState.removeAvatar) formData.set("remove_avatar", "true");

  try {
    const response = await fetch("/api/admin/profile", {
      method: "PUT",
      credentials: "same-origin",
      body: formData,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Profile update failed.");
    if (dashboardState.previewUrl) URL.revokeObjectURL(dashboardState.previewUrl);
    dashboardState.previewUrl = null;
    dashboardState.removeAvatar = false;
    avatarInput.value = "";
    applyAdminProfile(result.user);
    showSettingsMessage(message, "Profile changes saved.");
    setDashboardStatus("Admin profile updated.");
  } catch (error) {
    showSettingsMessage(message, error.message || "Profile update failed.", true);
  } finally {
    submit.disabled = false;
    submit.textContent = "Save profile changes";
  }
});

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const currentPassword = document.querySelector("#admin-current-password");
  const newPassword = document.querySelector("#admin-new-password");
  const confirmPassword = document.querySelector("#admin-confirm-password");
  const message = document.querySelector("#password-form-message");
  const submit = document.querySelector("#save-admin-password");
  message.hidden = true;

  if (newPassword.value !== confirmPassword.value) {
    showSettingsMessage(message, "New passwords do not match.", true);
    confirmPassword.focus();
    return;
  }

  submit.disabled = true;
  submit.textContent = "Updating…";
  try {
    const response = await fetch("/api/admin/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ current_password: currentPassword.value, new_password: newPassword.value }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Password update failed.");
    passwordForm.reset();
    showSettingsMessage(message, "Password updated successfully.");
    setDashboardStatus("Admin password updated.");
  } catch (error) {
    showSettingsMessage(message, error.message || "Password update failed.", true);
  } finally {
    submit.disabled = false;
    submit.textContent = "Update password";
  }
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

const adminSections = document.querySelectorAll("#overview, #farmers, #admin-account");
if ("IntersectionObserver" in window) {
  const sectionObserver = new IntersectionObserver((entries) => {
    const visible = entries
      .filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    document.querySelectorAll("[data-admin-nav]").forEach((link) => {
      const active = link.getAttribute("href") === `#${visible.target.id}`;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }, { rootMargin: "-20% 0px -62%", threshold: [0, 0.2, 0.5] });
  adminSections.forEach((section) => sectionObserver.observe(section));
}

loadDashboard();
