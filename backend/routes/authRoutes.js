const express = require('express');
const authController = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { loginRateLimiter } = require('../middleware/rateLimitMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { loginValidator, changePasswordValidator } = require('../validators/authValidator');

const router = express.Router();

router.post('/login', loginRateLimiter, loginValidator, validateRequest, authController.login);
router.post('/logout', protect, authController.logout);
router.get('/me', protect, authController.getMe);
router.patch(
  '/change-password',
  protect,
  changePasswordValidator,
  validateRequest,
  authController.changePassword
);
router.patch('/change-username', protect, authController.changeUsername);

module.exports = router;
