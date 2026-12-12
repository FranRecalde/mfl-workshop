param(
    [Parameter(Mandatory = $true)][string]$In,
    [Parameter(Mandatory = $true)][string]$Out
)
# Saves a Word or PowerPoint file as PDF using the Office installed on this computer.
# Used to read the resource and to make its thumbnail. The original file is not changed.
# If this hangs, Word or PowerPoint is probably showing a dialog: ask the user to close it.
$ErrorActionPreference = 'Stop'
$In = (Resolve-Path $In).Path
$Out = [System.IO.Path]::GetFullPath($Out)
$ext = [System.IO.Path]::GetExtension($In).ToLower()

if ($ext -in '.doc', '.docx') {
    $app = New-Object -ComObject Word.Application
    $app.Visible = $false
    $hadDocs = $app.Documents.Count -gt 0
    try {
        # Open(FileName, ConfirmConversions, ReadOnly)
        $doc = $app.Documents.Open($In, $false, $true)
        $doc.SaveAs2($Out, 17)   # wdFormatPDF
        $doc.Close($false)
    } finally {
        if (-not $hadDocs) { $app.Quit() }
    }
} elseif ($ext -in '.ppt', '.pptx') {
    $app = New-Object -ComObject PowerPoint.Application
    $hadPres = $app.Presentations.Count -gt 0
    try {
        # Open(FileName, ReadOnly, Untitled, WithWindow)
        $pres = $app.Presentations.Open($In, -1, 0, 0)
        $pres.SaveAs($Out, 32)   # ppSaveAsPDF
        $pres.Close()
    } finally {
        if (-not $hadPres) { $app.Quit() }
    }
} else {
    throw "Not a Word or PowerPoint file: $In"
}
"saved $Out"
