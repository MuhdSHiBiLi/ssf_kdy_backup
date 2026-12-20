const TokenService = require("../services/tokenService");
const UserModel = require("../models/userModel");
const AdminModel = require("../models/adminModel");
const EventSettingsModel = require("../models/eventSettingsModel");

function isEpochValid(payloadVer, currentEpoch) {
    // Allow legacy pre-epoch tokens while epoch === 1 until first force-logout bumps epoch >= 2
    if (currentEpoch <= 1) return true;
    return Number(payloadVer || 0) === currentEpoch;
}

function extractBearer(req) {
    const authHeader = req.headers.authorization || "";
    return authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
}

function requireCouncilAuth(req, res, next) {
    const payload = TokenService.verify(extractBearer(req));
    if (!payload || !payload.phone) {
        return res.status(401).json({
            success: false,
            message: "Session expired or invalid.",
        });
    }
    const { userSessionEpoch } = EventSettingsModel.getSessionEpochs();
    if (!isEpochValid(payload.ver, userSessionEpoch)) {
        return res.status(401).json({
            success: false,
            message: "Session expired by admin. Please log in again.",
        });
    }
    const user = UserModel.findByPhone(payload.phone);
    if (!user) {
        return res.status(401).json({
            success: false,
            message: "Account was removed or session expired. Please log in again.",
        });
    }
    if ((user.sessionEpoch || 1) > 1 && Number(payload.uVer || 0) !== user.sessionEpoch) {
        return res.status(401).json({
            success: false,
            message: "Your session was logged out by admin. Please log in again.",
        });
    }
    req.councilUser = payload;
    next();
}

function requireAdminAuth(req, res, next) {
    const payload = TokenService.verify(extractBearer(req));
        if (!payload || payload.role !== "admin" || !payload.adminId) {
            return res.status(401).json({
                success: false,
                message: "Admin session expired or unauthorized.",
            });
        }
        const { adminSessionEpoch } = EventSettingsModel.getSessionEpochs();
        if (!isEpochValid(payload.ver, adminSessionEpoch)) {
            return res.status(401).json({
                success: false,
                message: "Admin session expired by Super Admin. Please log in again.",
            });
        }
        const admin = AdminModel.findById(payload.adminId);
        if (!admin) {
            return res.status(401).json({
                success: false,
                message: "Admin account was removed or session expired. Please log in again.",
            });
        }
        req.councilAdmin = {
            ...payload,
            isSuperAdmin: Boolean(admin.isSuperAdmin),
        };
        next();
    }

    function requireSuperAdmin(req, res, next) {
        if (!req.councilAdmin?.isSuperAdmin) {
            return res.status(403).json({
                success: false,
                message: "Only Super Admin can perform this action.",
            });
        }
        next();
    }

    module.exports = { requireCouncilAuth, requireAdminAuth, requireSuperAdmin };
