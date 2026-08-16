(async function hydrateSessionNavigation() {
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (!response.ok) return;
    const state = await response.json();
    const links = document.querySelectorAll("[data-account-link]");

    if (state.authenticated && state.user) {
      const firstName = state.user.full_name.trim().split(/\s+/)[0] || "Account";
      
      document.querySelectorAll("[data-signup-link]").forEach((link) => {
        link.href = "#";
        link.textContent = "View History";
        link.addEventListener("click", (e) => {
          e.preventDefault();
          openHistoryModal();
        });
      });

      links.forEach((link) => {
        link.href = "#";
        link.textContent = "Sign out (" + firstName + ")";
        link.classList.add("is-signed-in");
        link.addEventListener("click", async (e) => {
          e.preventDefault();
          await fetch("/api/auth/logout", { method: "POST" });
          window.location.reload();
        });
      });
    } else {
      document.querySelectorAll("[data-account-nudge]").forEach((element) => {
        element.hidden = false;
      });
    }
  } catch (_error) {
    // Public scanning must remain available even if session lookup fails.
  }
})();

async function openHistoryModal() {
  const modal = document.getElementById("history-modal");
  const list = document.getElementById("history-list");
  if (!modal || !list) return;
  
  modal.classList.add("is-open");
  const closeBtn = modal.querySelector(".history-close-btn");
  if (closeBtn) {
    closeBtn.onclick = () => modal.classList.remove("is-open");
  }

  // Close on outside click
  modal.onclick = (e) => {
    if (e.target === modal) modal.classList.remove("is-open");
  };

  list.innerHTML = '<p class="empty-state">Loading your scan history...</p>';

  try {
    const response = await fetch("/api/user/scans", { credentials: "same-origin" });
    if (!response.ok) throw new Error();
    const data = await response.json();
    const scans = data.scans || [];

    if (scans.length === 0) {
      list.innerHTML = `<p style="color: var(--muted); padding: 2rem 0; text-align: center;">You haven't scanned any fields yet.</p>`;
      return;
    }

    list.innerHTML = "";
    
    scans.forEach((scan, index) => {
      const idx = String(scans.length - index).padStart(2, "0");
      const date = new Date(scan.created_at + "Z").toLocaleString();
      const confidence = Math.round(scan.confidence * 100) + "%";
      
      const item = document.createElement("div");
      item.className = "history-list-item";
      item.innerHTML = `
        <div style="display: flex; gap: 1rem; align-items: baseline;">
          <span style="font-weight: 700; color: var(--muted); font-size: 0.9rem;">${idx}</span>
          <div>
            <h3 style="margin: 0; font-size: 1.1rem; color: var(--forest-900);">${scan.label}</h3>
            <span style="font-style: italic; color: var(--muted); font-size: 0.9rem;">${scan.scientific_name}</span>
          </div>
        </div>
        <div style="text-align: right;">
          <strong style="display: block; color: var(--text);">${confidence}</strong>
          <span style="font-size: 0.8rem; color: var(--muted);">confidence</span>
        </div>
        <div style="font-size: 0.8rem; color: var(--muted); text-align: right; min-width: 120px;">
          ${date}
        </div>
      `;
      list.appendChild(item);
    });
  } catch {
    list.innerHTML = `<p style="color: var(--error); text-align: center;">Failed to load scan history.</p>`;
  }
}
