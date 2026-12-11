import fs from "fs";
import path from "path";
import { test } from "../../../src/fixtures/Fixtures";
import { lastUnitName, randomNumber } from "../../../src/utils/Helpers";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('ImgAnswersfromHousemanual', async ({ listingsPage, houseManualPage }) => {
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
    const manualName = `House Manual ${randomNumber()}`;
    await houseManualPage.enterManualName(manualName);
    await houseManualPage.clickNext();

    // Only the items that have a given instruction are selected and filled
    await houseManualPage.verifyItemsScreen();
    // Left out on purpose (if they exist in the House Manual): Coffee machine, Air conditioner, TV, Washing machine,
    // Wi-Fi, Microwave, Water heater, Smart door lock
    const notSelected = [/coffee/i, /air ?condition/i, /\btv\b|television/i, /washing/i, /wi-?fi/i, /microwave/i, /water ?heater|hot ?water/i, /smart ?lock|door ?lock|keypad/i];
    await houseManualPage.fillItemsWithGivenInstructions(instructions, notSelected);
    await houseManualPage.clickNext();

    // Assign the service to the unit created last
    await houseManualPage.verifyAssignUnitsScreen();
    await houseManualPage.selectUnitsForService('House Manual', lastUnitName());
    await houseManualPage.clickAssign();
    await houseManualPage.verifyServiceReady();
    await houseManualPage.clickContinue();
    houseManualPage.printCreatedService('House Manual', manualName);
});
