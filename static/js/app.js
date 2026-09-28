const form = document.querySelector("#upload-form");
const cameraInput = document.querySelector("#camera-input");
const fileInput = document.querySelector("#file-input");
const cameraButton = document.querySelector("#camera-button");
const browseButton = document.querySelector("#browse-button");
const removeButton = document.querySelector("#remove-button");
const uploadZone = document.querySelector("#upload-zone");
const uploadEmpty = document.querySelector("#upload-empty");
const previewPanel = document.querySelector("#preview-panel");
const previewImage = document.querySelector("#image-preview");
const fileName = document.querySelector("#file-name");
const fileDetails = document.querySelector("#file-details");
const analyzeButton = document.querySelector("#analyze-button");
const formError = document.querySelector("#form-error");
const loadingState = document.querySelector("#loading-state");

const scanModal = document.querySelector("#scan-modal");
const startScanBtn = document.querySelector("#start-scan-btn");
const closeScanBtn = document.querySelector("#close-scan-btn");

if (startScanBtn && scanModal) {
  startScanBtn.addEventListener("click", () => scanModal.showModal());
}

if (closeScanBtn && scanModal) {
  closeScanBtn.addEventListener("click", () => scanModal.close());
}

if (scanModal) {
  scanModal.addEventListener("click", (e) => {
    if (e.target === scanModal) scanModal.close();
  });
}

const navLinks = document.querySelectorAll('nav a');
navLinks.forEach(link => {
  link.addEventListener('click', () => {
    navLinks.forEach(nav => nav.classList.remove('is-active'));
    link.classList.add('is-active');
  });
});

const profileDropdownBtn = document.getElementById('profile-dropdown-btn');
const profileDropdownMenu = document.getElementById('profile-dropdown-menu');

if (profileDropdownBtn && profileDropdownMenu) {
  profileDropdownBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isExpanded = profileDropdownBtn.getAttribute('aria-expanded') === 'true';
    profileDropdownBtn.setAttribute('aria-expanded', !isExpanded);
    profileDropdownMenu.classList.toggle('show');
  });

  document.addEventListener('click', (e) => {
    if (!profileDropdownBtn.contains(e.target) && !profileDropdownMenu.contains(e.target)) {
      profileDropdownBtn.setAttribute('aria-expanded', 'false');
      profileDropdownMenu.classList.remove('show');
    }
  });
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const VALID_TYPES = ["image/jpeg", "image/png", "image/webp"];
let selectedFile = null;
let previewUrl = "";

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function showError(message) {
  formError.textContent = message;
  formError.hidden = false;
}

function clearError() {
  formError.textContent = "";
  formError.hidden = true;
}

function resetSelection() {
  selectedFile = null;
  cameraInput.value = "";
  fileInput.value = "";
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
  previewImage.removeAttribute("src");
  previewPanel.hidden = true;
  uploadEmpty.hidden = false;
  uploadZone.classList.remove("has-preview");
  analyzeButton.disabled = true;
  clearError();
}

function selectFile(file) {
  clearError();
  if (!file) return;
  if (!VALID_TYPES.includes(file.type)) {
    showError("Choose a JPG, PNG, or WebP image.");
    return;
  }
  if (file.size > MAX_FILE_SIZE) {
    showError("That image is over 10 MB. Choose a smaller photo.");
    return;
  }

  if (previewUrl) URL.revokeObjectURL(previewUrl);
  selectedFile = file;
  previewUrl = URL.createObjectURL(file);
  analyzeButton.disabled = true;
  previewImage.onload = () => {
    fileDetails.textContent = `${formatFileSize(file.size)} · ${previewImage.naturalWidth} × ${previewImage.naturalHeight}`;
    analyzeButton.disabled = false;
  };
  previewImage.onerror = () => {
    analyzeButton.disabled = true;
    showError("This image could not be previewed. Try another file.");
  };
  previewImage.src = previewUrl;
  fileName.textContent = file.name || "Camera photo";
  fileDetails.textContent = formatFileSize(file.size);
  uploadEmpty.hidden = true;
  previewPanel.hidden = false;
  uploadZone.classList.add("has-preview");
}

cameraButton.addEventListener("click", () => cameraInput.click());
browseButton.addEventListener("click", () => fileInput.click());
removeButton.addEventListener("click", resetSelection);
cameraInput.addEventListener("change", (event) => selectFile(event.target.files[0]));
fileInput.addEventListener("change", (event) => selectFile(event.target.files[0]));

uploadZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  uploadZone.classList.add("is-dragging");
});

uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("is-dragging"));
uploadZone.addEventListener("drop", (event) => {
  event.preventDefault();
  uploadZone.classList.remove("is-dragging");
  selectFile(event.dataTransfer.files[0]);
});

document.querySelectorAll(".visual-option").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;
    document.querySelector(".photo-frame").hidden = mode !== "photo";
    document.querySelector(".illustration-frame").hidden = mode !== "illustration";
    document.querySelectorAll(".visual-option").forEach((option) => {
      const active = option === button;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-pressed", String(active));
    });
  });
});

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });
}

function makeStoredPreview(file) {
  return new Promise((resolve, reject) => {
    const sourceUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const maxEdge = 1600;
      const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(sourceUrl);
      resolve(canvas.toDataURL("image/jpeg", 0.84));
    };
    image.onerror = () => {
      URL.revokeObjectURL(sourceUrl);
      readFileAsDataUrl(file).then(resolve).catch(reject);
    };
    image.src = sourceUrl;
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selectedFile) {
    showError("Take a photo or choose an image before analyzing.");
    return;
  }

  clearError();
  analyzeButton.disabled = true;
  form.classList.add("is-loading");
  loadingState.hidden = false;
  loadingState.scrollIntoView({ behavior: "smooth", block: "nearest" });

  const imageWidth = previewImage.naturalWidth || 640;
  const imageHeight = previewImage.naturalHeight || 480;
  const payload = new FormData();
  payload.append("image", selectedFile, selectedFile.name || "field-photo.jpg");
  payload.append("image_width", String(imageWidth));
  payload.append("image_height", String(imageHeight));

  try {
    const [response, imageDataUrl] = await Promise.all([
      fetch("/api/detect", { method: "POST", body: payload }),
      makeStoredPreview(selectedFile),
      new Promise((resolve) => window.setTimeout(resolve, 650)),
    ]);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "The image could not be analyzed.");

    sessionStorage.setItem(
      "grassguardResult",
      JSON.stringify({
        api: result,
        imageDataUrl,
        imageWidth,
        imageHeight,
        createdAt: new Date().toISOString(),
      }),
    );
    window.location.assign("/results");
  } catch (error) {
    form.classList.remove("is-loading");
    loadingState.hidden = true;
    analyzeButton.disabled = false;
    showError(error.message || "Something went wrong. Please try again.");
  }
});

// --- Avatar Upload Logic (Streamlined) ---
const editAvatarBtns = document.querySelectorAll('.edit-avatar-btn');
const avatarInput = document.getElementById('avatar-input');

if (editAvatarBtns.length > 0 && avatarInput) {
  editAvatarBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation(); // Prevent dropdown from closing
      avatarInput.click();
    });
  });

  avatarInput.addEventListener('change', async () => {
    const file = avatarInput.files[0];
    if (!file) return;

    if (!VALID_TYPES.includes(file.type)) {
      alert("Please select a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      alert("Image is too large. Please select a file under 10 MB.");
      return;
    }

    // Optional: show a loading state on the avatar itself
    editAvatarBtns.forEach(btn => {
      btn.innerHTML = '<i class="spinner" style="width: 16px; height: 16px; border-width: 2px;"></i>';
      btn.style.pointerEvents = "none";
    });

    const formData = new FormData();
    formData.append("avatar", file);

    try {
      const response = await fetch("/api/auth/profile/avatar", {
        method: "PUT",
        body: formData
      });
      
      if (response.ok) {
        window.location.reload();
      } else {
        const data = await response.json();
        throw new Error(data.error || "Failed to upload avatar.");
      }
    } catch (err) {
      alert(err.message);
      window.location.reload(); // reload to reset the button state
    }
  });
}

// Mobile Drawer Logic
document.addEventListener('DOMContentLoaded', () => {
  const menuBtn = document.getElementById('mobile-menu-btn');
  const closeBtn = document.getElementById('close-drawer-btn');
  const drawer = document.getElementById('mobile-drawer');
  const backdrop = document.getElementById('drawer-backdrop');

  if (menuBtn && closeBtn && drawer && backdrop) {
    const toggleDrawer = () => {
      drawer.classList.toggle('open');
      backdrop.classList.toggle('open');
      document.body.style.overflow = drawer.classList.contains('open') ? 'hidden' : '';
    };

    menuBtn.addEventListener('click', toggleDrawer);
    closeBtn.addEventListener('click', toggleDrawer);
    backdrop.addEventListener('click', toggleDrawer);

    // Close on link click
    drawer.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        if (drawer.classList.contains('open')) {
          toggleDrawer();
        }
      });
    });
  }
});


// Mobile sticky buttons logic
document.addEventListener('DOMContentLoaded', () => {
  const mobileUploadBtn = document.getElementById('mobile-upload-btn');
  const mobileCameraBtn = document.getElementById('mobile-camera-btn');
  const fileInput = document.getElementById('file-input');
  const cameraInput = document.getElementById('camera-input');

  if (mobileUploadBtn && fileInput) {
    mobileUploadBtn.addEventListener('click', () => {
      fileInput.click();
    });
  }

  if (mobileCameraBtn && cameraInput) {
    mobileCameraBtn.addEventListener('click', () => {
      cameraInput.click();
    });
  }
});

// Scroll reveal animation for cards
document.addEventListener('DOMContentLoaded', () => {
  const stepCards = document.querySelectorAll('.steps-grid li');
  
  if (stepCards.length > 0 && 'IntersectionObserver' in window) {
    stepCards.forEach((card, index) => {
      // Stagger effect based on index
      card.style.transitionDelay = `${index * 0.15}s`;
      card.classList.add('reveal-on-scroll');
    });

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          // Remove the transition delay after it's revealed so hover isn't delayed
          setTimeout(() => {
            entry.target.style.transitionDelay = '0s';
          }, 800);
          
          entry.target.classList.add('is-revealed');
          obs.unobserve(entry.target);
        }
      });
    }, {
      rootMargin: '0px 0px -50px 0px',
      threshold: 0.1
    });

    stepCards.forEach(card => observer.observe(card));
  }
});

