const fs = require("node:fs");
const zlib = require("node:zlib");

function parseWorkbookFile(workbookPath) {
  const workbookBuffer = fs.readFileSync(workbookPath);
  const zipEntries = readZipEntries(workbookBuffer);
  const workbookXml = getXml(zipEntries, "xl/workbook.xml");
  const relsXml = getXml(zipEntries, "xl/_rels/workbook.xml.rels");
  const sharedStrings = parseSharedStrings(zipEntries["xl/sharedStrings.xml"] || "");
  const sheets = parseWorkbookSheets(workbookXml);
  const relationships = parseRelationships(relsXml);
  const fallbackDate = new Date(fs.statSync(workbookPath).mtime);

  const rows = [];
  const warnings = [];
  const skippedSheets = [];
  const sourceSheets = [];
  const detectedDates = new Set();

  for (const sheet of sheets) {
    const targetPath = relationships[sheet.relId];
    const sheetPath = `xl/${targetPath}`;
    const sheetXml = getXml(zipEntries, sheetPath);
    const sheetData = parseSheetCells(sheetXml, sharedStrings);
    const classification = classifySheet(sheet.name, sheetData.cells);
    if (classification.type !== "source") {
      skippedSheets.push({ name: sheet.name, reason: classification.reason });
      continue;
    }

    const blocks = detectBlocks(sheetData.cells, fallbackDate);

    if (!blocks.length) {
      warnings.push({
        sheet: sheet.name,
        severity: "warning",
        message: "No inventory blocks were detected in this source sheet."
      });
      continue;
    }

    const sheetRows = parseSheetRows({
      cells: sheetData.cells,
      maxRow: sheetData.maxRow,
      blocks,
      sheetName: sheet.name,
      location: classification.location,
      warnings
    });

    sheetRows.forEach((row) => rows.push(row));
    blocks.forEach((block) => block.dates.forEach((item) => item.inventoryDate && detectedDates.add(item.inventoryDate)));
    sourceSheets.push({
      name: sheet.name,
      location: classification.location,
      blockCount: blocks.length,
      rowCount: sheetRows.length
    });
  }

  return {
    detectedDates: [...detectedDates].sort(),
    detectedLocations: [...new Set(rows.map((row) => row.location))].sort(),
    sourceSheets,
    skippedSheets,
    warnings,
    summary: {
      rowCount: rows.length,
      warningCount: warnings.length,
      sourceSheetCount: sourceSheets.length,
      locationCount: new Set(rows.map((row) => row.location)).size
    },
    rows
  };
}

function classifySheet(name, cells) {
  const normalized = name.replace(/\s+/g, " ").trim().toLowerCase();
  switch (normalized) {
    case "bar 1 comparison":
      return { type: "source", location: "Bar 1" };
    case "bar 2+3 comparison":
      return { type: "source", location: "Bar 2+3" };
    case "bar 1":
      return { type: "source", location: "Bar 1" };
    case "bar 2":
      return { type: "source", location: "Bar 2" };
    case "bar 3":
      return { type: "source", location: "Bar 3" };
    case "store":
      return { type: "source", location: "Store" };
    case "page-1_table-2":
    case "page-1_table-1 (2)":
      return { type: "skip", reason: "Reference sheet" };
    default:
      if (normalized.includes("calculation")) {
        return { type: "skip", reason: "Derived calculation sheet" };
      }
      if (normalized.includes("total")) {
        return { type: "skip", reason: "Derived totals sheet" };
      }
      if (isLikelyStructuredInventorySheet(cells)) {
        return {
          type: "source",
          location: detectSheetLocation(cells, name)
        };
      }
      return { type: "skip", reason: "Unknown non-source sheet" };
  }
}

function readZipEntries(buffer) {
  const eocdSignature = 0x06054b50;
  let eocdOffset = -1;

  for (let i = buffer.length - 22; i >= 0; i -= 1) {
    if (buffer.readUInt32LE(i) === eocdSignature) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error("Invalid xlsx file: end of central directory not found.");
  }

  const centralDirectoryOffset = buffer.readUInt32LE(eocdOffset + 16);
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const entries = {};
  let cursor = centralDirectoryOffset;

  for (let index = 0; index < totalEntries; index += 1) {
    const signature = buffer.readUInt32LE(cursor);
    if (signature !== 0x02014b50) {
      throw new Error("Invalid xlsx file: central directory entry missing.");
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const fileName = buffer.toString("utf8", cursor + 46, cursor + 46 + fileNameLength);

    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);

    let contentBuffer;
    if (compressionMethod === 0) {
      contentBuffer = compressedData;
    } else if (compressionMethod === 8) {
      contentBuffer = zlib.inflateRawSync(compressedData);
    } else {
      throw new Error(`Unsupported compression method: ${compressionMethod}`);
    }

    entries[fileName] = contentBuffer.toString("utf8");
    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return entries;
}

function getXml(entries, path) {
  const content = entries[path];
  if (!content) {
    throw new Error(`Missing workbook entry: ${path}`);
  }
  return content;
}

function parseSharedStrings(xml) {
  const strings = [];
  for (const inner of matchAllGroups(xml, /<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const directText = matchOne(inner, /<t(?:\s+xml:space="preserve")?>([\s\S]*?)<\/t>/);
    if (directText && !inner.includes("<r")) {
      strings.push(decodeXml(directText));
      continue;
    }

    const runs = matchAllGroups(inner, /<t(?:\s+xml:space="preserve")?>([\s\S]*?)<\/t>/g).map(decodeXml);
    strings.push(runs.join(""));
  }
  return strings;
}

function parseWorkbookSheets(xml) {
  return matchAll(xml, /<sheet\b([^>]+?)\/>/g).map((attrs) => ({
    name: getAttribute(attrs, "name"),
    relId: getAttribute(attrs, "r:id")
  }));
}

function parseRelationships(xml) {
  const relationships = {};
  for (const attrs of matchAll(xml, /<Relationship\b([^>]+?)\/>/g)) {
    const id = getAttribute(attrs, "Id");
    const target = getAttribute(attrs, "Target");
    relationships[id] = target.replace(/\\/g, "/");
  }
  return relationships;
}

function parseSheetCells(xml, sharedStrings) {
  const cells = new Map();
  let maxRow = 0;

  for (const rowMatch of xml.matchAll(/<row\b[^>]*\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowNumber = Number(rowMatch[1]);
    maxRow = Math.max(maxRow, rowNumber);
    const rowInner = rowMatch[2];

    for (const cellMatch of rowInner.matchAll(/<c\b([^>]*?)\br="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = `${cellMatch[1]} ${cellMatch[3]}`;
      const ref = cellMatch[2];
      const inner = cellMatch[4] || "";
      const type = getAttribute(attrs, "t") || "";
      let value = "";

      if (type === "s") {
        const index = Number(matchOne(inner, /<v>([\s\S]*?)<\/v>/) || 0);
        value = sharedStrings[index] || "";
      } else if (type === "inlineStr") {
        value = decodeXml(matchOne(inner, /<t(?:\s+xml:space="preserve")?>([\s\S]*?)<\/t>/) || "");
      } else {
        value = decodeXml(matchOne(inner, /<v>([\s\S]*?)<\/v>/) || "");
      }

      cells.set(ref, value);
    }
  }

  return { cells, maxRow };
}

function detectBlocks(cells, fallbackDate) {
  const blocks = [];

  for (const [ref, value] of cells.entries()) {
    if (String(value).trim().toUpperCase() !== "ITEMS/DESCRIPTION") {
      continue;
    }

    const coords = parseCellRef(ref);
    let bestDates = [];

    for (const offset of [1, 2]) {
      const candidateDates = [];
      for (let column = coords.columnNumber + 1; column <= coords.columnNumber + 4; column += 1) {
        const headerValue = getCellValue(cells, coords.rowNumber - offset, column);
        if (isDateLabel(headerValue)) {
          candidateDates.push({
            columnNumber: column,
            label: headerValue,
            inventoryDate: normalizeDateLabel(headerValue, fallbackDate.getFullYear())
          });
        } else if (candidateDates.length > 0) {
          break;
        }
      }

      if (candidateDates.length > bestDates.length) {
        bestDates = candidateDates;
      }
    }

    if (!bestDates.length) {
      const snapshotColumns = [];
      for (let column = coords.columnNumber + 1; column <= coords.columnNumber + 3; column += 1) {
        const headerValue = getCellValue(cells, coords.rowNumber, column).trim().toUpperCase();
        if (headerValue === "BTL") {
          snapshotColumns.push({
            columnNumber: column,
            label: "BTL",
            inventoryDate: dateToIsoDate(fallbackDate),
            inferred: true
          });
        }
      }
      bestDates = snapshotColumns;
    }

    if (bestDates.length) {
      blocks.push({
        productColumn: coords.columnNumber,
        dataStartRow: coords.rowNumber + 1,
        dates: bestDates
      });
    }
  }

  return blocks.sort((a, b) => a.productColumn - b.productColumn);
}

function parseSheetRows({ cells, maxRow, blocks, sheetName, location, warnings }) {
  const rows = [];
  const knownCategories = new Set([
    "VODKA",
    "WHISKEY",
    "WHISKY",
    "GIN",
    "TEQUILA",
    "RUM",
    "WINE",
    "BEER",
    "COGNAC",
    "SYRUP",
    "CHAMPAGNE",
    "PROSECO",
    "LIQUORS",
    "SOFT DRINK",
    "JUICES",
    "BAR STUFF"
  ]);

  for (const block of blocks) {
    let currentCategory = null;

    for (let rowNumber = block.dataStartRow; rowNumber <= maxRow; rowNumber += 1) {
      const productName = getCellValue(cells, rowNumber, block.productColumn).trim();
      const dateValues = block.dates.map((dateInfo) => ({
        inventoryDate: dateInfo.inventoryDate,
        quantity: parseNumber(getCellValue(cells, rowNumber, dateInfo.columnNumber))
      }));

      if (isIgnoredLabel(productName)) {
        continue;
      }

      const hasName = Boolean(productName);
      const numericCount = dateValues.filter((item) => item.quantity !== null).length;

      if (!hasName && numericCount === 0) {
        continue;
      }

      if (hasName && shouldTreatAsCategory({ productName, dateValues, knownCategories, cells, rowNumber, productColumn: block.productColumn })) {
        currentCategory = normalizeCategory(productName);
        continue;
      }

      if (!hasName) {
        continue;
      }

      for (const dateValue of dateValues) {
        if (dateValue.quantity === null) {
          continue;
        }

        if (!dateValue.inventoryDate) {
          warnings.push({
            sheet: sheetName,
            rowNumber,
            severity: "warning",
            message: "A date column could not be normalized and was skipped."
          });
          continue;
        }

        rows.push({
          inventoryDate: dateValue.inventoryDate,
          location,
          category: currentCategory,
          productName,
          quantity: dateValue.quantity,
          unit: "BTL",
          sourceSheet: sheetName,
          sourceRow: rowNumber
        });
      }
    }
  }

  return rows;
}

function isCategoryCandidate(value, knownCategories) {
  const upper = value.trim().toUpperCase();
  return knownCategories.has(upper);
}

function normalizeCategory(value) {
  const upper = value.trim().toUpperCase();
  if (upper === "WHISKY") {
    return "Whiskey";
  }
  return upper.charAt(0) + upper.slice(1).toLowerCase();
}

function parseNumber(value) {
  if (value == null || String(value).trim() === "") {
    return null;
  }
  const numeric = Number.parseFloat(String(value).trim());
  return Number.isFinite(numeric) ? Math.round(numeric * 100) / 100 : null;
}

function shouldTreatAsCategory({ productName, dateValues, knownCategories, cells, rowNumber, productColumn }) {
  return isCategoryCandidate(productName, knownCategories);
}

function isIgnoredLabel(value) {
  const text = String(value || "").trim();
  return !text || text === "System.Xml.XmlElement";
}

function parseCellRef(ref) {
  const columnName = ref.replace(/\d/g, "");
  const rowNumber = Number(ref.replace(/\D/g, ""));
  return {
    columnName,
    columnNumber: columnName.split("").reduce((sum, char) => sum * 26 + (char.charCodeAt(0) - 64), 0),
    rowNumber
  };
}

function getColumnName(columnNumber) {
  let number = columnNumber;
  let name = "";
  while (number > 0) {
    number -= 1;
    name = String.fromCharCode(65 + (number % 26)) + name;
    number = Math.floor(number / 26);
  }
  return name;
}

function getCellValue(cells, rowNumber, columnNumber) {
  const ref = `${getColumnName(columnNumber)}${rowNumber}`;
  return cells.get(ref) || "";
}

function isDateLabel(value) {
  const text = String(value || "").trim().toUpperCase();
  return /(MON|TUE|WED|THU|FRI|SAT|SUN)/.test(text) || /(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)/.test(text);
}

function normalizeDateLabel(value, fallbackYear) {
  const text = String(value || "").trim().toUpperCase().replace(/^(MON|TUE|WED|THU|FRI|SAT|SUN)\s+/, "");
  const parts = text.split(/\s+/);
  if (parts.length < 2) {
    return null;
  }

  const monthMap = {
    JAN: 1,
    JANUARY: 1,
    FEB: 2,
    FEBRUARY: 2,
    MAR: 3,
    MARCH: 3,
    APR: 4,
    APRIL: 4,
    MAY: 5,
    JUN: 6,
    JUNE: 6,
    JUL: 7,
    JULY: 7,
    AUG: 8,
    AUGUST: 8,
    SEP: 9,
    SEPTEMBER: 9,
    OCT: 10,
    OCTOBER: 10,
    NOV: 11,
    NOVEMBER: 11,
    DEC: 12,
    DECEMBER: 12
  };

  const month = monthMap[parts[0]];
  const day = Number.parseInt(parts[1], 10);
  if (!month || !Number.isFinite(day)) {
    return null;
  }

  const iso = new Date(Date.UTC(fallbackYear, month - 1, day)).toISOString();
  return iso.slice(0, 10);
}

function dateToIsoDate(value) {
  return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate())).toISOString().slice(0, 10);
}

function isLikelyStructuredInventorySheet(cells) {
  const values = [...cells.values()].map((value) => String(value || "").trim().toUpperCase());
  const hasDateMarker = values.includes("DATE:");
  const descriptionCount = values.filter((value) => value === "ITEMS/DESCRIPTION").length;
  const hasNumericData = [...cells.values()].some((value) => parseNumber(value) !== null);
  return hasDateMarker && descriptionCount >= 1 && hasNumericData;
}

function detectSheetLocation(cells, sheetName) {
  const titleCandidates = [
    getCellValue(cells, 1, 1),
    getCellValue(cells, 1, 2),
    getCellValue(cells, 2, 1)
  ].filter(Boolean);

  const combined = titleCandidates.join(" ").trim().toUpperCase();
  if (combined.includes("O CLUB BAR INVENTORY")) {
    return "O Club Bar";
  }
  if (combined.includes("BAR 1")) {
    return "Bar 1";
  }
  if (combined.includes("BAR 2")) {
    return "Bar 2";
  }
  if (combined.includes("BAR 3")) {
    return "Bar 3";
  }
  if (combined.includes("STORE")) {
    return "Store";
  }
  return humanizeSheetName(sheetName);
}

function humanizeSheetName(sheetName) {
  return String(sheetName)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function decodeXml(value) {
  return String(value)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#xA;/g, "\n");
}

function matchAll(xml, regex) {
  return [...xml.matchAll(regex)].map((match) => match[1]);
}

function matchAllGroups(xml, regex) {
  return [...xml.matchAll(regex)].map((match) => match[1]);
}

function matchOne(xml, regex) {
  const match = xml.match(regex);
  return match ? match[1] : null;
}

function getAttribute(attributes, name) {
  const match = attributes.match(new RegExp(`${escapeRegExp(name)}="([^"]*)"`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = {
  parseWorkbookFile
};
