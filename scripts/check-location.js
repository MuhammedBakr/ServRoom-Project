// Prints the DEVICE location that the tests will use (read from the Windows Location service).
// Run with:  npm run check:location
const { getWindowsLocation } = require('./windows-location');

if (process.platform !== 'win32') {
    console.log('This check reads the Windows location, so it only works on Windows.');
    process.exit(1);
}
console.log('Reading the device location from Windows (can take up to ~30 seconds)...');
const loc = getWindowsLocation(console.log);
if (loc) {
    console.log(`\nDevice location: ${loc.latitude}, ${loc.longitude}`);
    console.log(`Open to verify: https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`);
} else {
    console.log('\nCould not read the device location. Please send me the lines above.');
    process.exit(1);
}
