# Data Model

## Design Principles

- Preserve the raw import trail.
- Normalize products, categories, and locations.
- Keep historical snapshots queryable by date.
- Separate import sessions from inventory records.

## Tables

### categories

Purpose:

- canonical inventory categories

Fields:

- `id`
- `name`
- `normalized_name`
- `created_at`
- `updated_at`

### locations

Purpose:

- canonical inventory locations

Fields:

- `id`
- `name`
- `normalized_name`
- `is_active`
- `created_at`
- `updated_at`

Seed values:

- `Bar 1`
- `Bar 2`
- `Bar 3`
- `Store`
- `Bar 2+3` with a historical-only flag if desired

### products

Purpose:

- canonical product list used by reporting and inventory records

Fields:

- `id`
- `name`
- `normalized_name`
- `category_id`
- `brand`
- `size`
- `unit`
- `is_active`
- `created_at`
- `updated_at`

Notes:

- `unit` should default to `BTL`
- `normalized_name` should be unique when practical

### product_aliases

Purpose:

- map messy Excel labels to canonical products

Fields:

- `id`
- `alias_name`
- `normalized_alias_name`
- `product_id`
- `created_at`

Examples:

- `JW BLACK LABEL`
- `J.W. BLACK LABEL`
- `BLACK LABEL`

### inventory_sessions

Purpose:

- represent one upload and its processing lifecycle

Fields:

- `id`
- `title`
- `inventory_date_mode`
- `source_file_name`
- `source_file_hash`
- `import_status`
- `imported_by`
- `created_at`
- `confirmed_at`

Suggested `import_status` values:

- `uploaded`
- `parsed`
- `warning`
- `confirmed`
- `failed`

### inventory_session_dates

Purpose:

- track one or more detected dates for a single upload

Fields:

- `id`
- `inventory_session_id`
- `inventory_date`
- `is_selected`
- `created_at`

Use this when one workbook contains multiple comparison dates.

### inventory_records

Purpose:

- one product quantity for one date and one location

Fields:

- `id`
- `inventory_session_id`
- `inventory_date`
- `product_id`
- `location_id`
- `quantity`
- `source_sheet`
- `source_row`
- `raw_product_name`
- `raw_category_name`
- `raw_location_name`
- `created_at`

Recommended uniqueness candidate:

- `inventory_session_id`
- `inventory_date`
- `location_id`
- `product_id`
- `source_sheet`
- `source_row`

### import_logs

Purpose:

- record parser warnings and failures

Fields:

- `id`
- `inventory_session_id`
- `sheet_name`
- `row_number`
- `severity`
- `message`
- `code`
- `created_at`

Suggested `severity` values:

- `info`
- `warning`
- `error`

### sheet_mappings

Purpose:

- configurable aliases from raw sheet names to locations or skip behavior

Fields:

- `id`
- `raw_sheet_name`
- `normalized_sheet_name`
- `mapped_location_id`
- `sheet_type`
- `is_active`
- `created_at`
- `updated_at`

### category_aliases

Purpose:

- normalize category labels from Excel

Fields:

- `id`
- `alias_name`
- `normalized_alias_name`
- `category_id`
- `created_at`

## Reporting Views

Useful database views or service-level queries:

- current stock by latest date
- stock grouped by location
- stock grouped by category
- product history by date
- comparison between two dates

## Recommended Constraints

- unique index on `locations.normalized_name`
- unique index on `categories.normalized_name`
- index on `inventory_records.inventory_date`
- index on `inventory_records.location_id`
- index on `inventory_records.product_id`
- index on `product_aliases.normalized_alias_name`
- index on `sheet_mappings.normalized_sheet_name`

## Raw vs Final Data

Keep both:

1. Raw import trace
2. Canonical references

That means:

- store raw names from Excel in `inventory_records`
- map to canonical `products`, `categories`, and `locations`
- log unresolved rows instead of deleting them silently
