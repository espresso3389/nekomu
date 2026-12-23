# Inspect the actual installers without deploying either of them on the build host.
$ErrorActionPreference = 'Stop'
$version = $env:NEKOMU_VERSION
if (!$version) { $version = (Get-Content -Raw "$PSScriptRoot/../package.json" | ConvertFrom-Json).version }
$version = ($version -replace '-.*$', '') + '.0'
$publisher = $env:NEKOMU_PUBLISHER

foreach ($arch in 'x64', 'arm64') {
    $file = if ($arch -eq 'x64') { 'nekomu.msix' } else { 'nekomu-arm64.msix' }
    $machine = if ($arch -eq 'x64') { 0x8664 } else { 0xaa64 }
    $package = [IO.Compression.ZipFile]::OpenRead("$PSScriptRoot/../dist/desktop/$arch/$file")
    try {
        $manifest = [xml]::new()
        $stream = $package.GetEntry('AppxManifest.xml').Open()
        try { $manifest.Load($stream) } finally { $stream.Dispose() }
        $id = $manifest.Package.Identity
        if (!$publisher) { $publisher = $id.Publisher }
        if (!$publisher -or $id.Publisher -cne $publisher -or $id.Name -cne 'Nekomu.Desktop' -or
            $id.Version -ne $version -or $id.ProcessorArchitecture -ne $arch) {
            throw "Unexpected identity in $file ($($id.OuterXml))"
        }

        # A cross-build can accidentally package an x64 executable under an ARM64 manifest.
        $exe = $package.GetEntry($manifest.Package.Applications.Application.Executable).Open()
        $buffer = [IO.MemoryStream]::new()
        try {
            $exe.CopyTo($buffer)
            $bytes = $buffer.ToArray()
            $offset = [BitConverter]::ToInt32($bytes, 0x3c)
            if ([BitConverter]::ToUInt32($bytes, $offset) -ne 0x4550 -or
                [BitConverter]::ToUInt16($bytes, $offset + 4) -ne $machine) {
                throw "Expected a native $arch executable in $file"
            }
        } finally {
            $exe.Dispose()
            $buffer.Dispose()
        }
        Write-Output "Verified $file ($arch, $version)"
    } finally {
        $package.Dispose()
    }
}
