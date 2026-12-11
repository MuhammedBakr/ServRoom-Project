import * as path from "path";
import { test } from "../../../src/fixtures/Fixtures";
import { lastUnitName } from "../../../src/utils/Helpers";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('Create in-stay rental service with a new category', async ({ listingsPage, inStayRentalPage }) => {
    test.setTimeout(480000);

    // Services -> Add -> In-Stay Rentals
    await listingsPage.clickListingsFromHeader();
    await listingsPage.verifyUnitsScreenOpened();
    await listingsPage.clickServicesTab();
    await listingsPage.verifyServicesScreenOpened();
    await listingsPage.clickAddBtn();
    await listingsPage.verifyChooseServiceScreen();
    await listingsPage.chooseServiceLike(/In-?\s?Stay Rental/i);

    // Rental item: new category ("Add new category" with a random name and image), name, description, price, deposit, lead time (1-10 days), payment frequency, image
    await inStayRentalPage.verifyRentalItemsScreen();
    await inStayRentalPage.addNewCategory(path.resolve(__dirname, '../../../test-data/uploads/main_course.jpg'));
    const name = await inStayRentalPage.enterItemName();
    await inStayRentalPage.enterDescription();
    const money = await inStayRentalPage.enterPriceAndDeposit();
    const lead = await inStayRentalPage.enterLeadTime();
    const frequency = await inStayRentalPage.chooseRandomPaymentFrequency();
    await inStayRentalPage.uploadItemImage(path.resolve(__dirname, '../../../test-data/uploads/logo.png'));
    console.log(`Rental item -> "${name}", price ${money.price}, deposit ${money.deposit}, lead time ${lead} day(s), frequency ${frequency}`);
    await inStayRentalPage.clickNext();

    // Payment methods (all available) -> Next, then any other screen until the units screen
    await inStayRentalPage.continueUntilAssignUnits();

    // Units: "Pre-Arrival" must be listed, then the unit created last is assigned
    await inStayRentalPage.verifyAssignUnitsScreen();
    await inStayRentalPage.selectUnitsForService('In-Stay Rentals', lastUnitName());
    await inStayRentalPage.clickAssign();
    await inStayRentalPage.verifyServiceSetupReady();
    await inStayRentalPage.clickContinue();
    inStayRentalPage.printCreatedService('In-Stay Rentals', name);
});
