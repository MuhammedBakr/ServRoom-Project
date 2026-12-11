import fs from 'fs';
import { Page } from '@playwright/test';
import path from 'path';

const counterFile = path.resolve(__dirname, '../../test-data/state/unitCounter.json');

// "TDH Room 1", "TDH Room 2", ... the number goes up on every run
export function nextUnitName(prefix = 'TDH Room'): string {
    let last = 0;
    try {
        last = JSON.parse(fs.readFileSync(counterFile, 'utf-8')).last ?? 0;
    } catch { /* first run */ }
    const next = last + 1;
    fs.writeFileSync(counterFile, JSON.stringify({ last: next }, null, 4));
    return `${prefix} ${next}`;
}

// Name of the unit that was created last ("TDH Room N", N = current counter), or '' if none was created yet
export function lastUnitName(prefix = 'TDH Room'): string {
    try {
        const last = JSON.parse(fs.readFileSync(counterFile, 'utf-8')).last ?? 0;
        return last > 0 ? `${prefix} ${last}` : '';
    } catch {
        return '';
    }
}

// Any 5 digits
export function randomPostalCode(): string {
    return String(Math.floor(10000 + Math.random() * 90000));
}

export function randomNumber(): number {
    return Math.floor(1000 + Math.random() * 9000);
}

// Unique test values for the provider form
export function randomProviderName(label = 'Restaurant'): string {
    return `${label} ${randomNumber()}`;
}
export function randomProviderUserName(label = 'Restaurant'): string {
    return `${label} User ${randomNumber()}`;
}
export function randomEmail(): string {
    return `tdh.test${Date.now()}${randomNumber()}@example.com`;
}
// Egyptian mobile number without the leading 0 (country code +20 is already selected), e.g. 1100024574
export function randomEgyptPhone(): string {
    const prefix = ['10', '11', '12', '15'][Math.floor(Math.random() * 4)];
    return prefix + String(Math.floor(10000000 + Math.random() * 90000000));
}

// ---------- Phone numbers that match the country code selected in the phone field ----------
const digits = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const firstDigit = (from: number, to: number) => String(from + Math.floor(Math.random() * (to - from + 1)));

// National mobile number (without the country code) that is valid for the given country code (digits only, e.g. "971")
const PHONE_BUILDERS: Record<string, () => string> = {
    '20':  () => pick(['10', '11', '12', '15']) + digits(8),            // Egypt
    '971': () => pick(['50', '52', '54', '55', '56', '58']) + digits(7), // United Arab Emirates
    '966': () => pick(['50', '53', '54', '55', '56', '57', '58', '59']) + digits(7), // Saudi Arabia
    '965': () => pick(['5', '6', '9']) + digits(7),                      // Kuwait
    '974': () => pick(['3', '5', '6', '7']) + digits(7),                 // Qatar
    '973': () => '3' + digits(7),                                        // Bahrain
    '968': () => pick(['9', '7']) + digits(7),                           // Oman
    '962': () => '7' + pick(['7', '8', '9']) + digits(7),                // Jordan
    '961': () => pick(['71', '76', '78', '79']) + digits(6),             // Lebanon
    '964': () => '7' + pick(['5', '7', '8', '9']) + digits(8),           // Iraq
    '963': () => '9' + digits(8),                                        // Syria
    '967': () => '7' + digits(8),                                        // Yemen
    '970': () => '5' + pick(['6', '9']) + digits(7),                     // Palestine
    '212': () => pick(['6', '7']) + digits(8),                           // Morocco
    '213': () => pick(['5', '6', '7']) + digits(8),                      // Algeria
    '216': () => pick(['2', '4', '5', '9']) + digits(7),                 // Tunisia
    '218': () => '9' + pick(['1', '2']) + digits(7),                     // Libya
    '249': () => '9' + digits(8),                                        // Sudan
    '1':   () => pick(['212', '415', '310', '202', '305']) + firstDigit(2, 9) + digits(6), // USA / Canada
    '44':  () => '7' + firstDigit(1, 9) + digits(8),                     // United Kingdom
    '49':  () => '17' + pick(['5', '6', '7']) + digits(7),               // Germany
    '33':  () => pick(['6', '7']) + digits(8),                           // France
    '34':  () => pick(['6', '7']) + digits(8),                           // Spain
    '39':  () => '3' + digits(9),                                        // Italy
    '90':  () => '5' + pick(['0', '3', '4', '5']) + digits(8),           // Turkey
    '91':  () => firstDigit(6, 9) + digits(9),                           // India
    '92':  () => '3' + firstDigit(0, 4) + digits(8),                     // Pakistan
    '61':  () => '4' + digits(8),                                        // Australia
    '7':   () => '9' + digits(9),                                        // Russia
    '27':  () => pick(['6', '7', '8']) + digits(8),                      // South Africa
    '234': () => pick(['7', '8', '9']) + '0' + digits(8),                // Nigeria
};

export function randomPhoneForCountryCode(code: string): string {
    const build = PHONE_BUILDERS[code.replace(/\D/g, '')];
    if (!build) {
        console.log(`WARNING: no phone format is defined for the country code "+${code}" - a generic 9 digit number is used`);
        return firstDigit(5, 9) + digits(8);
    }
    return build();
}

// A number that does NOT belong to the selected country code (too short / wrong format)
export function invalidPhoneForCountryCode(code: string): string {
    return code.replace(/\D/g, '') === '1' ? '1234567' : '2025550123';
}

type Coordinates = { latitude: number; longitude: number };

// Device location of this Windows machine (shared with `npm run check:location`)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getWindowsLocation }: { getWindowsLocation: () => Coordinates | null } = require('../../scripts/windows-location');

// Makes sure the site gets the DEVICE location (never an internet/IP-based one), the same way as clicking "Allow"
// on the location prompt. The location permission must already be granted for the site (context.grantPermissions).
// Call it while the app is open, before the map screen is opened.
//  1) If the browser can read the device location itself, nothing else is needed.
//  2) Otherwise the device location is read from Windows (the same Location service the browsers use)
//     and given to the site.
//  3) If neither works, the test stops with a clear message.
export async function useCurrentLocation(page: Page): Promise<string> {
    const browserHasLocation = await page.evaluate(() => new Promise<boolean>(resolve => {
        navigator.geolocation.getCurrentPosition(() => resolve(true), () => resolve(false), { timeout: 5000 });
    }));
    if (browserHasLocation) return 'device location (read by the browser)';

    const device = getWindowsLocation();
    if (!device) {
        throw new Error('Could not read the device location. Turn on Location in Windows (Settings > Privacy & security > Location) and run again.');
    }
    await page.evaluate(({ lat, lng }) => {
        const position: any = {
            coords: { latitude: lat, longitude: lng, accuracy: 25, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
            timestamp: Date.now(),
        };
        position.coords.toJSON = () => position.coords;
        position.toJSON = () => position;
        navigator.geolocation.getCurrentPosition = (success: PositionCallback) => { setTimeout(() => success(position), 100); };
        navigator.geolocation.watchPosition = (success: PositionCallback) => { setTimeout(() => success(position), 100); return 1; };
    }, { lat: device.latitude, lng: device.longitude });
    return `device location (read from Windows): ${device.latitude}, ${device.longitude}`;
}
