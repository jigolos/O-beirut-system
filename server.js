const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const http = require("node:http");
const zlib = require("node:zlib");
const ExcelJS = require("exceljs");
const { parseWorkbookFile } = require("./src/parser");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const TMP_DIR = path.join(ROOT, "tmp");
const DATA_DIR = path.join(ROOT, "data");
const PREVIEW_STORE_PATH = path.join(DATA_DIR, "preview-store.json");
const INVENTORY_STORE_PATH = path.join(DATA_DIR, "inventory-store.json");
const RECIPE_STORE_PATH = path.join(DATA_DIR, "recipes-store.json");
const EXPORT_TEMPLATE_PATH = process.env.OB_EXPORT_TEMPLATE_PATH
  || "C:\\Users\\Admin\\OneDrive - Notre Dame University-Louaize\\O_beirut jarde mark.xlsx";
const DEFAULT_LOCATIONS = ["Bar 1", "Bar 2", "Bar 3", "Bar 2+3", "Store", "O Club Bar"];
const DEFAULT_CATEGORIES = [
  "Vodka",
  "Whiskey",
  "Gin",
  "Tequila",
  "Rum",
  "Wine",
  "Beer",
  "Champagne",
  "Proseco",
  "Cognac",
  "Liquors",
  "Soft drink",
  "Juices",
  "Syrup",
  "Bar stuff"
];
const TEMPLATE_CATEGORY_LOOKUP = new Map([
  ["vodka", "Vodka"],
  ["whiskey", "Whiskey"],
  ["whisky", "Whiskey"],
  ["gin", "Gin"],
  ["tequila", "Tequila"],
  ["rum", "Rum"],
  ["wine", "Wine"],
  ["beer", "Beer"],
  ["champagne", "Champagne"],
  ["proseco", "Proseco"],
  ["prosecco", "Proseco"],
  ["cognac", "Cognac"],
  ["liquors", "Liquors"],
  ["liquor", "Liquors"],
  ["soft drink", "Soft drink"],
  ["soft drinks", "Soft drink"],
  ["juices", "Juices"],
  ["juice", "Juices"],
  ["syrup", "Syrup"],
  ["syrups", "Syrup"],
  ["bar stuff", "Bar stuff"],
  ["barstaff", "Bar stuff"]
]);

let templateCatalogCache = null;
let inventoryDatasetCache = null;
const staticFileCache = new Map();
const COMPRESSIBLE_EXTENSIONS = new Set([".html", ".css", ".js", ".json", ".svg"]);

ensureDir(PUBLIC_DIR);
ensureDir(TMP_DIR);
ensureDir(DATA_DIR);
ensureJsonFile(PREVIEW_STORE_PATH, {});
ensureJsonFile(INVENTORY_STORE_PATH, { sessions: [], records: [] });
ensureJsonFile(RECIPE_STORE_PATH, { recipes: [] });
runDataMaintenance();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");

    if (req.method === "GET" && url.pathname === "/api/health") {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "GET" && url.pathname === "/api/access-info") {
      return sendJson(res, 200, buildAccessInfo());
    }

    if (req.method === "GET" && url.pathname === "/api/inventory/current") {
      const inventory = buildCurrentInventory(getInventoryDataset(), normalizeIsoDate(url.searchParams.get("date")));
      return sendJson(res, 200, toClientPayload(inventory), req);
    }

    if (req.method === "GET" && url.pathname === "/api/inventory/all") {
      return sendJson(res, 200, toClientPayload(getInventoryDataset()), req);
    }

    if (req.method === "GET" && url.pathname === "/api/inventory/catalog") {
      return sendJson(res, 200, await buildInventoryCatalog(getInventoryDataset()), req);
    }

    if (req.method === "POST" && url.pathname === "/api/inventory/manual-entry") {
      const body = await readJsonBody(req);
      const result = await saveManualInventoryEntry(body);
      return sendJson(res, 200, toClientPayload(result), req);
    }

    if (req.method === "PUT" && url.pathname.startsWith("/api/inventory/records/")) {
      const recordId = decodeURIComponent(url.pathname.slice("/api/inventory/records/".length));
      const body = await readJsonBody(req);
      const result = updateInventoryRecord(recordId, body);
      return sendJson(res, 200, toClientPayload(result), req);
    }

    if (req.method === "DELETE" && url.pathname.startsWith("/api/inventory/records/")) {
      const recordId = decodeURIComponent(url.pathname.slice("/api/inventory/records/".length));
      const result = deleteInventoryRecord(recordId);
      return sendJson(res, 200, toClientPayload(result), req);
    }

    if (req.method === "GET" && url.pathname === "/api/recipes") {
      const store = readJson(RECIPE_STORE_PATH, { recipes: [] });
      return sendJson(res, 200, buildRecipePayload(store), req);
    }

    if (req.method === "POST" && url.pathname === "/api/recipes") {
      const body = await readJsonBody(req);
      const recipe = saveRecipe(body);
      return sendJson(res, 200, recipe, req);
    }

    if (req.method === "PUT" && url.pathname.startsWith("/api/recipes/")) {
      const recipeId = decodeURIComponent(url.pathname.slice("/api/recipes/".length));
      const body = await readJsonBody(req);
      const recipe = saveRecipe({ ...body, id: recipeId });
      return sendJson(res, 200, recipe, req);
    }

    if (req.method === "DELETE" && url.pathname.startsWith("/api/recipes/")) {
      const recipeId = decodeURIComponent(url.pathname.slice("/api/recipes/".length));
      deleteRecipe(recipeId);
      return sendJson(res, 200, buildRecipePayload(readJson(RECIPE_STORE_PATH, { recipes: [] })), req);
    }

    if (req.method === "POST" && url.pathname === "/api/data/reset") {
      return sendJson(res, 200, resetInventoryData());
    }

    if (req.method === "GET" && url.pathname === "/api/export/workbook") {
      const inventoryStore = readJson(INVENTORY_STORE_PATH, { sessions: [], records: [] });
      const recipeStore = readJson(RECIPE_STORE_PATH, { recipes: [] });
      const exportDate = resolveExportInventoryDate(inventoryStore, url.searchParams.get("date"));
      const templatePath = resolveTemplateWorkbookPath();
      const templateBaseName = templatePath ? path.basename(templatePath, path.extname(templatePath)) : "ob-bar-export";
      const fileName = `${templateBaseName}-${exportDate || new Date().toISOString().slice(0, 10)}.xlsx`;
      return sendWorkbook(res, fileName, await buildExportWorkbookBuffer(inventoryStore, recipeStore, exportDate));
    }

    if (req.method === "POST" && url.pathname === "/api/imports/preview") {
      const body = await readJsonBody(req);
      const { fileName, base64 } = body;

      if (!fileName || !base64) {
        return sendJson(res, 400, { error: "Missing fileName or base64 payload." });
      }

      const sessionId = crypto.randomUUID();
      const safeFileName = sanitizeFileName(fileName) || `${sessionId}.xlsx`;
      const workbookPath = path.join(TMP_DIR, `${sessionId}-${safeFileName}`);

      fs.writeFileSync(workbookPath, Buffer.from(base64, "base64"));

      const preview = await parseWorkbook(workbookPath);
      preview.sessionId = sessionId;
      preview.fileName = fileName;
      preview.uploadedAt = new Date().toISOString();
      preview.workbookPath = workbookPath;

      const previewStore = readJson(PREVIEW_STORE_PATH, {});
      previewStore[sessionId] = preview;
      writeJson(PREVIEW_STORE_PATH, previewStore);

      return sendJson(res, 200, preview, req);
    }

    if (req.method === "POST" && url.pathname === "/api/imports/confirm") {
      const body = await readJsonBody(req);
      const { sessionId, selectedDates } = body;
      const previewStore = readJson(PREVIEW_STORE_PATH, {});
      const preview = previewStore[sessionId];

      if (!preview) {
        return sendJson(res, 404, { error: "Preview session not found." });
      }

      const activeDates = Array.isArray(selectedDates) && selectedDates.length
        ? new Set(selectedDates)
        : new Set(preview.detectedDates);

      const recordsToSave = preview.rows.filter((row) => activeDates.has(row.inventoryDate));

      if (!recordsToSave.length) {
        return sendJson(res, 400, { error: "No rows matched the selected dates." });
      }

      const store = readJson(INVENTORY_STORE_PATH, { sessions: [], records: [] });
      const confirmedAt = new Date().toISOString();

      store.sessions.push({
        id: sessionId,
        fileName: preview.fileName,
        confirmedAt,
        detectedDates: [...activeDates],
        sourceSheets: preview.sourceSheets
      });

      for (const row of recordsToSave) {
        store.records.push({
          id: crypto.randomUUID(),
          sessionId,
          fileName: preview.fileName,
          confirmedAt,
          inventoryDate: row.inventoryDate,
          location: row.location,
          category: row.category,
          productName: row.productName,
          quantity: row.quantity,
          unit: row.unit,
          sourceSheet: row.sourceSheet,
          sourceRow: row.sourceRow
        });
      }

      writeJson(INVENTORY_STORE_PATH, store);

      return sendJson(res, 200, {
        ok: true,
        savedRecords: recordsToSave.length,
        latestInventory: toClientPayload(buildCurrentInventory(store))
      }, req);
    }

    if (req.method === "GET") {
      return serveStatic(req, res, url.pathname);
    }

    sendJson(res, 404, { error: "Not found." });
  } catch (error) {
    sendJson(res, 500, {
      error: "Server error.",
      details: error.message
    });
  }
});

const port = process.env.PORT ? Number(process.env.PORT) : 3000;
const host = process.env.HOST || "0.0.0.0";
if (require.main === module) {
  server.listen(port, host, () => {
    const accessInfo = buildAccessInfo();
    console.log(`OB bar app running on ${accessInfo.listenHost}:${accessInfo.port}`);
    accessInfo.urls.forEach((url) => console.log(`Open: ${url}`));

    // Read the Excel template in the background so the first page load
    // does not have to wait for it.
    loadTemplateCatalog().catch(() => {});
  });
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function ensureJsonFile(filePath, initialData) {
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(initialData, null, 2));
  }
}

function runDataMaintenance() {
  const previewStore = refreshPreviewStore(readJson(PREVIEW_STORE_PATH, {}));
  const inventoryStore = sanitizeInventoryStore(readJson(INVENTORY_STORE_PATH, { sessions: [], records: [] }));

  writeJson(PREVIEW_STORE_PATH, previewStore);
  writeJson(INVENTORY_STORE_PATH, inventoryStore);
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  if (filePath === INVENTORY_STORE_PATH) {
    inventoryDatasetCache = null;
  }
}

// Parsing and sorting the whole inventory store is the slowest part of a page
// load, so keep the result until the store file changes.
function getInventoryDataset() {
  let stats = null;
  try {
    stats = fs.statSync(INVENTORY_STORE_PATH);
  } catch {
    stats = null;
  }

  if (
    stats &&
    inventoryDatasetCache &&
    inventoryDatasetCache.mtimeMs === stats.mtimeMs &&
    inventoryDatasetCache.size === stats.size
  ) {
    return inventoryDatasetCache.dataset;
  }

  const dataset = buildInventoryDataset(readJson(INVENTORY_STORE_PATH, { sessions: [], records: [] }));
  inventoryDatasetCache = stats ? { mtimeMs: stats.mtimeMs, size: stats.size, dataset } : null;
  return dataset;
}

// The browser only needs these record fields; dropping the rest roughly halves
// the size of the inventory payload.
function toClientRecord(record) {
  return {
    id: record.id,
    inventoryDate: record.inventoryDate,
    location: record.location,
    category: record.category,
    productName: record.productName,
    quantity: record.quantity,
    unit: record.unit,
    sourceSheet: record.sourceSheet
  };
}

function toClientPayload(payload) {
  if (!payload || typeof payload !== "object") {
    return payload;
  }

  const result = { ...payload };
  if (Array.isArray(payload.records)) {
    result.records = payload.records.map(toClientRecord);
  }
  if (payload.latestInventory) {
    result.latestInventory = toClientPayload(payload.latestInventory);
  }
  if (payload.inventoryDataset) {
    result.inventoryDataset = toClientPayload(payload.inventoryDataset);
  }
  return result;
}

function refreshPreviewStore(previewStore) {
  const nextStore = {};

  for (const [sessionId, preview] of Object.entries(previewStore || {})) {
    nextStore[sessionId] = refreshPreviewEntry(sessionId, preview);
  }

  return nextStore;
}

function refreshPreviewEntry(sessionId, preview) {
  if (!preview || !preview.workbookPath || !fs.existsSync(preview.workbookPath)) {
    return preview;
  }

  try {
    const reparsed = parseWorkbook(preview.workbookPath);
    return {
      ...reparsed,
      sessionId,
      fileName: preview.fileName,
      uploadedAt: preview.uploadedAt,
      workbookPath: preview.workbookPath
    };
  } catch {
    return preview;
  }
}

function sanitizeInventoryStore(store) {
  const sessions = Array.isArray(store.sessions)
    ? store.sessions
      .filter(Boolean)
      .map((session) => ({
        ...session,
        id: String(session.id || "").trim() || crypto.randomUUID(),
        fileName: String(session.fileName || "").trim(),
        confirmedAt: session.confirmedAt || new Date().toISOString(),
        detectedDates: Array.isArray(session.detectedDates)
          ? uniqueSorted(session.detectedDates.map(normalizeIsoDate).filter(Boolean))
          : []
      }))
    : [];
  const records = repairSessionRecords(
    (Array.isArray(store.records) ? store.records : [])
      .map(normalizeInventoryRecord)
      .filter(Boolean)
  );

  return syncInventorySessions({ sessions, records });
}

function repairSessionRecords(records) {
  const grouped = new Map();

  for (const record of records) {
    const groupKey = [
      record.sessionId,
      record.inventoryDate,
      record.location,
      record.sourceSheet
    ].join("|");

    if (!grouped.has(groupKey)) {
      grouped.set(groupKey, []);
    }

    grouped.get(groupKey).push({ ...record });
  }

  const repaired = [];

  for (const sessionRecords of grouped.values()) {
    sessionRecords.sort((a, b) => a.sourceRow - b.sourceRow || a.productName.localeCompare(b.productName));
    let currentCategory = null;

    for (const record of sessionRecords) {
      if (record.category) {
        currentCategory = record.category;
      } else if (currentCategory) {
        record.category = currentCategory;
      }

      repaired.push(record);
    }
  }

  return repaired;
}

function normalizeInventoryRecord(record) {
  if (!record) {
    return null;
  }

  const inventoryDate = normalizeIsoDate(record.inventoryDate);
  const location = String(record.location || "").trim();
  const productName = String(record.productName || "").trim();
  const quantity = Number(record.quantity);

  if (!inventoryDate || !location || !productName || !Number.isFinite(quantity)) {
    return null;
  }

  return {
    id: String(record.id || "").trim() || crypto.randomUUID(),
    sessionId: String(record.sessionId || getManualSessionId(inventoryDate)).trim(),
    fileName: String(record.fileName || "Manual online entry").trim() || "Manual online entry",
    confirmedAt: record.confirmedAt || new Date().toISOString(),
    inventoryDate,
    location,
    category: normalizeLabel(record.category) || "",
    productName,
    quantity: roundQuantity(quantity),
    unit: String(record.unit || "BTL").trim() || "BTL",
    sourceSheet: String(record.sourceSheet || "Manual Entry").trim() || "Manual Entry",
    sourceRow: Number.isFinite(Number(record.sourceRow)) ? Number(record.sourceRow) : 0
  };
}

function syncInventorySessions(store) {
  const recordsBySession = new Map();

  for (const record of store.records) {
    if (!recordsBySession.has(record.sessionId)) {
      recordsBySession.set(record.sessionId, []);
    }
    recordsBySession.get(record.sessionId).push(record);
  }

  const sessionsById = new Map(
    (Array.isArray(store.sessions) ? store.sessions : [])
      .filter(Boolean)
      .map((session) => [session.id, { ...session }])
  );

  for (const [sessionId, records] of recordsBySession.entries()) {
    const sample = records[0];
    const existing = sessionsById.get(sessionId) || {};
    sessionsById.set(sessionId, {
      id: sessionId,
      fileName: existing.fileName || sample.fileName || "Manual online entry",
      confirmedAt: records
        .map((record) => record.confirmedAt)
        .filter(Boolean)
        .sort()
        .at(-1) || existing.confirmedAt || new Date().toISOString(),
      detectedDates: uniqueSorted(records.map((record) => record.inventoryDate).filter(Boolean)),
      sourceSheets: Array.isArray(existing.sourceSheets) && existing.sourceSheets.length
        ? existing.sourceSheets
        : [{
            name: sample.sourceSheet || "Manual Entry",
            location: sample.location || "Online",
            blockCount: 1,
            rowCount: records.length
          }]
    });
  }

  return {
    sessions: [...sessionsById.values()]
      .filter((session) => recordsBySession.has(session.id))
      .sort((a, b) => String(a.fileName || "").localeCompare(String(b.fileName || ""))),
    records: store.records
  };
}

function resetInventoryData() {
  const inventoryStore = readJson(INVENTORY_STORE_PATH, { sessions: [], records: [] });
  const recipeStore = readJson(RECIPE_STORE_PATH, { recipes: [] });
  writeJson(PREVIEW_STORE_PATH, {});
  writeJson(INVENTORY_STORE_PATH, { sessions: [], records: [] });

  if (fs.existsSync(TMP_DIR)) {
    for (const entry of fs.readdirSync(TMP_DIR)) {
      const entryPath = path.join(TMP_DIR, entry);
      if (fs.statSync(entryPath).isFile()) {
        fs.unlinkSync(entryPath);
      }
    }
  }

  return {
    ok: true,
    deletedSessions: Array.isArray(inventoryStore.sessions) ? inventoryStore.sessions.length : 0,
    deletedRecords: Array.isArray(inventoryStore.records) ? inventoryStore.records.length : 0,
    cocktailsKept: Array.isArray(recipeStore.recipes) ? recipeStore.recipes.length : 0
  };
}

function buildAccessInfo() {
  const listenHost = host;
  const urls = new Set([`http://localhost:${port}`]);

  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.internal || address.family !== "IPv4") {
        continue;
      }
      urls.add(`http://${address.address}:${port}`);
    }
  }

  return {
    listenHost,
    port,
    urls: [...urls],
    note: "Devices on the same Wi-Fi can use any LAN URL shown here."
  };
}

function sendJson(res, statusCode, data, req) {
  const payload = Buffer.from(JSON.stringify(data));
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Accept-Encoding"
  };

  if (payload.length > 1024 && acceptsGzip(req)) {
    const compressed = zlib.gzipSync(payload, { level: 6 });
    headers["Content-Encoding"] = "gzip";
    headers["Content-Length"] = compressed.length;
    res.writeHead(statusCode, headers);
    res.end(compressed);
    return;
  }

  headers["Content-Length"] = payload.length;
  res.writeHead(statusCode, headers);
  res.end(payload);
}

function acceptsGzip(req) {
  return Boolean(req && /\bgzip\b/.test(String(req.headers["accept-encoding"] || "")));
}

function sanitizeFileName(fileName) {
  return String(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function readJsonBody(req) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function parseWorkbook(workbookPath) {
  return parseWorkbookFile(workbookPath);
}

async function saveManualInventoryEntry(payload) {
  const inventoryDate = normalizeIsoDate(payload.inventoryDate);
  const location = String(payload.location || "").trim();
  let category = normalizeLabel(payload.category);
  const productName = String(payload.productName || "").trim();
  const unit = String(payload.unit || "BTL").trim() || "BTL";
  const quantity = Number(payload.quantity);

  if (!inventoryDate) {
    throw new Error("Manual entry needs a valid inventory date.");
  }
  if (!location) {
    throw new Error("Manual entry needs a location.");
  }
  if (!productName) {
    throw new Error("Manual entry needs a product name.");
  }
  if (!Number.isFinite(quantity)) {
    throw new Error("Manual entry needs a numeric quantity.");
  }

  const store = sanitizeInventoryStore(readJson(INVENTORY_STORE_PATH, { sessions: [], records: [] }));
  if (!category) {
    category = await inferInventoryCategory(productName, store.records);
  }
  const confirmedAt = new Date().toISOString();
  const sessionId = getManualSessionId(inventoryDate);
  let session = store.sessions.find((item) => item.id === sessionId);

  if (!session) {
    session = {
      id: sessionId,
      fileName: "Manual online entry",
      confirmedAt,
      detectedDates: [inventoryDate],
      sourceSheets: [{ name: "Manual Entry", location: "Online", blockCount: 1, rowCount: 0 }]
    };
    store.sessions.push(session);
  } else {
    session.confirmedAt = confirmedAt;
  }

  const existing = store.records.find((record) =>
    normalizeIsoDate(record.inventoryDate) === inventoryDate &&
    normalizeLookup(record.location) === normalizeLookup(location) &&
    normalizeLookup(record.productName) === normalizeLookup(productName)
  );

  if (existing) {
    existing.location = location;
    existing.category = category || existing.category || null;
    existing.productName = productName;
    existing.quantity = Math.round(quantity * 100) / 100;
    existing.unit = unit;
    existing.confirmedAt = confirmedAt;
    existing.sessionId = sessionId;
    existing.fileName = "Manual online entry";
    existing.sourceSheet = "Manual Entry";
    existing.sourceRow = existing.sourceRow || 0;
  } else {
    store.records.push({
      id: crypto.randomUUID(),
      sessionId,
      fileName: "Manual online entry",
      confirmedAt,
      inventoryDate,
      location,
      category: category || null,
      productName,
      quantity: Math.round(quantity * 100) / 100,
      unit,
      sourceSheet: "Manual Entry",
      sourceRow: 0
    });
  }

  const nextStore = syncInventorySessions(store);
  writeJson(INVENTORY_STORE_PATH, nextStore);

  return {
    ok: true,
    latestInventory: buildCurrentInventory(nextStore),
    inventoryDataset: buildInventoryDataset(nextStore)
  };
}

function getManualSessionId(inventoryDate) {
  return `manual-${inventoryDate}`;
}

function buildInventoryDataset(store) {
  if (isInventoryDataset(store)) {
    return store;
  }

  const safeStore = sanitizeInventoryStore(store);
  const records = safeStore.records
    .slice()
    .sort((a, b) =>
      b.inventoryDate.localeCompare(a.inventoryDate) ||
      a.location.localeCompare(b.location) ||
      (a.category || "").localeCompare(b.category || "") ||
      a.productName.localeCompare(b.productName)
    );
  const availableDates = uniqueSorted(records.map((record) => record.inventoryDate).filter(Boolean)).reverse();

  return {
    latestDate: availableDates[0] || null,
    availableDates,
    records,
    allLocations: uniqueSorted([...DEFAULT_LOCATIONS, ...records.map((record) => record.location).filter(Boolean)]),
    allCategories: uniqueSorted([...DEFAULT_CATEGORIES, ...records.map((record) => record.category).filter(Boolean)]),
    allProducts: uniqueSorted(records.map((record) => record.productName).filter(Boolean)),
    sessionCount: safeStore.sessions.length,
    totalRecordCount: records.length
  };
}

function isInventoryDataset(value) {
  return Boolean(value && Array.isArray(value.availableDates) && Array.isArray(value.records));
}

async function buildInventoryCatalog(store) {
  const dataset = buildInventoryDataset(store);
  const catalog = await loadTemplateCatalog();
  const itemsByName = new Map();

  for (const item of catalog.items) {
    itemsByName.set(normalizeLookup(item.productName), { ...item });
  }

  for (const record of dataset.records) {
    const key = normalizeLookup(record.productName);
    if (!key) {
      continue;
    }

    if (!itemsByName.has(key)) {
      itemsByName.set(key, {
        productName: record.productName,
        category: record.category || ""
      });
      continue;
    }

    const existing = itemsByName.get(key);
    if (!existing.category && record.category) {
      existing.category = record.category;
    }
  }

  return {
    templatePath: catalog.templatePath,
    templateAvailable: Boolean(catalog.templatePath),
    defaultLocation: catalog.defaultLocation || "O Club Bar",
    items: [...itemsByName.values()],
    categories: uniqueOrdered(
      [...itemsByName.values()].map((item) => item.category).filter(Boolean)
    )
  };
}

async function inferInventoryCategory(productName, records) {
  const productKey = normalizeLookup(productName);
  if (!productKey) {
    return "";
  }

  const existingRecord = records.find((record) => normalizeLookup(record.productName) === productKey && record.category);
  if (existingRecord) {
    return existingRecord.category;
  }

  const catalog = await loadTemplateCatalog();
  const match = catalog.items.find((item) => normalizeLookup(item.productName) === productKey);
  return match ? match.category || "" : "";
}

async function loadTemplateCatalog() {
  const templatePath = resolveTemplateWorkbookPath();
  if (!templatePath) {
    return {
      templatePath: null,
      defaultLocation: "O Club Bar",
      items: []
    };
  }

  const stats = fs.statSync(templatePath);
  if (
    templateCatalogCache &&
    templateCatalogCache.templatePath === templatePath &&
    templateCatalogCache.mtimeMs === stats.mtimeMs
  ) {
    return templateCatalogCache.payload;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(templatePath);
  const payload = {
    templatePath,
    defaultLocation: extractTemplateDefaultLocation(workbook) || "O Club Bar",
    items: extractTemplateCatalogItems(workbook)
  };

  templateCatalogCache = {
    templatePath,
    mtimeMs: stats.mtimeMs,
    payload
  };

  return payload;
}

function resolveTemplateWorkbookPath() {
  if (!EXPORT_TEMPLATE_PATH) {
    return null;
  }

  const templatePath = path.resolve(EXPORT_TEMPLATE_PATH);
  return fs.existsSync(templatePath) ? templatePath : null;
}

function extractTemplateDefaultLocation(workbook) {
  const mainSheet = findTemplateInventoryWorksheet(workbook) || workbook.worksheets[0];
  const title = cellToText(mainSheet && mainSheet.getCell("A1").value).replace(/inventory/gi, "").trim();
  return normalizeLabel(title);
}

function extractTemplateCatalogItems(workbook) {
  const itemsByName = new Map();
  const inventoryWorksheet = findTemplateInventoryWorksheet(workbook);

  if (inventoryWorksheet) {
    extractTemplateCatalogColumn(inventoryWorksheet, 1, itemsByName, {
      quantityColumn: 2,
      useBoldCategoryHeaders: true
    });
    extractTemplateCatalogColumn(inventoryWorksheet, 4, itemsByName, {
      quantityColumn: 5,
      useBoldCategoryHeaders: true
    });
    return [...itemsByName.values()];
  }

  for (const worksheet of workbook.worksheets) {
    if (isTemplateInventoryWorksheet(worksheet)) {
      extractTemplateCatalogColumn(worksheet, 1, itemsByName);
      extractTemplateCatalogColumn(worksheet, 4, itemsByName);
      continue;
    }

    if (worksheet.name === "page-1_table-2") {
      extractTemplateCatalogColumn(worksheet, 1, itemsByName);
      continue;
    }

    if (worksheet.name === "page-1_table-1 (2)") {
      extractTemplateCatalogColumn(worksheet, 1, itemsByName);
      extractTemplateCatalogColumn(worksheet, 2, itemsByName);
    }
  }

  return [...itemsByName.values()];
}

function findTemplateInventoryWorksheet(workbook) {
  return workbook.worksheets.find((worksheet) => isTemplateInventoryWorksheet(worksheet))
    || workbook.getWorksheet("Page 1")
    || workbook.getWorksheet("Sheet2")
    || null;
}

function isTemplateInventoryWorksheet(worksheet) {
  if (!worksheet) {
    return false;
  }

  const title = normalizeLookup(cellToText(worksheet.getCell("A1").value));
  const leftLabel = normalizeLookup(cellToText(worksheet.getCell("A3").value));
  const leftQuantity = normalizeLookup(cellToText(worksheet.getCell("B3").value));
  const rightLabel = normalizeLookup(cellToText(worksheet.getCell("D3").value));
  const rightQuantity = normalizeLookup(cellToText(worksheet.getCell("E3").value));

  return title.includes("inventory")
    && leftLabel === "items/description"
    && leftQuantity === "btl"
    && rightLabel === "items/description"
    && rightQuantity === "btl";
}

function extractTemplateCatalogColumn(worksheet, labelColumn, itemsByName, options = {}) {
  let currentCategory = "";
  const quantityColumn = Number(options.quantityColumn || 0);
  const useBoldCategoryHeaders = Boolean(options.useBoldCategoryHeaders);

  for (let rowIndex = 1; rowIndex <= worksheet.rowCount; rowIndex += 1) {
    const row = worksheet.getRow(rowIndex);
    const labelCell = row.getCell(labelColumn);
    const quantityCell = quantityColumn ? row.getCell(quantityColumn) : null;
    const label = normalizeLabel(cellToText(labelCell.value));
    if (!label) {
      continue;
    }

    if (isTemplateHeaderValue(label)) {
      continue;
    }

    const category = useBoldCategoryHeaders
      ? inferTemplateCategoryHeader(labelCell, quantityCell, label)
      : canonicalTemplateCategory(label);
    if (category) {
      currentCategory = category;
      continue;
    }

    const key = normalizeLookup(label);
    if (!key) {
      continue;
    }

    if (!itemsByName.has(key)) {
      itemsByName.set(key, {
        productName: label,
        category: currentCategory
      });
      continue;
    }

    const existing = itemsByName.get(key);
    if (!existing.category && currentCategory) {
      existing.category = currentCategory;
    }
  }
}

function inferTemplateCategoryHeader(labelCell, quantityCell, label) {
  const mappedCategory = canonicalTemplateCategory(label);
  if (mappedCategory) {
    return mappedCategory;
  }

  if (hasTemplateCategoryStyle(labelCell)) {
    return formatTemplateCategoryLabel(label);
  }

  return "";
}

function formatTemplateCategoryLabel(value) {
  const text = normalizeLabel(value).toLowerCase();
  if (!text) {
    return "";
  }

  return text.charAt(0).toUpperCase() + text.slice(1);
}

function hasTemplateCategoryStyle(cell) {
  if (!cell) {
    return false;
  }

  if (cell.font && cell.font.bold) {
    return true;
  }

  const fill = cell.fill;
  return Boolean(
    fill &&
    fill.type === "pattern" &&
    fill.pattern === "solid" &&
    fill.fgColor
  );
}

function isTemplateHeaderValue(value) {
  const normalized = normalizeLookup(value);
  return normalized === "items/description"
    || normalized === "btl"
    || normalized.startsWith("date:")
    || normalized.endsWith("inventory");
}

function canonicalTemplateCategory(value) {
  return TEMPLATE_CATEGORY_LOOKUP.get(normalizeLookup(value)) || "";
}

function buildCurrentInventory(store, requestedDate) {
  const dataset = buildInventoryDataset(store);
  const activeDate = dataset.availableDates.includes(requestedDate) ? requestedDate : dataset.latestDate;
  const latestRecords = activeDate
    ? dataset.records.filter((record) => record.inventoryDate === activeDate)
    : [];
  const totals = new Map();

  for (const record of latestRecords) {
    totals.set(record.location, (totals.get(record.location) || 0) + Number(record.quantity || 0));
  }

  return {
    latestDate: dataset.latestDate,
    activeDate,
    totalsByLocation: [...totals.entries()]
      .map(([location, quantity]) => ({
        location,
        quantity: Math.round(quantity * 100) / 100
      }))
      .sort((a, b) => a.location.localeCompare(b.location)),
    records: latestRecords
      .slice()
      .sort((a, b) =>
        (a.category || "").localeCompare(b.category || "") ||
        a.location.localeCompare(b.location) ||
        a.productName.localeCompare(b.productName)
      ),
    availableDates: dataset.availableDates,
    allLocations: dataset.allLocations,
    allCategories: dataset.allCategories,
    allProducts: dataset.allProducts,
    sessionCount: dataset.sessionCount,
    totalRecordCount: dataset.totalRecordCount
  };
}

function resolveExportInventoryDate(store, requestedDate) {
  const dataset = buildInventoryDataset(store);
  if (!requestedDate) {
    if (!dataset.latestDate) {
      throw new Error("There is no data for now.");
    }

    return dataset.latestDate;
  }

  const exportDate = normalizeIsoDate(requestedDate);
  if (!exportDate) {
    throw new Error("Export date must use YYYY-MM-DD.");
  }

  if (!dataset.availableDates.includes(exportDate)) {
    throw new Error(`No inventory data is saved for ${exportDate}.`);
  }

  return exportDate;
}

function buildRecipePayload(store) {
  const recipes = Array.isArray(store.recipes) ? store.recipes : [];
  return {
    recipes: recipes
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name)),
    categories: uniqueSorted(recipes.map((recipe) => recipe.category).filter(Boolean))
  };
}

function saveRecipe(payload) {
  const recipeId = String(payload.id || "").trim();
  const name = String(payload.name || "").trim();
  const category = normalizeLabel(payload.category);
  const glass = normalizeLabel(payload.glass);
  const garnish = normalizeLabel(payload.garnish);
  const method = String(payload.method || "").trim();
  const notes = String(payload.notes || "").trim();
  const ingredients = normalizeIngredients(payload.ingredients);

  if (!name) {
    throw new Error("Recipe name is required.");
  }
  if (!ingredients.length) {
    throw new Error("Add at least one ingredient.");
  }
  if (!method) {
    throw new Error("Recipe method is required.");
  }

  const store = readJson(RECIPE_STORE_PATH, { recipes: [] });
  const now = new Date().toISOString();
  const existing = recipeId
    ? store.recipes.find((recipe) => recipe.id === recipeId)
    : store.recipes.find((recipe) => normalizeLookup(recipe.name) === normalizeLookup(name));
  const duplicateByName = store.recipes.find((recipe) =>
    recipe.id !== (existing && existing.id) &&
    normalizeLookup(recipe.name) === normalizeLookup(name)
  );

  if (duplicateByName) {
    throw new Error("A recipe with this name already exists.");
  }

  if (existing) {
    existing.name = name;
    existing.category = category;
    existing.glass = glass;
    existing.garnish = garnish;
    existing.ingredients = ingredients;
    existing.method = method;
    existing.notes = notes;
    existing.updatedAt = now;
  } else {
    store.recipes.push({
      id: recipeId || crypto.randomUUID(),
      name,
      category,
      glass,
      garnish,
      ingredients,
      method,
      notes,
      createdAt: now,
      updatedAt: now
    });
  }

  writeJson(RECIPE_STORE_PATH, store);
  return buildRecipePayload(store);
}

function deleteRecipe(recipeId) {
  const store = readJson(RECIPE_STORE_PATH, { recipes: [] });
  const nextRecipes = store.recipes.filter((recipe) => recipe.id !== recipeId);
  if (nextRecipes.length === store.recipes.length) {
    throw new Error("Recipe not found.");
  }
  store.recipes = nextRecipes;
  writeJson(RECIPE_STORE_PATH, store);
}

function normalizeIngredients(value) {
  const lines = Array.isArray(value)
    ? value
    : String(value || "")
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);

  return lines
    .map((item) => {
      if (typeof item === "string") {
        const [namePart, amountPart = ""] = item.split(/\s*[-:]\s*/, 2);
        return {
          item: namePart.trim(),
          amount: amountPart.trim()
        };
      }

      return {
        item: String(item.item || "").trim(),
        amount: String(item.amount || "").trim()
      };
    })
    .filter((item) => item.item);
}

function updateInventoryRecord(recordId, payload) {
  const store = sanitizeInventoryStore(readJson(INVENTORY_STORE_PATH, { sessions: [], records: [] }));
  const record = store.records.find((item) => item.id === recordId);

  if (!record) {
    throw new Error("Inventory record not found.");
  }

  const inventoryDate = normalizeIsoDate(payload.inventoryDate || record.inventoryDate);
  const location = String(payload.location || record.location || "").trim();
  const category = normalizeLabel(payload.category ?? record.category);
  const productName = String(payload.productName || record.productName || "").trim();
  const unit = String(payload.unit || record.unit || "BTL").trim() || "BTL";
  const quantity = Number(payload.quantity ?? record.quantity);

  if (!inventoryDate) {
    throw new Error("Stock row needs a valid date.");
  }
  if (!location) {
    throw new Error("Stock row needs a location.");
  }
  if (!productName) {
    throw new Error("Stock row needs a product name.");
  }
  if (!Number.isFinite(quantity)) {
    throw new Error("Stock row needs a numeric quantity.");
  }

  const duplicate = store.records.find((item) =>
    item.id !== record.id &&
    normalizeIsoDate(item.inventoryDate) === inventoryDate &&
    normalizeLookup(item.location) === normalizeLookup(location) &&
    normalizeLookup(item.productName) === normalizeLookup(productName)
  );

  if (duplicate) {
    throw new Error("Another stock row already uses the same date, location, and product.");
  }

  record.inventoryDate = inventoryDate;
  record.location = location;
  record.category = category;
  record.productName = productName;
  record.quantity = roundQuantity(quantity);
  record.unit = unit;
  record.confirmedAt = new Date().toISOString();
  record.sourceSheet = record.sourceSheet || "Manual Entry";
  record.sourceRow = Number.isFinite(Number(record.sourceRow)) ? Number(record.sourceRow) : 0;

  if (String(record.sessionId || "").startsWith("manual-")) {
    record.sessionId = getManualSessionId(inventoryDate);
    record.fileName = "Manual online entry";
  }

  const nextStore = syncInventorySessions(store);
  writeJson(INVENTORY_STORE_PATH, nextStore);

  return {
    ok: true,
    latestInventory: buildCurrentInventory(nextStore),
    inventoryDataset: buildInventoryDataset(nextStore)
  };
}

function deleteInventoryRecord(recordId) {
  const store = sanitizeInventoryStore(readJson(INVENTORY_STORE_PATH, { sessions: [], records: [] }));
  const nextRecords = store.records.filter((record) => record.id !== recordId);

  if (nextRecords.length === store.records.length) {
    throw new Error("Inventory record not found.");
  }

  const nextStore = syncInventorySessions({
    sessions: store.sessions,
    records: nextRecords
  });
  writeJson(INVENTORY_STORE_PATH, nextStore);

  return {
    ok: true,
    latestInventory: buildCurrentInventory(nextStore),
    inventoryDataset: buildInventoryDataset(nextStore)
  };
}

async function buildExportWorkbookBuffer(inventoryStore, recipeStore, exportDate) {
  const templatePath = resolveTemplateWorkbookPath();
  if (templatePath) {
    try {
      return await buildTemplateWorkbookBuffer(inventoryStore, templatePath, exportDate);
    } catch {
      return buildFallbackExportWorkbookBuffer(inventoryStore, recipeStore, exportDate);
    }
  }

  return buildFallbackExportWorkbookBuffer(inventoryStore, recipeStore, exportDate);
}

async function buildTemplateWorkbookBuffer(inventoryStore, templatePath, exportDate) {
  const dataset = buildInventoryDataset(inventoryStore);
  const activeDate = dataset.availableDates.includes(exportDate) ? exportDate : dataset.latestDate;
  const exportRecords = activeDate
    ? dataset.records.filter((record) => record.inventoryDate === activeDate)
    : [];
  const quantityByProduct = new Map();
  const workbook = new ExcelJS.Workbook();

  for (const record of exportRecords) {
    const key = normalizeLookup(record.productName);
    quantityByProduct.set(key, roundQuantity((quantityByProduct.get(key) || 0) + Number(record.quantity || 0)));
  }

  await workbook.xlsx.readFile(templatePath);

  const targetSheets = workbook.worksheets.filter((worksheet) => isTemplateInventoryWorksheet(worksheet));
  if (!targetSheets.length) {
    const fallbackSheet = findTemplateInventoryWorksheet(workbook);
    if (fallbackSheet) {
      targetSheets.push(fallbackSheet);
    }
  }
  for (const worksheet of targetSheets) {
    worksheet.getCell("A2").value = activeDate ? `Date: ${activeDate}` : "Date:";
    fillTemplateInventoryColumn(worksheet, 1, 2, quantityByProduct);
    fillTemplateInventoryColumn(worksheet, 4, 5, quantityByProduct);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function fillTemplateInventoryColumn(worksheet, labelColumn, quantityColumn, quantityByProduct) {
  for (let rowIndex = 1; rowIndex <= worksheet.rowCount; rowIndex += 1) {
    const row = worksheet.getRow(rowIndex);
    const label = normalizeLabel(cellToText(row.getCell(labelColumn).value));
    if (isTemplateHeaderValue(label)) {
      continue;
    }

    if (!label || canonicalTemplateCategory(label)) {
      row.getCell(quantityColumn).value = null;
      continue;
    }

    const productKey = normalizeLookup(label);
    row.getCell(quantityColumn).value = quantityByProduct.has(productKey)
      ? quantityByProduct.get(productKey)
      : null;
  }
}

async function buildFallbackExportWorkbookBuffer(inventoryStore, recipeStore, exportDate) {
  const dataset = buildInventoryDataset(inventoryStore);
  const currentInventory = buildCurrentInventory(inventoryStore, exportDate);
  const recipes = buildRecipePayload(recipeStore).recipes;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "OB Bar App";
  workbook.created = new Date();

  addWorksheet(workbook, "Summary", [
    { header: "Export inventory date", key: "latestDate", width: 22 },
    { header: "Visible stock rows", key: "visibleRows", width: 18 },
    { header: "All stock rows", key: "allRows", width: 16 },
    { header: "Saved sessions", key: "sessionCount", width: 16 },
    { header: "Saved recipes", key: "recipeCount", width: 16 }
  ], [
    {
      latestDate: currentInventory.latestDate || "",
      visibleRows: currentInventory.records.length,
      allRows: dataset.totalRecordCount,
      sessionCount: dataset.sessionCount,
      recipeCount: recipes.length
    }
  ]);

  addWorksheet(workbook, "Current Stock", [
    { header: "Date", key: "inventoryDate", width: 14 },
    { header: "Category", key: "category", width: 18 },
    { header: "Product", key: "productName", width: 32 },
    { header: "Location", key: "location", width: 18 },
    { header: "Quantity", key: "quantity", width: 12 },
    { header: "Unit", key: "unit", width: 10 },
    { header: "Source", key: "sourceSheet", width: 16 },
    { header: "File", key: "fileName", width: 24 }
  ], currentInventory.records.map((record) => ({
    inventoryDate: record.inventoryDate,
    category: record.category || "",
    productName: record.productName,
    location: record.location,
    quantity: record.quantity,
    unit: record.unit,
    sourceSheet: record.sourceSheet,
    fileName: record.fileName
  })));

  addWorksheet(workbook, "All Inventory", [
    { header: "Date", key: "inventoryDate", width: 14 },
    { header: "Category", key: "category", width: 18 },
    { header: "Product", key: "productName", width: 32 },
    { header: "Location", key: "location", width: 18 },
    { header: "Quantity", key: "quantity", width: 12 },
    { header: "Unit", key: "unit", width: 10 },
    { header: "Source", key: "sourceSheet", width: 16 },
    { header: "Source Row", key: "sourceRow", width: 12 },
    { header: "File", key: "fileName", width: 24 },
    { header: "Session Id", key: "sessionId", width: 38 }
  ], dataset.records.map((record) => ({
    inventoryDate: record.inventoryDate,
    category: record.category || "",
    productName: record.productName,
    location: record.location,
    quantity: record.quantity,
    unit: record.unit,
    sourceSheet: record.sourceSheet,
    sourceRow: record.sourceRow,
    fileName: record.fileName,
    sessionId: record.sessionId
  })));

  addWorksheet(workbook, "Cocktails", [
    { header: "Name", key: "name", width: 24 },
    { header: "Category", key: "category", width: 18 },
    { header: "Glass", key: "glass", width: 18 },
    { header: "Garnish", key: "garnish", width: 22 },
    { header: "Ingredients", key: "ingredients", width: 42 },
    { header: "Method", key: "method", width: 42 },
    { header: "Notes", key: "notes", width: 32 },
    { header: "Updated At", key: "updatedAt", width: 22 }
  ], recipes.map((recipe) => ({
    name: recipe.name,
    category: recipe.category || "",
    glass: recipe.glass || "",
    garnish: recipe.garnish || "",
    ingredients: recipe.ingredients
      .map((item) => `${item.item}${item.amount ? ` - ${item.amount}` : ""}`)
      .join("\n"),
    method: recipe.method,
    notes: recipe.notes || "",
    updatedAt: recipe.updatedAt || ""
  })));

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function addWorksheet(workbook, sheetName, columns, rows) {
  const worksheet = workbook.addWorksheet(sheetName);
  worksheet.columns = columns;
  worksheet.getRow(1).font = { bold: true };
  worksheet.getRow(1).alignment = { vertical: "middle" };
  worksheet.views = [{ state: "frozen", ySplit: 1 }];

  rows.forEach((row) => worksheet.addRow(row));

  worksheet.eachRow((row, rowNumber) => {
    row.alignment = { vertical: "top", wrapText: true };
    if (rowNumber > 1 && rowNumber % 2 === 0) {
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "0F1D1A15" }
      };
    }
  });
}

function cellToText(value) {
  if (value == null) {
    return "";
  }
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text || "").join("");
    }
    if (typeof value.text === "string") {
      return value.text;
    }
    if (typeof value.result === "string" || typeof value.result === "number") {
      return String(value.result);
    }
  }

  return String(value);
}

function sendWorkbook(res, fileName, buffer) {
  res.writeHead(200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Length": buffer.length,
    "Content-Disposition": `attachment; filename="${sanitizeFileName(fileName)}"`,
    "Cache-Control": "no-store"
  });
  res.end(buffer);
}

function normalizeIsoDate(value) {
  const text = String(value || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function normalizeLookup(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeLabel(value) {
  const text = String(value || "").trim();
  return text || "";
}

function roundQuantity(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function uniqueSorted(values) {
  return [...new Set(values)].sort((a, b) => String(a).localeCompare(String(b)));
}

function uniqueOrdered(values) {
  const seen = new Set();
  const result = [];

  for (const value of values) {
    const label = normalizeLabel(value);
    const key = normalizeLookup(label);
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(label);
  }

  return result;
}

module.exports = {
  server,
  buildAccessInfo,
  buildCurrentInventory,
  buildInventoryDataset,
  saveManualInventoryEntry,
  updateInventoryRecord,
  deleteInventoryRecord,
  saveRecipe,
  deleteRecipe
};

function serveStatic(req, res, pathname) {
  const cleanPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(PUBLIC_DIR, path.normalize(cleanPath).replace(/^\\+|^\/+/, ""));

  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found.");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp"
  };

  const file = loadStaticFile(filePath);
  const headers = {
    "Content-Type": contentTypes[ext] || "application/octet-stream",
    // Let the browser keep a copy but check with the server before using it,
    // so edits to the app still show up on the next load.
    "Cache-Control": "no-cache",
    ETag: file.etag,
    Vary: "Accept-Encoding"
  };

  if (req.headers["if-none-match"] === file.etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }

  let body = file.raw;
  if (COMPRESSIBLE_EXTENSIONS.has(ext) && acceptsGzip(req)) {
    file.gzipped = file.gzipped || zlib.gzipSync(file.raw, { level: 9 });
    body = file.gzipped;
    headers["Content-Encoding"] = "gzip";
  }

  headers["Content-Length"] = body.length;
  res.writeHead(200, headers);
  res.end(body);
}

function loadStaticFile(filePath) {
  const stats = fs.statSync(filePath);
  const cached = staticFileCache.get(filePath);
  if (cached && cached.mtimeMs === stats.mtimeMs && cached.size === stats.size) {
    return cached;
  }

  const raw = fs.readFileSync(filePath);
  const file = {
    mtimeMs: stats.mtimeMs,
    size: stats.size,
    raw,
    gzipped: null,
    etag: `"${crypto.createHash("sha1").update(raw).digest("base64url")}"`
  };
  staticFileCache.set(filePath, file);
  return file;
}
