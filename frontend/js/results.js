const content = document.querySelector("#results-content");
const missing = document.querySelector("#missing-results");
const resultImage = document.querySelector("#result-image");
const bboxLayer = document.querySelector("#bbox-layer");
const detectionList = document.querySelector("#detection-list");

function confidenceLabel(score) {
  if (score >= 0.9) return "High confidence";
  if (score >= 0.7) return "Moderate confidence";
  return "Low confidence";
}

function renderDetectionCard(detection, index) {
  const percent = Math.round(Number(detection.confidence) * 100);
  const article = document.createElement("article");
  article.className = "detection-card";

  const number = document.createElement("span");
  number.className = "detection-number";
  number.textContent = String(index + 1).padStart(2, "0");

  const copy = document.createElement("div");
  copy.className = "detection-copy";
  const heading = document.createElement("h3");
  heading.textContent = detection.label || "Unknown grass";
  const scientific = document.createElement("p");
  scientific.className = "scientific-name";
  scientific.textContent = detection.scientific_name || "Scientific name unavailable";

  const scoreRow = document.createElement("div");
  scoreRow.className = "score-row";
  const scoreLabel = document.createElement("span");
  scoreLabel.textContent = confidenceLabel(Number(detection.confidence));
  const scoreValue = document.createElement("strong");
  scoreValue.textContent = `${percent}%`;
  scoreRow.append(scoreLabel, scoreValue);

  const meter = document.createElement("div");
  meter.className = "confidence-meter";
  meter.setAttribute("role", "meter");
  meter.setAttribute("aria-label", `${detection.label} confidence`);
  meter.setAttribute("aria-valuemin", "0");
  meter.setAttribute("aria-valuemax", "100");
  meter.setAttribute("aria-valuenow", String(percent));
  const fill = document.createElement("i");
  fill.style.width = `${Math.max(0, Math.min(percent, 100))}%`;
  meter.append(fill);

  copy.append(heading, scientific, scoreRow, meter);
  article.append(number, copy);
  detectionList.append(article);
}

function renderBox(detection, index, imageWidth, imageHeight) {
  const bbox = detection.bbox || {};
  const box = document.createElement("div");
  box.className = "bounding-box";
  box.style.left = `${(Number(bbox.x || 0) / imageWidth) * 100}%`;
  box.style.top = `${(Number(bbox.y || 0) / imageHeight) * 100}%`;
  box.style.width = `${(Number(bbox.width || 0) / imageWidth) * 100}%`;
  box.style.height = `${(Number(bbox.height || 0) / imageHeight) * 100}%`;

  const label = document.createElement("span");
  label.textContent = `${index + 1} · ${detection.label} ${Math.round(Number(detection.confidence) * 100)}%`;
  box.append(label);
  bboxLayer.append(box);
}

function showMissingState() {
  content.hidden = true;
  document.querySelector(".results-heading").hidden = true;
  document.querySelector(".recommendation-card").hidden = true;
  document.querySelector(".results-actions").hidden = true;
  missing.hidden = false;
}

let storedResult;
try {
  storedResult = JSON.parse(sessionStorage.getItem("grassguardResult"));
} catch (_error) {
  storedResult = null;
}

if (!storedResult?.api || !storedResult?.imageDataUrl) {
  showMissingState();
} else {
  const detections = Array.isArray(storedResult.api.detections) ? storedResult.api.detections : [];
  const recommendation = storedResult.api.recommendation || {};
  const imageWidth = Number(storedResult.imageWidth) || 640;
  const imageHeight = Number(storedResult.imageHeight) || 480;

  resultImage.src = storedResult.imageDataUrl;
  resultImage.addEventListener("load", () => {
    detections.forEach((detection, index) => renderBox(detection, index, imageWidth, imageHeight));
  }, { once: true });

  detections.forEach(renderDetectionCard);

  const count = detections.length;
  document.querySelector("#detection-count").textContent = count === 1 ? "one grass weed" : `${count} grass weeds`;
  document.querySelector("#count-pill").textContent = String(count);
  document.querySelector("#scan-id").textContent = `FIELD-${String(Date.now()).slice(-4)}`;
  document.querySelector("#herbicide-type").textContent = recommendation.herbicide_type || "No recommendation returned.";
  document.querySelector("#application-method").textContent = recommendation.application_method || "No application method returned.";
  document.querySelector("#recommendation-notes").textContent = recommendation.notes || "Always follow the registered product label.";
}
