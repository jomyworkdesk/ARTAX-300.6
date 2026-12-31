const creditNoteRepository = require("../repositories/creditNoteRepository");
const { buildCreditNoteXml } = require("./ublCreditNoteXmlBuilder");
const {
    getOutboundTransactions,
    getOutboundTransactionXml,
    getInvoiceOutDocument,
    getInvoiceOutDocumentAttachment,
    getInvoiceOutDocumentOptions,
    saveInvoiceOutDocument
} = require("./invoiceService");

const CREDIT_NOTE_DOC_TYPE = 1;

const getCreditNotesXml = async () => {
    const rows = await creditNoteRepository.getAllCreditNotes();
    return buildCreditNoteXml(rows, "No credit notes found");
};

const getSelectedCreditNotesXml = async (invoiceNumbers) => {
    const rows = await creditNoteRepository.getCreditNoteDetailsByNumbers(invoiceNumbers);
    return buildCreditNoteXml(rows, "No credit notes found");
};

const getSingleCreditNoteXml = async (invoiceNumber, options = {}) => {
    const rows = await creditNoteRepository.getCreditNoteDetails(invoiceNumber, options.docType);
    return buildCreditNoteXml(rows, "No credit notes found");
};

const getDashboard = async (fromDate, toDate) =>
    creditNoteRepository.getDashboardCounts(fromDate, toDate);
const getCreditNotes = async (type, fromDate, toDate) =>
    creditNoteRepository.getCreditNotesByType(type, fromDate, toDate);
const getCreditNoteDetails = async (invNumber, docType) =>
    creditNoteRepository.getCreditNoteDetails(invNumber, docType);
const getCreditNoteOutDocument = async (invNumber, docType = CREDIT_NOTE_DOC_TYPE) =>
    getInvoiceOutDocument(invNumber, docType);
const getCreditNoteOutDocumentAttachment = async (invNumber, docType = CREDIT_NOTE_DOC_TYPE) =>
    getInvoiceOutDocumentAttachment(invNumber, docType);
const getCreditNoteOutDocumentOptions = async () =>
    getInvoiceOutDocumentOptions();
const saveCreditNoteOutDocument = async (invoiceNumber, body, docType = CREDIT_NOTE_DOC_TYPE) =>
    saveInvoiceOutDocument(invoiceNumber, body, docType);

module.exports = {
    getCreditNotesXml,
    getSelectedCreditNotesXml,
    getSingleCreditNoteXml,
    getDashboard,
    getCreditNotes,
    getCreditNoteDetails,
    getCreditNoteOutDocument,
    getCreditNoteOutDocumentAttachment,
    getCreditNoteOutDocumentOptions,
    saveCreditNoteOutDocument,
    getOutboundTransactions,
    getOutboundTransactionXml
};
