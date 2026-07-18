const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/payment.controller');
const { initPaymentSchema, verifyPaymentSchema } = require('../validators/payment.validator');

router.get('/plans', ctrl.listPlans);

router.use(authenticate);
router.post('/checkout', validate({ body: initPaymentSchema }), ctrl.initCheckout);
router.post('/verify', validate({ body: verifyPaymentSchema }), ctrl.verifyCheckout);
router.get('/subscription', ctrl.mySubscription);
router.get('/history', ctrl.paymentHistory);

module.exports = router;
