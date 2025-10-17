var express = require('express');
var router = express.Router();

router.get('/', function(req, res, next) {
  res.render('index', { title: 'Gunbound Battle' }); 
});
router.get('/profile', (req, res) => {
    res.render('profile', { title: 'Thông Tin Cá Nhân' });
});

module.exports = router;