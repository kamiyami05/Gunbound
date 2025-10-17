var express = require('express');
var router = express.Router();

router.get('/login', function(req, res, next) {
  res.render('auth/login', { title: 'Đăng nhập Gunbound' });
});

router.get('/register', function(req, res, next) {
  res.render('auth/register', { title: 'Đăng ký tài khoản Gunbound' });
});

module.exports = router;