const invoiceService = require("../services/invoiceService");
const taxillaService = require("../services/taxillaService");
const invoiceSendService = require("../services/invoiceSendService");
const { syncInvoices, syncSelectedInvoices } = require("../services/invoiceSyncService");

const getInvoicesXml = async (req, res) => {
    try {
        const xml = await invoiceService.getInvoicesXml();
        res.set("Content-Type", "application/xml");
        res.set("Content-Disposition", 'attachment; filename="invoices.xml"');
        return res.send(xml);
    } catch (error) {
        console.error(error);
        return res.status(500).send(error.message);
    }
};

const getSelectedInvoicesXml = async (req, res) => {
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

        const xml = await invoiceService.getSelectedInvoicesXml(invoiceNumbers);
        res.set("Content-Type", "application/xml");
        res.set("Content-Disposition", 'attachment; filename="selected-invoices.xml"');
        return res.send(xml);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getSingleInvoiceXml = async (req, res) => {
    try {
        const invoiceNumber = req.params.invNumber;
        const xml = await invoiceService.getSingleInvoiceXml(invoiceNumber);
        res.set("Content-Type", "application/xml");
        res.set(
            "Content-Disposition",
            `attachment; filename="invoice-${encodeURIComponent(invoiceNumber)}.xml"`
        );
        return res.send(xml);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const sendSelectedInvoices = async (req, res) => {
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

        const result = await invoiceSendService.sendInvoicesSequentially({
            invoiceNumbers,
            createdBy: taxillaService.getCreatedBy(req.session, req.user)
        });

        const statusCode =
            result.failedCount === 0 ? 200 : result.sentCount > 0 ? 207 : 500;

        return res.status(statusCode).json({
            ...result,
            message: result.failedCount === 0
                ? `${result.sentCount} invoice(s) sent to Taxilla successfully`
                : `${result.sentCount} invoice(s) sent, ${result.failedCount} failed`
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to send invoice XML"
        });
    }
};

const sendSingleInvoice = async (req, res) => {
    try {
        const invoiceNumber = req.params.invNumber;
        const result = await invoiceSendService.sendInvoice({
            invoiceNumber,
            createdBy: taxillaService.getCreatedBy(req.session, req.user),
        });

        return res.json({
            ...result,
            message:
                result.responseMessage ||
                `Invoice ${invoiceNumber} sent to Taxilla successfully`
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to send invoice XML"
        });
    }
};

const getDashboard = async (req, res) => {
    try {
        const dashboard = await invoiceService.getDashboard(
            req.query.fromDate,
            req.query.toDate
        );
        return res.json(dashboard);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getInvoices = async (req, res) => {
    try {
        const invoices = await invoiceService.getInvoices(
            req.query.type,
            req.query.fromDate,
            req.query.toDate
        );
        return res.json(invoices);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getFailedInvoiceErrors = async (req, res) => {
    try {
        const invoices = await invoiceService.getFailedInvoiceErrors(
            req.query.fromDate,
            req.query.toDate
        );
        return res.json(invoices);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getInvoiceResponseLogs = async (req, res) => {
    try {
        const logs = await invoiceService.getInvoiceResponseLogs(req.params.invNumber);
        return res.json(logs);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getInvoiceDetails = async (req, res) => {
    try {
        const invoiceDetails = await invoiceService.getInvoiceDetails(
            req.params.invNumber
        );
        return res.json(invoiceDetails);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const updateInvoices = async (req, res) => {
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

        const result = await syncSelectedInvoices(invoiceNumbers);

        if (result.processed === 0) {
            return res.status(404).json({
                success: false,
                message: "No matching Sage invoices were found",
                ...result
            });
        }

        return res.json({
            success: true,
            message: "Selected documents synced successfully",
            ...result
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to sync selected invoices"
        });
    }
};

const syncTransactions = async (req, res) => {
    try {
        const result = await syncInvoices();

        return res.json({
            success: true,
            message: result?.skipped
                ? result.message
                : result?.message || "Sage Transaction Sync completed successfully",
            ...result
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to run Sage Transaction Sync"
        });
    }
};

module.exports = {
    getInvoicesXml,
    getSelectedInvoicesXml,
    getSingleInvoiceXml,
    sendSelectedInvoices,
    sendSingleInvoice,
    getDashboard,
    getInvoices,
    getFailedInvoiceErrors,
    getInvoiceResponseLogs,
    getInvoiceDetails,
    updateInvoices,
    syncTransactions
};
