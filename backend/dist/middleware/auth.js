"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateTokens = generateTokens;
exports.requireAuth = requireAuth;
exports.requireRole = requireRole;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const User_1 = require("../models/User");
function generateTokens(payload) {
    const accessToken = jsonwebtoken_1.default.sign(payload, env_1.env.jwtSecret, { expiresIn: '2h' });
    const refreshToken = jsonwebtoken_1.default.sign({ id: payload.id }, env_1.env.jwtRefreshSecret, { expiresIn: '30d' });
    return { accessToken, refreshToken };
}
async function requireAuth(req, res, next) {
    try {
        const header = req.headers.authorization;
        if (!header?.startsWith('Bearer ')) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }
        const token = header.slice(7);
        const decoded = jsonwebtoken_1.default.verify(token, env_1.env.jwtSecret);
        const user = await User_1.User.findById(decoded.id).lean();
        if (!user || !user.isActive) {
            res.status(401).json({ error: 'Account inactive or not found' });
            return;
        }
        req.user = {
            id: String(user._id),
            phone: user.phone,
            name: user.name,
            role: user.role,
            cityId: user.cityId ? String(user.cityId) : undefined,
        };
        next();
    }
    catch {
        res.status(401).json({ error: 'Invalid or expired token' });
    }
}
function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }
        if (!roles.includes(req.user.role)) {
            res.status(403).json({
                error: `Access denied. Required role: ${roles.join(' or ')}`,
            });
            return;
        }
        next();
    };
}
