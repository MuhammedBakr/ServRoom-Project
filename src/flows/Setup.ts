import { BrowserContext, Page } from '@playwright/test';
import * as testData from '../../test-data/testData.json';
import { useCurrentLocation } from '../utils/Helpers';
import LoginPage from '../pages/auth/LoginPage';
import HomePage from '../pages/common/HomePage';

// Shared by every test file: allow location, log in, and give the site the device location.
export async function loginAndShareLocation(
    { context, page, loginPage, homePage }: { context: BrowserContext; page: Page; loginPage: LoginPage; homePage: HomePage },
    url: string = testData.URL,   // pass testData.ProdURL from the *Prod specs
) {
    // Allow location for the site (same as clicking "Allow" on the browser's location prompt)
    await context.grantPermissions(['geolocation'], { origin: new URL(url).origin });

    await loginPage.navigateToLogin(url);
    await loginPage.enterEmailField(testData.email);
    await loginPage.enterPassword(testData.passWord);
    await loginPage.clickLoginBtn();
    await homePage.verifyHomePageLoaded();

    // Give the site the device location of this machine (read from Windows)
    console.log(`Location used -> ${await useCurrentLocation(page)}`);
}
