import re

with open('static/js/admin.js', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Fix renderCharts to not depend on recent_scans and farmers
old_trend_check = """    const scans = data.recent_scans || [];
    if (scans.length === 0) {"""
new_trend_check = """    const weekly_trend = data.weekly_trend || [];
    if (weekly_trend.length === 0) {"""
content = content.replace(old_trend_check, new_trend_check)

old_farmer_check = """    const farmers = data.farmers || [];
    if (farmers.length === 0) {
      farmerCanvas.parentElement.hidden = true;
      farmerEmpty.hidden = false;
    } else {
      farmerCanvas.parentElement.hidden = false;
      farmerEmpty.hidden = true;
      
      // Calculate cumulative users over time
      const dateMap = {};
      farmers.forEach(f => {
        const d = new Date(f.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        dateMap[d] = (dateMap[d] || 0) + 1;
      });
      
      const dates = Object.keys(dateMap).sort((a, b) => new Date(a) - new Date(b));"""

new_farmer_check = """    // We generate 30 days of dates for the active users mock chart
    farmerCanvas.parentElement.hidden = false;
    farmerEmpty.hidden = true;
    
    const dates = [];
    for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        dates.push(d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    }"""
content = content.replace(old_farmer_check, new_farmer_check)

# 2. Fix renderRecentScans (it used dashboardState.scans.slice(0,3))
# Let's just fetch the recent 3 directly
old_recent_scans = """function renderRecentScans() {
  const body = document.querySelector("#recent-table");
  const empty = document.querySelector("#recent-empty");
  if (!body || !empty) return;
  
  const rows = dashboardState.scans.slice(0, 3); // Show only top 3 recent scans
  body.replaceChildren();
  empty.hidden = rows.length !== 0;"""

new_recent_scans = """async function renderRecentScans() {
  const body = document.querySelector("#recent-table");
  const empty = document.querySelector("#recent-empty");
  if (!body || !empty) return;
  
  const response = await fetch("/api/admin/scans?page=1&limit=3");
  const data = await response.json();
  const rows = data.scans || [];
  
  body.replaceChildren();
  empty.hidden = rows.length !== 0;"""
content = content.replace(old_recent_scans, new_recent_scans)

# 3. Rewrite renderScanRecords to use server-side pagination
old_render_scans = """function filteredScans() {
  const term = scanSearch?.value?.trim().toLowerCase() || "";
  const species = speciesFilter?.value || "";
  return dashboardState.scans.filter((scan) => {
    const matchesSpecies = !species || scan.label === species;
    const searchText = [scan.id, scan.farmer, scan.farmer_email, scan.label, scan.scientific_name]
      .join(" ")
      .toLowerCase();
    return matchesSpecies && (!term || searchText.includes(term));
  });
}

function renderScanRecords() {
  const body = document.querySelector("#scan-table");
  const empty = document.querySelector("#scan-empty");
  if (!body || !empty) return;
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
  if (count) count.textContent = `${rows.length} RECORD${rows.length === 1 ? "" : "S"}`;
  if (pagination) pagination.hidden = rows.length === 0;
  if (pageLabel) pageLabel.textContent = `Page ${dashboardState.scanPage} of ${pages}`;
  if (previous) previous.disabled = dashboardState.scanPage <= 1;
  if (next) next.disabled = dashboardState.scanPage >= pages;

  visibleRows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.append(
      makeCell(`#${String(row.id).padStart(4, "0")}`),
      makeCell(row.farmer, row.farmer_email || "Guest scan"),
      makeCell(row.label, row.scientific_name, "detection-cell"),
      makeCell(`${Math.round(Number(row.confidence))}%`, "Model confidence", "confidence-cell"),
      makeCell(formatAdminDate(row.created_at, true))
    );
    body.append(tr);
  });
}"""

new_render_scans = """async function renderScanRecords() {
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
    const tr = document.createElement("tr");
    tr.append(
      makeCell(`#${String(row.id).padStart(4, "0")}`),
      makeCell(row.farmer, row.farmer_email || "Guest scan"),
      makeCell(row.label, row.scientific_name, "detection-cell"),
      makeCell(`${Math.round(Number(row.confidence))}%`, "Model confidence", "confidence-cell"),
      makeCell(formatAdminDate(row.created_at, true))
    );
    body.append(tr);
  });
}"""
content = content.replace(old_render_scans, new_render_scans)

# 4. Rewrite renderFarmers
old_render_farmers = """function filteredFarmers() {
  const term = farmerSearch?.value?.trim().toLowerCase() || "";
  return dashboardState.farmers.filter((farmer) => (
    !term || `${farmer.full_name} ${farmer.email}`.toLowerCase().includes(term)
  ));
}

function renderFarmers() {
  const body = document.querySelector("#farmers-table");
  const empty = document.querySelector("#farmers-empty");
  if (!body || !empty) return;
  const count = document.querySelector("#farmer-result-count");
  const pagination = document.querySelector("#farmer-pagination");
  const previous = document.querySelector("#farmer-previous");
  const next = document.querySelector("#farmer-next");
  const pageLabel = document.querySelector("#farmer-page-label");
  const rows = filteredFarmers();
  const pages = Math.max(1, Math.ceil(rows.length / dashboardState.farmersPerPage));

  dashboardState.farmerPage = Math.min(dashboardState.farmerPage, pages);
  const start = (dashboardState.farmerPage - 1) * dashboardState.farmersPerPage;
  const visibleRows = rows.slice(start, start + dashboardState.farmersPerPage);

  body.replaceChildren();
  if (empty) empty.hidden = rows.length !== 0;
  if (count) count.textContent = `${rows.length} ACCOUNT${rows.length === 1 ? "" : "S"}`;
  if (pagination) pagination.hidden = rows.length === 0;
  if (pageLabel) pageLabel.textContent = `Page ${dashboardState.farmerPage} of ${pages}`;
  if (previous) previous.disabled = dashboardState.farmerPage <= 1;
  if (next) next.disabled = dashboardState.farmerPage >= pages;

  visibleRows.forEach((row) => {
    const tr = document.createElement("tr");
    const identityCell = makeCell(row.full_name, row.email, "farmer-identity-cell");
    const mark = document.createElement("span");
    mark.className = "farmer-table-mark";
    mark.textContent = (row.full_name || "").trim().charAt(0).toUpperCase() || "F";
    identityCell.prepend(mark);

    const statusCell = document.createElement("td");
    const status = document.createElement("span");
    
    // Check if user has scanned in the last 30 days
    const lastScanDate = new Date(row.last_scan);
    const isRecentlyActive = (new Date() - lastScanDate) / (1000 * 60 * 60 * 24) <= 30;
    
    status.className = isRecentlyActive ? "account-status-chip" : "account-status-chip inactive-chip";
    status.textContent = isRecentlyActive ? "Active" : "Inactive";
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
      statusCell,
      actionCell
    );
    body.append(tr);
  });
}"""

new_render_farmers = """async function renderFarmers() {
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
    const identityCell = makeCell(row.full_name, row.email, "farmer-identity-cell");
    const mark = document.createElement("span");
    mark.className = "farmer-table-mark";
    mark.textContent = (row.full_name || "").trim().charAt(0).toUpperCase() || "F";
    identityCell.prepend(mark);

    const statusCell = document.createElement("td");
    const status = document.createElement("span");
    
    // Check if user has scanned in the last 30 days
    const lastScanDate = new Date(row.last_scan);
    const isRecentlyActive = (new Date() - lastScanDate) / (1000 * 60 * 60 * 24) <= 30;
    
    status.className = isRecentlyActive ? "account-status-chip" : "account-status-chip inactive-chip";
    status.textContent = isRecentlyActive ? "Active" : "Inactive";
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
      statusCell,
      actionCell
    );
    body.append(tr);
  });
}"""
content = content.replace(old_render_farmers, new_render_farmers)

# 5. Fix loadDashboard
old_load = """    if (document.querySelector("#scan-pagination")) {
      const scansResponse = await fetch("/api/admin/scans");
      const scansData = await scansResponse.json();
      dashboardState.scans = Array.isArray(scansData.scans) ? scansData.scans : [];
    } else {
      dashboardState.scans = Array.isArray(data.recent_scans) ? data.recent_scans : [];
    }
    dashboardState.farmers = Array.isArray(data.farmers) ? data.farmers : [];
    dashboardState.scanPage = 1;
    
    renderCharts(data);
    renderRecentScans();
    
    populateSpeciesFilter(data.species || []);
    renderScanRecords();
    renderFarmers();"""

new_load = """    dashboardState.scanPage = 1;
    dashboardState.farmerPage = 1;
    
    renderCharts(data);
    renderRecentScans();
    
    populateSpeciesFilter(data.species || []);
    renderScanRecords();
    renderFarmers();"""
content = content.replace(old_load, new_load)

with open('static/js/admin.js', 'w', encoding='utf-8') as f:
    f.write(content)
