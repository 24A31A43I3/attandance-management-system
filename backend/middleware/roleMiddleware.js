const { ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');

/**
 * Restricts route access to specified roles using authenticated req.user.role.
 */
function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action.', 403)
      );
    }
    next();
  };
}

/**
 * Enforces that CR/GR can only access their assigned section.
 * Teachers, HOD, and Admin (when allowed by route) are not restricted to a single section.
 */
function enforceSectionScope(sectionParam = 'sectionCode') {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    if (req.user.role === ROLES.CR || req.user.role === ROLES.GR) {
      const requestedSection = (
        req.params[sectionParam] ||
        req.body[sectionParam] ||
        req.query[sectionParam] ||
        ''
      )
        .toString()
        .trim()
        .toUpperCase();

      if (!req.user.assignedSection) {
        return next(new AppError('No section is assigned to your account.', 403));
      }

      if (requestedSection && requestedSection !== req.user.assignedSection) {
        return next(
          new AppError(
            `Access denied. You are only authorized for section ${req.user.assignedSection}.`,
            403
          )
        );
      }
    }

    next();
  };
}

module.exports = {
  authorizeRoles,
  enforceSectionScope,
};
