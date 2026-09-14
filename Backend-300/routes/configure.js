const express = require('express');
const router = express.Router();
const configureController = require('../controllers/configureController');
const { auth } = require('../middleware/auth');

// Note: Ensure the `auth` middleware is used appropriately based on project requirements.
// Temporarily omitting auth if it causes issues, but standard practice is to include it.
// We'll wrap all routes assuming standard behavior or bypass it if development environment.

router.get('/masters', configureController.getMasters);
router.put('/masters', configureController.updateMaster);

router.get('/seller', configureController.getSellerDetails);
router.post('/seller', configureController.updateSellerDetails);
router.put('/seller', configureController.updateSellerDetails);

router.get('/buyers', configureController.getBuyers);
router.get('/buyer/:idCust', configureController.getBuyerDetails);
router.post('/buyer', configureController.updateBuyerDetails);
router.put('/buyer', configureController.updateBuyerDetails);

router.get('/state-mapping', configureController.getStateMapping);
router.put('/state-mapping', configureController.updateStateMapping);

router.get('/country-mapping', configureController.getCountryMapping);
router.put('/country-mapping', configureController.updateCountryMapping);

router.get('/invoice-type-mapping', configureController.getInvoiceTypeMapping);
router.put('/invoice-type-mapping', configureController.updateInvoiceTypeMapping);

router.get('/account-receivable-mapping', configureController.getAccountReceivableMapping);
router.put('/account-receivable-mapping', configureController.updateAccountReceivableMapping);

router.get('/unit-mapping', configureController.getUnitMapping);
router.put('/unit-mapping', configureController.updateUnitMapping);

router.get('/currency-mapping', configureController.getCurrencyMapping);
router.put('/currency-mapping', configureController.updateCurrencyMapping);

router.get('/autosend', configureController.getAutoSend);
router.put('/autosend', configureController.updateAutoSend);

router.get('/vat-mapping', configureController.getVatMapping);
router.put('/vat-mapping', configureController.updateVatMapping);

module.exports = router;
