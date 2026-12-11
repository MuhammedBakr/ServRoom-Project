import fs from "fs";
import path from "path";

export interface ServyResult {
    device: string;
    kind: 'Device identification' | 'Question from the PDF' | 'Question NOT in the PDF';
    image: string;
    question: string;
    answer: string;
    expected: string;
    found: string[];
    missing: string[];
    passed: boolean;
    reason: string;
    steps: string[];
    screenshot?: Buffer;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Builds one HTML file: summary, then per device every step, the answer, the screenshot, and why a check failed
export function writeServyReport(results: ServyResult[], meta: { unit: string; guestUrl: string; startedAt: Date; folder?: string; env?: string }): string {
    const failed = results.filter(r => !r.passed);
    const devices = [...new Set(results.map(r => r.device))];
    const rows = devices.map(d => {
        const rs = results.filter(r => r.device === d);
        const f = rs.filter(r => !r.passed).length;
        return `<tr><td>${esc(d)}</td><td>${rs.length}</td><td>${rs.length - f}</td><td class="${f ? 'bad' : 'ok'}">${f}</td></tr>`;
    }).join('');

    const failList = failed.length
        ? `<ol>${failed.map(r => `<li><b>${esc(r.device)}</b> - ${esc(r.kind)}: "${esc(r.question)}"<br><span class="bad">Why: ${esc(r.reason)}</span></li>`).join('')}</ol>`
        : '<p class="ok">Nothing failed.</p>';

    const body = devices.map(d => {
        const cards = results.filter(r => r.device === d).map((r, i) => `
<div class="card ${r.passed ? 'pass' : 'fail'}">
  <h4>${i + 1}. ${esc(r.kind)} - <span class="${r.passed ? 'ok' : 'bad'}">${r.passed ? 'PASSED' : 'FAILED'}</span></h4>
  <p><b>Steps:</b></p>
  <ol>${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
  <p><b>Question:</b> ${esc(r.question)}<br><b>Image:</b> ${esc(r.image)}</p>
  <p><b>Expected:</b> ${esc(r.expected)}</p>
  <p><b>Key points found:</b> ${r.found.length ? esc(r.found.join(' | ')) : '-'}<br><b>Key points missing:</b> ${r.missing.length ? `<span class="bad">${esc(r.missing.join(' | '))}</span>` : '-'}</p>
  ${r.passed ? '' : `<p class="bad"><b>Why it failed:</b> ${esc(r.reason)}</p>`}
  <p><b>Servy's answer:</b></p><pre>${esc(r.answer || '(no answer)')}</pre>
  ${r.screenshot ? `<img src="data:image/jpeg;base64,${r.screenshot.toString('base64')}">` : ''}
</div>`).join('');
        return `<h2>${esc(d)}</h2>${cards}`;
    }).join('');

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Servy image answers report</title>
<style>body{font-family:Arial,sans-serif;max-width:1000px;margin:24px auto;padding:0 16px;color:#222}
table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 12px}th{background:#f0f0f0}
.ok{color:#0a7a2f;font-weight:bold}.bad{color:#c00000;font-weight:bold}
.card{border:1px solid #ccc;border-left:6px solid #0a7a2f;border-radius:6px;padding:8px 16px;margin:14px 0}
.card.fail{border-left-color:#c00000;background:#fff6f6}pre{white-space:pre-wrap;background:#f6f6f6;padding:8px;border-radius:4px}
img{max-width:100%;border:1px solid #ccc;margin-top:6px}</style></head><body>
<h1>Servy image answers - validation report${meta.env ? ' (' + esc(meta.env) + ')' : ''}</h1>
<p>Unit: <b>${esc(meta.unit)}</b><br>Guest link: ${esc(meta.guestUrl)}<br>Run started: ${meta.startedAt.toLocaleString()}<br>
Checks: <b>${results.length}</b> - passed <span class="ok">${results.length - failed.length}</span> - failed <span class="bad">${failed.length}</span></p>
<table><tr><th>Device</th><th>Checks</th><th>Passed</th><th>Failed</th></tr>${rows}</table>
<h2>What failed and why</h2>${failList}${body}</body></html>`;

    const dir = path.resolve(process.cwd(), 'reports', meta.folder ?? 'ImgAnswersValidationServy');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'report.html');
    fs.writeFileSync(file, html);
    return file;
}
