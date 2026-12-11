import { test as basePage } from '@playwright/test';
import LoginPage from '../pages/auth/LoginPage';
import HomePage from '../pages/common/HomePage';
import ListingsPage from '../pages/common/ListingsPage';
import UnitsModule from '../pages/units/UnitsModule';
import FoodOrdersPage from '../pages/services/FoodOrdersPage';
import LaundryPage from '../pages/services/LaundryPage';
import SignUpPage from '../pages/auth/SignUpPage';
import InStayRentalPage from '../pages/services/InStayRentalPage';
import HousekeepingPage from '../pages/services/HousekeepingPage';
import UnitQrPage from '../pages/units/UnitQrPage';
import GuestHouseManualPage from '../pages/guest/GuestHouseManualPage';
import GuestChatPage from '../pages/guest/GuestChatPage';
import GuestServyChatPage from '../pages/guest/GuestServyChatPage';
import HouseManualPage from '../pages/services/HouseManualPage';

type Pages = {
    loginPage: LoginPage;
    homePage: HomePage;
    listingsPage: ListingsPage;
    unitsModule: UnitsModule;
    foodOrdersPage: FoodOrdersPage;
    laundryPage: LaundryPage;
    housekeepingPage: HousekeepingPage;
    inStayRentalPage: InStayRentalPage;
    signUpPage: SignUpPage;
    houseManualPage: HouseManualPage;
    unitQrPage: UnitQrPage;
    guestHouseManualPage: GuestHouseManualPage;
    guestChatPage: GuestChatPage;
    guestServyChatPage: GuestServyChatPage;
}

const testPages = basePage.extend<Pages>({
    loginPage: async ({ page }, use) => {
        await use(new LoginPage(page));
    },
    homePage: async ({ page }, use) => {
        await use(new HomePage(page));
    },
    listingsPage: async ({ page }, use) => {
        await use(new ListingsPage(page));
    },
    unitsModule: async ({ page }, use) => {
        await use(new UnitsModule(page));
    },
    foodOrdersPage: async ({ page }, use) => {
        await use(new FoodOrdersPage(page));
    },
    laundryPage: async ({ page }, use) => {
        await use(new LaundryPage(page));
    },
    signUpPage: async ({ page }, use) => {
        await use(new SignUpPage(page));
    },
    inStayRentalPage: async ({ page }, use) => {
        await use(new InStayRentalPage(page));
    },
    housekeepingPage: async ({ page }, use) => {
        await use(new HousekeepingPage(page));
    },
    houseManualPage: async ({ page }, use) => {
        await use(new HouseManualPage(page));
    },
    unitQrPage: async ({ page }, use) => {
        await use(new UnitQrPage(page));
    },
    guestHouseManualPage: async ({ page }, use) => {
        await use(new GuestHouseManualPage(page));
    },
    guestServyChatPage: async ({ page }, use) => {
        await use(new GuestServyChatPage(page));
    },
    guestChatPage: async ({ page }, use) => {
        await use(new GuestChatPage(page));
    },
})

export const test = testPages;
export const expect = testPages.expect;
