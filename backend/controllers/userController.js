const User = require('../models/User');
const { ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');

async function listUsers(req, res, next) {
  try {
    const filter = {};
    if (req.query.role) {
      filter.role = String(req.query.role).toUpperCase();
    }
    if (req.query.section) {
      filter.assignedSection = String(req.query.section).toUpperCase();
    }

    const users = await User.find(filter).sort({ role: 1, name: 1 }).lean();
    res.status(200).json({
      success: true,
      data: { users },
    });
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const { name, username, email, password, role, assignedSection } = req.body;
    const normalizedRole = String(role).toUpperCase();

    const user = await User.create({
      name,
      username,
      email,
      password,
      role: normalizedRole,
      assignedSection:
        normalizedRole === ROLES.CR || normalizedRole === ROLES.GR
          ? String(assignedSection).toUpperCase()
          : null,
    });

    res.status(201).json({
      success: true,
      message: 'User account created successfully',
      data: { user: user.toSafeJSON() },
    });
  } catch (err) {
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    const { name, email, role, assignedSection, isActive, password } = req.body;

    if (name !== undefined) user.name = name;
    if (email !== undefined) user.email = email;
    if (role !== undefined) user.role = String(role).toUpperCase();

    if (user.role === ROLES.CR || user.role === ROLES.GR) {
      if (assignedSection !== undefined) {
        user.assignedSection = String(assignedSection).toUpperCase();
      }
    } else {
      user.assignedSection = null;
    }

    if (isActive !== undefined) {
      // Prevent admin from deactivating their own active account
      if (user._id.toString() === req.user._id.toString() && isActive === false) {
        return next(new AppError('You cannot deactivate your own Admin account.', 400));
      }
      user.isActive = isActive;
    }

    if (password) {
      user.password = password;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      data: { user: user.toSafeJSON() },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listUsers,
  createUser,
  updateUser,
};
