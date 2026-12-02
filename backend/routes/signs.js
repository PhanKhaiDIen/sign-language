const express = require('express');
const router = express.Router();
const {
    getAllSigns,
    getSignById,
    createSign,
    updateSign,
    deleteSign
} = require('../controllers/signsController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

router.get('/', getAllSigns);
router.get('/:id', getSignById);

router.post('/', verifyToken, requireAdmin, createSign);
router.put('/:id', verifyToken, requireAdmin, updateSign);
router.delete('/:id', verifyToken, requireAdmin, deleteSign);

module.exports = router;
