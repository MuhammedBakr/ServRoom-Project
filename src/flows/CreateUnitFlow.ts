import path from "path";
import { test } from "@playwright/test";
import type ListingsPage from "../pages/common/ListingsPage";
import UnitsModule from "../pages/units/UnitsModule";
import { nextUnitName, randomPostalCode } from "../utils/Helpers";

// The whole "Create unit" flow (Location with validations -> Branding -> Unit Guide with the given files).
// After Next the loading indicator at the top must show the Building name and Unit name/number that were entered.
// Used by CreateWardUnitGuid and by the tests that need a unit with an uploaded guide.
export async function createUnitWithGuide(
    { listingsPage, unitsModule }: { listingsPage: ListingsPage; unitsModule: UnitsModule },
    guideFiles: string[],
): Promise<{ unitName: string; buildingName: string }> {
    test.setTimeout(1200000); // creating the unit + waiting for the guide processing to finish
    await listingsPage.clickListingsFromHeader();
    await listingsPage.verifyUnitsScreenOpened();
    await listingsPage.clickAddBtn();

    const M = UnitsModule.MSG;
    await unitsModule.verifyStep(1);

    // 1) Everything empty -> Next -> every required field shows its validation message
    await unitsModule.clickNext();
    await unitsModule.verifyValidationMessages('Step 1 - all fields empty', [
        { field: 'Address (map)', message: M.address },
        { field: 'Street Address', message: M.street },
        { field: 'Building Name', message: M.building },
        { field: 'Unit Name / Number', message: M.unitName },
        { field: 'Postal Code', message: M.postalCode },
    ]);
    await unitsModule.verifyStep(1);

    // 2) Choose the location -> Next -> Unit Name / Number and Postal Code still show their messages
    await unitsModule.pinCurrentLocation();
    await unitsModule.verifyLocationDetected();
    await unitsModule.fillAddressIfEmpty();
    await unitsModule.selectCityIfNotRetrieved();
    const buildingName = await unitsModule.readBuildingName();
    await unitsModule.clickNext();
    await unitsModule.verifyValidationMessages('Step 1 - location chosen', [
        { field: 'Unit Name / Number', message: M.unitName },
        { field: 'Postal Code', message: M.postalCode },
    ]);
    await unitsModule.verifyStep(1);

    // 3) Enter the Unit Name / Number -> Next -> only Postal Code shows its message
    const unitName = nextUnitName();
    await unitsModule.enterUnitName(unitName);
    await unitsModule.clickNext();
    await unitsModule.verifyValidationMessages('Step 1 - unit name entered', [
        { field: 'Postal Code', message: M.postalCode },
    ]);
    await unitsModule.verifyMessageGone('Unit Name / Number', M.unitName);
    await unitsModule.verifyStep(1);

    // 4) Enter the Postal Code -> Next
    await unitsModule.enterPostalCode(randomPostalCode());
    await unitsModule.clickNext();

    await unitsModule.verifyStep(2);

    // Step 2: Branding - the mobile preview must follow the chosen color and the uploaded logo
    await unitsModule.verifyBrandingStep();
    await unitsModule.pickRandomColorAndVerifyPreview();
    await unitsModule.uploadLogoAndVerifyPreview(path.resolve(__dirname, '../../test-data/uploads/logo.png'));

    // Step 3: Unit guide - primary language English + upload the guide files (Word + PDF), then Next -> confirmation message
    await unitsModule.clickNext();
    await unitsModule.verifyUnitGuideStep();
    await unitsModule.selectPrimaryLanguage('English');
    await unitsModule.uploadUnitGuide(guideFiles);

    // Next -> confirmation message is displayed (and printed) -> "Your first unit is ready" popup -> Maybe later
    const confirmation = await unitsModule.clickNextVerifyMessageAndDismissPopup(async () => { await unitsModule.verifyUnitLoadingIndicator(buildingName, unitName); });

    // Refresh -> the indicator is still there -> wait until it disappears -> success message is printed
    await unitsModule.verifyUnitGuideProcessingFlow(buildingName, unitName, confirmation);
    return { unitName, buildingName };
}

export const WARD_GUIDE_FILES = [
    path.resolve(__dirname, '../../test-data/uploads/Holiday_Home_Unit_205_Apricot_Tower_Guest_Guide_1.docx'),
    path.resolve(__dirname, '../../test-data/uploads/Ward_Unit_Guide.pdf'),
];

export const UNIT_IMAGES_GUIDE_FILES = [
    path.resolve(__dirname, '../../test-data/uploads/T204_Key_Times.jpg'),
    path.resolve(__dirname, '../../test-data/uploads/T204_Help_Support_and_Limits.png'),
];
