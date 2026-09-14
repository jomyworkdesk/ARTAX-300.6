const invoiceRepository = require("../repositories/invoiceRepository");
const { buildInvoiceXml } = require("./ublInvoiceXmlBuilder");

const getInvoicesXml = async (docType = invoiceRepository.INVOICE_DOC_TYPE) => {
    const rows = await invoiceRepository.getAllInvoices(docType);
    return buildInvoiceXml(rows);
};

const getSelectedInvoicesXml = async (invoiceNumbers, docType = invoiceRepository.INVOICE_DOC_TYPE) => {
    const rows = await invoiceRepository.getInvoiceDetailsByNumbers(invoiceNumbers, docType);
    return buildInvoiceXml(rows);
};

const getSingleInvoiceXml = async (invoiceNumber, docType = invoiceRepository.INVOICE_DOC_TYPE) => {
    const rows = await invoiceRepository.getInvoiceDetails(invoiceNumber, docType);
    return buildInvoiceXml(rows);
};

const getDashboard = async (fromDate, toDate) =>
    invoiceRepository.getDashboardCounts(fromDate, toDate);
const getInvoices = async (type, fromDate, toDate) =>
    invoiceRepository.getInvoicesByType(type, fromDate, toDate);
const getFailedInvoiceErrors = async (fromDate, toDate) =>
    invoiceRepository.getFailedInvoiceErrors(fromDate, toDate);
const getInvoiceResponseLogs = async (invNumber) =>
    invoiceRepository.getInvoiceResponseLogs(invNumber);
const getInvoiceDetails = async (invNumber) =>
    invoiceRepository.getInvoiceDetails(invNumber);

const getPurchaseXml = async () =>
    getInvoicesXml(invoiceRepository.PURCHASE_DOC_TYPE);
const getSelectedPurchaseXml = async (invoiceNumbers) =>
    getSelectedInvoicesXml(invoiceNumbers, invoiceRepository.PURCHASE_DOC_TYPE);
const getSinglePurchaseXml = async (invoiceNumber) =>
    getSingleInvoiceXml(invoiceNumber, invoiceRepository.PURCHASE_DOC_TYPE);
const getPurchaseDashboard = async (fromDate, toDate) =>
    invoiceRepository.getDashboardCounts(fromDate, toDate, invoiceRepository.PURCHASE_DOC_TYPE);
const getPurchaseInvoices = async (type, fromDate, toDate) =>
    invoiceRepository.getInvoicesByType(type, fromDate, toDate, invoiceRepository.PURCHASE_DOC_TYPE);
const getPurchaseDetails = async (invNumber) =>
    invoiceRepository.getInvoiceDetails(invNumber, invoiceRepository.PURCHASE_DOC_TYPE);

module.exports = {
    getInvoicesXml,
    getSelectedInvoicesXml,
    getSingleInvoiceXml,
    getDashboard,
    getInvoices,
    getFailedInvoiceErrors,
    getInvoiceResponseLogs,
    getInvoiceDetails,
    getPurchaseXml,
    getSelectedPurchaseXml,
    getSinglePurchaseXml,
    getPurchaseDashboard,
    getPurchaseInvoices,
    getPurchaseDetails
};
