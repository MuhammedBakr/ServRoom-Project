import { test, expect } from "../../../src/fixtures/Fixtures";
import path from "path";
import { lastUnitName, randomProviderName, randomProviderUserName, randomEmail } from "../../../src/utils/Helpers";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";
import { pinServiceLocation } from "../../../src/flows/ServiceLocation";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('Create food order service', async ({ page, listingsPage, unitsModule, foodOrdersPage }) => {
    test.setTimeout(240000);

    // Services: Listings -> Services tab -> Add -> choose "Food Orders"
    await listingsPage.clickListingsFromHeader();
    await listingsPage.verifyUnitsScreenOpened();
    await listingsPage.clickServicesTab();
    await listingsPage.verifyServicesScreenOpened();
    await listingsPage.clickAddBtn();
    await listingsPage.verifyChooseServiceScreen();
    await listingsPage.chooseService('Food Orders');

    // Food Orders provider form
    await foodOrdersPage.verifyProviderFormOpened();

    // 1) Next with an EMPTY form: every required field must show its validation message (printed below)
    await foodOrdersPage.clickNextToValidate();
    const emptyMessages = await foodOrdersPage.printValidationMessages('Empty form');
    expect.soft(emptyMessages.length, 'No validation message was displayed for the empty form').toBeGreaterThan(0);

    // 2) INVALID data: wrong email + a mobile number that does not belong to the selected country code (Egypt +20)
    await foodOrdersPage.enterProviderName(randomProviderName());
    await foodOrdersPage.enterUserName(randomProviderUserName());
    await foodOrdersPage.enterEmail('test@test.2com');
    await foodOrdersPage.enterInvalidProviderPhone();
    await foodOrdersPage.enterProfitPercentage(15);
    await foodOrdersPage.clickNextToValidate();
    const invalidMessages = await foodOrdersPage.printValidationMessages('Invalid email and phone number');
    expect.soft(invalidMessages.length, 'No validation message was displayed for the invalid email / phone number').toBeGreaterThan(0);
    await foodOrdersPage.verifyProviderFormOpened(); // the form must not move to the next screen with invalid data

    // 3) VALID data: replace the invalid values and continue
    const providerName = randomProviderName();
    await foodOrdersPage.enterProviderName(providerName);
    await foodOrdersPage.enterUserName(randomProviderUserName());
    await foodOrdersPage.enterEmail(randomEmail());
    const providerPhone = await foodOrdersPage.enterValidProviderPhone(); // valid for the selected country code
    await foodOrdersPage.enterProfitPercentage(15);
    await foodOrdersPage.clickNext();

    // Restaurant location: the map moves to the device location, pin it (same as in unit creation), then Next
    await foodOrdersPage.verifyRestaurantLocationScreen();
    await pinServiceLocation(page, unitsModule, providerPhone.code); // Egypt: device location, other country: search it on the map
    await foodOrdersPage.clickNext();

    // Menu screen
    await foodOrdersPage.verifyMenuScreen();

    // 1) Next with BOTH fields empty (no primary language, no menu): validation messages must appear
    await foodOrdersPage.clickNextToValidate();
    const menuEmpty = await foodOrdersPage.printValidationMessages('Menu - nothing selected', 'menu');
    expect.soft(menuEmpty.length, 'No validation message was displayed when Primary language and Menu were empty').toBeGreaterThan(0);
    await foodOrdersPage.verifyMenuScreen(); // still on the menu screen

    // 2) Primary language chosen, menu file still missing: click Next TWICE, a validation message for the menu upload must appear
    await foodOrdersPage.selectPrimaryLanguage('English');
    await foodOrdersPage.clickNextToValidate();
    await foodOrdersPage.clickNextToValidate();
    const menuNoFile = await foodOrdersPage.printValidationMessages('Menu - language chosen, no menu file (Next clicked twice)', 'menu');
    const uploadMessages = menuNoFile.filter(m => /upload/i.test(m.field) || /menu/i.test(m.message));
    console.log(`Validation message for the menu upload field -> ${uploadMessages.length ? uploadMessages.map(m => `"${m.message}"`).join(' | ') : '(none)'}`);
    expect.soft(uploadMessages.length, 'No validation message was displayed for the menu upload field').toBeGreaterThan(0);
    await foodOrdersPage.verifyMenuScreen(); // still on the menu screen

    // 3) Upload the menu file, then Next
    await foodOrdersPage.uploadMenuFile(path.resolve(__dirname, '../../../test-data/uploads/Ashoka_Drinks_Menu_Ipad_Version_11.pdf'));
    await foodOrdersPage.clickNext();

    // Restaurant media is optional: skip it
    await foodOrdersPage.verifyMediaScreen();
    await foodOrdersPage.clickSkipThisStep();

    // Service availability: open all days, Full day for each, then Next
    await foodOrdersPage.verifyAvailabilityScreen();
    await foodOrdersPage.openAllDaysWithFullDay();
    await foodOrdersPage.clickNext();

    // Payment methods: select both available ones, then Next
    await foodOrdersPage.verifyPaymentScreen();
    await foodOrdersPage.selectAvailablePaymentMethods();
    await foodOrdersPage.clickNext();

    // Add team: "Continue" (not Skip) opens the add-user form
    await foodOrdersPage.verifyTeamScreen();
    await foodOrdersPage.openAddUserForm();

    // 1) Add user with an EMPTY form: validation messages for all fields
    await foodOrdersPage.clickAddUser();
    const teamEmpty = await foodOrdersPage.printValidationMessages('Add user - empty form', 'team');
    expect.soft(teamEmpty.length, 'No validation message was displayed when adding a user with an empty form').toBeGreaterThan(0);

    // 2) Name + INVALID email + a phone number that does not belong to +20: validation messages
    const teamUser = { name: 'John Smith', email: randomEmail(), phone: '', countryCode: '' };
    await foodOrdersPage.fillTeamUser({ name: teamUser.name, email: 'john.smith@test.2com', phone: await foodOrdersPage.teamInvalidPhone() });
    await foodOrdersPage.clickAddUser();
    const teamInvalid = await foodOrdersPage.printValidationMessages('Add user - invalid email and phone', 'team');
    expect.soft(teamInvalid.length, 'No validation message was displayed for the invalid email / phone number').toBeGreaterThan(0);

    // 3) VALID email and phone: add the user, "Review Users List (1)" appears
    const teamPhone = await foodOrdersPage.teamValidPhone(); // valid for the selected country code
    teamUser.phone = teamPhone.phone;
    teamUser.countryCode = teamPhone.code;
    await foodOrdersPage.fillTeamUser({ email: teamUser.email, phone: teamUser.phone });
    const usersBefore = await foodOrdersPage.reviewUsersCount();
    await foodOrdersPage.clickAddUser();
    await foodOrdersPage.verifyUserAddedToList(usersBefore);

    // 4) Review Users List: the record must match what was entered, then Save Changes
    await foodOrdersPage.verifyUserInReviewList(teamUser);
    await foodOrdersPage.clickSaveChanges();

    // Next -> "You're almost ready!" -> Continue
    await foodOrdersPage.clickNextOrContinue();
    await foodOrdersPage.verifyAlmostReadyScreen();
    await foodOrdersPage.clickContinue();

    // Assign the service to the unit created last (or the newest unit), then Assign -> success popup -> Continue
    await foodOrdersPage.verifyAssignUnitsScreen();
    await foodOrdersPage.selectUnitsForService('Food Orders', lastUnitName());
    await foodOrdersPage.clickAssign();
    await foodOrdersPage.verifyRestaurantSetupReady();
    await foodOrdersPage.clickContinue();
    foodOrdersPage.printCreatedService('Food Orders', providerName);
});
