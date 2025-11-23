const express = require('express');
const router = express.Router();
const suggestcontroller=require('../controllers/suggestcontroller')

router.get('/',suggestcontroller.suggest)
module.exports=router;