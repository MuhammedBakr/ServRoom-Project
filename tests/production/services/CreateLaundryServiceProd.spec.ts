import { test } from "../../../src/fixtures/Fixtures";
import { lastUnitName } from "../../../src/utils/Helpers";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('Create laundry service', async ({ listingsPage, laundryPage }) => {
    test.setTimeout(420000);

    // Listings -> Services tab -> Add -> choose "Laundry"
    await listingsPage.clickListingsFromHeader();
    await listingsPage.verifyUnitsScreenOpened();
    await listingsPage.clickServicesTab();
    await listingsPage.verifyServicesScreenOpened();
    await listingsPage.clickAddBtn();
    await listingsPage.verifyChooseServiceScreen();
    await listingsPage.chooseService('Laundry');

    // "Will you provide the laundry service yourself?" -> Yes, I will provide it -> Next
    await laundryPage.verifyProviderQuestionScreen();
    await laundryPage.chooseIWillProvideIt();
    await laundryPage.clickNext();

    // Items: 3 random items in every category (General Items, For Gentlemen, For Ladies, Bulk)
    // each with a random service, standard price 100-800 and express price 50-120
    await laundryPage.verifyItemsScreen();
    await laundryPage.addRandomItemsInEveryCategory(3);
    await laundryPage.clickNext();

    // Laundry preferences (optional): any 3 random options, then Next
    await laundryPage.selectRandomPreferences(3);
    await laundryPage.clickNext();

    // Service availability: open all days, Full day for each, then Next
    await laundryPage.verifyAvailabilityScreen();
    await laundryPage.openAllDaysWithFullDay();
    await laundryPage.clickNext();

    // Payment methods: both, then Next
    await laundryPage.verifyPaymentScreen();
    await laundryPage.selectAvailablePaymentMethods();
    await laundryPage.clickNext();

    // Add team is optional: skip it, then "You're almost ready!" -> Continue
    await laundryPage.verifyTeamScreen();
    await laundryPage.clickSkipThisStep();
    await laundryPage.verifyAlmostReadyScreen();
    await laundryPage.clickContinue();

    // Assign the service to the unit created last, then Assign -> success popup -> Continue
    await laundryPage.verifyAssignUnitsScreen();
    await laundryPage.selectUnitsForService('Laundry', lastUnitName());
    await laundryPage.clickAssign();
    await laundryPage.verifyServiceSetupReady();
    await laundryPage.clickContinue();
    laundryPage.printCreatedService('Laundry');
});
