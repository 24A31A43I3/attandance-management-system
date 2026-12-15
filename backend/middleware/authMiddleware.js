const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');

/**
 * Extracts JWT from either HttpOnly cookie or Authorization: Bearer <token> header.
 */
function extractToken(req) {
  if (req.cookies && req.cookies[env.jwtCookieName]) {
    return req.cookies[env.jwtCookieName];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function protect(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch {
      return next(new AppError('Invalid or expired session token. Please log in again.', 401));
    }

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return next(new AppError('User account no longer exists.', 401));
    }

    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated. Contact Admin.', 403));
    }

    if (user.passwordChangedAt) {
      const changedTimestamp = Math.floor(user.passwordChangedAt.getTime() / 1000);
      if (decoded.iat < changedTimestamp) {
        return next(new AppError('Password recently changed. Please log in again.', 401));
      }
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  protect,
  extractToken,
};
