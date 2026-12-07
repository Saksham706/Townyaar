"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OtpSession = void 0;
const mongoose_1 = require("mongoose");
const OtpSessionSchema = new mongoose_1.Schema({
    phone: { type: String, required: true, index: true },
    otp: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
});
exports.OtpSession = (0, mongoose_1.model)('OtpSession', OtpSessionSchema);
