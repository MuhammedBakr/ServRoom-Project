// Reads the DEVICE location from the Windows Location service. Shared by the test and `npm run check:location`.
const { execFileSync } = require('child_process');

// Method 1: Windows Runtime Geolocator (what Windows apps and browsers use; works with Wi-Fi positioning)
const winrt = [
    "$ErrorActionPreference='Stop'",
    "Add-Type -AssemblyName System.Runtime.WindowsRuntime",
    "$m = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1",
    "[void][Windows.Devices.Geolocation.Geolocator,Windows.Devices.Geolocation,ContentType=WindowsRuntime]",
    "$g = New-Object Windows.Devices.Geolocation.Geolocator",
    "$t = $m.MakeGenericMethod([Windows.Devices.Geolocation.Geoposition]).Invoke($null, @($g.GetGeopositionAsync()))",
    "if (-not $t.Wait(15000)) { throw 'timeout' }",
    "$p = $t.Result.Coordinate.Point.Position",
    "Write-Output ('{0},{1}' -f $p.Latitude.ToString([cultureinfo]::InvariantCulture), $p.Longitude.ToString([cultureinfo]::InvariantCulture))",
].join('; ');

// Method 2: classic GeoCoordinateWatcher
const classic =
    "Add-Type -AssemblyName System.Device; " +
    "$w = New-Object System.Device.Location.GeoCoordinateWatcher([System.Device.Location.GeoPositionAccuracy]::High); " +
    "$null = $w.TryStart($false, [TimeSpan]::FromSeconds(10)); " +
    "$l = $w.Position.Location; " +
    "if (-not $l.IsUnknown) { Write-Output ('{0},{1}' -f $l.Latitude.ToString([cultureinfo]::InvariantCulture), $l.Longitude.ToString([cultureinfo]::InvariantCulture)) }";

function run(name, script, log) {
    try {
        const out = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf-8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
        const [latitude, longitude] = out.split(',').map(Number);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
        log(`  [${name}] no position returned`);
    } catch (e) {
        log(`  [${name}] failed: ${String(e.stderr || e.message || e).trim().split('\n')[0]}`);
    }
    return null;
}

function getWindowsLocation(log = () => {}) {
    if (process.platform !== 'win32') return null;
    return run('Windows Geolocator', winrt, log) || run('GeoCoordinateWatcher', classic, log);
}

module.exports = { getWindowsLocation };
