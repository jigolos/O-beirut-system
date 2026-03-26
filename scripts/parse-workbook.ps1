param(
  [Parameter(Mandatory = $true)]
  [string]$WorkbookPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.IO.Compression.FileSystem

function Normalize-SheetName {
  param([string]$Name)
  return (($Name -replace "\s+", " ").Trim().ToLowerInvariant())
}

function Classify-Sheet {
  param([string]$Name)

  $normalized = Normalize-SheetName $Name

  switch ($normalized) {
    "bar 1 comparison" { return @{ type = "source"; location = "Bar 1" } }
    "bar 2+3 comparison" { return @{ type = "source"; location = "Bar 2+3" } }
    "bar 1" { return @{ type = "source"; location = "Bar 1" } }
    "bar 2" { return @{ type = "source"; location = "Bar 2" } }
    "bar 3" { return @{ type = "source"; location = "Bar 3" } }
    "store" { return @{ type = "source"; location = "Store" } }
    "page-1_table-2" { return @{ type = "skip"; reason = "Reference sheet" } }
    "page-1_table-1 (2)" { return @{ type = "skip"; reason = "Reference sheet" } }
    default {
      if ($normalized -like "*calculation*") {
        return @{ type = "skip"; reason = "Derived calculation sheet" }
      }
      if ($normalized -like "*total*") {
        return @{ type = "skip"; reason = "Derived totals sheet" }
      }
      return @{ type = "skip"; reason = "Unknown non-source sheet" }
    }
  }
}

function Get-ColumnName {
  param([int]$ColumnNumber)
  $name = ""
  $number = $ColumnNumber
  while ($number -gt 0) {
    $number--
    $name = [char](65 + ($number % 26)) + $name
    $number = [math]::Floor($number / 26)
  }
  return $name
}

function Get-ColumnNumber {
  param([string]$ColumnName)
  $sum = 0
  foreach ($char in $ColumnName.ToCharArray()) {
    $sum = ($sum * 26) + ([int][char]::ToUpperInvariant($char) - 64)
  }
  return $sum
}

function Get-CellCoordinates {
  param([string]$CellRef)
  $columnName = ($CellRef -replace "\d", "")
  $rowNumber = [int](($CellRef -replace "\D", ""))
  return @{
    columnName = $columnName
    columnNumber = (Get-ColumnNumber $columnName)
    rowNumber = $rowNumber
  }
}

function Read-XmlEntry {
  param(
    [System.IO.Compression.ZipArchive]$Zip,
    [string]$Path
  )

  $entry = $Zip.GetEntry($Path)
  if (-not $entry) {
    throw "Zip entry not found: $Path"
  }

  $reader = New-Object System.IO.StreamReader($entry.Open())
  try {
    [xml]$xml = $reader.ReadToEnd()
    return $xml
  } finally {
    $reader.Close()
  }
}

function Get-SharedStrings {
  param([System.IO.Compression.ZipArchive]$Zip)

  $entry = $Zip.GetEntry("xl/sharedStrings.xml")
  if (-not $entry) {
    return @()
  }

  [xml]$sharedXml = Read-XmlEntry -Zip $Zip -Path "xl/sharedStrings.xml"
  $strings = @()

  foreach ($si in $sharedXml.sst.si) {
    if ($si.PSObject.Properties.Name -contains "t" -and $null -ne $si.t) {
      $strings += [string]$si.t
    } elseif ($si.PSObject.Properties.Name -contains "r" -and $null -ne $si.r) {
      $parts = @()
      foreach ($run in $si.r) {
        if ($run.PSObject.Properties.Name -contains "t") {
          $parts += [string]$run.t
        }
      }
      $strings += ($parts -join "")
    } else {
      $strings += ""
    }
  }

  return $strings
}

function Get-CellValue {
  param(
    $Cell,
    [array]$SharedStrings
  )

  $type = ""
  if ($Cell.PSObject.Properties.Name -contains "t") {
    $type = [string]$Cell.t
  }
  if ($type -eq "s") {
    $index = [int]$Cell.v
    return [string]$SharedStrings[$index]
  }
  if ($type -eq "inlineStr") {
    if ($Cell.PSObject.Properties.Name -contains "is" -and $Cell.is.PSObject.Properties.Name -contains "t") {
      return [string]$Cell.is.t
    }
    return ""
  }
  if ($Cell.PSObject.Properties.Name -contains "v") {
    return [string]$Cell.v
  }
  return ""
}

function Get-SheetData {
  param(
    [System.IO.Compression.ZipArchive]$Zip,
    [string]$SheetPath,
    [array]$SharedStrings
  )

  [xml]$sheetXml = Read-XmlEntry -Zip $Zip -Path $SheetPath
  $cellMap = @{}
  $maxRow = 0

  foreach ($row in $sheetXml.worksheet.sheetData.row) {
    $rowNumber = [int]$row.r
    if ($rowNumber -gt $maxRow) {
      $maxRow = $rowNumber
    }

    foreach ($cell in $row.c) {
      $cellMap[[string]$cell.r] = Get-CellValue -Cell $cell -SharedStrings $SharedStrings
    }
  }

  return @{
    cells = $cellMap
    maxRow = $maxRow
  }
}

function Get-CellFromMap {
  param(
    [hashtable]$CellMap,
    [int]$RowNumber,
    [int]$ColumnNumber
  )

  $ref = "{0}{1}" -f (Get-ColumnName $ColumnNumber), $RowNumber
  if ($CellMap.ContainsKey($ref)) {
    return [string]$CellMap[$ref]
  }
  return ""
}

function Test-DateLabel {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) {
    return $false
  }

  $text = $Value.Trim().ToUpperInvariant()
  return $text -match "(MON|TUE|WED|THU|FRI|SAT|SUN)" -or $text -match "(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)"
}

function Convert-DateLabel {
  param(
    [string]$Value,
    [datetime]$FallbackDate
  )

  $text = $Value.Trim().ToUpperInvariant()
  $clean = $text -replace "^(MON|TUE|WED|THU|FRI|SAT|SUN)\s+", ""
  $parts = $clean.Split(" ", [System.StringSplitOptions]::RemoveEmptyEntries)
  if ($parts.Count -lt 2) {
    return $null
  }

  $monthMap = @{
    JAN = 1; JANUARY = 1
    FEB = 2; FEBRUARY = 2
    MAR = 3; MARCH = 3
    APR = 4; APRIL = 4
    MAY = 5
    JUN = 6; JUNE = 6
    JUL = 7; JULY = 7
    AUG = 8; AUGUST = 8
    SEP = 9; SEPTEMBER = 9
    OCT = 10; OCTOBER = 10
    NOV = 11; NOVEMBER = 11
    DEC = 12; DECEMBER = 12
  }

  $monthToken = $parts[0]
  if (-not $monthMap.ContainsKey($monthToken)) {
    return $null
  }

  $dayNumber = 0
  if (-not [int]::TryParse($parts[1], [ref]$dayNumber)) {
    return $null
  }

  return (Get-Date -Year $FallbackDate.Year -Month $monthMap[$monthToken] -Day $dayNumber -Hour 0 -Minute 0 -Second 0).ToString("yyyy-MM-dd")
}

function Get-Blocks {
  param(
    [hashtable]$CellMap,
    [datetime]$FallbackDate
  )

  $blocks = @()
  foreach ($cellRef in $CellMap.Keys) {
    $value = [string]$CellMap[$cellRef]
    if ($value.Trim().ToUpperInvariant() -ne "ITEMS/DESCRIPTION") {
      continue
    }

    $coords = Get-CellCoordinates $cellRef
    $bestDates = @()

    foreach ($offset in @(1, 2)) {
      $candidateDates = @()

      for ($column = $coords.columnNumber + 1; $column -le $coords.columnNumber + 4; $column++) {
        $headerValue = Get-CellFromMap -CellMap $CellMap -RowNumber ($coords.rowNumber - $offset) -ColumnNumber $column
        if (Test-DateLabel $headerValue) {
          $candidateDates += @{
            columnNumber = $column
            label = $headerValue
            inventoryDate = (Convert-DateLabel -Value $headerValue -FallbackDate $FallbackDate)
          }
        } elseif ($candidateDates.Count -gt 0) {
          break
        }
      }

      if ($candidateDates.Count -gt $bestDates.Count) {
        $bestDates = $candidateDates
      }
    }

    if ($bestDates.Count -gt 0) {
      $blocks += @{
        productColumn = $coords.columnNumber
        dataStartRow = $coords.rowNumber + 1
        dates = $bestDates
      }
    }
  }

  return @($blocks | Sort-Object { $_.productColumn })
}

function Parse-Number {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) {
    return $null
  }

  $number = 0.0
  if ([double]::TryParse($Value.Trim(), [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$number)) {
    return [math]::Round($number, 2)
  }
  return $null
}

function Get-CategoryName {
  param([string]$Value)
  $upper = $Value.Trim().ToUpperInvariant()
  switch ($upper) {
    "WHISKY" { return "Whiskey" }
    default {
      return (Get-Culture).TextInfo.ToTitleCase($upper.ToLowerInvariant())
    }
  }
}

function Parse-SheetRows {
  param(
    [hashtable]$CellMap,
    [int]$MaxRow,
    [array]$Blocks,
    [string]$SheetName,
    [string]$Location,
    [ref]$Warnings
  )

  $rows = @()
  $knownCategories = @("VODKA", "WHISKEY", "WHISKY", "GIN", "TEQUILA", "RUM", "WINE", "BEER", "COGNAC", "SYRUP")

  foreach ($block in $Blocks) {
    $currentCategory = $null

    for ($rowNumber = $block.dataStartRow; $rowNumber -le $MaxRow; $rowNumber++) {
      $productName = Get-CellFromMap -CellMap $CellMap -RowNumber $rowNumber -ColumnNumber $block.productColumn
      $dateValues = @()

      foreach ($dateInfo in $block.dates) {
        $rawValue = Get-CellFromMap -CellMap $CellMap -RowNumber $rowNumber -ColumnNumber $dateInfo.columnNumber
        $dateValues += @{
          inventoryDate = $dateInfo.inventoryDate
          quantity = (Parse-Number $rawValue)
        }
      }

      $hasName = -not [string]::IsNullOrWhiteSpace($productName)
      $numericCount = @($dateValues | Where-Object { $null -ne $_.quantity }).Count

      if (-not $hasName -and $numericCount -eq 0) {
        continue
      }

      if ($hasName -and $numericCount -eq 0) {
        $candidate = $productName.Trim()
        $upper = $candidate.ToUpperInvariant()
        if ($knownCategories -contains $upper -or $candidate -cmatch "^[A-Z0-9 +&.'/-]+$") {
          $currentCategory = Get-CategoryName $candidate
          continue
        }
      }

      if (-not $hasName) {
        continue
      }

      foreach ($dateValue in $dateValues) {
        if ($null -eq $dateValue.quantity) {
          continue
        }

        if (-not $dateValue.inventoryDate) {
          $Warnings.Value += @{
            sheet = $SheetName
            rowNumber = $rowNumber
            severity = "warning"
            message = "A date column could not be normalized and was skipped."
          }
          continue
        }

        $rows += [ordered]@{
          inventoryDate = $dateValue.inventoryDate
          location = $Location
          category = $currentCategory
          productName = $productName.Trim()
          quantity = $dateValue.quantity
          unit = "BTL"
          sourceSheet = $SheetName
          sourceRow = $rowNumber
        }
      }
    }
  }

  return $rows
}

$fallbackDate = (Get-Item $WorkbookPath).LastWriteTime
$zip = [System.IO.Compression.ZipFile]::OpenRead($WorkbookPath)

try {
  $sharedStrings = Get-SharedStrings -Zip $zip
  [xml]$workbookXml = Read-XmlEntry -Zip $zip -Path "xl/workbook.xml"
  [xml]$relsXml = Read-XmlEntry -Zip $zip -Path "xl/_rels/workbook.xml.rels"

  $relsMap = @{}
  foreach ($rel in $relsXml.Relationships.Relationship) {
    $relsMap[[string]$rel.Id] = "xl/" + ([string]$rel.Target -replace "\\", "/")
  }

  $sourceSheets = @()
  $skippedSheets = @()
  $warnings = @()
  $rows = @()
  $detectedDates = @()

  foreach ($sheet in $workbookXml.workbook.sheets.sheet) {
    $sheetName = [string]$sheet.name
    $relationshipId = [string]$sheet.GetAttribute("id", "http://schemas.openxmlformats.org/officeDocument/2006/relationships")
    $classification = Classify-Sheet $sheetName

    if ($classification.type -ne "source") {
      $skippedSheets += [ordered]@{
        name = $sheetName
        reason = $classification.reason
      }
      continue
    }

    $sheetData = Get-SheetData -Zip $zip -SheetPath $relsMap[$relationshipId] -SharedStrings $sharedStrings
    $blocks = Get-Blocks -CellMap $sheetData.cells -FallbackDate $fallbackDate

    if ($blocks.Count -eq 0) {
      $warnings += @{
        sheet = $sheetName
        severity = "warning"
        message = "No inventory blocks were detected in this source sheet."
      }
      continue
    }

    $sheetRows = Parse-SheetRows -CellMap $sheetData.cells -MaxRow $sheetData.maxRow -Blocks $blocks -SheetName $sheetName -Location $classification.location -Warnings ([ref]$warnings)
    $rows += $sheetRows

    foreach ($block in $blocks) {
      foreach ($dateInfo in $block.dates) {
        if ($dateInfo.inventoryDate) {
          $detectedDates += $dateInfo.inventoryDate
        }
      }
    }

    $sourceSheets += [ordered]@{
      name = $sheetName
      location = $classification.location
      blockCount = $blocks.Count
      rowCount = $sheetRows.Count
    }
  }

  $result = [ordered]@{
    detectedDates = @($detectedDates | Sort-Object -Unique)
    detectedLocations = @($rows | ForEach-Object { $_.location } | Sort-Object -Unique)
    sourceSheets = $sourceSheets
    skippedSheets = $skippedSheets
    warnings = $warnings
    summary = [ordered]@{
      rowCount = $rows.Count
      warningCount = $warnings.Count
      sourceSheetCount = $sourceSheets.Count
      locationCount = (@($rows | ForEach-Object { $_.location } | Sort-Object -Unique)).Count
    }
    rows = $rows
  }

  $result | ConvertTo-Json -Depth 8 -Compress
} finally {
  $zip.Dispose()
}
