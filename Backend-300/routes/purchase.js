const express = require("express");
const router = express.Router();
const purchaseController = require("../controllers/purchaseController");
const auth = require("../middleware/auth");


router.get("/dashboard", purchaseController.getDashboard);
router.get("/getpurchases", purchaseController.getPurchases);
router.get("/export", purchaseController.exportPurchases);
router.get("/details/:invNumber", purchaseController.getPurchaseDetails);


module.exports = router;
