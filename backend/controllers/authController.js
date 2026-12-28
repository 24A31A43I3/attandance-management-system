const env = require('../config/env');
const Student = require('../models/Student');
const { ROLES } = require('../config/constants');
const { loginUser, changeUserPassword, changeUserUsername } = require('../services/authService');

function setAuthCookie(res, token) {
  res.cookie(env.jwtCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 8 * 60 * 60 * 1000,
  });
}

async function login(req, res, next) {
  try {
    const { identifier, password } = req.body;
    const { token, user } = await loginUser(identifier, password);
    setAuthCookie(res, token);

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function logout(_req, res) {
  res.clearCookie(env.jwtCookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
  });
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
}

async function getMe(req, res) {
  const userObj = req.user.toSafeJSON ? req.user.toSafeJSON() : { ...req.user };
  if (userObj.role === ROLES.CR || userObj.role === ROLES.GR) {
    const stu = await Student.findOne({ rollNumber: String(userObj.username).toUpperCase() })
      .select('name')
      .lean();
    if (stu && stu.name) {
      userObj.name = stu.name;
    }
  }
  res.status(200).json({
    success: true,
    data: {
      user: userObj,
    },
  });
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const { token, user } = await changeUserPassword(
      req.user._id,
      currentPassword,
      newPassword
    );
    setAuthCookie(res, token);

    res.status(200).json({
      success: true,
      message: 'Password updated successfully',
      data: {
        token,
        user,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function changeUsername(req, res, next) {
  try {
    const { newUsername, currentPassword } = req.body;
    const { user } = await changeUserUsername(req.user._id, newUsername, currentPassword);
    res.status(200).json({
      success: true,
      message: 'Username updated successfully',
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  login,
  logout,
  getMe,
  changePassword,
  changeUsername,
};
