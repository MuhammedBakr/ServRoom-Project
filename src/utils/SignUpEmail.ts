import fs from "fs";
import path from "path";
import * as testData from "../../test-data/testData.json";

const counterFile = path.resolve(__dirname, '../../test-data/state/signUpCounter.json');

// The e-mail used for every sign up: the original address with "+NNN" before the @,
// e.g. name@gmail.com -> name+006@gmail.com
export const SIGN_UP_BASE_EMAIL: string = testData.signUpEmail;

export function emailWithNumber(base: string, n: number): string {
    const [local, domain] = base.split('@');
    return `${local}+${String(n).padStart(3, '0')}@${domain}`;
}

// Next number (the counter file is updated, so the next call / next run uses a different number)
export function nextSignUpEmail(base = SIGN_UP_BASE_EMAIL): string {
    let last = 0;
    try {
        last = JSON.parse(fs.readFileSync(counterFile, 'utf-8')).last ?? 0;
    } catch { /* first run */ }
    const next = last + 1;
    fs.writeFileSync(counterFile, JSON.stringify({ last: next }, null, 4));
    return emailWithNumber(base, next);
}
