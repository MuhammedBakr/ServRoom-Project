import fs from "fs";
import path from "path";
import { test } from "../../../src/fixtures/Fixtures";
import { lastUnitName, randomNumber } from "../../../src/utils/Helpers";
import { loginAndShareLocation } from "../../../src/flows/Setup";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage });
});

test('CreateHouseManualGivenInstructions', async ({ listingsPage, houseManualPage }) => {
    test.setTimeout(900000);
    // item name -> instruction (edit test-data/houseManualGivenInstructions.json to change them; delete an entry to leave that item unselected)
    const instructions: Record<string, string> = JSON.parse(
        fs.readFileSync(path.resolve(__dirname, '../../../test-data/houseManualGivenInstructions.json'), 'utf-8'));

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
    await houseManualPage.enterManualName(`House Manual ${randomNumber()}`);
    await houseManualPage.clickNext();

    // Only the items that have a given instruction are selected and filled
    await houseManualPage.verifyItemsScreen();
    await houseManualPage.fillItemsWithGivenInstructions(instructions);
    await houseManualPage.clickNext();

    // Assign the service to the unit created last
    await houseManualPage.verifyAssignUnitsScreen();
    await houseManualPage.selectUnit(lastUnitName());
    await houseManualPage.clickAssign();
    await houseManualPage.verifyServiceReady();
    await houseManualPage.clickContinue();
});
