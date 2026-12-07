"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordOrderDeliveryLedger = recordOrderDeliveryLedger;
const LedgerEntry_1 = require("../models/LedgerEntry");
const Store_1 = require("../models/Store");
const User_1 = require("../models/User");
/**
 * Records immutable financial ledger entries once an order is DELIVERED.
 * Handles Prepaid, COD Cash, and Doorstep UPI QR uniformly.
 */
async function recordOrderDeliveryLedger(order) {
    if (order.ledgerRecorded)
        return;
    const { itemsTotalPaise, deliveryFeePaise, commissionPaise, storeNetPaise, riderPayoutPaise, } = order.pricing;
    const entries = [
        {
            cityId: order.cityId,
            orderId: order._id,
            entityType: 'store',
            entityId: order.storeId,
            entryType: 'STORE_ORDER_PAYABLE',
            direction: 'credit',
            amountPaise: storeNetPaise,
            note: `Order ${order.orderNumber} net store earnings (Items ₹${(itemsTotalPaise / 100).toFixed(2)} - Commission ₹${(commissionPaise / 100).toFixed(2)})`,
        },
        {
            cityId: order.cityId,
            orderId: order._id,
            entityType: 'platform',
            entryType: 'PLATFORM_COMMISSION',
            direction: 'credit',
            amountPaise: commissionPaise,
            note: `Order ${order.orderNumber} platform commission (${order.pricing.commissionPercent}%)`,
        },
    ];
    const deliveryMarginPaise = Math.max(0, deliveryFeePaise - riderPayoutPaise);
    if (deliveryMarginPaise > 0) {
        entries.push({
            cityId: order.cityId,
            orderId: order._id,
            entityType: 'platform',
            entryType: 'PLATFORM_DELIVERY_MARGIN',
            direction: 'credit',
            amountPaise: deliveryMarginPaise,
            note: `Order ${order.orderNumber} delivery fee margin`,
        });
    }
    if (order.deliveryPartnerId) {
        entries.push({
            cityId: order.cityId,
            orderId: order._id,
            entityType: 'rider',
            entityId: order.deliveryPartnerId,
            entryType: 'RIDER_TRIP_EARNING',
            direction: 'credit',
            amountPaise: riderPayoutPaise,
            note: `Order ${order.orderNumber} trip payout`,
        });
        const riderInc = {
            'riderProfile.earningsBalancePaise': riderPayoutPaise,
            'riderProfile.totalDeliveries': 1,
        };
        // Physical COD cash increases rider's Cash-in-Hand debt to TownYaar.
        // Doorstep UPI QR goes straight into TownYaar's bank account, so no cash debt!
        if (order.paymentStatus === 'collected_cod') {
            entries.push({
                cityId: order.cityId,
                orderId: order._id,
                entityType: 'rider',
                entityId: order.deliveryPartnerId,
                entryType: 'RIDER_COD_COLLECTED',
                direction: 'debit',
                amountPaise: order.pricing.grandTotalPaise,
                note: `Order ${order.orderNumber} COD cash collected from customer`,
            });
            riderInc['riderProfile.cashInHandPaise'] = order.pricing.grandTotalPaise;
        }
        await User_1.User.findByIdAndUpdate(order.deliveryPartnerId, { $inc: riderInc });
    }
    await LedgerEntry_1.LedgerEntry.insertMany(entries);
    await Store_1.Store.findByIdAndUpdate(order.storeId, {
        $inc: {
            payableBalancePaise: storeNetPaise,
            totalSalesPaise: itemsTotalPaise,
        },
    });
    order.ledgerRecorded = true;
}
