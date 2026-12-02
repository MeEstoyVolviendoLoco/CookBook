// Estado global de la aplicacion
const STATE = {
  recipes: [],
  annotations: [],
  activeTag: "all",
  searchQuery: "",
  annSearchQuery: "",
  currentRecipe: null,
  scaleFactor: 1,
  wakeLock: null
};

// Unidades permitidas en el sistema
const UNITS = ["g", "kg", "mL", "L", "uds", "chda", "chda postre", "al gusto"];

// Categorias ordenadas con sus iconos SVG monocromos
const CATEGORIES = [
  { id: "vegetables", label: "Vegetables", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22c4-4 7-8 7-13a7 7 0 10-14 0c0 5 3 9 7 13z"/><path d="M12 9v13"/></svg>' },
  { id: "fruits", label: "Fruits", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="14" r="7"/><path d="M12 7c0-3 2-5 5-5"/><path d="M12 7c-1-2-3-3-5-3"/></svg>' },
  { id: "meat", label: "Meat", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 5c-2.5-2.5-7-1.5-10.5 2S4 15.5 6.5 18s7 1.5 10.5-2 4.5-8.5 2-11z"/><circle cx="14.5" cy="9.5" r="2"/></svg>' },
  { id: "fish", label: "Fish", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6.5 12c2.5-4 7-5 11.5-3 2 1 3 2 4 3-1 1-2 2-4 3-4.5 2-9 1-11.5-3z"/><path d="M6.5 12L2 8.5v7L6.5 12z"/><circle cx="17" cy="11.5" r="1"/></svg>' },
  { id: "dairy", label: "Dairy & Eggs", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3C8.5 3 6 9 6 14a6 6 0 0012 0c0-5-2.5-11-6-11z"/></svg>' },
  { id: "pantry", label: "Pantry", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="6" width="14" height="15" rx="2"/><path d="M8 6V3h8v3M9 12h6"/></svg>' },
  { id: "liquids", label: "Liquids & Oils", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 11-11.31 0z"/></svg>' },
  { id: "spices", label: "Spices", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z"/></svg>' },
  { id: "other", label: "Other", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>' }
];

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
    setSyncBadge("Offline", false);
    showToast("Offline mode: using local cache");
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

// Genera los chips de etiquetas unicas disponibles en las recetas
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
  container.innerHTML = tags.map((tag) => `
    <button class="tag-chip ${STATE.activeTag === tag ? "active" : ""}" data-tag="${tag}">
      ${tag === "all" ? "All" : tag}
    </button>
  `).join("");
}

// Filtra y renderiza el listado de recetas
function renderRecipesList() {
  const container = document.getElementById("recipes-list");
  const q = normalizeText(STATE.searchQuery);

  const filtered = STATE.recipes.filter((r) => {
    if (STATE.activeTag !== "all") {
      const rTags = String(r.tags || "").split(",").map((t) => normalizeText(t.trim()));
      if (!rTags.includes(normalizeText(STATE.activeTag))) return false;
    }
    if (!q) return true;

    const inMeta = normalizeText(`${r.name} ${r.country} ${r.tags} ${r.source}`).includes(q);
    if (inMeta) return true;

    const ingredients = safeJsonParse(r.ingredients_json, []);
    return ingredients.some((ing) => normalizeText(ing.name).includes(q));
  });

  if (filtered.length === 0) {
    container.innerHTML = `<p class="hint-text" style="text-align:center;padding:32px 0;">No recipes found.</p>`;
    return;
  }

  container.innerHTML = filtered.map((r) => {
    const imgSrc = r.image_file ? `./images/${r.image_file}` : PLACEHOLDER_IMG;
    const tagsHtml = String(r.tags || "").split(",").filter((t) => t.trim()).map((t) =>
      `<span class="mini-tag">${t.trim()}</span>`
    ).join("");
    const metaParts = [r.country, r.prep_time ? `${r.prep_time} min` : ""].filter(Boolean).join(" • ");

    return `
      <article class="recipe-card" data-id="${r.id}">
        <img class="recipe-thumb" src="${imgSrc}" onerror="this.src='${PLACEHOLDER_IMG}'" alt="${r.name}">
        <div class="recipe-card-body">
          <div class="recipe-card-title">${r.name}</div>
          <div class="recipe-card-meta">${metaParts || "No metadata"}</div>
          <div class="card-tags">${tagsHtml}</div>
        </div>
      </article>
    `;
  }).join("");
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

// Renderiza el contenido completo del detalle de receta aplicando la escala actual
function renderRecipeDetail() {
  const r = STATE.currentRecipe;
  if (!r) return;

  const imgEl = document.getElementById("detail-image");
  imgEl.src = r.image_file ? `./images/${r.image_file}` : PLACEHOLDER_IMG;
  imgEl.onerror = () => { imgEl.src = PLACEHOLDER_IMG; };

  document.getElementById("detail-name").textContent = r.name;
  const metaParts = [r.country, r.prep_time ? `${r.prep_time} min` : ""].filter(Boolean);
  document.getElementById("detail-meta").textContent = metaParts.join(" • ");

  document.getElementById("detail-tags").innerHTML = String(r.tags || "")
    .split(",").filter((t) => t.trim())
    .map((t) => `<span class="mini-tag">${t.trim()}</span>`).join("");

  const sourceEl = document.getElementById("detail-source");
  if (r.source || r.source_url) {
    const label = r.source || "Original link";
    sourceEl.innerHTML = r.source_url
      ? `Source: <a href="${r.source_url}" target="_blank" rel="noopener">${label}</a>`
      : `Source: ${label}`;
  } else {
    sourceEl.innerHTML = "";
  }

  const baseServings = Number(r.servings) || 1;
  document.getElementById("input-servings").value = formatDecimal(baseServings * STATE.scaleFactor);
  document.getElementById("btn-scale-reset").classList.toggle("hidden", STATE.scaleFactor === 1);

  // Ordena los ingredientes segun el orden fijo de categorias
  const ingredients = safeJsonParse(r.ingredients_json, []);
  const catOrder = CATEGORIES.map((c) => c.id);
  const sorted = [...ingredients].sort((a, b) => {
    const ia = catOrder.indexOf(a.category || "other");
    const ib = catOrder.indexOf(b.category || "other");
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const ingContainer = document.getElementById("detail-ingredients");
  ingContainer.innerHTML = sorted.map((ing, idx) => {
    const cat = CATEGORIES.find((c) => c.id === ing.category) || CATEGORIES[CATEGORIES.length - 1];
    const scaled = getScaledDisplay(ing.quantity, ing.unit, STATE.scaleFactor);
    const isScalable = scaled.value !== null;

    return `
      <div class="ingredient-row">
        <input type="checkbox" class="ing-check" aria-label="Check ingredient">
        <span class="ing-icon" title="${cat.label}">${cat.icon}</span>
        <button class="ing-qty-btn" data-idx="${idx}" data-base="${ing.quantity}" data-unit="${ing.unit}" data-disp-unit="${scaled.unit}" ${isScalable ? "" : "disabled"}>
          ${scaled.text}
        </button>
        <span class="ing-name">${ing.name}</span>
      </div>
    `;
  }).join("");

  const steps = safeJsonParse(r.steps_json, []);
  document.getElementById("detail-steps").innerHTML = steps.map((s) => `<li>${s}</li>`).join("");

  const notesBlock = document.getElementById("detail-notes-block");
  if (r.notes && String(r.notes).trim()) {
    notesBlock.classList.remove("hidden");
    document.getElementById("detail-notes").textContent = r.notes;
  } else {
    notesBlock.classList.add("hidden");
  }
}

// Renderiza la lista de anotaciones generales filtrada
function renderAnnotationsList() {
  const container = document.getElementById("annotations-list");
  const q = normalizeText(STATE.annSearchQuery);

  const filtered = STATE.annotations.filter((a) =>
    !q || normalizeText(`${a.title} ${a.category} ${a.content}`).includes(q)
  );

  if (filtered.length === 0) {
    container.innerHTML = `<p class="hint-text" style="text-align:center;padding:32px 0;">No notes yet.</p>`;
    return;
  }

  container.innerHTML = filtered.map((a) => `
    <article class="annotation-card" data-id="${a.id}">
      <div class="annotation-header">
        <strong>${a.title}</strong>
        ${a.category ? `<span class="mini-tag">${a.category}</span>` : ""}
      </div>
      <div class="annotation-body">${a.content}</div>
    </article>
  `).join("");
}

// Cambia entre las vistas principales de la interfaz
function switchView(viewId, title = "CookBook") {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  document.getElementById(viewId).classList.remove("hidden");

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
  document.getElementById("rec-steps").value = steps.join("\n");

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
    STATE.activeTag = chip.dataset.tag;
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

  document.getElementById("btn-servings-minus").addEventListener("click", () => {
    const base = Number(STATE.currentRecipe.servings) || 1;
    const current = base * STATE.scaleFactor;
    if (current > 1) {
      STATE.scaleFactor = (current - 1) / base;
      renderRecipeDetail();
    }
  });

  document.getElementById("btn-servings-plus").addEventListener("click", () => {
    const base = Number(STATE.currentRecipe.servings) || 1;
    const current = base * STATE.scaleFactor;
    STATE.scaleFactor = (current + 1) / base;
    renderRecipeDetail();
  });

  document.getElementById("input-servings").addEventListener("change", (e) => {
    const val = parseQuantity(e.target.value);
    const base = Number(STATE.currentRecipe.servings) || 1;
    if (val && val > 0) {
      STATE.scaleFactor = val / base;
      renderRecipeDetail();
    }
  });

  document.getElementById("btn-scale-reset").addEventListener("click", () => {
    STATE.scaleFactor = 1;
    renderRecipeDetail();
  });

  // Escalado dinamico al pulsar cualquier cantidad de ingrediente y tachado con checkbox
  document.getElementById("detail-ingredients").addEventListener("click", (e) => {
    if (e.target.classList.contains("ing-check")) {
      e.target.closest(".ingredient-row").classList.toggle("checked", e.target.checked);
      return;
    }
    const qtyBtn = e.target.closest(".ing-qty-btn");
    if (!qtyBtn || qtyBtn.disabled) return;

    const baseQty = parseFloat(qtyBtn.dataset.base);
    const baseUnit = qtyBtn.dataset.unit;
    const dispUnit = qtyBtn.dataset.dispUnit;
    const userInput = prompt(`Enter new quantity in ${dispUnit} (decimals or fractions like 1/2):`);
    let newQty = parseQuantity(userInput);
    if (!newQty || newQty <= 0) return;

    // Ajusta si la unidad mostrada fue auto-convertida respecto a la unidad base
    if (baseUnit === "g" && dispUnit === "kg") newQty *= 1000;
    if (baseUnit === "kg" && dispUnit === "g") newQty /= 1000;
    if (baseUnit === "mL" && dispUnit === "L") newQty *= 1000;
    if (baseUnit === "L" && dispUnit === "mL") newQty /= 1000;

    STATE.scaleFactor = newQty / baseQty;
    renderRecipeDetail();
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
      .split("\n").map((s) => s.trim()).filter(Boolean);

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

    const saved = await postAction("save_recipe", payload);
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
    const res = await postAction("delete_recipe", { id });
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

  document.getElementById("annotations-list").addEventListener("click", (e) => {
    const card = e.target.closest(".annotation-card");
    if (!card) return;
    const ann = STATE.annotations.find((a) => String(a.id) === String(card.dataset.id));
    if (ann) openAnnotationModal(ann);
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

    const saved = await postAction("save_annotation", payload);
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
    const res = await postAction("delete_annotation", { id });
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