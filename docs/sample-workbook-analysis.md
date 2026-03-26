# Sample Workbook Analysis

Source file analyzed:

- `C:\Users\Admin\OneDrive\O_beirut jarde.xlsx`

## Workbook Tabs

Detected sheets:

1. `BAR 2+3 comparison`
2. `page-1_table-2`
3. `page-1_table-1 (2)`
4. `BAR 1 comparison`
5. `calculation`
6. `l total tab3 keln`

## Recommended Classification

### Source Sheets

- `BAR 2+3 comparison`
- `BAR 1 comparison`

These are the real import sources.

### Skip By Default

- `page-1_table-2`
- `page-1_table-1 (2)`
- `calculation`
- `l total tab3 keln`

Reasons:

- `page-1_table-2` is a reference list and does not contain date-based stock quantities.
- `page-1_table-1 (2)` appears to be a reference or staging sheet, not a dated stock sheet.
- `calculation` contains derived combined outputs such as `BAR 2 +3`, `BAR 1+STORE`, and `TOTAL`.
- `l total tab3 keln` is a derived totals sheet.

## Real Source Layout

### `BAR 2+3 comparison`

Observed structure:

- row 1 contains a sheet title: `BAR 2 +3`
- row 2 contains date headers for two side-by-side blocks
- row 3 contains `Date:`, `BTL`, and `Items/Description` labels
- inventory blocks are arranged horizontally

Observed date headers:

- `B2 = MON JUNE 9`
- `C2 = WED JULY 9`
- `K2 = MON JUNE 9`
- `L2 = WED JULY 9`

Observed category pattern:

- `A5 = VODKA`
- `A16 = GIN`
- `A23 = TEQUILA`
- `J4 = WHISKEY`

Observed product pattern:

- products appear under a category until the next category row
- quantities are decimal values in the date columns

Examples:

- `A6 = BELVEDERE 0.75L`, `B6 = 74.9`, `C6 = 80`
- `J5 = JW BLACK LABEL`, `K5 = 16.6`, `L5 = 56.9`

### `BAR 1 comparison`

Observed structure:

- row 1 contains date headers
- row 2 contains `Date:`, `BTL`, and `Items/Description` labels
- row 3 begins category markers
- inventory blocks are also arranged horizontally

Observed date headers:

- `B1 = MON JUNE 9`
- `C1 = WED JULY 9`
- `G1 = MON JUNE 9`
- `H1 = WED JULY 9`

Observed category pattern:

- `A4 = VODKA`
- `A15 = GIN`
- `A23 = TEQUILA`
- `F3 = WHISKEY`

Observed product pattern:

- `A5 = BELVEDERE 0.75L`, `B5 = 76.1`, `C5 = 60.9`
- `F4 = JW BLACK LABEL`, `G4 = 153.6`, `H4 = 83`

## Important Parsing Insight

This workbook is not a simple one-table-per-sheet layout.

Each source sheet contains multiple horizontal blocks:

- a left-side category/product section
- a right-side category/product section
- each section has its own product column and date columns

That means the importer must parse a sheet as one or more logical blocks, not just one product column plus one quantity column.

## Block Parsing Rule

For this sample format, a logical block can be detected by:

- one `Items/Description` column
- one or more adjacent date columns labeled with date text

Examples:

- `BAR 1 comparison` block 1:
  - product column `A`
  - date columns `B`, `C`
- `BAR 1 comparison` block 2:
  - product column `F`
  - date columns `G`, `H`
- `BAR 2+3 comparison` block 1:
  - product column `A`
  - date columns `B`, `C`
- `BAR 2+3 comparison` block 2:
  - product column `J`
  - date columns `K`, `L`

## Derived Sheet Behavior

### `calculation`

This sheet appears to aggregate results from:

- `BAR 2 +3`
- `BAR 1+STORE`
- `TOTAL`

It should not be treated as a raw source because importing it would duplicate data and mix derived totals with original location counts.

### `l total tab3 keln`

This sheet is a totals-only output and should be skipped during import.

## Import Recommendation For This Sample

Use this exact behavior:

1. Read only `BAR 1 comparison` and `BAR 2+3 comparison`.
2. Detect repeated horizontal blocks inside each sheet.
3. Parse all detected date columns.
4. Treat category rows as section markers.
5. Preserve `Bar 2+3` as a historical location.
6. Skip calculation, total, and page tables.

## What This Means For The App

The importer for your real files should be built around:

- workbook-level sheet detection
- per-sheet block detection
- per-block date extraction
- category-aware row parsing
- normalization after parsing

This sample confirms that the importer should not assume:

- one table per sheet
- one quantity column per sheet
- one fixed header row for every tab
