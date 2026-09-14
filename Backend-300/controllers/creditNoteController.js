const creditNoteService = require("../services/creditNoteService");
const taxillaService = require("../services/taxillaService");
const creditNoteSendService = require("../services/creditNoteSendService");

const getCreditNotesXml = async (req, res) => {
    try {
        const xml = await creditNoteService.getCreditNotesXml();
        res.set("Content-Type", "application/xml");
        res.set("Content-Disposition", 'attachment; filename="credit-notes.xml"');
        return res.send(xml);
    } catch (error) {
        console.error(error);
        return res.status(500).send(error.message);
    }
};

const getSelectedCreditNotesXml = async (req, res) => {
    try {
        const invoiceNumbers = Array.isArray(req.body?.invoiceNumbers)
            ? req.body.invoiceNumbers
            : [];

        if (invoiceNumbers.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one invoice number is required"
            });
        }

        const xml = await creditNoteService.getSelectedCreditNotesXml(invoiceNumbers);
        res.set("Content-Type", "application/xml");
        res.set("Content-Disposition", 'attachment; filename="selected-credit-notes.xml"');
        return res.send(xml);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getSingleCreditNoteXml = async (req, res) => {
    try {
        const invoiceNumber = req.params.invNumber;
        const xml = await creditNoteService.getSingleCreditNoteXml(invoiceNumber);
        res.set("Content-Type", "application/xml");
        res.set(
            "Content-Disposition",
            `attachment; filename="credit-note-${encodeURIComponent(invoiceNumber)}.xml"`
        );
        return res.send(xml);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const sendSelectedCreditNotes = async (req, res) => {
    try {
        const invoiceNumbers = Array.isArray(req.body?.invoiceNumbers)
            ? req.body.invoiceNumbers
            : [];

        if (invoiceNumbers.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one credit note number is required"
            });
        }

        const result = await creditNoteSendService.sendCreditNotesSequentially({
            invoiceNumbers,
            createdBy: taxillaService.getCreatedBy(req.session, req.user)
        });

        const statusCode =
            result.failedCount === 0 ? 200 : result.sentCount > 0 ? 207 : 500;

        return res.status(statusCode).json({
            ...result,
            message: result.failedCount === 0
                ? `${result.sentCount} credit note(s) sent to Taxilla successfully`
                : `${result.sentCount} credit note(s) sent, ${result.failedCount} failed`
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to send credit note XML"
        });
    }
};

const sendSingleCreditNote = async (req, res) => {
    try {
        const invoiceNumber = req.params.invNumber;
        const result = await creditNoteSendService.sendCreditNote({
            invoiceNumber,
            createdBy: taxillaService.getCreatedBy(req.session, req.user),
        });

        return res.json({
            ...result,
            message:
                result.responseMessage ||
                `Credit note ${invoiceNumber} sent to Taxilla successfully`
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to send credit note XML"
        });
    }
};

const getDashboard = async (req, res) => {
    try {
        const dashboard = await creditNoteService.getDashboard(
            req.query.fromDate,
            req.query.toDate
        );
        return res.json(dashboard);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getCreditNotes = async (req, res) => {
    try {
        const creditNotes = await creditNoteService.getCreditNotes(
            req.query.type,
            req.query.fromDate,
            req.query.toDate
        );
        return res.json(creditNotes);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getCreditNoteDetails = async (req, res) => {
    try {
        const creditNoteDetails = await creditNoteService.getCreditNoteDetails(
            req.params.invNumber
        );
        return res.json(creditNoteDetails);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

module.exports = {
    getCreditNotesXml,
    getSelectedCreditNotesXml,
    getSingleCreditNoteXml,
    sendSelectedCreditNotes,
    sendSingleCreditNote,
    getDashboard,
    getCreditNotes,
    getCreditNoteDetails
};
