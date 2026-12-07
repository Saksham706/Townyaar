"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const db_1 = require("../config/db");
const City_1 = require("../models/City");
const User_1 = require("../models/User");
const Category_1 = require("../models/Category");
const MasterProduct_1 = require("../models/MasterProduct");
const Store_1 = require("../models/Store");
const StoreProduct_1 = require("../models/StoreProduct");
const Address_1 = require("../models/Address");
const Order_1 = require("../models/Order");
const LedgerEntry_1 = require("../models/LedgerEntry");
const ledger_1 = require("../services/ledger");
async function seed() {
    await (0, db_1.connectDB)();
    await Promise.all([
        City_1.City.deleteMany({}),
        User_1.User.deleteMany({}),
        Category_1.Category.deleteMany({}),
        MasterProduct_1.MasterProduct.deleteMany({}),
        Store_1.Store.deleteMany({}),
        StoreProduct_1.StoreProduct.deleteMany({}),
        Address_1.Address.deleteMany({}),
        Order_1.Order.deleteMany({}),
        LedgerEntry_1.LedgerEntry.deleteMany({}),
    ]);
    console.log('[Seed] Cleared existing collections');
    const [ramnagar, almora, haldwani, kashipur] = await City_1.City.insertMany([
        {
            name: 'Ramnagar',
            slug: 'ramnagar',
            state: 'Uttarakhand',
            center: { lat: 29.3948, lng: 79.1265 },
            defaultDeliveryFeePaise: 2500,
            freeDeliveryAbovePaise: 29900,
            defaultCommissionPercent: 10,
            defaultRiderPayoutPaise: 2500,
            riderCashLimitPaise: 200000,
            isActive: true,
        },
        {
            name: 'Almora',
            slug: 'almora',
            state: 'Uttarakhand',
            center: { lat: 29.5892, lng: 79.6467 },
            defaultDeliveryFeePaise: 3000,
            freeDeliveryAbovePaise: 34900,
            defaultCommissionPercent: 10,
            defaultRiderPayoutPaise: 3000,
            riderCashLimitPaise: 200000,
            isActive: true,
        },
        {
            name: 'Haldwani',
            slug: 'haldwani',
            state: 'Uttarakhand',
            center: { lat: 29.2183, lng: 79.513 },
            defaultDeliveryFeePaise: 2500,
            freeDeliveryAbovePaise: 29900,
            defaultCommissionPercent: 10,
            defaultRiderPayoutPaise: 2500,
            riderCashLimitPaise: 250000,
            isActive: true,
        },
        {
            name: 'Kashipur',
            slug: 'kashipur',
            state: 'Uttarakhand',
            center: { lat: 29.2104, lng: 78.9619 },
            defaultDeliveryFeePaise: 2500,
            freeDeliveryAbovePaise: 29900,
            defaultCommissionPercent: 10,
            defaultRiderPayoutPaise: 2500,
            riderCashLimitPaise: 200000,
            isActive: true,
        },
    ]);
    const [catGrocery, catRestaurant, catBakery, catDairy, catStationery, catHardware] = await Category_1.Category.insertMany([
        { name: 'Grocery & Kirana', slug: 'grocery', icon: '🛒', sortOrder: 1 },
        { name: 'Restaurants', slug: 'restaurants', icon: '🍛', sortOrder: 2 },
        { name: 'Bakeries & Sweets', slug: 'bakeries-sweets', icon: '🥐', sortOrder: 3 },
        { name: 'Dairy & Fresh', slug: 'dairy-fresh', icon: '🥛', sortOrder: 4 },
        { name: 'Stationery', slug: 'stationery', icon: '📚', sortOrder: 5 },
        { name: 'Hardware & Home', slug: 'hardware-home', icon: '🔧', sortOrder: 6 },
    ]);
    const [customer, owner, rider1, rider2, cityManager, superAdmin] = await User_1.User.insertMany([
        {
            phone: '9876543210',
            name: 'Aarav Bisht',
            email: 'aarav@townyaar.in',
            role: 'customer',
            cityId: ramnagar._id,
        },
        {
            phone: '9876543211',
            name: 'Ramesh Joshi',
            email: 'ramesh.stores@townyaar.in',
            role: 'store_owner',
            cityId: ramnagar._id,
        },
        {
            phone: '9876543212',
            name: 'Vikram Rawat',
            email: 'vikram.rider@townyaar.in',
            role: 'delivery_partner',
            cityId: ramnagar._id,
            riderProfile: {
                isOnline: true,
                vehicleType: 'bike',
                vehicleNumber: 'UK-19-A-4821',
                cashInHandPaise: 0,
                earningsBalancePaise: 0,
                totalDeliveries: 0,
            },
        },
        {
            phone: '9876543215',
            name: 'Deepu Negi',
            role: 'delivery_partner',
            cityId: ramnagar._id,
            riderProfile: {
                isOnline: true,
                vehicleType: 'scooter',
                vehicleNumber: 'UK-19-B-1120',
                cashInHandPaise: 0,
                earningsBalancePaise: 0,
                totalDeliveries: 0,
            },
        },
        {
            phone: '9876543213',
            name: 'Priya Pant',
            email: 'priya.ramnagar@townyaar.in',
            role: 'city_manager',
            cityId: ramnagar._id,
        },
        {
            phone: '9876543214',
            name: 'Saksham Founder',
            email: 'admin@townyaar.in',
            role: 'super_admin',
            cityId: ramnagar._id,
        },
    ]);
    const masterItems = await MasterProduct_1.MasterProduct.insertMany([
        {
            name: 'Amul Taaza Toned Milk',
            brand: 'Amul',
            barcode: '8901262010016',
            categoryId: catDairy._id,
            description: 'Fresh pasteurized toned milk pouch',
            defaultUnit: '500 ml',
            defaultVariants: [
                { label: '500 ml', mrpPaise: 2700 },
                { label: '1 L', mrpPaise: 5400 },
            ],
            tags: ['milk', 'dairy', 'breakfast'],
        },
        {
            name: 'Maggi 2-Minute Masala Noodles',
            brand: 'Nestle',
            barcode: '8901058000290',
            categoryId: catGrocery._id,
            description: 'Classic Indian masala instant noodles',
            defaultUnit: '70 g',
            defaultVariants: [
                { label: '70 g (Single)', mrpPaise: 1400 },
                { label: '280 g (4-Pack)', mrpPaise: 5600 },
            ],
            tags: ['noodles', 'snacks'],
        },
        {
            name: 'Tata Salt Vacuum Evaporated',
            brand: 'Tata',
            barcode: '8904043901015',
            categoryId: catGrocery._id,
            description: 'Iodized cooking salt',
            defaultUnit: '1 kg',
            defaultVariants: [{ label: '1 kg', mrpPaise: 2800 }],
            tags: ['salt', 'staples'],
        },
        {
            name: 'Aashirvaad Shudh Chakki Atta',
            brand: 'ITC',
            barcode: '8901725121105',
            categoryId: catGrocery._id,
            description: '100% whole wheat flour',
            defaultUnit: '5 kg',
            defaultVariants: [
                { label: '5 kg', mrpPaise: 24500 },
                { label: '10 kg', mrpPaise: 47500 },
            ],
            tags: ['atta', 'flour', 'staples'],
        },
        {
            name: 'Fortune Sunlite Refined Sunflower Oil',
            brand: 'Fortune',
            barcode: '8901317500119',
            categoryId: catGrocery._id,
            description: 'Light & healthy cooking oil pouch',
            defaultUnit: '1 L',
            defaultVariants: [{ label: '1 L', mrpPaise: 14500 }],
            tags: ['oil', 'cooking'],
        },
        {
            name: 'Tata Tea Gold',
            brand: 'Tata',
            barcode: '8901052010226',
            categoryId: catGrocery._id,
            description: 'Assam CTC with gently rolled aromatic leaves',
            defaultUnit: '250 g',
            defaultVariants: [
                { label: '250 g', mrpPaise: 16500 },
                { label: '500 g', mrpPaise: 32000 },
            ],
            tags: ['tea', 'chai', 'beverages'],
        },
        {
            name: 'Parle-G Original Gluco Biscuits',
            brand: 'Parle',
            barcode: '8901719101014',
            categoryId: catGrocery._id,
            description: 'India’s favorite tea-time biscuits',
            defaultUnit: '250 g',
            defaultVariants: [
                { label: '80 g', mrpPaise: 1000 },
                { label: '250 g', mrpPaise: 2500 },
            ],
            tags: ['biscuits', 'snacks'],
        },
        {
            name: 'Amul Butter Pasteurised',
            brand: 'Amul',
            barcode: '8901262150125',
            categoryId: catDairy._id,
            description: 'Utterly butterly delicious salted butter',
            defaultUnit: '100 g',
            defaultVariants: [
                { label: '100 g', mrpPaise: 5800 },
                { label: '500 g', mrpPaise: 27500 },
            ],
            tags: ['butter', 'dairy'],
        },
        {
            name: 'Bisleri Mineral Water',
            brand: 'Bisleri',
            barcode: '8906017290018',
            categoryId: catGrocery._id,
            description: 'Packaged drinking water',
            defaultUnit: '1 L',
            defaultVariants: [
                { label: '1 L', mrpPaise: 2000 },
                { label: '5 L', mrpPaise: 7000 },
            ],
            tags: ['water', 'tourist', 'travel'],
        },
        {
            name: 'Kumaoni Bal Mithai',
            brand: 'Pahadi Heritage',
            barcode: '8909000100011',
            categoryId: catBakery._id,
            description: 'Roasted khoya fudge coated with white sugar balls',
            defaultUnit: '250 g',
            defaultVariants: [
                { label: '250 g', mrpPaise: 16000 },
                { label: '500 g', mrpPaise: 31000 },
                { label: '1 kg', mrpPaise: 60000 },
            ],
            tags: ['sweets', 'uttarakhand', 'gift'],
        },
        {
            name: 'Fresh Chocolate Truffle Cake',
            brand: 'TownBake',
            barcode: '8909000100028',
            categoryId: catBakery._id,
            description: 'Rich eggless dark chocolate layered cake',
            defaultUnit: '500 g',
            defaultVariants: [
                { label: '500 g', mrpPaise: 45000 },
                { label: '1 kg', mrpPaise: 85000 },
            ],
            tags: ['cake', 'bakery', 'celebration'],
        },
        {
            name: 'Paneer Butter Masala',
            brand: 'Corbett Kitchen',
            categoryId: catRestaurant._id,
            description: 'Cottage cheese cubes simmered in rich creamy tomato gravy',
            defaultUnit: 'Full Plate',
            defaultVariants: [
                { label: 'Half Plate', mrpPaise: 15000 },
                { label: 'Full Plate', mrpPaise: 26000 },
            ],
            tags: ['paneer', 'dinner', 'north-indian'],
        },
        {
            name: 'Garlic Butter Naan',
            brand: 'Corbett Kitchen',
            categoryId: catRestaurant._id,
            description: 'Tandoori flatbread brushed with garlic butter',
            defaultUnit: '1 pc',
            defaultVariants: [
                { label: '1 pc', mrpPaise: 5500 },
                { label: '2 pcs', mrpPaise: 10500 },
            ],
            tags: ['naan', 'roti', 'dinner'],
        },
        {
            name: 'Classmate Spiral Notebook A4',
            brand: 'ITC Classmate',
            barcode: '8902519001122',
            categoryId: catStationery._id,
            description: '180 pages ruled A4 notebook',
            defaultUnit: '1 pc',
            defaultVariants: [{ label: '180 Pages', mrpPaise: 8500 }],
            tags: ['notebook', 'school', 'stationery'],
        },
    ]);
    // Multi-store setup: Ramesh Joshi owns 3 stores across Ramnagar, Almora, Haldwani (PDF Page 8)
    const [ramnagarGrocery, almoraGrocery, haldwaniGrocery, corbettKitchen, pahadiBakery] = await Store_1.Store.insertMany([
        {
            ownerId: owner._id,
            cityId: ramnagar._id,
            categoryId: catGrocery._id,
            name: 'Ramnagar Grocery Mart',
            slug: 'ramnagar-grocery-mart',
            description: 'Daily kirana, dairy, staples & Corbett tourist essentials',
            phone: '9876543211',
            address: 'Lakhanpur Chauraha, Ranikhet Road, Ramnagar',
            location: { type: 'Point', coordinates: [79.1265, 29.3948] },
            deliveryRadiusKm: 8,
            avgPrepMinutes: 12,
            commissionPercent: 10,
            fssaiNumber: '12624001000142',
            isOpen: true,
            isApproved: true,
            isFeatured: true,
            ratingAvg: 4.7,
            ratingCount: 24,
        },
        {
            ownerId: owner._id,
            cityId: almora._id,
            categoryId: catGrocery._id,
            name: 'Almora Grocery',
            slug: 'almora-grocery',
            description: 'Fresh hill-town groceries & household staples',
            phone: '9876543211',
            address: 'Mall Road, Lala Bazar, Almora',
            location: { type: 'Point', coordinates: [79.6467, 29.5892] },
            deliveryRadiusKm: 6,
            avgPrepMinutes: 15,
            commissionPercent: 10,
            fssaiNumber: '12624001000143',
            isOpen: true,
            isApproved: true,
            isFeatured: true,
            ratingAvg: 4.6,
            ratingCount: 14,
        },
        {
            ownerId: owner._id,
            cityId: haldwani._id,
            categoryId: catGrocery._id,
            name: 'Haldwani Grocery',
            slug: 'haldwani-grocery',
            description: 'Supermarket pricing with express neighborhood delivery',
            phone: '9876543211',
            address: 'Nainital Road, Tikonia, Haldwani',
            location: { type: 'Point', coordinates: [79.513, 29.2183] },
            deliveryRadiusKm: 8,
            avgPrepMinutes: 15,
            commissionPercent: 10,
            fssaiNumber: '12624001000144',
            isOpen: true,
            isApproved: true,
            isFeatured: false,
            ratingAvg: 4.5,
            ratingCount: 19,
        },
        {
            ownerId: owner._id,
            cityId: ramnagar._id,
            categoryId: catRestaurant._id,
            name: 'Corbett Spice Kitchen',
            slug: 'corbett-spice-kitchen',
            description: 'Fresh North Indian & Kumaoni meals for homes and resorts',
            phone: '9876543211',
            address: 'Dhikuli Road, Near Corbett Gate, Ramnagar',
            location: { type: 'Point', coordinates: [79.131, 29.399] },
            deliveryRadiusKm: 10,
            avgPrepMinutes: 25,
            commissionPercent: 15,
            fssaiNumber: '12624001000288',
            isOpen: true,
            isApproved: true,
            isFeatured: true,
            ratingAvg: 4.8,
            ratingCount: 38,
        },
        {
            ownerId: owner._id,
            cityId: ramnagar._id,
            categoryId: catBakery._id,
            name: 'Pahadi Bakery & Sweets',
            slug: 'pahadi-bakery-sweets',
            description: 'Authentic Bal Mithai, fresh cakes & morning croissants',
            phone: '9876543211',
            address: 'Bhawaniganj Market, Ramnagar',
            location: { type: 'Point', coordinates: [79.124, 29.3925] },
            deliveryRadiusKm: 7,
            avgPrepMinutes: 15,
            commissionPercent: 12,
            fssaiNumber: '12624001000309',
            isOpen: true,
            isApproved: true,
            isFeatured: false,
            ratingAvg: 4.7,
            ratingCount: 16,
        },
    ]);
    // Link Master Catalog items to stores
    const groceryMasters = masterItems.slice(0, 9);
    for (const store of [ramnagarGrocery, almoraGrocery, haldwaniGrocery]) {
        await StoreProduct_1.StoreProduct.insertMany(groceryMasters.map((m) => ({
            storeId: store._id,
            cityId: store.cityId,
            masterProductId: m._id,
            categoryId: m.categoryId,
            name: m.name,
            brand: m.brand,
            barcode: m.barcode,
            description: m.description,
            imageUrl: m.imageUrl,
            variants: m.defaultVariants.map((v) => ({
                label: v.label,
                mrpPaise: v.mrpPaise,
                pricePaise: Math.max(100, v.mrpPaise - 200),
                stock: 40,
                isAvailable: true,
            })),
            isAvailable: true,
        })));
    }
    // Corbett Spice Kitchen products
    const restaurantMasters = masterItems.slice(11, 13);
    await StoreProduct_1.StoreProduct.insertMany(restaurantMasters.map((m) => ({
        storeId: corbettKitchen._id,
        cityId: corbettKitchen.cityId,
        masterProductId: m._id,
        categoryId: m.categoryId,
        name: m.name,
        brand: m.brand,
        description: m.description,
        variants: m.defaultVariants.map((v) => ({
            label: v.label,
            mrpPaise: v.mrpPaise,
            pricePaise: v.mrpPaise,
            stock: 50,
            isAvailable: true,
        })),
        isAvailable: true,
    })));
    // Pahadi Bakery products
    const bakeryMasters = masterItems.slice(9, 11);
    await StoreProduct_1.StoreProduct.insertMany(bakeryMasters.map((m) => ({
        storeId: pahadiBakery._id,
        cityId: pahadiBakery.cityId,
        masterProductId: m._id,
        categoryId: m.categoryId,
        name: m.name,
        brand: m.brand,
        barcode: m.barcode,
        description: m.description,
        variants: m.defaultVariants.map((v) => ({
            label: v.label,
            mrpPaise: v.mrpPaise,
            pricePaise: v.mrpPaise,
            stock: 20,
            isAvailable: true,
        })),
        isAvailable: true,
    })));
    await Address_1.Address.create({
        userId: customer._id,
        cityId: ramnagar._id,
        label: 'Home',
        fullAddress: 'House 42, Khatari Mohalla, Ramnagar, Uttarakhand',
        landmark: 'Near Govt Inter College',
        location: { lat: 29.3965, lng: 79.1288 },
        isDefault: true,
    });
    // Sample Delivered Order + Ledger Entries + 1 Active Order ready for dispatch
    const sampleProducts = await StoreProduct_1.StoreProduct.find({ storeId: ramnagarGrocery._id }).limit(2);
    const p1 = sampleProducts[0];
    const p2 = sampleProducts[1];
    const deliveredOrder = await Order_1.Order.create({
        orderNumber: 'TY-100101',
        cityId: ramnagar._id,
        customerId: customer._id,
        storeId: ramnagarGrocery._id,
        deliveryPartnerId: rider1._id,
        items: [
            {
                storeProductId: p1._id,
                variantId: p1.variants[0]._id,
                name: p1.name,
                variantLabel: p1.variants[0].label,
                imageUrl: '',
                unitPricePaise: p1.variants[0].pricePaise,
                quantity: 2,
                lineTotalPaise: p1.variants[0].pricePaise * 2,
            },
            {
                storeProductId: p2._id,
                variantId: p2.variants[0]._id,
                name: p2.name,
                variantLabel: p2.variants[0].label,
                imageUrl: '',
                unitPricePaise: p2.variants[0].pricePaise,
                quantity: 4,
                lineTotalPaise: p2.variants[0].pricePaise * 4,
            },
        ],
        customNote: 'Please send fresh stock',
        pricing: {
            itemsTotalPaise: p1.variants[0].pricePaise * 2 + p2.variants[0].pricePaise * 4,
            deliveryFeePaise: 2500,
            commissionPercent: 10,
            commissionPaise: Math.round((p1.variants[0].pricePaise * 2 + p2.variants[0].pricePaise * 4) * 0.1),
            storeNetPaise: p1.variants[0].pricePaise * 2 +
                p2.variants[0].pricePaise * 4 -
                Math.round((p1.variants[0].pricePaise * 2 + p2.variants[0].pricePaise * 4) * 0.1),
            riderPayoutPaise: 2500,
            grandTotalPaise: p1.variants[0].pricePaise * 2 + p2.variants[0].pricePaise * 4 + 2500,
        },
        paymentMethod: 'cod',
        paymentStatus: 'collected_cod',
        status: 'DELIVERED',
        pickupOtp: '4821',
        deliveryOtp: '7390',
        deliveryAddress: {
            label: 'Home',
            fullAddress: 'House 42, Khatari Mohalla, Ramnagar',
            landmark: 'Near Govt Inter College',
            lat: 29.3965,
            lng: 79.1288,
            distanceKm: 0.4,
        },
        statusHistory: [
            { status: 'PENDING_SHOP_ACCEPTANCE', note: 'Order placed', at: new Date(Date.now() - 3600000) },
            { status: 'DELIVERED', note: 'Delivered & COD collected', at: new Date(Date.now() - 1800000) },
        ],
    });
    await (0, ledger_1.recordOrderDeliveryLedger)(deliveredOrder);
    await deliveredOrder.save();
    await Order_1.Order.create({
        orderNumber: 'TY-100102',
        cityId: ramnagar._id,
        customerId: customer._id,
        storeId: ramnagarGrocery._id,
        items: [
            {
                storeProductId: p1._id,
                variantId: p1.variants[0]._id,
                name: p1.name,
                variantLabel: p1.variants[0].label,
                imageUrl: '',
                unitPricePaise: p1.variants[0].pricePaise,
                quantity: 2,
                lineTotalPaise: p1.variants[0].pricePaise * 2,
            },
        ],
        customNote: 'Call on arrival at gate',
        pricing: {
            itemsTotalPaise: p1.variants[0].pricePaise * 2,
            deliveryFeePaise: 2500,
            commissionPercent: 10,
            commissionPaise: Math.round(p1.variants[0].pricePaise * 2 * 0.1),
            storeNetPaise: p1.variants[0].pricePaise * 2 - Math.round(p1.variants[0].pricePaise * 2 * 0.1),
            riderPayoutPaise: 2500,
            grandTotalPaise: p1.variants[0].pricePaise * 2 + 2500,
        },
        paymentMethod: 'cod',
        paymentStatus: 'pending',
        status: 'READY_FOR_PICKUP',
        pickupOtp: '5512',
        deliveryOtp: '9914',
        deliveryAddress: {
            label: 'Home',
            fullAddress: 'House 42, Khatari Mohalla, Ramnagar',
            landmark: 'Near Govt Inter College',
            lat: 29.3965,
            lng: 79.1288,
            distanceKm: 0.4,
        },
        statusHistory: [
            { status: 'PENDING_SHOP_ACCEPTANCE', note: 'Order placed', at: new Date(Date.now() - 600000) },
            { status: 'READY_FOR_PICKUP', note: 'Packed and ready for TownYaar rider', at: new Date(Date.now() - 120000) },
        ],
    });
    console.log('[Seed] TownYaar database seeded successfully!');
    console.log('Demo Accounts (OTP: 1234):');
    console.log(`  Customer:         ${customer.phone} (${customer.name})`);
    console.log(`  Store Owner:      ${owner.phone} (${owner.name}) - owns 5 stores across Ramnagar/Almora/Haldwani`);
    console.log(`  Delivery Partner: ${rider1.phone} (${rider1.name}) & ${rider2.phone} (${rider2.name})`);
    console.log(`  City Manager:     ${cityManager.phone} (${cityManager.name} - Ramnagar)`);
    console.log(`  Super Admin:      ${superAdmin.phone} (${superAdmin.name})`);
    await mongoose_1.default.disconnect();
}
seed().catch((err) => {
    console.error('[Seed Error]', err);
    process.exit(1);
});
