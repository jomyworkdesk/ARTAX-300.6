const express = require("express");
const router = express.Router();
const invoiceController = require("../controllers/invoiceController");
const auth = require("../middleware/auth");

router.get("/invoices/xml", invoiceController.getInvoicesXml);
router.post("/invoices/xml/download", invoiceController.getSelectedInvoicesXml);
router.post("/invoices/send", auth, invoiceController.sendSelectedInvoices);
router.get("/dashboard", invoiceController.getDashboard);
router.get("/getinvoices", invoiceController.getInvoices);
router.get("/errors", invoiceController.getFailedInvoiceErrors);
router.get("/errors/:invNumber/response-log", invoiceController.getInvoiceResponseLogs);
router.get("/invoice-details/:invNumber", invoiceController.getInvoiceDetails);
router.get("/invoice-details/:invNumber/xml", invoiceController.getSingleInvoiceXml);
router.post("/invoice-details/:invNumber/send", auth, invoiceController.sendSingleInvoice);
router.post("/sync", invoiceController.syncTransactions);
router.post("/update", invoiceController.updateInvoices);


module.exports = router;
