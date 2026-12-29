// Estado global de la aplicacion
const STATE = {
  recipes: [],
  annotations: [],
  activeTags: [],
  searchQuery: "",
  annSearchQuery: "",
  currentRecipe: null,
  scaleFactor: 1,
  scaleTarget: null,
  wakeLock: null
};

// Unidades permitidas en el sistema
const UNITS = ["g", "kg", "mL", "L", "uds", "chda", "chda postre", "al gusto"];

// Categorias ordenadas con sus codigos Unicode de iconos a color
const CATEGORIES = [
  { id: "vegetables", label: "Vegetables", icon: String.fromCodePoint(0x1F955) },
  { id: "fruits", label: "Fruits", icon: String.fromCodePoint(0x1F34E) },
  { id: "meat", label: "Meat", icon: String.fromCodePoint(0x1F969) },
  { id: "fish", label: "Fish", icon: String.fromCodePoint(0x1F41F) },
  { id: "dairy", label: "Dairy & Eggs", icon: String.fromCodePoint(0x1F95B) },
  { id: "pantry", label: "Pantry", icon: String.fromCodePoint(0x1F96B) },
  { id: "liquids", label: "Liquids & Oils", icon: String.fromCodePoint(0x1F4A7) },
  { id: "spices", label: "Spices", icon: String.fromCodePoint(0x1F336) },
  { id: "other", label: "Other", icon: String.fromCodePoint(0x1F9C1) }
];

// Icono SVG de enlace para fuentes con URL
const LINK_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>';

// Diccionario ampliado de paises (ingles y espanol) a codigo ISO
const COUNTRY_CODES = {
  spain: "ES", espana: "ES", turkey: "TR", turquia: "TR",
  finland: "FI", finlandia: "FI", italy: "IT", italia: "IT",
  france: "FR", francia: "FR", germany: "DE", alemania: "DE",
  mexico: "MX", japan: "JP", japon: "JP", china: "CN",
  india: "IN", thailand: "TH", tailandia: "TH", greece: "GR", grecia: "GR",
  morocco: "MA", marruecos: "MA", portugal: "PT", peru: "PE",
  colombia: "CO", ireland: "IE", irlanda: "IE",
  belgium: "BE", belgica: "BE", netherlands: "NL", holanda: "NL", "paises bajos": "NL",
  switzerland: "CH", suiza: "CH", austria: "AT", denmark: "DK", dinamarca: "DK",
  usa: "US", "united states": "US", "estados unidos": "US",
  uk: "GB", "united kingdom": "GB", "reino unido": "GB", england: "GB", inglaterra: "GB",
  korea: "KR", corea: "KR", vietnam: "VN", lebanon: "LB", libano: "LB",
  argentina: "AR", brazil: "BR", brasil: "BR", chile: "CL", ecuador: "EC",
  venezuela: "VE", cuba: "CU", uruguay: "UY", canada: "CA", australia: "AU",
  sweden: "SE", suecia: "SE", norway: "NO", noruega: "NO", poland: "PL", polonia: "PL",
  russia: "RU", rusia: "RU", ukraine: "UA", ucrania: "UA", egypt: "EG", egipto: "EG",
  hungary: "HU", hungria: "HU", romania: "RO", rumania: "RO", israel: "IL", syria: "SY", siria: "SY"
};

// Devuelve la bandera Unicode del pais o el globo terraqueo (Europa) si el origen esta vacio
function getCountryFlag(countryName) {
  const key = normalizeText(countryName).trim();
  if (!key) return String.fromCodePoint(0x1F30D);
  const iso = COUNTRY_CODES[key];
  if (!iso) return "";
  return String.fromCodePoint(...iso.split("").map((c) => 127397 + c.charCodeAt(0)));
}

// Imagen SVG por defecto cuando una receta no tiene foto asignada
const PLACEHOLDER_IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'%3E%3Crect width='400' height='300' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2394a3b8' font-family='sans-serif' font-size='20'%3ENo Photo%3C/text%3E%3C/svg%3E";

// Inicializacion al cargar el DOM
document.addEventListener("DOMContentLoaded", () => {
  registerServiceWorker();
  loadLocalData();
  bindEvents();
  renderAll();

  if (getCredentials().url && getCredentials().token) {
    syncData();
  } else {
    switchView("view-settings");
    showToast("Configure your API URL and Token first");
  }
});

// Registra el Service Worker para soporte PWA y modo offline
function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

// Recupera credenciales almacenadas localmente en el dispositivo
function getCredentials() {
  return {
    url: localStorage.getItem("cb_api_url") || "",
    token: localStorage.getItem("cb_api_token") || ""
  };
}

// Carga recetas y anotaciones desde la cache local para arranque instantaneo
function loadLocalData() {
  try {
    STATE.recipes = JSON.parse(localStorage.getItem("cb_recipes") || "[]");
    STATE.annotations = JSON.parse(localStorage.getItem("cb_annotations") || "[]");
  } catch {
    STATE.recipes = [];
    STATE.annotations = [];
  }
  const creds = getCredentials();
  document.getElementById("setting-url").value = creds.url;
  document.getElementById("setting-token").value = creds.token;
}

// Guarda el estado actual en localStorage
function saveLocalData() {
  localStorage.setItem("cb_recipes", JSON.stringify(STATE.recipes));
  localStorage.setItem("cb_annotations", JSON.stringify(STATE.annotations));
}

// Sincroniza todos los datos desde Google Sheets via GET
async function syncData() {
  const { url, token } = getCredentials();
  if (!url || !token) {
    showToast("Missing API credentials");
    return;
  }

  setSyncBadge("Syncing...", false);
  try {
    const response = await fetch(`${url}?token=${encodeURIComponent(token)}`);
    const result = await response.json();
    if (result.status !== "success") {
      throw new Error(result.message || "Sync failed");
    }

    STATE.recipes = result.recipes || [];
    STATE.annotations = result.annotations || [];
    saveLocalData();
    renderAll();
    setSyncBadge("Online", true);
    showToast("Synced successfully");
  } catch (err) {
    console.error("Sync error:", err);
    setSyncBadge("Offline", false);
    showToast("Sync error: " + err.message);
  }
}

// Envia operaciones de escritura (alta, edicion, borrado) via POST
async function postAction(action, data) {
  const { url, token } = getCredentials();
  if (!url || !token) {
    showToast("Missing API credentials");
    return null;
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ token, action, data })
    });
    const result = await response.json();
    if (result.status !== "success") {
      throw new Error(result.message || "Request failed");
    }
    setSyncBadge("Online", true);
    return result.data;
  } catch (err) {
    showToast("Error saving to cloud: " + err.message);
    return null;
  }
}

// Actualiza el indicador visual de estado de conexion
function setSyncBadge(text, isOnline) {
  const badge = document.getElementById("sync-badge");
  badge.textContent = text;
  badge.className = `sync-badge ${isOnline ? "online" : "offline"}`;
}

// Normaliza texto a minusculas y sin tildes para busquedas flexibles
function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Convierte texto con decimales o fracciones (ej. "1/2", "1 1/4", "0,5") a numero flotante
function parseQuantity(input) {
  if (input === null || input === undefined) return null;
  const clean = String(input).trim().replace(",", ".");
  if (!clean) return null;

  const mixedMatch = clean.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixedMatch) {
    const den = parseFloat(mixedMatch[3]);
    return den ? parseFloat(mixedMatch[1]) + parseFloat(mixedMatch[2]) / den : null;
  }

  const fracMatch = clean.match(/^(\d+)\/(\d+)$/);
  if (fracMatch) {
    const den = parseFloat(fracMatch[2]);
    return den ? parseFloat(fracMatch[1]) / den : null;
  }

  const num = parseFloat(clean);
  return isNaN(num) ? null : num;
}

// Formatea un decimal a fraccion legible para unidades culinarias
function formatAsFraction(value) {
  const whole = Math.floor(value);
  const rem = value - whole;
  const fractions = [
    { val: 0, label: "" },
    { val: 0.25, label: "1/4" },
    { val: 1 / 3, label: "1/3" },
    { val: 0.5, label: "1/2" },
    { val: 2 / 3, label: "2/3" },
    { val: 0.75, label: "3/4" },
    { val: 1, label: "1" }
  ];

  let closest = fractions[0];
  let minDiff = Math.abs(rem - closest.val);
  for (const f of fractions) {
    const diff = Math.abs(rem - f.val);
    if (diff < minDiff) {
      minDiff = diff;
      closest = f;
    }
  }

  if (minDiff <= 0.04) {
    if (closest.val === 1) return String(whole + 1);
    if (whole === 0 && closest.label) return closest.label;
    if (whole > 0 && closest.label) return `${whole} ${closest.label}`;
    return String(whole);
  }
  return formatDecimal(value);
}

// Formatea un decimal eliminando ceros innecesarios
function formatDecimal(value) {
  return String(Math.round(value * 100) / 100);
}

// Calcula la cantidad escalada y aplica conversion automatica g/kg y mL/L
function getScaledDisplay(qty, unit, factor) {
  if (unit === "al gusto" || qty === null || qty === "" || isNaN(Number(qty))) {
    return { text: unit === "al gusto" ? "al gusto" : "", value: null, unit };
  }

  let scaled = Number(qty) * factor;
  let displayUnit = unit;

  if (displayUnit === "g" && scaled >= 1000) {
    scaled = scaled / 1000;
    displayUnit = "kg";
  } else if (displayUnit === "kg" && scaled < 1) {
    scaled = scaled * 1000;
    displayUnit = "g";
  } else if (displayUnit === "mL" && scaled >= 1000) {
    scaled = scaled / 1000;
    displayUnit = "L";
  } else if (displayUnit === "L" && scaled < 1) {
    scaled = scaled * 1000;
    displayUnit = "mL";
  }

  const useFractions = ["uds", "chda", "chda postre"].includes(displayUnit);
  const formattedQty = useFractions ? formatAsFraction(scaled) : formatDecimal(scaled);

  return {
    text: `${formattedQty} ${displayUnit}`.trim(),
    value: scaled,
    unit: displayUnit
  };
}

// Parsea de forma segura campos JSON almacenados como texto en Sheets
function safeJsonParse(raw, fallback) {
  if (Array.isArray(raw)) return raw;
  try {
    return JSON.parse(raw || "[]");
  } catch {
    return fallback;
  }
}

// Renderiza las vistas principales
function renderAll() {
  renderTagFilters();
  renderRecipesList();
  renderAnnotationsList();
}

// Genera los chips de etiquetas unicas con soporte para seleccion multiple
function renderTagFilters() {
  const container = document.getElementById("tag-filters");
  const tagSet = new Set();

  STATE.recipes.forEach((r) => {
    String(r.tags || "").split(",").forEach((t) => {
      const clean = t.trim();
      if (clean) tagSet.add(clean);
    });
  });

  const tags = ["all", ...Array.from(tagSet).sort()];
  container.innerHTML = tags.map((tag) => {
    const isActive = tag === "all"
      ? STATE.activeTags.length === 0
      : STATE.activeTags.includes(tag);
    return `
      <button class="tag-chip ${isActive ? "active" : ""}" data-tag="${tag}">
        ${tag === "all" ? "All" : tag}
      </button>
    `;
  }).join("");
}

// Filtra y renderiza el listado de recetas
function renderRecipesList() {
  const container = document.getElementById("recipes-list");
  const q = normalizeText(STATE.searchQuery);

  const filtered = STATE.recipes.filter((r) => {
    if (STATE.activeTags.length > 0) {
      const rTags = String(r.tags || "").split(",").map((t) => normalizeText(t.trim()));
      const matchesAll = STATE.activeTags.every((t) => rTags.includes(normalizeText(t)));
      if (!matchesAll) return false;
    }
    if (!q) return true;

    const inMeta = normalizeText(`${r.name} ${r.country} ${r.tags} ${r.source}`).includes(q);
    if (inMeta) return true;

    const ingredients = safeJsonParse(r.ingredients_json, []);
    return ingredients.some((ing) => normalizeText(ing.name).includes(q));
  });

  // Ordena alfabeticamente las recetas filtradas segun reglas del espanol
  filtered.sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), "es", { sensitivity: "base" })
  );

const alphaContainer = document.getElementById("alpha-index");

  if (filtered.length === 0) {
    container.innerHTML = `<p class="hint-text" style="text-align:center;padding:32px 0;">No recipes found.</p>`;
    alphaContainer.innerHTML = "";
    return;
  }

  const lettersSet = new Set();

  container.innerHTML = filtered.map((r) => {
    const imgSrc = r.image_file ? `./images/${r.image_file}` : PLACEHOLDER_IMG;
    const flag = getCountryFlag(r.country);
    const countryDisplay = flag ? `<span class="country-flag">${flag}</span>` : r.country;
    const tagsHtml = String(r.tags || "").split(",").filter((t) => t.trim()).map((t) =>
      `<span class="mini-tag">${t.trim()}</span>`
    ).join("");
    const metaParts = [countryDisplay, r.prep_time ? `${r.prep_time} min` : ""].filter(Boolean).join(" • ");

    const firstChar = (normalizeText(r.name).trim()[0] || "#").toUpperCase();
    const letter = /[A-Z]/.test(firstChar) ? firstChar : "#";
    lettersSet.add(letter);

    return `
      <article class="recipe-card" data-id="${r.id}" data-letter="${letter}">
        <img class="recipe-thumb" src="${imgSrc}" onerror="this.src='${PLACEHOLDER_IMG}'" alt="${r.name}">
        <div class="recipe-card-body">
          <div class="recipe-card-title">${r.name}</div>
          <div class="recipe-card-meta">${metaParts || "No metadata"}</div>
          <div class="card-tags">${tagsHtml}</div>
        </div>
      </article>
    `;
  }).join("");

  // Genera la barra lateral solo con las letras presentes en el listado
  const letters = Array.from(lettersSet);
  alphaContainer.innerHTML = letters.length > 1
    ? letters.map((l) => `<span class="alpha-letter" data-letter="${l}">${l}</span>`).join("")
    : "";
}

// Abre la vista de detalle de una receta concreta
function openRecipeDetail(recipeId) {
  const recipe = STATE.recipes.find((r) => String(r.id) === String(recipeId));
  if (!recipe) return;

  STATE.currentRecipe = recipe;
  STATE.scaleFactor = 1;
  renderRecipeDetail();
  switchView("view-detail", recipe.name);
}

// Abre el modal compacto de escalado para raciones o ingredientes
function openScaleModal(target) {
  STATE.scaleTarget = target;
  document.getElementById("scale-modal-title").textContent = `Scale: ${target.label}`;
  document.getElementById("scale-modal-unit").textContent = target.dispUnit;
  const input = document.getElementById("scale-modal-input");
  input.value = target.currentDisplay;
  document.getElementById("modal-scale").classList.remove("hidden");
  input.focus();
  input.select();
}

// Renderiza el contenido completo del detalle de receta aplicando la escala actual
function renderRecipeDetail() {
  const r = STATE.currentRecipe;
  if (!r) return;

  const imgEl = document.getElementById("detail-image");
  imgEl.src = r.image_file ? `./images/${r.image_file}` : PLACEHOLDER_IMG;
  imgEl.onerror = () => { imgEl.src = PLACEHOLDER_IMG; };

  const baseServings = Number(r.servings) || 1;
  const scaledServings = formatDecimal(baseServings * STATE.scaleFactor);
  const flag = getCountryFlag(r.country);
  const countryDisplay = flag ? `<span class="country-flag">${flag}</span>` : r.country;
  const metaItems = [countryDisplay, r.prep_time ? `${r.prep_time} min` : ""].filter(Boolean);
  const resetHtml = STATE.scaleFactor !== 1
    ? `<button id="btn-scale-reset" class="text-btn">Reset</button>`
    : "";

  document.getElementById("detail-meta").innerHTML = `
    ${metaItems.length ? `<span>${metaItems.join(" • ")}</span><span>•</span>` : ""}
    <button id="btn-scale-servings" class="ing-qty-btn">${scaledServings} servings</button>
    ${resetHtml}
  `;

  document.getElementById("detail-tags").innerHTML = String(r.tags || "")
    .split(",").filter((t) => t.trim())
    .map((t) => `<span class="mini-tag">${t.trim()}</span>`).join("");

const sourceEl = document.getElementById("detail-source");
  if (r.source || r.source_url) {
    const textPart = r.source ? `<span>Source: ${r.source}</span>` : `<span>Source:</span>`;
    const linkPart = r.source_url
      ? `<a href="${r.source_url}" target="_blank" rel="noopener" class="source-link-btn" aria-label="Open source link">${LINK_ICON_SVG}${r.source ? "" : " Link"}</a>`
      : "";
    sourceEl.innerHTML = `${textPart}${linkPart}`;
  } else {
    sourceEl.innerHTML = "";
  }

  // Ordena los ingredientes segun el orden fijo de categorias
  const ingredients = safeJsonParse(r.ingredients_json, []);
  const catOrder = CATEGORIES.map((c) => c.id);
  const sorted = [...ingredients].sort((a, b) => {
    const ia = catOrder.indexOf(a.category || "other");
    const ib = catOrder.indexOf(b.category || "other");
    const diff = (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    if (diff !== 0) return diff;
    return String(a.name || "").localeCompare(String(b.name || ""), "es", { sensitivity: "base" });
  });
  const ingContainer = document.getElementById("detail-ingredients");
  ingContainer.innerHTML = sorted.map((ing) => {
    const cat = CATEGORIES.find((c) => c.id === ing.category) || CATEGORIES[CATEGORIES.length - 1];
    const scaled = getScaledDisplay(ing.quantity, ing.unit, STATE.scaleFactor);
    const isScalable = scaled.value !== null;

    return `
      <div class="ingredient-row">
        <button class="pill-toggle ing-pill" data-icon="${cat.icon}" title="${cat.label}">${cat.icon}</button>
        <button class="ing-qty-btn" data-name="${ing.name}" data-base="${ing.quantity}" data-unit="${ing.unit}" data-disp-unit="${scaled.unit}" data-curr="${scaled.value ?? ""}" ${isScalable ? "" : "disabled"}>
          ${scaled.text}
        </button>
        <span class="ing-name">${ing.name}</span>
      </div>
    `;
  }).join("");

  // Renderiza los pasos con pastilla numerada clicable
  const steps = safeJsonParse(r.steps_json, []);
  document.getElementById("detail-steps").innerHTML = steps.map((s, idx) => `
    <div class="step-row">
      <button class="pill-toggle step-pill" data-num="${idx + 1}">${idx + 1}</button>
      <span class="step-text">${s}</span>
    </div>
  `).join("");

  const notesBlock = document.getElementById("detail-notes-block");
  if (r.notes && String(r.notes).trim()) {
    notesBlock.classList.remove("hidden");
    document.getElementById("detail-notes").textContent = r.notes;
  } else {
    notesBlock.classList.add("hidden");
  }
}

// Renderiza el listado de anotaciones ordenadas alfabeticamente en formato acordeon
function renderAnnotationsList() {
  const container = document.getElementById("annotations-list");
  const q = normalizeText(STATE.annSearchQuery);

  const filtered = STATE.annotations.filter((a) =>
    !q || normalizeText(`${a.title} ${a.content}`).includes(q)
  );

  filtered.sort((a, b) =>
    String(a.title || "").localeCompare(String(b.title || ""), "es", { sensitivity: "base" })
  );

  if (filtered.length === 0) {
    container.innerHTML = `<p class="hint-text" style="text-align:center;padding:32px 0;">No notes yet.</p>`;
    return;
  }

  container.innerHTML = filtered.map((a) => `
    <article class="annotation-card" data-id="${a.id}">
      <div class="annotation-header">
        <strong>${a.title}</strong>
        <span class="annotation-chevron">&#9662;</span>
      </div>
      <div class="annotation-content">
        <div class="annotation-body">${a.content}</div>
        <div class="annotation-actions">
          <button type="button" class="text-btn btn-edit-ann" data-id="${a.id}">Edit note</button>
        </div>
      </div>
    </article>
  `).join("");
}

// Cambia entre las vistas principales de la interfaz y reinicia el scroll arriba
function switchView(viewId, title = "CookBook") {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  document.getElementById(viewId).classList.remove("hidden");
  window.scrollTo(0, 0);

  const isDetail = viewId === "view-detail";
  document.getElementById("btn-back").classList.toggle("hidden", !isDetail);
  document.getElementById("header-title").textContent = title;

  if (!isDetail) {
    releaseWakeLock();
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.target === viewId);
    });
  }
}

// Activa o desactiva el bloqueo de pantalla en la vista de cocina
async function toggleWakeLock() {
  const btn = document.getElementById("btn-wakelock");
  if (!("wakeLock" in navigator)) {
    showToast("Screen Wake Lock not supported on this browser");
    return;
  }

  if (STATE.wakeLock) {
    await releaseWakeLock();
  } else {
    try {
      STATE.wakeLock = await navigator.wakeLock.request("screen");
      btn.setAttribute("aria-pressed", "true");
      btn.textContent = "Screen On: Active";
    } catch {
      showToast("Could not keep screen awake");
    }
  }
}

// Libera el bloqueo de pantalla si esta activo
async function releaseWakeLock() {
  if (STATE.wakeLock) {
    await STATE.wakeLock.release().catch(() => {});
    STATE.wakeLock = null;
  }
  const btn = document.getElementById("btn-wakelock");
  btn.setAttribute("aria-pressed", "false");
  btn.textContent = "Screen On: Off";
}

// Abre el modal de receta en modo creacion o edicion
function openRecipeModal(recipe = null) {
  document.getElementById("modal-recipe-title").textContent = recipe ? "Edit Recipe" : "New Recipe";
  document.getElementById("btn-delete-recipe").classList.toggle("hidden", !recipe);
  document.getElementById("json-import-input").value = "";
  populateRecipeForm(recipe || { servings: 4, ingredients_json: [], steps_json: [] });
  switchModalTab("tab-form");
  document.getElementById("modal-recipe").classList.remove("hidden");
}

// Rellena el formulario de receta a partir de un objeto
function populateRecipeForm(r) {
  document.getElementById("rec-id").value = r.id || "";
  document.getElementById("rec-name").value = r.name || "";
  document.getElementById("rec-country").value = r.country || "";
  document.getElementById("rec-time").value = r.prep_time || "";
  document.getElementById("rec-servings").value = r.servings || 4;
  document.getElementById("rec-tags").value = r.tags || "";
  document.getElementById("rec-source").value = r.source || "";
  document.getElementById("rec-image").value = r.image_file || "";
  document.getElementById("rec-url").value = r.source_url || "";
  document.getElementById("rec-notes").value = r.notes || "";

  const steps = safeJsonParse(r.steps_json, []);
  document.getElementById("rec-steps").value = steps.join("\n\n");

  const ingList = document.getElementById("form-ingredients-list");
  ingList.innerHTML = "";
  const ingredients = safeJsonParse(r.ingredients_json, []);
  if (ingredients.length === 0) {
    addIngredientFormRow();
  } else {
    ingredients.forEach((ing) => addIngredientFormRow(ing));
  }
}

// Anade una fila editable de ingrediente dentro del formulario
function addIngredientFormRow(ing = {}) {
  const row = document.createElement("div");
  row.className = "ing-form-row";

  const unitOptions = UNITS.map((u) =>
    `<option value="${u}" ${ing.unit === u ? "selected" : ""}>${u}</option>`
  ).join("");
  const catOptions = CATEGORIES.map((c) =>
    `<option value="${c.id}" ${ing.category === c.id ? "selected" : ""}>${c.label}</option>`
  ).join("");

  row.innerHTML = `
    <input type="text" class="f-qty" placeholder="Qty" value="${ing.quantity ?? ""}">
    <select class="f-unit">${unitOptions}</select>
    <input type="text" class="f-name" placeholder="Ingredient" value="${ing.name || ""}">
    <select class="f-cat">${catOptions}</select>
    <button type="button" class="icon-btn f-del" title="Remove">&times;</button>
  `;
  row.querySelector(".f-del").addEventListener("click", () => row.remove());
  document.getElementById("form-ingredients-list").appendChild(row);
}

// Cambia entre las pestanas del modal de receta (Formulario / JSON)
function switchModalTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("hidden", p.id !== tabId));
}

// Abre el modal de anotaciones en modo creacion o edicion
function openAnnotationModal(ann = null) {
  document.getElementById("modal-ann-title").textContent = ann ? "Edit Note" : "New Note";
  document.getElementById("btn-delete-annotation").classList.toggle("hidden", !ann);
  document.getElementById("ann-id").value = ann ? ann.id : "";
  document.getElementById("ann-title").value = ann ? ann.title : "";
  document.getElementById("ann-category").value = ann ? ann.category : "";
  document.getElementById("ann-content").value = ann ? ann.content : "";
  document.getElementById("modal-annotation").classList.remove("hidden");
}

// Muestra un mensaje temporal flotante en pantalla
function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add("hidden"), 2600);
}

// Vincula todos los eventos de la interfaz
function bindEvents() {
  // Navegacion inferior y boton atras
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.target));
  });
  document.getElementById("btn-back").addEventListener("click", () => switchView("view-recipes"));
  document.getElementById("btn-sync").addEventListener("click", syncData);

  // Busqueda y filtro por tags
  document.getElementById("search-input").addEventListener("input", (e) => {
    STATE.searchQuery = e.target.value;
    renderRecipesList();
  });
  document.getElementById("tag-filters").addEventListener("click", (e) => {
    const chip = e.target.closest(".tag-chip");
    if (!chip) return;
    const tag = chip.dataset.tag;

    if (tag === "all") {
      STATE.activeTags = [];
    } else {
      const idx = STATE.activeTags.indexOf(tag);
      if (idx !== -1) STATE.activeTags.splice(idx, 1);
      else STATE.activeTags.push(tag);
    }

    renderTagFilters();
    renderRecipesList();
  });

  // Clic en tarjeta de receta
  document.getElementById("recipes-list").addEventListener("click", (e) => {
    const card = e.target.closest(".recipe-card");
    if (card) openRecipeDetail(card.dataset.id);
  });

  // Controles de detalle: Wake Lock, Editar, Raciones y Reset
  document.getElementById("btn-wakelock").addEventListener("click", toggleWakeLock);
  document.getElementById("btn-edit-recipe").addEventListener("click", () => openRecipeModal(STATE.currentRecipe));

  document.getElementById("detail-meta").addEventListener("click", (e) => {
    if (e.target.id === "btn-scale-reset") {
      STATE.scaleFactor = 1;
      renderRecipeDetail();
      return;
    }
    if (e.target.id === "btn-scale-servings") {
      const base = Number(STATE.currentRecipe.servings) || 1;
      openScaleModal({
        type: "servings",
        label: "Servings",
        baseQty: base,
        baseUnit: "servings",
        dispUnit: "servings",
        currentDisplay: formatDecimal(base * STATE.scaleFactor)
      });
    }
  });

  // Tachado con pastilla de icono y escalado con modal en ingredientes
  document.getElementById("detail-ingredients").addEventListener("click", (e) => {
    const pill = e.target.closest(".ing-pill");
    if (pill) {
      const row = pill.closest(".ingredient-row");
      const isChecked = row.classList.toggle("checked");
      pill.textContent = isChecked ? String.fromCodePoint(0x2713) : pill.dataset.icon;
      return;
    }
    const qtyBtn = e.target.closest(".ing-qty-btn");
    if (!qtyBtn || qtyBtn.disabled) return;

    openScaleModal({
      type: "ingredient",
      label: qtyBtn.dataset.name,
      baseQty: parseFloat(qtyBtn.dataset.base),
      baseUnit: qtyBtn.dataset.unit,
      dispUnit: qtyBtn.dataset.dispUnit,
      currentDisplay: formatDecimal(parseFloat(qtyBtn.dataset.curr))
    });
  });

  // Tachado con pastilla numerada en pasos
  document.getElementById("detail-steps").addEventListener("click", (e) => {
    const pill = e.target.closest(".step-pill");
    if (!pill) return;
    const row = pill.closest(".step-row");
    const isChecked = row.classList.toggle("checked");
    pill.textContent = isChecked ? String.fromCodePoint(0x2713) : pill.dataset.num;
  });

  // Aplicar escalado desde el modal compacto (clic o tecla Enter)
  const applyScaleAction = () => {
    const target = STATE.scaleTarget;
    if (!target) return;
    let newQty = parseQuantity(document.getElementById("scale-modal-input").value);
    if (!newQty || newQty <= 0) {
      showToast("Enter a valid positive number");
      return;
    }
    if (target.baseUnit === "g" && target.dispUnit === "kg") newQty *= 1000;
    if (target.baseUnit === "kg" && target.dispUnit === "g") newQty /= 1000;
    if (target.baseUnit === "mL" && target.dispUnit === "L") newQty *= 1000;
    if (target.baseUnit === "L" && target.dispUnit === "mL") newQty /= 1000;

    STATE.scaleFactor = newQty / target.baseQty;
    document.getElementById("modal-scale").classList.add("hidden");
    renderRecipeDetail();
  };

  document.getElementById("btn-apply-scale").addEventListener("click", applyScaleAction);
  document.getElementById("scale-modal-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") applyScaleAction();
  });

  // Botones flotantes y cierre de modales
  document.getElementById("btn-add-recipe").addEventListener("click", () => openRecipeModal(null));
  document.getElementById("btn-add-annotation").addEventListener("click", () => openAnnotationModal(null));
  document.querySelectorAll(".modal-close").forEach((btn) => {
    btn.addEventListener("click", () => document.getElementById(btn.dataset.modal).classList.add("hidden"));
  });

  // Pestanas del modal de receta y boton anadir fila de ingrediente
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchModalTab(btn.dataset.tab));
  });
  document.getElementById("btn-add-ing-row").addEventListener("click", () => addIngredientFormRow());

  // Importador JSON hacia el formulario
  document.getElementById("btn-parse-json").addEventListener("click", () => {
    try {
      const parsed = JSON.parse(document.getElementById("json-import-input").value.trim());
      populateRecipeForm(parsed);
      switchModalTab("tab-form");
      showToast("JSON loaded. Review and tap Save Recipe");
    } catch {
      showToast("Invalid JSON format");
    }
  });

  // Guardar y borrar receta
  document.getElementById("btn-save-recipe").addEventListener("click", async () => {
    const name = document.getElementById("rec-name").value.trim();
    if (!name) {
      showToast("Recipe name is required");
      return;
    }

    const ingredients = Array.from(document.querySelectorAll(".ing-form-row")).map((row) => ({
      quantity: parseQuantity(row.querySelector(".f-qty").value),
      unit: row.querySelector(".f-unit").value,
      name: row.querySelector(".f-name").value.trim(),
      category: row.querySelector(".f-cat").value
    })).filter((i) => i.name);

    const steps = document.getElementById("rec-steps").value
      .split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);

    const payload = {
      id: document.getElementById("rec-id").value || undefined,
      name,
      country: document.getElementById("rec-country").value.trim(),
      prep_time: document.getElementById("rec-time").value.trim(),
      servings: parseQuantity(document.getElementById("rec-servings").value) || 4,
      tags: document.getElementById("rec-tags").value.trim(),
      source: document.getElementById("rec-source").value.trim(),
      image_file: document.getElementById("rec-image").value.trim(),
      source_url: document.getElementById("rec-url").value.trim(),
      notes: document.getElementById("rec-notes").value.trim(),
      ingredients_json: ingredients,
      steps_json: steps
    };

    const btn = document.getElementById("btn-save-recipe");
    btn.disabled = true;
    const saved = await postAction("save_recipe", payload);
    btn.disabled = false;
    if (saved) {
      const idx = STATE.recipes.findIndex((r) => String(r.id) === String(saved.id));
      if (idx !== -1) STATE.recipes[idx] = saved;
      else STATE.recipes.push(saved);
      saveLocalData();
      renderAll();
      if (STATE.currentRecipe && String(STATE.currentRecipe.id) === String(saved.id)) {
        STATE.currentRecipe = saved;
        renderRecipeDetail();
      }
      document.getElementById("modal-recipe").classList.add("hidden");
      showToast("Recipe saved");
    }
  });

  document.getElementById("btn-delete-recipe").addEventListener("click", async () => {
    const id = document.getElementById("rec-id").value;
    if (!id || !confirm("Delete this recipe permanently?")) return;
    const btn = document.getElementById("btn-delete-recipe");
    btn.disabled = true;
    const res = await postAction("delete_recipe", { id });
    btn.disabled = false;
    if (res && res.deleted) {
      STATE.recipes = STATE.recipes.filter((r) => String(r.id) !== String(id));
      saveLocalData();
      renderAll();
      document.getElementById("modal-recipe").classList.add("hidden");
      switchView("view-recipes");
      showToast("Recipe deleted");
    }
  });

  // Anotaciones: busqueda, edicion, guardado y borrado
  document.getElementById("annotation-search").addEventListener("input", (e) => {
    STATE.annSearchQuery = e.target.value;
    renderAnnotationsList();
  });

// Acordeon de notas: pulsar titulo despliega/pliega; pulsar Edit abre el modal
  document.getElementById("annotations-list").addEventListener("click", (e) => {
    const editBtn = e.target.closest(".btn-edit-ann");
    if (editBtn) {
      const ann = STATE.annotations.find((a) => String(a.id) === String(editBtn.dataset.id));
      if (ann) openAnnotationModal(ann);
      return;
    }
    const header = e.target.closest(".annotation-header");
    if (header) {
      header.closest(".annotation-card").classList.toggle("expanded");
    }
  });

  // Navegacion por barra alfabetica lateral (clic y deslizamiento tactil)
  const alphaIndex = document.getElementById("alpha-index");
  const alphaBubble = document.getElementById("alpha-bubble");
  let bubbleTimer = null;

  const jumpToLetter = (letter) => {
    if (!letter) return;
    const target = document.querySelector(`#recipes-list .recipe-card[data-letter="${letter}"]`);
    if (target) target.scrollIntoView({ behavior: "auto", block: "start" });
    alphaBubble.textContent = letter;
    alphaBubble.classList.remove("hidden");
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => alphaBubble.classList.add("hidden"), 450);
  };

  alphaIndex.addEventListener("click", (e) => {
    const item = e.target.closest(".alpha-letter");
    if (item) jumpToLetter(item.dataset.letter);
  });

  const handleAlphaTouch = (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    const item = el && el.closest(".alpha-letter");
    if (item) jumpToLetter(item.dataset.letter);
  };

  alphaIndex.addEventListener("touchstart", handleAlphaTouch, { passive: false });
  alphaIndex.addEventListener("touchmove", handleAlphaTouch, { passive: false });
  alphaIndex.addEventListener("touchend", () => {
    clearTimeout(bubbleTimer);
    alphaBubble.classList.add("hidden");
  });

  document.getElementById("btn-save-annotation").addEventListener("click", async () => {
    const title = document.getElementById("ann-title").value.trim();
    const content = document.getElementById("ann-content").value.trim();
    if (!title || !content) {
      showToast("Title and content are required");
      return;
    }

    const payload = {
      id: document.getElementById("ann-id").value || undefined,
      title,
      category: document.getElementById("ann-category").value.trim(),
      content
    };

    const btn = document.getElementById("btn-save-annotation");
    btn.disabled = true;
    const saved = await postAction("save_annotation", payload);
    btn.disabled = false;
    if (saved) {
      const idx = STATE.annotations.findIndex((a) => String(a.id) === String(saved.id));
      if (idx !== -1) STATE.annotations[idx] = saved;
      else STATE.annotations.push(saved);
      saveLocalData();
      renderAnnotationsList();
      document.getElementById("modal-annotation").classList.add("hidden");
      showToast("Note saved");
    }
  });

  document.getElementById("btn-delete-annotation").addEventListener("click", async () => {
    const id = document.getElementById("ann-id").value;
    if (!id || !confirm("Delete this note permanently?")) return;
    const btn = document.getElementById("btn-delete-annotation");
    btn.disabled = true;
    const res = await postAction("delete_annotation", { id });
    btn.disabled = false;
    if (res && res.deleted) {
      STATE.annotations = STATE.annotations.filter((a) => String(a.id) !== String(id));
      saveLocalData();
      renderAnnotationsList();
      document.getElementById("modal-annotation").classList.add("hidden");
      showToast("Note deleted");
    }
  });

  // Guardar configuracion de conexion
  document.getElementById("btn-save-settings").addEventListener("click", () => {
    const url = document.getElementById("setting-url").value.trim();
    const token = document.getElementById("setting-token").value.trim();
    localStorage.setItem("cb_api_url", url);
    localStorage.setItem("cb_api_token", token);
    syncData().then(() => switchView("view-recipes"));
  });
}