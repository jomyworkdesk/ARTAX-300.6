const invoiceService = require("./invoiceService");
const taxillaService = require("./taxillaService");
const { invoiceDocType, getSendDocuments } = require("../utils/outboundDocType");

const INVOICE_DOC_TYPE = 4;

const sendInvoice = async ({ invoiceNumber, createdBy, docType = INVOICE_DOC_TYPE }) =>
    taxillaService.sendGeneratedXml({
        generateXml: () => invoiceService.getSingleInvoiceXml(
            invoiceNumber,
            docType,
            { notifyArtaxError: true }
        ),
        createdBy,
        invNumber: invoiceNumber,
        docType
    });


const sendInvoicesSequentially = async ({ invoiceNumbers, createdBy }) => {
    const results = [];

    for (const { invoiceNumber, docType } of getSendDocuments(invoiceNumbers, invoiceDocType)) {
        try {
            const result = await sendInvoice({ invoiceNumber, createdBy, docType });

            results.push({
                invoiceNumber,
                docType,
                success: true,
                statusCode: result.statusCode,
                responseMessage: result.responseMessage,
                response: result.response
            });
        } catch (error) {
            results.push({
                invoiceNumber,
                docType,
                success: false,
                message: error.message || "Failed to send invoice XML"
            });
        }
    }

    const sent = results.filter((result) => result.success);
    const failed = results.filter((result) => !result.success);

    return {
        success: failed.length === 0,
        total: invoiceNumbers.length,
        sentCount: sent.length,
        failedCount: failed.length,
        results
    };
};



module.exports = {
    INVOICE_DOC_TYPE,
    sendInvoice,
    sendInvoicesSequentially
};
