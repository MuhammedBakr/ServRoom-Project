import fs from "fs";
import path from "path";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mammoth = require("mammoth");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require("pdf-parse/lib/pdf-parse.js");

// Plain text of an uploaded file (.docx, .pdf, .txt, .md, .csv)
export async function readFileText(filePath: string): Promise<string> {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === ".docx") return (await mammoth.extractRawText({ path: filePath })).value as string;
    if (ext === ".pdf") return (await pdfParse(fs.readFileSync(filePath))).text as string;
    if (['.txt', '.md', '.csv'].includes(ext)) return fs.readFileSync(filePath, "utf-8");
    throw new Error(`Cannot read the text of "${path.basename(filePath)}" (only .docx, .pdf, .txt, .md, .csv are supported)`);
}
