// Runs the test file written in run-current.txt (headed). Used to start a test with one click from VS Code's NPM Scripts panel.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const targets = fs.readFileSync(path.join(root, 'run-current.txt'), 'utf8').split(/\r?\n/).map(l => l.trim()).filter(Boolean); // one test file per line
console.log(`Running: ${targets.join(', ')}`);
const r = spawnSync('npx', ['playwright', 'test', ...targets, '--headed'], { cwd: root, stdio: 'inherit', shell: true });
process.exit(r.status ?? 1);
