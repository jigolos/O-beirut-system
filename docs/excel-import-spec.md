# Excel Import Specification

## Goal

Convert inventory workbooks into structured inventory records with:

- inventory date
- location
- category
- product
- quantity
- source workbook metadata

The importer must support both:

1. Legacy comparison workbooks
2. Future normalized workbooks

## Supported Workbook Formats

### Format A: Legacy Comparison Workbook

Expected source sheets may include:

- `Bar 1 comparison`
- `BAR 1 comparison`
- `Bar 2+3 comparison`
- `BAR 2+3 comparison`
- `page-1_table-2`
- `page-1_table-1 (2)`
- `Store`
- calculation or total sheets

Rules:

- Comparison sheets are the preferred source.
- Reference sheets such as `page-1_table-2` and `page-1_table-1 (2)` should be skipped.
- Calculation and total sheets should be skipped by default unless explicitly configured as a source.
- `Bar 2+3` is stored as its own location value when the workbook does not separate Bar 2 and Bar 3.

### Format B: Future Normalized Workbook

Expected source sheets:

- `Bar 1`
- `Bar 2`
- `Bar 3`
- `Store`

Rules:

- Each source sheet represents one location.
- Each sheet may contain one or more date columns.
- Rows are organized by category headers followed by product rows.

## Canonical Locations

Initial location set:

- `Bar 1`
- `Bar 2`
- `Bar 3`
- `Store`
- `Bar 2+3` for historical imports only

The importer must never split `Bar 2+3` into `Bar 2` and `Bar 3` automatically.

## Import Modes

### Snapshot Mode

Import only the latest detected inventory date from each source sheet.

Use when:

- the goal is current stock
- the workbook is a comparison worksheet and only the most recent state matters

### Historical Mode

Import all detected date columns as separate inventory sessions or session snapshots.

Use when:

- the goal is trend analysis
- date-to-date comparisons should be preserved

Default behavior:

- Historical mode enabled

## Sheet Classification

Each worksheet must be classified as one of:

- `source_location`
- `derived_calculation`
- `total_summary`
- `unknown`

### Classification Rules

1. Normalize sheet name:
   - trim spaces
   - collapse duplicate spaces
   - lowercase
2. Match configured aliases:
   - `bar 1 comparison` -> `source_location`
   - `bar 2+3 comparison` -> `source_location`
   - `bar 1` -> `source_location`
   - `bar 2` -> `source_location`
   - `bar 3` -> `source_location`
   - `store` -> `source_location`
   - names containing `calculation` -> `derived_calculation`
   - names containing `total` -> `total_summary`
3. If no alias matches, inspect the sheet body:
   - has date headers and product rows -> `source_location`
   - mostly formulas or summary totals -> non-source

Unknown sheets should be skipped and logged as warnings.

## Sheet-to-Location Mapping

Default mapping:

- `bar 1 comparison` -> `Bar 1`
- `bar 1` -> `Bar 1`
- `bar 2+3 comparison` -> `Bar 2+3`
- `bar 2` -> `Bar 2`
- `bar 3` -> `Bar 3`
- `store` -> `Store`
- `page-1_table-2` -> skip
- `page-1_table-1 (2)` -> skip

Mapping should be configurable in app settings.

## Header Detection

The importer must detect:

- header rows
- product-name column
- one or more date columns

### Header Rules

1. Search the first 15 rows for cells that contain date-like values or date-like labels.
2. Accept:
   - actual Excel date cells
   - strings such as `MON JUNE 9`
   - strings such as `WED JULY 9`
   - strings such as `09/07/2026`
3. Normalize detected dates into ISO format.
4. If year is missing, infer it using:
   - workbook metadata if available
   - import-time default year
   - explicit user confirmation if ambiguity remains

In the sample workbook, date headers appear in rows 1 or 2 depending on the sheet block:

- `MON JUNE 9`
- `WED JULY 9`

If a sheet has multiple valid date columns, all should be listed in preview.

## Category Detection

Category rows define the current category for following product rows.

### Category Row Rule

Treat a row as a category row when:

- the product-name cell contains text
- the text matches a known category or appears in uppercase section style
- quantity/date cells are empty or non-product-like

Examples:

- `VODKA`
- `WHISKEY`
- `GIN`
- `WINE`
- `BEER`

Normalization examples:

- `WHISKY` -> `WHISKEY`
- `VDK` -> `VODKA`

## Product Detection

Treat a row as a product row when:

- a product-like name exists in the name column
- the row is not a category row
- at least one selected date column contains a numeric or parseable quantity

Examples:

- `BELVEDERE 0.75L`
- `CIROC 1.75L`
- `JW BLACK LABEL`
- `TANQUERAY`
- `JOSE CUERVO SILVER`

## Quantity Parsing

Accepted quantity inputs:

- numeric cells
- formula result cells
- numeric strings
- decimals

Conversion rules:

- blank -> `null` during parsing
- optional post-processing may convert `null` to `0` for reporting
- `60.9` -> decimal
- `83` -> decimal
- invalid numeric text -> warning

Do not silently coerce non-numeric garbage values.

## Product Normalization

The importer should preserve both:

- raw product name from Excel
- normalized product mapping

Normalization steps:

1. trim whitespace
2. collapse duplicate spaces
3. uppercase comparison key
4. remove punctuation variants for matching
5. resolve aliases if configured

Examples:

- `BELVEDERE 075` -> `BELVEDERE 0.75L`
- `J W BLACK LABEL` -> `JW BLACK LABEL`

## Preview Requirements

Before confirmation, the app must show:

- source file name
- detected source sheets
- skipped sheets
- detected locations
- detected dates
- total parsed rows
- total product rows
- total categories
- warnings count

Sample warnings:

- unknown sheet skipped
- date column not recognized
- category missing for product row
- duplicate product row in same sheet/date
- invalid quantity
- unmapped location

## Import Output Contract

Each parsed record should contain at least:

- import session id
- inventory date
- location
- category
- product name
- normalized product key
- quantity
- unit
- source file name
- source sheet name
- source row number

Example:

- inventory_date: `2026-07-09`
- location: `Bar 1`
- category: `Vodka`
- product: `Belvedere 0.75L`
- quantity: `60.9`
- unit: `BTL`

## Validation Rules

Import must fail confirmation if:

- no source sheets are detected
- no valid date columns are detected
- no product rows are parsed

Import may still continue with warnings if:

- some rows are skipped
- some products are unmapped
- some quantities are blank

## Future Format Standard

Preferred future workbook structure:

- one sheet per location
- clear date headers
- category rows above grouped products
- no derived totals inside source sheets

Official location sheet names:

- `Bar 1`
- `Bar 2`
- `Bar 3`
- `Store`
