var express = require('express');
var router = express.Router();
var authController = require('../controllers/authController');
var gameController = require('../controllers/gameController');
var authMiddleware = require('../middleware/auth');
var profileController = require('../controllers/profileController');


router.post('/register', authController.register);
router.post('/login', authController.login);
router.get('/rooms', gameController.listRooms); 
router.post('/rooms', authMiddleware.protect, gameController.createRoom);
router.post('/rooms/:roomId/join', authMiddleware.protect, gameController.joinRoom);
router.get('/bot/find-room', gameController.findBotRoom);
router.get('/profile', authMiddleware.protect, profileController.getProfile);
router.put('/profile', authMiddleware.protect, profileController.updateProfile);
router.get('/profile/history', authMiddleware.protect, profileController.getMatchHistory);

module.exports = router;