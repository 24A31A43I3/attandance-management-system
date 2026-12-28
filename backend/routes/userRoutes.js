const express = require('express');
const userController = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { createUserValidator, updateUserValidator } = require('../validators/userValidator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(protect, authorizeRoles(ROLES.ADMIN));

router.get('/', userController.listUsers);
router.post('/', createUserValidator, validateRequest, userController.createUser);
router.patch('/:id', updateUserValidator, validateRequest, userController.updateUser);
router.delete('/:id', userController.deleteUser);

module.exports = router;
