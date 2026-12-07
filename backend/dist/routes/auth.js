"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const User_1 = require("../models/User");
const OtpSession_1 = require("../models/OtpSession");
const env_1 = require("../config/env");
const geo_1 = require("../utils/geo");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
const sendOtpSchema = zod_1.z.object({
    phone: zod_1.z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
});
const verifyOtpSchema = zod_1.z.object({
    phone: zod_1.z.string().regex(/^[6-9]\d{9}$/),
    otp: zod_1.z.string().length(4),
    name: zod_1.z.string().min(2).max(60).optional(),
    cityId: zod_1.z.string().optional(),
});
router.post('/send-otp', async (req, res, next) => {
    try {
        const { phone } = sendOtpSchema.parse(req.body);
        const otp = (0, geo_1.generate4DigitOtp)();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
        await OtpSession_1.OtpSession.deleteMany({ phone });
        await OtpSession_1.OtpSession.create({ phone, otp, expiresAt });
        // In production, integrate MSG91 / Fast2SMS / Firebase here.
        console.log(`[OTP] Phone ${phone} => ${otp}`);
        res.json({
            message: 'OTP sent successfully',
            expiresInSeconds: 300,
            ...(env_1.env.otpDevEcho ? { devOtp: otp } : {}),
        });
    }
    catch (err) {
        next(err);
    }
});
router.post('/verify-otp', async (req, res, next) => {
    try {
        const { phone, otp, name, cityId } = verifyOtpSchema.parse(req.body);
        const session = await OtpSession_1.OtpSession.findOne({ phone }).sort({ expiresAt: -1 });
        // Allow master dev OTP '1234' in development if session exists or echo enabled
        const isValid = (session && session.otp === otp && session.expiresAt > new Date()) ||
            (env_1.env.otpDevEcho && otp === '1234');
        if (!isValid) {
            throw new errorHandler_1.AppError('Invalid or expired OTP', 401);
        }
        await OtpSession_1.OtpSession.deleteMany({ phone });
        let user = await User_1.User.findOne({ phone });
        if (!user) {
            user = await User_1.User.create({
                phone,
                name: name || `User ${phone.slice(-4)}`,
                role: 'customer',
                cityId: cityId || undefined,
            });
        }
        else if (name && user.name.startsWith('User ')) {
            user.name = name;
            await user.save();
        }
        const tokens = (0, auth_1.generateTokens)({
            id: String(user._id),
            phone: user.phone,
            name: user.name,
            role: user.role,
            cityId: user.cityId ? String(user.cityId) : undefined,
        });
        res.json({ user, ...tokens });
    }
    catch (err) {
        next(err);
    }
});
// Dev/Demo Quick Role Switcher for testing all 5 panels seamlessly
router.post('/demo-login', async (req, res, next) => {
    try {
        if (env_1.env.nodeEnv === 'production') {
            throw new errorHandler_1.AppError('Demo login is disabled in production', 403);
        }
        const { role, phone } = zod_1.z
            .object({
            role: zod_1.z
                .enum(['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin'])
                .optional(),
            phone: zod_1.z.string().optional(),
        })
            .parse(req.body);
        const query = { isActive: true };
        if (phone)
            query.phone = phone;
        else if (role)
            query.role = role;
        const user = await User_1.User.findOne(query);
        if (!user) {
            throw new errorHandler_1.AppError(`No demo user found for role ${role || phone}`, 404);
        }
        const tokens = (0, auth_1.generateTokens)({
            id: String(user._id),
            phone: user.phone,
            name: user.name,
            role: user.role,
            cityId: user.cityId ? String(user.cityId) : undefined,
        });
        res.json({ user, ...tokens });
    }
    catch (err) {
        next(err);
    }
});
router.post('/refresh', async (req, res, next) => {
    try {
        const { refreshToken } = zod_1.z.object({ refreshToken: zod_1.z.string() }).parse(req.body);
        const decoded = jsonwebtoken_1.default.verify(refreshToken, env_1.env.jwtRefreshSecret);
        const user = await User_1.User.findById(decoded.id);
        if (!user || !user.isActive) {
            throw new errorHandler_1.AppError('Invalid refresh token', 401);
        }
        const tokens = (0, auth_1.generateTokens)({
            id: String(user._id),
            phone: user.phone,
            name: user.name,
            role: user.role,
            cityId: user.cityId ? String(user.cityId) : undefined,
        });
        res.json({ user, ...tokens });
    }
    catch (err) {
        next(err);
    }
});
router.get('/me', auth_1.requireAuth, async (req, res, next) => {
    try {
        const user = await User_1.User.findById(req.user.id).populate('cityId', 'name slug');
        res.json({ user });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/me', auth_1.requireAuth, async (req, res, next) => {
    try {
        const data = zod_1.z
            .object({
            name: zod_1.z.string().min(2).max(60).optional(),
            email: zod_1.z.string().email().optional().or(zod_1.z.literal('')),
            cityId: zod_1.z.string().optional(),
        })
            .parse(req.body);
        const user = await User_1.User.findByIdAndUpdate(req.user.id, data, { new: true });
        res.json({ user });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
