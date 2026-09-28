const PAGE_LABELS = {
  overview: "Overview",
  cocktails: "Cocktails",
  stock: "Stock",
  manual: "Manual & Export",
  search: "Search"
};

const state = {
  currentPage: "overview",
  drawerOpen: false,
  inventoryDataset: emptyInventoryDataset(),
  inventoryCatalog: emptyInventoryCatalog(),
  recipes: [],
  recipeCategories: [],
  recipeSearch: "",
  recipeCategoryFilter: "all",
  preview: null,
  previewSearch: "",
  previewPage: 1,
  previewView: "cards",
  stockDate: "",
  stockLocation: "all",
  stockCategory: "all",
  stockSearch: "",
  exportDate: "",
  searchQuery: "",
  searchDate: "all",
  searchScope: "all"
};

const drawer = document.querySelector("#drawer");
const drawerToggleButton = document.querySelector("#drawer-toggle");
const drawerBackdrop = document.querySelector("#drawer-backdrop");
const activePageLabel = document.querySelector("#active-page-label");
const pageNodes = document.querySelectorAll(".page");
const navButtons = document.querySelectorAll("[data-nav]");

const topExportButton = document.querySelector("#top-export");
const loadSampleButton = document.querySelector("#load-sample");
const resetDataButton = document.querySelector("#reset-data");
const manualExportButton = document.querySelector("#manual-export");
const exportDateFilter = document.querySelector("#export-date-filter");

const overviewStatsNode = document.querySelector("#overview-stats");
const overviewStockNode = document.querySelector("#overview-stock");
const overviewRecipesNode = document.querySelector("#overview-recipes");

const uploadForm = document.querySelector("#upload-form");
const workbookInput = document.querySelector("#workbook");
const previewButton = document.querySelector("#preview-button");
const confirmButton = document.querySelector("#confirm-button");
const statusNode = document.querySelector("#status");
const summaryEmptyNode = document.querySelector("#summary-empty");
const summaryNode = document.querySelector("#summary");
const confirmActionsNode = document.querySelector("#confirm-actions");
const previewSearchInput = document.querySelector("#preview-search");
const rowsEmptyNode = document.querySelector("#rows-empty");
const rowsNode = document.querySelector("#rows");

const manualEntryForm = document.querySelector("#manual-entry-form");
const manualStatusNode = document.querySelector("#manual-status");
const manualDateInput = document.querySelector("#manual-date");
const manualLocationInput = document.querySelector("#manual-location");
const manualProductInput = document.querySelector("#manual-product");
const manualCategoryInput = document.querySelector("#manual-category");
const manualUnitInput = document.querySelector("#manual-unit");
const manualItemMetaNode = document.querySelector("#manual-item-meta");

const recipeForm = document.querySelector("#recipe-form");
const recipeIdInput = document.querySelector("#recipe-id");
const recipeNameInput = document.querySelector("#recipe-name");
const recipeCategoryInput = document.querySelector("#recipe-category");
const recipeGlassInput = document.querySelector("#recipe-glass");
const recipeGarnishInput = document.querySelector("#recipe-garnish");
const recipeIngredientsInput = document.querySelector("#recipe-ingredients");
const recipeMethodInput = document.querySelector("#recipe-method");
const recipeNotesInput = document.querySelector("#recipe-notes");
const recipeFormTitle = document.querySelector("#recipe-form-title");
const recipeSaveButton = document.querySelector("#recipe-save");
const recipeCancelButton = document.querySelector("#recipe-cancel");
const recipeStatusNode = document.querySelector("#recipe-status");
const recipeSearchInput = document.querySelector("#recipe-search");
const recipeCategoriesNode = document.querySelector("#recipe-categories");
const recipesNode = document.querySelector("#recipes");
const recipesEmptyNode = document.querySelector("#recipes-empty");

const stockDateFilter = document.querySelector("#stock-date-filter");
const stockLocationFilter = document.querySelector("#stock-location-filter");
const stockCategoryFilter = document.querySelector("#stock-category-filter");
const stockSearchInput = document.querySelector("#stock-search");
const stockStatsNode = document.querySelector("#stock-stats");
const stockCategorySummaryNode = document.querySelector("#stock-category-summary");
const stockTableNode = document.querySelector("#stock-table");
const stockEditForm = document.querySelector("#stock-edit-form");
const stockRecordIdInput = document.querySelector("#stock-record-id");
const stockEditDateInput = document.querySelector("#stock-edit-date");
const stockEditLocationInput = document.querySelector("#stock-edit-location");
const stockEditCategoryInput = document.querySelector("#stock-edit-category");
const stockEditQuantityInput = document.querySelector("#stock-edit-quantity");
const stockEditProductInput = document.querySelector("#stock-edit-product");
const stockEditUnitInput = document.querySelector("#stock-edit-unit");
const stockFormTitle = document.querySelector("#stock-form-title");
const stockSaveButton = document.querySelector("#stock-save");
const stockCancelButton = document.querySelector("#stock-cancel");
const stockStatusNode = document.querySelector("#stock-status");

const globalSearchInput = document.querySelector("#global-search");
const searchDateFilter = document.querySelector("#search-date-filter");
const searchScopeFilter = document.querySelector("#search-scope-filter");
const searchResultsNode = document.querySelector("#search-results");
const locationOptionsNode = document.querySelector("#location-options");
const categoryOptionsNode = document.querySelector("#category-options");
const manualProductOptionsNode = document.querySelector("#manual-product-options");

manualDateInput.value = getTodayIsoDate();
manualLocationInput.value = "O Club Bar";
manualUnitInput.value = "BTL";
stockEditDateInput.value = getTodayIsoDate();
stockEditUnitInput.value = "BTL";

drawerToggleButton.addEventListener("click", () => {
  setDrawerOpen(!state.drawerOpen);
});

drawerBackdrop.addEventListener("click", () => {
  setDrawerOpen(false);
});

document.addEventListener("click", handleDocumentClick);

previewSearchInput.addEventListener("input", (event) => {
  state.previewSearch = event.target.value.trim().toLowerCase();
  state.previewPage = 1;
  renderPreviewRows();
});

recipeSearchInput.addEventListener("input", (event) => {
  state.recipeSearch = event.target.value.trim().toLowerCase();
  renderRecipeLibrary();
});

stockSearchInput.addEventListener("input", (event) => {
  state.stockSearch = event.target.value.trim().toLowerCase();
  renderStockPage();
});

stockDateFilter.addEventListener("change", (event) => {
  state.stockDate = event.target.value;
  if (!stockRecordIdInput.value) {
    stockEditDateInput.value = state.stockDate || getTodayIsoDate();
  }
  renderStockPage();
});

stockLocationFilter.addEventListener("change", (event) => {
  state.stockLocation = event.target.value;
  renderStockPage();
});

stockCategoryFilter.addEventListener("change", (event) => {
  state.stockCategory = event.target.value;
  renderStockPage();
});

exportDateFilter.addEventListener("change", (event) => {
  state.exportDate = event.target.value;
  renderExportControls();
});

manualCategoryInput.addEventListener("input", () => {
  syncManualProductDetails();
});

manualCategoryInput.addEventListener("change", () => {
  syncManualProductDetails();
});

manualProductInput.addEventListener("input", () => {
  syncManualProductDetails();
});

manualProductInput.addEventListener("change", () => {
  syncManualProductDetails(true);
});

stockEditCategoryInput.addEventListener("change", () => {
  syncStockProductDetails(true);
});

stockEditProductInput.addEventListener("change", () => {
  syncStockProductDetails();
});

globalSearchInput.addEventListener("input", (event) => {
  state.searchQuery = event.target.value.trim().toLowerCase();
  renderSearchResults();
});

searchDateFilter.addEventListener("change", (event) => {
  state.searchDate = event.target.value;
  renderSearchResults();
});

searchScopeFilter.addEventListener("change", (event) => {
  state.searchScope = event.target.value;
  renderSearchResults();
});

uploadForm.addEventListener("submit", handlePreviewSubmit);
confirmButton.addEventListener("click", handleConfirmImport);
manualEntryForm.addEventListener("submit", handleManualEntrySubmit);
recipeForm.addEventListener("submit", handleRecipeSubmit);
recipeCancelButton.addEventListener("click", resetRecipeForm);
stockEditForm.addEventListener("submit", handleStockSubmit);
stockCancelButton.addEventListener("click", resetStockForm);
topExportButton.addEventListener("click", downloadWorkbook);
manualExportButton.addEventListener("click", downloadWorkbook);

loadSampleButton.addEventListener("click", () => {
  setStatus("Sample workbook path: C:\\Users\\Admin\\OneDrive - Notre Dame University-Louaize\\O_beirut jarde mark.xlsx");
});

resetDataButton.addEventListener("click", handleResetData);

// The script sits at the end of <body>, so the DOM is ready. Start fetching
// data right away instead of waiting for images to finish loading.
startApp();

async function startApp() {
  const dataRequests = [loadInventoryDataset(), loadInventoryCatalog(), loadRecipes()];
  renderShell();
  renderOverview();
  renderRecipeFormState();
  renderRecipeLibrary();
  renderStockControls();
  renderExportControls();
  renderStockFormState();
  renderStockPage();
  renderSearchControls();
  renderSearchResults();
  renderPreview();
  await Promise.all(dataRequests);
}

async function handleDocumentClick(event) {
  const navButton = event.target.closest("[data-nav]");
  if (navButton) {
    setPage(navButton.dataset.nav);
    return;
  }

  const goPageButton = event.target.closest("[data-go-page]");
  if (goPageButton) {
    setPage(goPageButton.dataset.goPage);
    return;
  }

  const categoryButton = event.target.closest("[data-filter-recipe-category]");
  if (categoryButton) {
    state.recipeCategoryFilter = categoryButton.dataset.filterRecipeCategory || "all";
    renderRecipeLibrary();
    return;
  }

  const previewViewButton = event.target.closest("[data-preview-view]");
  if (previewViewButton) {
    state.previewView = previewViewButton.dataset.previewView || "cards";
    state.previewPage = 1;
    renderPreviewRows();
    return;
  }

  const previewPageButton = event.target.closest("[data-page-action]");
  if (previewPageButton && state.preview) {
    const filteredRows = getFilteredPreviewRows();
    const pageSize = state.previewView === "cards" ? 24 : 30;
    const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));

    if (previewPageButton.dataset.pageAction === "prev" && state.previewPage > 1) {
      state.previewPage -= 1;
    }
    if (previewPageButton.dataset.pageAction === "next" && state.previewPage < totalPages) {
      state.previewPage += 1;
    }

    renderPreviewRows();
    return;
  }

  const editRecipeButton = event.target.closest("[data-edit-recipe]");
  if (editRecipeButton) {
    startRecipeEdit(editRecipeButton.dataset.editRecipe);
    return;
  }

  const deleteRecipeButton = event.target.closest("[data-delete-recipe]");
  if (deleteRecipeButton) {
    await deleteRecipe(deleteRecipeButton.dataset.deleteRecipe);
    return;
  }

  const editStockButton = event.target.closest("[data-edit-stock]");
  if (editStockButton) {
    startStockEdit(editStockButton.dataset.editStock);
    return;
  }

  const deleteStockButton = event.target.closest("[data-delete-stock]");
  if (deleteStockButton) {
    await deleteStockRecord(deleteStockButton.dataset.deleteStock);
    return;
  }

  const searchRecordButton = event.target.closest("[data-search-record]");
  if (searchRecordButton) {
    startStockEdit(searchRecordButton.dataset.searchRecord);
    return;
  }

  const searchRecipeButton = event.target.closest("[data-search-recipe]");
  if (searchRecipeButton) {
    startRecipeEdit(searchRecipeButton.dataset.searchRecipe);
  }
}

function setPage(page) {
  state.currentPage = PAGE_LABELS[page] ? page : "overview";
  setDrawerOpen(false);
  renderShell();
}

function setDrawerOpen(isOpen) {
  state.drawerOpen = Boolean(isOpen);
  renderShell();
}

function renderShell() {
  drawer.classList.toggle("is-open", state.drawerOpen);
  drawerBackdrop.classList.toggle("hidden", !state.drawerOpen);
  activePageLabel.textContent = PAGE_LABELS[state.currentPage] || PAGE_LABELS.overview;
  navButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.nav === state.currentPage);
  });
  pageNodes.forEach((page) => {
    page.classList.toggle("hidden", page.id !== `page-${state.currentPage}`);
  });
}

async function loadInventoryDataset() {
  try {
    applyInventoryDataset(await requestJson("/api/inventory/all"));
  } catch (error) {
    setStatus(error.message || "Could not load inventory.", true);
  }
}

// Save endpoints already return the updated dataset, so use it directly
// instead of downloading the whole inventory again.
async function refreshInventoryFrom(result) {
  if (result && result.inventoryDataset) {
    applyInventoryDataset(result.inventoryDataset);
    return;
  }
  await loadInventoryDataset();
}

function applyInventoryDataset(payload) {
  state.inventoryDataset = { ...emptyInventoryDataset(), ...payload };
  syncInventoryDefaults();
  updateManualHints();
  renderOverview();
  renderStockControls();
  renderExportControls();
  renderStockPage();
  renderSearchControls();
  renderSearchResults();
}

async function loadInventoryCatalog() {
  try {
    const payload = await requestJson("/api/inventory/catalog");
    state.inventoryCatalog = { ...emptyInventoryCatalog(), ...payload };
    syncInventoryDefaults();
    updateManualHints();
    syncManualProductDetails();
    syncStockProductDetails();
  } catch (error) {
    setManualStatus(error.message || "Could not load the item catalog.", true);
  }
}

async function loadRecipes() {
  try {
    const payload = await requestJson("/api/recipes");
    state.recipes = Array.isArray(payload.recipes) ? payload.recipes : [];
    state.recipeCategories = Array.isArray(payload.categories) ? payload.categories : [];
    if (
      state.recipeCategoryFilter !== "all" &&
      !state.recipeCategories.includes(state.recipeCategoryFilter)
    ) {
      state.recipeCategoryFilter = "all";
    }
    renderRecipeLibrary();
    renderOverview();
    renderSearchResults();
  } catch (error) {
    setRecipeStatus(error.message || "Could not load cocktails.", true);
  }
}

function syncInventoryDefaults() {
  const latestDate = state.inventoryDataset.latestDate || "";

  if (!state.stockDate || !state.inventoryDataset.availableDates.includes(state.stockDate)) {
    state.stockDate = latestDate;
  }

  if (!state.exportDate || !state.inventoryDataset.availableDates.includes(state.exportDate)) {
    state.exportDate = latestDate;
  }

  if (state.searchDate !== "all" && !state.inventoryDataset.availableDates.includes(state.searchDate)) {
    state.searchDate = "all";
  }

  if (!isIsoDate(manualDateInput.value)) {
    manualDateInput.value = latestDate || getTodayIsoDate();
  }

  if (!stockRecordIdInput.value) {
    stockEditDateInput.value = state.stockDate || latestDate || getTodayIsoDate();
  }

  if (!manualUnitInput.value) {
    manualUnitInput.value = "BTL";
  }

  if (!manualLocationInput.value) {
    manualLocationInput.value = state.inventoryCatalog.defaultLocation || "O Club Bar";
  }

  if (!stockEditUnitInput.value) {
    stockEditUnitInput.value = "BTL";
  }
}

function renderOverview() {
  const currentView = buildInventoryView(state.inventoryDataset, state.inventoryDataset.latestDate);
  const totalVisibleQuantity = currentView.records.reduce((sum, record) => sum + Number(record.quantity || 0), 0);
  const categoriesCount = new Set(currentView.records.map((record) => record.category || "Uncategorized")).size;

  overviewStatsNode.innerHTML = `
    ${renderStatCard(currentView.activeDate || "No date yet", "latest date")}
    ${renderStatCard(String(currentView.records.length), "rows on latest date")}
    ${renderStatCard(formatQty(totalVisibleQuantity), "bottles on latest date")}
    ${renderStatCard(String(state.recipes.length), "saved cocktails")}
    ${renderStatCard(String(categoriesCount), "stock categories")}
    ${renderStatCard(String(state.inventoryDataset.sessionCount || 0), "saved sessions")}
  `;

  if (!currentView.records.length) {
    overviewStockNode.innerHTML = `<div class="empty-state">No stock data saved yet.</div>`;
  } else {
    const rows = currentView.records
      .slice()
      .sort((a, b) => Number(b.quantity || 0) - Number(a.quantity || 0))
      .slice(0, 8);
    overviewStockNode.innerHTML = `
      <div class="table-wrap">
        <table class="sheet-table compact-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>Location</th>
              <th>Qty</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((row) => `
              <tr>
                <td>${escapeHtml(row.productName)}</td>
                <td>${escapeHtml(row.category || "Uncategorized")}</td>
                <td>${escapeHtml(row.location)}</td>
                <td>${escapeHtml(formatQty(row.quantity))}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  if (!state.recipes.length) {
    overviewRecipesNode.innerHTML = `<div class="empty-state">No cocktails saved yet.</div>`;
    return;
  }

  overviewRecipesNode.innerHTML = `
    <div class="recipe-card-grid compact-grid">
      ${state.recipes.slice(0, 4).map((recipe) => `
        <article class="recipe-card compact-card">
          <div class="recipe-card-head">
            <div>
              <h4>${escapeHtml(recipe.name)}</h4>
              <div class="chip-row">
                ${recipe.category ? `<span class="chip">${escapeHtml(recipe.category)}</span>` : ""}
                ${recipe.glass ? `<span class="chip">${escapeHtml(recipe.glass)}</span>` : ""}
              </div>
            </div>
            <button class="ghost" type="button" data-edit-recipe="${escapeHtml(recipe.id)}">Edit</button>
          </div>
          <p class="muted-copy">${escapeHtml(recipe.method || "")}</p>
        </article>
      `).join("")}
    </div>
  `;
}

function renderRecipeLibrary() {
  renderRecipeCategories();

  const visibleRecipes = getVisibleRecipes();
  if (!visibleRecipes.length) {
    recipesEmptyNode.classList.remove("hidden");
    recipesEmptyNode.textContent = state.recipes.length
      ? "No cocktails match the current search."
      : "No cocktails saved yet.";
    recipesNode.innerHTML = "";
    return;
  }

  recipesEmptyNode.classList.add("hidden");
  recipesNode.innerHTML = `
    <div class="recipe-card-grid">
      ${visibleRecipes.map((recipe) => renderRecipeCard(recipe)).join("")}
    </div>
  `;
}

function renderRecipeCategories() {
  const categories = ["all", ...state.recipeCategories];

  recipeCategoriesNode.innerHTML = categories.map((category) => {
    const label = category === "all" ? "All Categories" : category;
    const isActive = state.recipeCategoryFilter === category;
    return `
      <button
        class="${isActive ? "chip-button is-active" : "chip-button"}"
        type="button"
        data-filter-recipe-category="${escapeHtml(category)}"
      >
        ${escapeHtml(label)}
      </button>
    `;
  }).join("");
}

function getVisibleRecipes() {
  return state.recipes.filter((recipe) => {
    if (
      state.recipeCategoryFilter !== "all" &&
      normalizeSearchValue(recipe.category) !== normalizeSearchValue(state.recipeCategoryFilter)
    ) {
      return false;
    }

    if (!state.recipeSearch) {
      return true;
    }

    return recipeMatchesSearch(recipe, state.recipeSearch);
  });
}

function renderRecipeCard(recipe) {
  return `
    <article class="recipe-card">
      <div class="recipe-card-head">
        <div>
          <h4>${escapeHtml(recipe.name)}</h4>
          <div class="chip-row">
            ${recipe.category ? `<span class="chip">${escapeHtml(recipe.category)}</span>` : ""}
            ${recipe.glass ? `<span class="chip">${escapeHtml(recipe.glass)}</span>` : ""}
            ${recipe.garnish ? `<span class="chip">${escapeHtml(recipe.garnish)}</span>` : ""}
          </div>
        </div>
        <div class="table-actions">
          <button class="ghost" type="button" data-edit-recipe="${escapeHtml(recipe.id)}">Edit</button>
          <button class="ghost danger-ghost" type="button" data-delete-recipe="${escapeHtml(recipe.id)}">Delete</button>
        </div>
      </div>

      <div class="recipe-block">
        <h5>Ingredients</h5>
        <ul class="recipe-list">
          ${recipe.ingredients.map((item) => `
            <li>${escapeHtml(item.item)}${item.amount ? ` - ${escapeHtml(item.amount)}` : ""}</li>
          `).join("")}
        </ul>
      </div>

      <div class="recipe-block">
        <h5>How To Make It</h5>
        <p>${escapeHtml(recipe.method || "").replaceAll("\n", "<br />")}</p>
      </div>

      ${recipe.notes ? `
        <div class="recipe-block">
          <h5>Notes</h5>
          <p>${escapeHtml(recipe.notes).replaceAll("\n", "<br />")}</p>
        </div>
      ` : ""}
    </article>
  `;
}

function renderRecipeFormState() {
  const isEditing = Boolean(recipeIdInput.value);
  recipeFormTitle.textContent = isEditing ? "Edit Cocktail" : "Add Cocktail";
  recipeSaveButton.textContent = isEditing ? "Update Cocktail" : "Save Cocktail";
  recipeCancelButton.classList.toggle("hidden", !isEditing);
}

function startRecipeEdit(recipeId) {
  const recipe = state.recipes.find((item) => item.id === recipeId);
  if (!recipe) {
    return;
  }

  setPage("cocktails");
  recipeIdInput.value = recipe.id;
  recipeNameInput.value = recipe.name || "";
  recipeCategoryInput.value = recipe.category || "";
  recipeGlassInput.value = recipe.glass || "";
  recipeGarnishInput.value = recipe.garnish || "";
  recipeIngredientsInput.value = recipe.ingredients
    .map((item) => `${item.item}${item.amount ? ` - ${item.amount}` : ""}`)
    .join("\n");
  recipeMethodInput.value = recipe.method || "";
  recipeNotesInput.value = recipe.notes || "";
  renderRecipeFormState();
  setRecipeStatus(`Editing ${recipe.name}.`);
}

function resetRecipeForm() {
  recipeForm.reset();
  recipeIdInput.value = "";
  renderRecipeFormState();
}

async function handleRecipeSubmit(event) {
  event.preventDefault();
  const recipeId = recipeIdInput.value.trim();
  const payload = Object.fromEntries(new FormData(recipeForm).entries());
  const url = recipeId ? `/api/recipes/${encodeURIComponent(recipeId)}` : "/api/recipes";
  const method = recipeId ? "PUT" : "POST";

  recipeSaveButton.disabled = true;
  setRecipeStatus(recipeId ? "Updating cocktail..." : "Saving cocktail...");

  try {
    await requestJson(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    await loadRecipes();
    resetRecipeForm();
    setRecipeStatus(recipeId ? "Cocktail updated." : "Cocktail saved.");
  } catch (error) {
    setRecipeStatus(error.message, true);
  } finally {
    recipeSaveButton.disabled = false;
  }
}

async function deleteRecipe(recipeId) {
  const recipe = state.recipes.find((item) => item.id === recipeId);
  if (!recipe) {
    return;
  }

  const confirmed = window.confirm(`Delete "${recipe.name}" from the cocktail library?`);
  if (!confirmed) {
    return;
  }

  try {
    await requestJson(`/api/recipes/${encodeURIComponent(recipeId)}`, { method: "DELETE" });
    if (recipeIdInput.value === recipeId) {
      resetRecipeForm();
    }
    await loadRecipes();
    setRecipeStatus("Cocktail deleted.");
  } catch (error) {
    setRecipeStatus(error.message, true);
  }
}

function renderStockControls() {
  const dates = state.inventoryDataset.availableDates;
  if (!state.stockDate || !dates.includes(state.stockDate)) {
    state.stockDate = state.inventoryDataset.latestDate || "";
  }

  const locations = ["all", ...state.inventoryDataset.allLocations];
  const categories = ["all", ...state.inventoryDataset.allCategories];

  if (!locations.includes(state.stockLocation)) {
    state.stockLocation = "all";
  }

  if (!categories.includes(state.stockCategory)) {
    state.stockCategory = "all";
  }

  stockDateFilter.innerHTML = dates.length
    ? dates.map((date) => `<option value="${escapeHtml(date)}">${escapeHtml(date)}</option>`).join("")
    : `<option value="">No saved dates</option>`;
  stockDateFilter.value = state.stockDate || "";

  stockLocationFilter.innerHTML = locations.map((location) => `
    <option value="${escapeHtml(location)}">${escapeHtml(location === "all" ? "All Locations" : location)}</option>
  `).join("");
  stockLocationFilter.value = state.stockLocation;

  stockCategoryFilter.innerHTML = categories.map((category) => `
    <option value="${escapeHtml(category)}">${escapeHtml(category === "all" ? "All Categories" : category)}</option>
  `).join("");
  stockCategoryFilter.value = state.stockCategory;
}

function renderExportControls() {
  const dates = state.inventoryDataset.availableDates;
  const hasDates = dates.length > 0;

  if (!hasDates) {
    state.exportDate = "";
  } else if (!state.exportDate || !dates.includes(state.exportDate)) {
    state.exportDate = state.inventoryDataset.latestDate || dates[0];
  }

  exportDateFilter.innerHTML = hasDates
    ? dates.map((date) => `<option value="${escapeHtml(date)}">${escapeHtml(date)}</option>`).join("")
    : `<option value="">No saved dates</option>`;
  exportDateFilter.value = state.exportDate || "";
  exportDateFilter.disabled = !hasDates;
  topExportButton.disabled = !hasDates;
  manualExportButton.disabled = !hasDates;
}

function renderStockPage() {
  const activeDate = state.stockDate || state.inventoryDataset.latestDate || "";
  const visibleRecords = getFilteredStockRecords();
  const activeDateRecords = getRecordsForDate(activeDate);
  const visibleQuantity = visibleRecords.reduce((sum, record) => sum + Number(record.quantity || 0), 0);
  const visibleCategories = new Set(visibleRecords.map((record) => record.category || "Uncategorized")).size;

  stockStatsNode.innerHTML = `
    ${renderStatCard(activeDate || "No date yet", "active inventory date")}
    ${renderStatCard(String(activeDateRecords.length), "rows on selected date")}
    ${renderStatCard(String(visibleRecords.length), "rows after filters")}
    ${renderStatCard(formatQty(visibleQuantity), "visible bottles")}
    ${renderStatCard(String(visibleCategories), "visible categories")}
    ${renderStatCard(String(new Set(visibleRecords.map((record) => record.location)).size), "visible locations")}
  `;

  renderStockCategorySummary(visibleRecords);
  renderStockTable(visibleRecords, activeDate);
}

function renderStockCategorySummary(records) {
  if (!records.length) {
    stockCategorySummaryNode.innerHTML = `<div class="empty-state">No stock rows match the current filters.</div>`;
    return;
  }

  const groups = groupByCategory(records);
  stockCategorySummaryNode.innerHTML = `
    <div class="category-summary-grid">
      ${Object.entries(groups)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([category, items]) => {
          const total = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
          return `
            <article class="mini-stat-card">
              <h4>${escapeHtml(category)}</h4>
              <p>${items.length} rows</p>
              <strong>${escapeHtml(formatQty(total))} BTL</strong>
            </article>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderStockTable(records, activeDate) {
  if (!records.length) {
    stockTableNode.innerHTML = `<div class="empty-state">No stock rows found for ${escapeHtml(activeDate || "the selected filters")}.</div>`;
    return;
  }

  stockTableNode.innerHTML = `
    <p class="muted-copy">${records.length} stock rows shown for ${escapeHtml(activeDate || "the latest date")}.</p>
    <div class="table-wrap">
      <table class="sheet-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Category</th>
            <th>Product</th>
            <th>Location</th>
            <th>Qty</th>
            <th>Unit</th>
            <th>Source</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${records.map((record) => `
            <tr>
              <td>${escapeHtml(record.inventoryDate)}</td>
              <td>${escapeHtml(record.category || "Uncategorized")}</td>
              <td>${escapeHtml(record.productName)}</td>
              <td>${escapeHtml(record.location)}</td>
              <td>${escapeHtml(formatQty(record.quantity))}</td>
              <td>${escapeHtml(record.unit || "BTL")}</td>
              <td>${escapeHtml(record.sourceSheet || "Manual Entry")}</td>
              <td>
                <div class="table-actions">
                  <button class="ghost table-button" type="button" data-edit-stock="${escapeHtml(record.id)}">Edit</button>
                  <button class="ghost danger-ghost table-button" type="button" data-delete-stock="${escapeHtml(record.id)}">Delete</button>
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function getRecordsForDate(inventoryDate) {
  if (!inventoryDate) {
    return [];
  }

  return state.inventoryDataset.records
    .filter((record) => record.inventoryDate === inventoryDate)
    .slice()
    .sort((a, b) =>
      (a.category || "").localeCompare(b.category || "") ||
      a.location.localeCompare(b.location) ||
      a.productName.localeCompare(b.productName)
    );
}

function getFilteredStockRecords() {
  const activeDate = state.stockDate || state.inventoryDataset.latestDate || "";
  return getRecordsForDate(activeDate).filter((record) => {
    if (state.stockLocation !== "all" && record.location !== state.stockLocation) {
      return false;
    }

    if (state.stockCategory !== "all" && (record.category || "Uncategorized") !== state.stockCategory) {
      return false;
    }

    if (!state.stockSearch) {
      return true;
    }

    return matchesSearch(record, state.stockSearch, [
      "inventoryDate",
      "location",
      "category",
      "productName",
      "unit",
      "sourceSheet"
    ]);
  });
}

function renderStockFormState() {
  const isEditing = Boolean(stockRecordIdInput.value);
  stockFormTitle.textContent = isEditing ? "Edit Stock From Excel" : "Add Stock From Excel";
  stockSaveButton.textContent = isEditing ? "Update Bottle Count" : "Add Bottle Count";
  stockCancelButton.classList.toggle("hidden", !isEditing);
}

function startStockEdit(recordId) {
  const record = state.inventoryDataset.records.find((item) => item.id === recordId);
  if (!record) {
    return;
  }

  setPage("stock");
  state.stockDate = record.inventoryDate;
  renderStockControls();
  renderStockPage();

  stockRecordIdInput.value = record.id;
  stockEditDateInput.value = record.inventoryDate || getTodayIsoDate();
  stockEditLocationInput.value = record.location || "";
  stockEditCategoryInput.value = record.category || "";
  stockEditProductInput.value = record.productName || "";
  stockEditQuantityInput.value = String(record.quantity ?? "");
  stockEditUnitInput.value = record.unit || "BTL";
  syncStockProductDetails();
  renderStockFormState();
  setStockStatus(`Editing ${record.productName}.`);
}

function resetStockForm() {
  stockEditForm.reset();
  stockRecordIdInput.value = "";
  stockEditDateInput.value = state.stockDate || state.inventoryDataset.latestDate || getTodayIsoDate();
  stockEditUnitInput.value = "BTL";
  syncStockProductDetails();
  renderStockFormState();
}

async function handleStockSubmit(event) {
  event.preventDefault();
  const recordId = stockRecordIdInput.value.trim();
  syncStockProductDetails();
  const payload = Object.fromEntries(new FormData(stockEditForm).entries());
  const url = recordId
    ? `/api/inventory/records/${encodeURIComponent(recordId)}`
    : "/api/inventory/manual-entry";
  const method = recordId ? "PUT" : "POST";

  stockSaveButton.disabled = true;
  setStockStatus(recordId ? "Updating stock row..." : "Saving stock row...");

  try {
    const result = await requestJson(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    await refreshInventoryFrom(result);
    if (state.inventoryDataset.availableDates.includes(payload.inventoryDate)) {
      state.stockDate = payload.inventoryDate;
      renderStockControls();
      renderStockPage();
    }
    resetStockForm();
    setStockStatus(recordId ? "Stock row updated." : "Stock row added.");
  } catch (error) {
    setStockStatus(error.message, true);
  } finally {
    stockSaveButton.disabled = false;
  }
}

async function deleteStockRecord(recordId) {
  const record = state.inventoryDataset.records.find((item) => item.id === recordId);
  if (!record) {
    return;
  }

  const confirmed = window.confirm(`Delete stock row for "${record.productName}"?`);
  if (!confirmed) {
    return;
  }

  try {
    const result = await requestJson(`/api/inventory/records/${encodeURIComponent(recordId)}`, { method: "DELETE" });
    if (stockRecordIdInput.value === recordId) {
      resetStockForm();
    }
    await refreshInventoryFrom(result);
    setStockStatus("Stock row deleted.");
  } catch (error) {
    setStockStatus(error.message, true);
  }
}

async function handlePreviewSubmit(event) {
  event.preventDefault();
  const file = workbookInput.files[0];

  if (!file) {
    setStatus("Choose an Excel workbook first.");
    return;
  }

  previewButton.disabled = true;
  setStatus("Parsing workbook...");

  try {
    const base64 = await fileToBase64(file);
    const payload = await requestJson("/api/imports/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: file.name, base64 })
    });
    state.preview = payload;
    state.previewSearch = "";
    state.previewPage = 1;
    state.previewView = "cards";
    previewSearchInput.value = "";
    renderPreview();
    setStatus(`Preview ready for ${payload.fileName}.`);
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    previewButton.disabled = false;
  }
}

async function handleConfirmImport() {
  if (!state.preview) {
    return;
  }

  confirmButton.disabled = true;
  setStatus("Saving inventory records...");

  try {
    const payload = await requestJson("/api/imports/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: state.preview.sessionId,
        selectedDates: state.preview.detectedDates
      })
    });
    await loadInventoryDataset();
    setStatus(`Import saved. ${payload.savedRecords} rows confirmed.`);
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    confirmButton.disabled = false;
  }
}

async function handleManualEntrySubmit(event) {
  event.preventDefault();
  syncManualProductDetails();
  const payload = Object.fromEntries(new FormData(manualEntryForm).entries());
  const submitButton = document.querySelector("#manual-save");

  if (!confirmCustomProductSave(payload.productName, payload.category)) {
    setManualStatus("Manual entry not saved.");
    return;
  }

  submitButton.disabled = true;
  setManualStatus("Saving manual entry...");

  try {
    const result = await requestJson("/api/inventory/manual-entry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    await refreshInventoryFrom(result);
    manualEntryForm.reset();
    manualLocationInput.value = state.inventoryCatalog.defaultLocation || "O Club Bar";
    manualDateInput.value = payload.inventoryDate || state.inventoryDataset.latestDate || getTodayIsoDate();
    manualUnitInput.value = "BTL";
    manualCategoryInput.value = "";
    syncManualProductDetails();
    setManualStatus("Manual stock entry saved.");
  } catch (error) {
    setManualStatus(error.message, true);
  } finally {
    submitButton.disabled = false;
  }
}

async function handleResetData() {
  const confirmed = window.confirm("Delete all inventory rows and import previews? Cocktail recipes will stay saved.");
  if (!confirmed) {
    return;
  }

  resetDataButton.disabled = true;
  setStatus("Deleting inventory data...");

  try {
    const payload = await requestJson("/api/data/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });
    state.preview = null;
    state.previewSearch = "";
    state.previewPage = 1;
    state.previewView = "cards";
    workbookInput.value = "";
    previewSearchInput.value = "";
    renderPreview();
    resetStockForm();
    await Promise.all([loadInventoryDataset(), loadRecipes()]);
    syncManualProductDetails();
    setStatus(`Inventory data deleted. ${payload.cocktailsKept || 0} cocktail recipes kept.`);
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    resetDataButton.disabled = false;
  }
}

function renderPreview() {
  if (!state.preview) {
    summaryEmptyNode.classList.remove("hidden");
    summaryNode.classList.add("hidden");
    summaryNode.innerHTML = "";
    confirmActionsNode.classList.add("hidden");
    rowsEmptyNode.classList.remove("hidden");
    rowsNode.classList.add("hidden");
    rowsNode.innerHTML = "";
    return;
  }

  summaryEmptyNode.classList.add("hidden");
  summaryNode.classList.remove("hidden");
  confirmActionsNode.classList.remove("hidden");
  rowsEmptyNode.classList.add("hidden");
  rowsNode.classList.remove("hidden");

  summaryNode.innerHTML = `
    <div class="stats-grid">
      ${renderStatCard(String(state.preview.summary.rowCount), "parsed rows")}
      ${renderStatCard(String(state.preview.summary.warningCount), "warnings")}
      ${renderStatCard(String(state.preview.summary.sourceSheetCount), "source sheets")}
      ${renderStatCard(String(state.preview.summary.locationCount), "locations")}
    </div>
    <div class="chip-row">
      ${state.preview.detectedDates.map((date) => `<span class="chip">${escapeHtml(date)}</span>`).join("")}
    </div>
    <div class="chip-row">
      ${state.preview.detectedLocations.map((location) => `<span class="chip">${escapeHtml(location)}</span>`).join("")}
    </div>
    <div class="chip-row">
      ${state.preview.sourceSheets.map((sheet) => `
        <span class="chip">${escapeHtml(sheet.name)} -> ${escapeHtml(sheet.location)}</span>
      `).join("")}
    </div>
    ${renderWarnings(state.preview.warnings, state.preview.skippedSheets)}
  `;

  renderPreviewRows();
}

function renderPreviewRows() {
  if (!state.preview) {
    rowsNode.innerHTML = "";
    return;
  }

  const filteredRows = getFilteredPreviewRows();
  const pageSize = state.previewView === "cards" ? 24 : 30;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  state.previewPage = Math.min(state.previewPage, totalPages);
  const startIndex = (state.previewPage - 1) * pageSize;
  const visibleRows = filteredRows.slice(startIndex, startIndex + pageSize);

  rowsNode.innerHTML = `
    <div class="rows-toolbar">
      <p class="muted-copy">
        ${filteredRows.length} preview rows shown${state.previewSearch ? ` for "${escapeHtml(state.previewSearch)}"` : ""}.
      </p>
      <div class="view-toggle" role="tablist" aria-label="Preview view">
        <button
          class="${state.previewView === "cards" ? "toggle-button is-active" : "toggle-button"}"
          type="button"
          data-preview-view="cards"
        >
          Cards
        </button>
        <button
          class="${state.previewView === "table" ? "toggle-button is-active" : "toggle-button"}"
          type="button"
          data-preview-view="table"
        >
          Table
        </button>
      </div>
    </div>

    ${
      state.previewView === "cards"
        ? `
          <div class="preview-card-grid">
            ${visibleRows.map((row) => renderPreviewCard(row)).join("")}
          </div>
        `
        : `
          <div class="table-wrap">
            <table class="sheet-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Location</th>
                  <th>Category</th>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Sheet</th>
                  <th>Row</th>
                </tr>
              </thead>
              <tbody>
                ${visibleRows.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.inventoryDate)}</td>
                    <td>${escapeHtml(row.location)}</td>
                    <td>${escapeHtml(row.category || "Uncategorized")}</td>
                    <td>${escapeHtml(row.productName)}</td>
                    <td>${escapeHtml(formatQty(row.quantity))}</td>
                    <td>${escapeHtml(row.sourceSheet)}</td>
                    <td>${escapeHtml(String(row.sourceRow))}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `
    }

    <div class="pagination-row">
      <span>Page ${state.previewPage} of ${totalPages}</span>
      <div class="table-actions">
        <button class="ghost table-button" type="button" data-page-action="prev" ${state.previewPage === 1 ? "disabled" : ""}>Previous</button>
        <button class="ghost table-button" type="button" data-page-action="next" ${state.previewPage === totalPages ? "disabled" : ""}>Next</button>
      </div>
    </div>
  `;
}

function getFilteredPreviewRows() {
  if (!state.preview) {
    return [];
  }

  if (!state.previewSearch) {
    return state.preview.rows;
  }

  return state.preview.rows.filter((row) =>
    matchesSearch(row, state.previewSearch, [
      "inventoryDate",
      "location",
      "category",
      "productName",
      "sourceSheet"
    ])
  );
}

function renderWarnings(warnings, skippedSheets) {
  const items = [
    ...(warnings || []).map((warning) => `${warning.sheet || "Workbook"}: ${warning.message}`),
    ...(skippedSheets || []).map((sheet) => `${sheet.name}: ${sheet.reason}`)
  ];

  if (!items.length) {
    return `<p class="muted-copy">No warnings. The workbook matched the parser cleanly.</p>`;
  }

  return `
    <div class="warning-list">
      ${items.map((item) => `<div class="warning">${escapeHtml(item)}</div>`).join("")}
    </div>
  `;
}

function renderPreviewCard(row) {
  return `
    <article class="preview-card">
      <div class="preview-card-head">
        <span class="preview-qty">${escapeHtml(formatQty(row.quantity))} BTL</span>
        <span class="preview-date">${escapeHtml(row.inventoryDate)}</span>
      </div>
      <h4>${escapeHtml(row.productName)}</h4>
      <div class="chip-row">
        <span class="chip">${escapeHtml(row.location)}</span>
        <span class="chip">${escapeHtml(row.category || "Uncategorized")}</span>
      </div>
      <p class="muted-copy">${escapeHtml(row.sourceSheet)} - Row ${escapeHtml(String(row.sourceRow))}</p>
    </article>
  `;
}

function renderSearchControls() {
  const options = [`<option value="all">All Inventory Dates</option>`]
    .concat(state.inventoryDataset.availableDates.map((date) => `<option value="${escapeHtml(date)}">${escapeHtml(date)}</option>`));
  searchDateFilter.innerHTML = options.join("");
  searchDateFilter.value = state.searchDate;
  searchScopeFilter.value = state.searchScope;
}

function renderSearchResults() {
  const query = state.searchQuery;

  if (!query) {
    const topProducts = state.inventoryDataset.allProducts.slice(0, 8);
    const topCategories = state.inventoryDataset.allCategories.slice(0, 8);
    searchResultsNode.innerHTML = `
      <div class="search-helper-grid">
        <article class="helper-card">
          <h4>Try product names</h4>
          <div class="chip-row">${topProducts.map((item) => `<span class="chip">${escapeHtml(item)}</span>`).join("") || "<span class=\"muted-copy\">No products yet.</span>"}</div>
        </article>
        <article class="helper-card">
          <h4>Try categories</h4>
          <div class="chip-row">${topCategories.map((item) => `<span class="chip">${escapeHtml(item)}</span>`).join("") || "<span class=\"muted-copy\">No categories yet.</span>"}</div>
        </article>
      </div>
    `;
    return;
  }

  const inventoryMatches = state.searchScope === "cocktails"
    ? []
    : state.inventoryDataset.records.filter((record) => {
        if (state.searchDate !== "all" && record.inventoryDate !== state.searchDate) {
          return false;
        }
        return matchesSearch(record, query, ["inventoryDate", "location", "category", "productName", "unit", "sourceSheet"]);
      });

  const recipeMatches = state.searchScope === "stock"
    ? []
    : state.recipes.filter((recipe) => recipeMatchesSearch(recipe, query));

  if (!inventoryMatches.length && !recipeMatches.length) {
    searchResultsNode.innerHTML = `<div class="empty-state">No items matched "${escapeHtml(query)}".</div>`;
    return;
  }

  searchResultsNode.innerHTML = `
    <div class="search-summary-bar">
      <span>${inventoryMatches.length} stock matches</span>
      <span>${recipeMatches.length} cocktail matches</span>
    </div>

    ${inventoryMatches.length ? `
      <section class="search-section">
        <div class="panel-heading compact-heading">
          <div>
            <h4>Stock matches</h4>
            <p>Jump into the stock page to edit the row.</p>
          </div>
        </div>
        <div class="search-result-grid">
          ${inventoryMatches.slice(0, 60).map((record) => `
            <article class="search-card">
              <div class="search-card-head">
                <div>
                  <h5>${escapeHtml(record.productName)}</h5>
                  <div class="chip-row">
                    <span class="chip">${escapeHtml(record.category || "Uncategorized")}</span>
                    <span class="chip">${escapeHtml(record.location)}</span>
                    <span class="chip">${escapeHtml(record.inventoryDate)}</span>
                  </div>
                </div>
                <button class="ghost" type="button" data-search-record="${escapeHtml(record.id)}">Edit</button>
              </div>
              <p class="muted-copy">${escapeHtml(formatQty(record.quantity))} ${escapeHtml(record.unit || "BTL")} - ${escapeHtml(record.sourceSheet || "Manual Entry")}</p>
            </article>
          `).join("")}
        </div>
      </section>
    ` : ""}

    ${recipeMatches.length ? `
      <section class="search-section">
        <div class="panel-heading compact-heading">
          <div>
            <h4>Cocktail matches</h4>
            <p>Jump into the cocktail page to edit the recipe.</p>
          </div>
        </div>
        <div class="search-result-grid">
          ${recipeMatches.slice(0, 24).map((recipe) => `
            <article class="search-card">
              <div class="search-card-head">
                <div>
                  <h5>${escapeHtml(recipe.name)}</h5>
                  <div class="chip-row">
                    ${recipe.category ? `<span class="chip">${escapeHtml(recipe.category)}</span>` : ""}
                    ${recipe.glass ? `<span class="chip">${escapeHtml(recipe.glass)}</span>` : ""}
                  </div>
                </div>
                <button class="ghost" type="button" data-search-recipe="${escapeHtml(recipe.id)}">Edit</button>
              </div>
              <p class="muted-copy">${escapeHtml(recipe.ingredients.map((item) => item.item).join(", "))}</p>
            </article>
          `).join("")}
        </div>
      </section>
    ` : ""}
  `;
}

function buildInventoryView(dataset, requestedDate) {
  const activeDate = dataset.availableDates.includes(requestedDate) ? requestedDate : dataset.latestDate;
  const records = activeDate
    ? dataset.records.filter((record) => record.inventoryDate === activeDate)
    : [];

  return {
    activeDate,
    records
  };
}

function updateManualHints() {
  const locationItems = uniqueValues([
    ...(state.inventoryCatalog.defaultLocation ? [state.inventoryCatalog.defaultLocation] : []),
    ...state.inventoryDataset.allLocations
  ]);
  const categoryItems = getSelectableCategories();
  const productItems = uniqueKeepOrder([
    ...state.inventoryCatalog.items.map((item) => item.productName),
    ...state.inventoryDataset.allProducts
  ]);

  locationOptionsNode.innerHTML = locationItems
    .map((item) => `<option value="${escapeHtml(item)}"></option>`)
    .join("");
  categoryOptionsNode.innerHTML = categoryItems
    .map((item) => `<option value="${escapeHtml(item)}"></option>`)
    .join("");
  renderProductOptions(manualProductOptionsNode, manualCategoryInput.value, productItems);
  syncStockProductDetails();
}

function syncManualProductDetails(shouldFocusQuantity = false) {
  let item = findCatalogItem(manualProductInput.value, manualCategoryInput.value);
  const knownItem = item || findCatalogItem(manualProductInput.value);

  if (!manualCategoryInput.value.trim() && knownItem && knownItem.category) {
    manualCategoryInput.value = knownItem.category;
    item = findCatalogItem(manualProductInput.value, manualCategoryInput.value) || knownItem;
  }

  renderProductOptions(manualProductOptionsNode, manualCategoryInput.value);
  renderManualItemMeta(item, knownItem);

  if ((item || knownItem) && shouldFocusQuantity) {
    document.querySelector("#manual-quantity").focus();
  }
}

function syncStockProductDetails(resetProduct = false) {
  const currentCategory = String(stockEditCategoryInput.value || "").trim();
  const currentProduct = resetProduct ? "" : String(stockEditProductInput.value || "").trim();
  const categoryItems = uniqueKeepOrder([
    ...getSelectableCategories(),
    ...(currentCategory ? [currentCategory] : [])
  ]);

  stockEditCategoryInput.innerHTML = [
    `<option value="">Select category</option>`,
    ...categoryItems.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`)
  ].join("");
  stockEditCategoryInput.value = currentCategory;

  const categoryProducts = currentCategory
    ? getCatalogItemsForCategory(currentCategory).map((item) => item.productName)
    : [];
  const productItems = uniqueKeepOrder([
    ...categoryProducts,
    ...(currentProduct ? [currentProduct] : [])
  ]);

  stockEditProductInput.disabled = !currentCategory;
  stockEditProductInput.innerHTML = [
    `<option value="">${escapeHtml(currentCategory ? "Select item" : "Choose category first")}</option>`,
    ...productItems.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`)
  ].join("");
  stockEditProductInput.value = currentProduct && productItems.includes(currentProduct) ? currentProduct : "";

  return findCatalogItem(stockEditProductInput.value, stockEditCategoryInput.value);
}

function renderManualItemMeta(item = findCatalogItem(manualProductInput.value, manualCategoryInput.value), knownItem = item || findCatalogItem(manualProductInput.value)) {
  if (!manualProductInput.value.trim()) {
    if (manualCategoryInput.value.trim()) {
      const count = getCatalogItemsForCategory(manualCategoryInput.value).length;
      manualItemMetaNode.textContent = count
        ? `Showing ${count} saved items in ${manualCategoryInput.value}.`
        : `No saved items were found in ${manualCategoryInput.value} yet.`;
      return;
    }

    manualItemMetaNode.textContent = "Choose a category or search an item from your workbook template, then enter how many bottles you have.";
    return;
  }

  if (!item) {
    if (knownItem && manualCategoryInput.value.trim()) {
      manualItemMetaNode.textContent = `This item is saved under ${knownItem.category || "Uncategorized"}, not ${manualCategoryInput.value}. Saving will create a new row in ${manualCategoryInput.value}.`;
      return;
    }

    manualItemMetaNode.textContent = manualCategoryInput.value.trim()
      ? `Item not found in ${manualCategoryInput.value}. Saving will create a new row in that category.`
      : "Item not found in the saved list. You can still save it as a new row.";
    return;
  }

  manualItemMetaNode.textContent = item.category
    ? `Selected item: ${item.productName} (${item.category})`
    : `Selected item: ${item.productName}`;
}

function renderProductOptions(node, categoryValue, fallbackItems = []) {
  const items = getCatalogItemsForCategory(categoryValue);
  const productItems = uniqueKeepOrder(
    (items.length ? items : !String(categoryValue || "").trim() ? fallbackItems : [])
      .map((item) => typeof item === "string" ? item : item.productName)
      .filter(Boolean)
  );

  node.innerHTML = productItems
    .map((item) => `<option value="${escapeHtml(item)}"></option>`)
    .join("");
}

function getCatalogItemsForCategory(categoryValue = "") {
  const categoryKey = normalizeSearchValue(categoryValue);
  if (!categoryKey) {
    return state.inventoryCatalog.items;
  }

  return state.inventoryCatalog.items.filter((item) =>
    normalizeSearchValue(item.category) === categoryKey
  );
}

function getSelectableCategories() {
  return uniqueKeepOrder([
    ...state.inventoryCatalog.categories,
    ...state.inventoryDataset.records.map((record) => record.category).filter(Boolean)
  ]);
}

function findCatalogItem(productName, categoryValue = "") {
  const productKey = normalizeSearchValue(productName);
  if (!productKey) {
    return null;
  }

  const categoryKey = normalizeSearchValue(categoryValue);
  return state.inventoryCatalog.items.find((item) =>
    normalizeSearchValue(item.productName) === productKey
      && (!categoryKey || normalizeSearchValue(item.category) === categoryKey)
  ) || null;
}

function confirmCustomProductSave(productName, categoryValue = "") {
  const trimmedProduct = String(productName || "").trim();
  const trimmedCategory = String(categoryValue || "").trim();

  if (!trimmedProduct) {
    return false;
  }

  const exactItem = findCatalogItem(trimmedProduct, trimmedCategory);
  if (exactItem) {
    return true;
  }

  const knownItem = findCatalogItem(trimmedProduct);
  if (knownItem && !trimmedCategory) {
    return true;
  }

  if (knownItem && trimmedCategory) {
    return window.confirm(
      `"${trimmedProduct}" is saved under "${knownItem.category || "Uncategorized"}". Save it as a new row in "${trimmedCategory}"?`
    );
  }

  if (trimmedCategory) {
    return window.confirm(
      `"${trimmedProduct}" is not listed in "${trimmedCategory}". Save it as a new row anyway?`
    );
  }

  return window.confirm(
    `"${trimmedProduct}" is not in the saved item list. Save it as a new row anyway?`
  );
}

async function downloadWorkbook() {
  if (!state.exportDate) {
    setStatus("There is no data for now.", true);
    setManualStatus("There is no data for now.", true);
    return;
  }

  const query = new URLSearchParams({ date: state.exportDate });
  topExportButton.disabled = true;
  manualExportButton.disabled = true;

  try {
    const response = await fetch(`/api/export/workbook?${query.toString()}`);
    if (!response.ok) {
      const text = await response.text();
      const payload = text ? safelyParseJson(text) : {};
      throw new Error(payload.details || payload.error || "Could not export the workbook.");
    }

    const blob = await response.blob();
    const fileName = parseDownloadFileName(response.headers.get("content-disposition")) || `ob-bar-export-${state.exportDate}.xlsx`;
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = downloadUrl;
    anchor.download = fileName;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(downloadUrl);
    setStatus(`Exported inventory for ${state.exportDate}.`);
    setManualStatus(`Exported inventory for ${state.exportDate}.`);
  } catch (error) {
    const message = error.message || "Could not export the workbook.";
    setStatus(message, true);
    setManualStatus(message, true);
  } finally {
    renderExportControls();
  }
}

function setStatus(message, isError = false) {
  statusNode.textContent = message;
  statusNode.style.color = isError ? "var(--danger)" : "var(--muted)";
}

function setManualStatus(message, isError = false) {
  manualStatusNode.textContent = message;
  manualStatusNode.style.color = isError ? "var(--danger)" : "var(--muted)";
}

function setRecipeStatus(message, isError = false) {
  recipeStatusNode.textContent = message;
  recipeStatusNode.style.color = isError ? "var(--danger)" : "var(--muted)";
}

function setStockStatus(message, isError = false) {
  stockStatusNode.textContent = message;
  stockStatusNode.style.color = isError ? "var(--danger)" : "var(--muted)";
}

function renderStatCard(value, label) {
  return `
    <article class="stat-card">
      <strong>${escapeHtml(value)}</strong>
      <span>${escapeHtml(label)}</span>
    </article>
  `;
}

function recipeMatchesSearch(recipe, query) {
  const haystack = [
    recipe.name,
    recipe.category,
    recipe.glass,
    recipe.garnish,
    recipe.method,
    recipe.notes,
    ...(recipe.ingredients || []).flatMap((item) => [item.item, item.amount])
  ].join(" ").toLowerCase();

  return haystack.includes(query);
}

function matchesSearch(row, query, keys) {
  return keys.some((key) => normalizeSearchValue(row[key]).includes(query));
}

function groupByCategory(records) {
  return records.reduce((groups, record) => {
    const key = record.category || "Uncategorized";
    if (!groups[key]) {
      groups[key] = [];
    }
    groups[key].push(record);
    return groups;
  }, {});
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  const payload = text ? safelyParseJson(text) : {};

  if (!response.ok) {
    throw new Error(payload.error || payload.details || `Request failed (${response.status}).`);
  }

  return payload;
}

function safelyParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function parseDownloadFileName(contentDisposition) {
  const match = String(contentDisposition || "").match(/filename="?([^"]+)"?/i);
  return match ? match[1] : "";
}

function emptyInventoryDataset() {
  return {
    latestDate: null,
    availableDates: [],
    records: [],
    allLocations: [],
    allCategories: [],
    allProducts: [],
    sessionCount: 0,
    totalRecordCount: 0
  };
}

function emptyInventoryCatalog() {
  return {
    templatePath: "",
    templateAvailable: false,
    defaultLocation: "O Club Bar",
    items: [],
    categories: []
  };
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",").pop());
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
}

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "").trim());
}

function normalizeSearchValue(value) {
  return String(value || "").trim().toLowerCase();
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b)));
}

function uniqueKeepOrder(values) {
  const seen = new Set();
  const result = [];

  for (const value of values) {
    const label = String(value || "").trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(label);
  }

  return result;
}

function formatQty(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) {
    return "0";
  }
  return Number.isInteger(number)
    ? String(number)
    : number.toFixed(2).replace(/0$/, "").replace(/\.0$/, "");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
