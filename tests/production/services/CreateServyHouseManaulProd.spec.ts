import { test } from "../../../src/fixtures/Fixtures";
import { lastUnitName, randomNumber } from "../../../src/utils/Helpers";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('CreateServyHouseManaul', async ({ listingsPage, houseManualPage }) => {
    test.setTimeout(600000);

    // Listings -> Services tab -> Add -> choose "House Manual"
    await listingsPage.clickListingsFromHeader();
    await listingsPage.verifyUnitsScreenOpened();
    await listingsPage.clickServicesTab();
    await listingsPage.verifyServicesScreenOpened();
    await listingsPage.clickAddBtn();
    await listingsPage.verifyChooseServiceScreen();
    await listingsPage.chooseService('House Manual');

    // Manual name -> Next
    await houseManualPage.verifyBasicsScreen();
    const manualName = `Servy House Manual ${randomNumber()}`;
    await houseManualPage.enterManualName(manualName);
    await houseManualPage.clickNext();

    // Every item in every category: a real instruction (colour, height, location, how to use) -> Save details
    await houseManualPage.verifyItemsScreen();
    await houseManualPage.fillAllItemsWithRealInstructions();
    await houseManualPage.clickNext();

    // Assign the service to the unit created last
    await houseManualPage.verifyAssignUnitsScreen();
    await houseManualPage.selectUnitsForService('House Manual', lastUnitName());
    await houseManualPage.clickAssign();
    await houseManualPage.verifyServiceReady();
    await houseManualPage.clickContinue();
    houseManualPage.printCreatedService('House Manual', manualName);
});
