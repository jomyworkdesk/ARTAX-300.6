const express = require("express");
const router = express.Router();
const creditNoteController = require("../controllers/creditNoteController");
const auth = require("../middleware/auth");

router.get("/xml", creditNoteController.getCreditNotesXml);
router.post("/xml/selected", creditNoteController.getSelectedCreditNotesXml);
router.get("/xml/:invNumber", creditNoteController.getSingleCreditNoteXml);
router.post("/send/selected", auth, creditNoteController.sendSelectedCreditNotes);
router.get("/dashboard", creditNoteController.getDashboard);
router.get("/getcreditnotes", creditNoteController.getCreditNotes);
router.get("/details/:invNumber", creditNoteController.getCreditNoteDetails);
router.get("/details/:invNumber/xml", creditNoteController.getSingleCreditNoteXml);
router.post("/details/:invNumber/send", auth, creditNoteController.sendSingleCreditNote);

module.exports = router;
