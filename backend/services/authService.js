const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Student = require('../models/Student');
const { ROLES } = require('../config/constants');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function signToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      assignedSection: user.assignedSection || null,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

async function loginUser(identifier, password) {
  const normalized = String(identifier || '').trim().toLowerCase();
  const user = await User.findOne({
    $or: [{ username: normalized }, { email: normalized }],
  }).select('+password');

  if (!user) {
    throw new AppError('Invalid username/email or password.', 401);
  }

  if (!user.isActive) {
    throw new AppError('Your account is deactivated. Contact the Administrator.', 403);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    await user.save({ validateBeforeSave: false });

    if (user.role === ROLES.STUDENT && user.failedLoginAttempts >= 3) {
      throw new AppError('Wrong password. Contact HOD for resetting password.', 401);
    }
    throw new AppError('Invalid username/email or password.', 401);
  }

  if (user.role === ROLES.CR || user.role === ROLES.GR) {
    const stu = await Student.findOne({ rollNumber: user.username.toUpperCase() })
      .select('name')
      .lean();
    if (stu && stu.name && stu.name !== user.name) {
      user.name = stu.name;
    }
  }

  user.failedLoginAttempts = 0;
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user);
  return {
    token,
    user: user.toSafeJSON(),
  };
}

async function changeUserPassword(userId, currentPassword, newPassword) {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new AppError('Current password is incorrect.', 400);
  }

  user.password = newPassword;
  user.failedLoginAttempts = 0;
  await user.save();

  const token = signToken(user);
  return {
    token,
    user: user.toSafeJSON(),
  };
}

async function changeUserUsername(userId, newUsername, currentPassword) {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  if (![ROLES.TEACHER, ROLES.HOD, ROLES.ADMIN].includes(user.role)) {
    throw new AppError('Only Teacher, HOD, or Admin accounts can change their username.', 403);
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const normalizedUsername = String(newUsername || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(normalizedUsername)) {
    throw new AppError(
      'Username must be 3-40 characters and contain only lowercase letters, numbers, ., _, -.',
      400
    );
  }

  const dup = await User.findOne({ username: normalizedUsername, _id: { $ne: user._id } }).lean();
  if (dup) {
    throw new AppError(`Username "${normalizedUsername}" is already in use.`, 409);
  }

  user.username = normalizedUsername;
  await user.save();

  return { user: user.toSafeJSON() };
}

module.exports = {
  signToken,
  loginUser,
  changeUserPassword,
  changeUserUsername,
};
