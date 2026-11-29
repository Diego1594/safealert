const router = require('express').Router();
const realtime = require('../services/realtime');

router.get('/', (req, res) => realtime.add(req, res, req.user));
module.exports = router;
