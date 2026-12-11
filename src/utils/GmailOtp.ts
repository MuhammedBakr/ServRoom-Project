import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import fs from "fs";
import path from "path";

// Reads the OTP e-mail from Gmail over IMAP.
// The Gmail account and its Google "App Password" are NOT stored in the project:
//   GMAIL_USER          (optional) defaults to the mailbox given by the caller
//   GMAIL_APP_PASSWORD  the 16-character Google App Password (set it as a Windows environment variable)
// IMAP must be enabled in Gmail (Settings > Forwarding and POP/IMAP).

// The App Password comes from the GMAIL_APP_PASSWORD environment variable, or - when the variable is not visible to
// the test - from a line `GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx` in the project's `.env` file (it is git-ignored).
export function getGmailAppPassword(): string {
    let value = process.env.GMAIL_APP_PASSWORD;
    if (!value) {
        try {
            const env = fs.readFileSync(path.resolve(__dirname, '../../.env'), 'utf-8');
            const line = env.split(/\r?\n/).find(l => /^\s*GMAIL_APP_PASSWORD\s*=/.test(l));
            value = line?.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '');
        } catch { /* no .env file */ }
    }
    const password = (value ?? '').replace(/\s+/g, ''); // Google shows it as 4 groups with spaces
    if (!password) {
        throw new Error('The Gmail App Password was not found. Set the GMAIL_APP_PASSWORD environment variable (and restart VS Code), or add the line GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx to the .env file in the project folder.');
    }
    return password;
}

export type OtpMail = { code: string; subject: string; from: string; to: string; date: Date };

function extractCode(rawHtmlAndText: string): string | null {
    const clean = rawHtmlAndText
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')     // CSS contains numbers like #142563 that look like a code
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ');
    // 1) the number right after the word OTP ("Your OTP: 986140"), 2) any 6-digit number, 3) any 4-8 digit number
    return clean.match(/OTP\W{0,20}(\d{4,8})(?!\d)/i)?.[1]
        ?? clean.match(/(?<!\d)(\d{6})(?!\d)/)?.[1]
        ?? clean.match(/(?<!\d)(\d{4,8})(?!\d)/)?.[1]
        ?? null;
}

// "Command failed" is all imapflow says by itself: add the server's answer so the real reason is visible
function describeImapError(step: string, e: unknown): Error {
    const err = e as { message?: string; response?: string; responseText?: string; responseStatus?: string; serverResponseCode?: string; authenticationFailed?: boolean; code?: string };
    const parts = [
        `Gmail IMAP failed while "${step}"`,
        err.message ? `message: ${err.message}` : '',
        err.responseText ? `server said: ${err.responseText}` : (err.response ? `server said: ${err.response}` : ''),
        err.serverResponseCode ? `code: ${err.serverResponseCode}` : '',
        err.code ? `error code: ${err.code}` : '',
        err.authenticationFailed ? 'AUTHENTICATION FAILED (wrong App Password / user, or IMAP is turned off in Gmail)' : '',
    ].filter(Boolean);
    return new Error(parts.join(' | '));
}

export async function waitForOtpEmail(opts: {
    mailbox: string;          // the Gmail account, e.g. name@gmail.com
    sentTo: string;           // the +NNN address the code was sent to
    after: Date;              // only e-mails newer than this (the moment before the code was requested)
    timeoutMs?: number;
}): Promise<OtpMail> {
    const password = getGmailAppPassword();
    const user = process.env.GMAIL_USER || opts.mailbox;
    const deadline = Date.now() + (opts.timeoutMs ?? 120000);
    const wanted = opts.sentTo.toLowerCase();
    const oldest = opts.after.getTime() - 60000; // a minute of clock difference

    const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user, pass: password }, logger: false });
    client.on('error', () => undefined); // errors are reported where they happen
    console.log(`Gmail IMAP: signing in as ${user} (App Password length ${password.length})`);
    await client.connect().catch(e => { throw describeImapError('signing in', e); });
    console.log('Gmail IMAP: signed in');
    try {
        let round = 0;
        while (Date.now() < deadline) {
            round++;
            await client.noop().catch(() => undefined); // ask the server for the newest state of the mailbox
            const lock = await client.getMailboxLock('INBOX').catch(e => { throw describeImapError('opening the INBOX', e); });
            try {
                // Gmail's own search first (finds the +NNN address anywhere in the message), then a plain date search
                let found: number[] | false = await client.search({ gmailRaw: `"${opts.sentTo}" newer_than:2d` }, { uid: true }).catch(() => false as const);
                let how = 'Gmail search for the address';
                if (!found || !found.length) {
                    found = await client.search({ since: new Date(opts.after.getTime() - 86400000) }, { uid: true }).catch(e => { throw describeImapError('searching the INBOX', e); });
                    how = 'newest e-mails of the last day';
                }
                const uids = (found || []).slice(-20).reverse();
                console.log(`Gmail IMAP round ${round}: ${uids.length} e-mail(s) found (${how})`);
                let best: OtpMail | null = null;
                for (const uid of uids) {
                    const msg = await client.fetchOne(String(uid), { source: true, internalDate: true }, { uid: true }).catch(e => { throw describeImapError(`reading e-mail ${uid}`, e); });
                    if (!msg || !msg.source) continue;
                    const date = new Date(msg.internalDate as Date | string);
                    const raw = msg.source.toString('utf-8').toLowerCase();
                    const mail = await simpleParser(msg.source);
                    const to = (Array.isArray(mail.to) ? mail.to.map(t => t.text).join(', ') : mail.to?.text ?? '').toLowerCase();
                    const forThisAddress = raw.includes(wanted) || to.includes(wanted);
                    if (round === 1 || forThisAddress) {
                        console.log(`  e-mail ${uid}: ${date.toISOString()} | to: ${to || '(none)'} | subject: "${mail.subject ?? ''}" | for ${opts.sentTo}: ${forThisAddress ? 'YES' : 'no'}`);
                    }
                    if (!forThisAddress) continue;
                    if (date.getTime() < oldest) continue;                       // an old e-mail
                    const code = extractCode(`${mail.subject ?? ''} ${mail.text ?? ''} ${(mail.html || '').toString()}`);
                    if (!code) { console.log('    (no code found in this e-mail)'); continue; }
                    if (!best || date > best.date) best = { code, subject: mail.subject ?? '', from: mail.from?.text ?? '', to, date };
                }
                if (best) return best;
            } finally {
                lock.release();
            }
            await new Promise(r => setTimeout(r, 5000));
        }
    } finally {
        await client.logout().catch(() => undefined);
    }
    throw new Error(`No e-mail with a code arrived for ${opts.sentTo} within ${Math.round((opts.timeoutMs ?? 120000) / 1000)}s`);
}
