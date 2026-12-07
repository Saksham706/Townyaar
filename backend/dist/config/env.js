"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
exports.env = {
    port: Number(process.env.PORT || 5000),
    nodeEnv: process.env.NODE_ENV || 'development',
    mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/townyaar',
    jwtSecret: process.env.JWT_SECRET || 'townyaar_dev_jwt_secret',
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'townyaar_dev_refresh_secret',
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
    otpDevEcho: process.env.OTP_DEV_ECHO !== 'false',
};
