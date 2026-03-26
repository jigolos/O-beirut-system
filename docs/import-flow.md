# Import Flow And Parser Pseudocode

## End-to-End Import Flow

1. User uploads workbook.
2. App creates an `inventory_session` with status `uploaded`.
3. Parser opens workbook and classifies sheets.
4. Parser detects candidate date columns for each source sheet.
5. Parser identifies category rows and product rows.
6. Parser extracts raw rows into a preview dataset.
7. App shows preview summary, detected dates, and warnings.
8. User confirms selected dates and rows.
9. App saves normalized inventory records.
10. Session status becomes `confirmed`.

## Parser Responsibilities

- read workbook safely
- classify sheets
- map sheets to locations
- detect dates
- detect categories
- detect product rows
- parse quantities
- normalize names
- emit warnings instead of crashing on messy cells

## Recommended Service Structure

Suggested backend modules:

- `workbook_loader`
- `sheet_classifier`
- `header_detector`
- `date_detector`
- `category_detector`
- `product_matcher`
- `preview_builder`
- `import_confirmer`

## Pseudocode

```text
function importWorkbook(file, mode = "historical"):
    session = createInventorySession(file)

    workbook = openWorkbook(file)
    previewRows = []
    warnings = []
    detectedDates = set()

    for each sheet in workbook.sheets:
        sheetInfo = classifySheet(sheet)

        if sheetInfo.type != "source_location":
            warnings.add(logSkippedSheet(sheet, sheetInfo.type))
            continue

        location = mapSheetToLocation(sheet.name)
        if location is null:
            warnings.add(error("Unmapped location", sheet.name))
            continue

        headerInfo = detectHeaders(sheet)
        dateColumns = detectDateColumns(sheet, headerInfo)

        if dateColumns is empty:
            warnings.add(error("No valid date columns", sheet.name))
            continue

        selectedDateColumns = selectDateColumns(dateColumns, mode)

        currentCategory = null

        for each row in sheet.dataRows:
            if isEmptyRow(row):
                continue

            if isCategoryRow(row, selectedDateColumns):
                currentCategory = normalizeCategory(row.nameCell)
                continue

            if not isProductRow(row, selectedDateColumns):
                continue

            productNameRaw = row.nameCell
            categoryRaw = currentCategory

            if currentCategory is null:
                warnings.add(warn("Missing category", sheet.name, row.index))

            productMatch = matchProduct(productNameRaw, categoryRaw)

            for each dateColumn in selectedDateColumns:
                quantity = parseQuantity(row[dateColumn.columnIndex])

                if quantity is invalid:
                    warnings.add(warn("Invalid quantity", sheet.name, row.index))
                    continue

                detectedDates.add(dateColumn.date)
                previewRows.add({
                    inventory_date: dateColumn.date,
                    location: location,
                    category_raw: categoryRaw,
                    product_raw: productNameRaw,
                    product_id: productMatch?.id,
                    quantity: quantity,
                    source_sheet: sheet.name,
                    source_row: row.index,
                    unit: "BTL"
                })

    savePreview(session, previewRows, warnings, detectedDates)
    return buildPreviewResponse(session, previewRows, warnings, detectedDates)
```

## Confirm Import Pseudocode

```text
function confirmImport(sessionId, selectedDates):
    session = getSession(sessionId)
    previewRows = getPreviewRows(sessionId)

    rowsToImport = filter previewRows where inventory_date in selectedDates

    if rowsToImport is empty:
        raise validationError("No rows selected for import")

    for each row in rowsToImport:
        category = resolveOrCreateCategory(row.category_raw)
        product = resolveOrCreateProduct(row.product_raw, category)
        location = resolveLocation(row.location)

        createInventoryRecord({
            inventory_session_id: session.id,
            inventory_date: row.inventory_date,
            product_id: product.id,
            location_id: location.id,
            quantity: row.quantity,
            source_sheet: row.source_sheet,
            source_row: row.source_row,
            raw_product_name: row.product_raw,
            raw_category_name: row.category_raw,
            raw_location_name: row.location
        })

    markSessionConfirmed(session)
```

## Preview Response Shape

Suggested response payload:

```json
{
  "sessionId": "uuid",
  "fileName": "inventory-july.xlsx",
  "status": "parsed",
  "detectedDates": ["2026-06-09", "2026-07-09"],
  "detectedLocations": ["Bar 1", "Bar 2+3"],
  "sourceSheets": [
    { "name": "BAR 1 comparison", "location": "Bar 1", "rows": 120 },
    { "name": "BAR 2+3 comparison", "location": "Bar 2+3", "rows": 150 }
  ],
  "summary": {
    "categoryCount": 8,
    "productRowCount": 214,
    "warningCount": 5
  },
  "warnings": [
    { "sheet": "calculation", "message": "Skipped derived sheet" }
  ]
}
```

## API Shape

### `POST /imports/upload`

Behavior:

- accept Excel file
- parse workbook
- create preview

### `GET /imports`

Behavior:

- list uploaded sessions and statuses

### `GET /imports/:id/preview`

Behavior:

- return parsed rows summary, dates, and warnings

### `POST /imports/:id/confirm`

Behavior:

- accept selected date mode or explicit date list
- persist final inventory records

### `GET /inventory/current`

Behavior:

- return latest stock snapshot by product and location

### `GET /inventory/by-location`

Behavior:

- return grouped stock totals for a selected date

### `GET /inventory/history`

Behavior:

- return product or location trends over time

### `GET /inventory/compare`

Behavior:

- compare two dates or two locations

## MVP Build Order

1. Create database models for locations, categories, products, sessions, records, and logs.
2. Build workbook upload endpoint.
3. Add parser for source sheet classification and date detection.
4. Add preview generation with warnings.
5. Add confirm import step that persists normalized records.
6. Build inventory list and date comparison pages.

## Recommended First Release Scope

Include:

- upload workbook
- parse legacy comparison sheets
- parse future location sheets
- import one or many dates
- preserve `Bar 2+3` as historical location
- show current stock and date comparison

Defer:

- barcode scanning
- mobile counting forms
- export back to Excel
- automatic low-stock rules
