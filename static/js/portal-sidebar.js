(function setupPortalSidebar() {
  const toggle = document.querySelector("[data-sidebar-toggle]");
  const sidebar = document.querySelector(".portal-sidebar, .admin-sidebar");
  const closeControls = document.querySelectorAll("[data-sidebar-close]");
  if (!toggle || !sidebar) return;

  let returnFocus = null;

  function setSidebarOpen(open) {
    document.body.classList.toggle("sidebar-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    sidebar.setAttribute("aria-hidden", String(!open && window.innerWidth < 1040));
    if (open) {
      returnFocus = document.activeElement;
      sidebar.querySelector(".sidebar-close")?.focus();
    } else if (returnFocus instanceof HTMLElement) {
      returnFocus.focus();
    }
  }

  toggle.addEventListener("click", () => setSidebarOpen(!document.body.classList.contains("sidebar-open")));
  closeControls.forEach((control) => control.addEventListener("click", () => setSidebarOpen(false)));
  sidebar.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      if (window.innerWidth < 1040) setSidebarOpen(false);
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.body.classList.contains("sidebar-open")) setSidebarOpen(false);
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth >= 1040) {
      document.body.classList.remove("sidebar-open");
      toggle.setAttribute("aria-expanded", "false");
      sidebar.removeAttribute("aria-hidden");
    } else if (!document.body.classList.contains("sidebar-open")) {
      sidebar.setAttribute("aria-hidden", "true");
    }
  });

  if (window.innerWidth < 1040) sidebar.setAttribute("aria-hidden", "true");
})();
