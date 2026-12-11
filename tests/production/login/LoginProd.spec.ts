import { test } from "../../../src/fixtures/Fixtures";
import * as testData from "../../../test-data/testData.json";

test('Login with valid credentials', async ({ loginPage, homePage }) => {
    await loginPage.navigateToLogin(testData.ProdURL);
    await loginPage.enterEmailField(testData.email);
    await loginPage.enterPassword(testData.passWord);
    await loginPage.clickLoginBtn();
    await homePage.verifyHomePageLoaded();
});
