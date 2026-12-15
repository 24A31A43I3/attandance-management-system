const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

function validateRequest(req, _res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const details = errors.array().map((e) => ({
      field: e.path,
      message: e.msg,
    }));
    return next(
      new AppError(
        details.map((d) => d.message).join('; '),
        400,
        details
      )
    );
  }
  next();
}

module.exports = validateRequest;
