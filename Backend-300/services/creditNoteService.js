const creditNoteRepository = require("../repositories/creditNoteRepository");
const { buildCreditNoteXml } = require("./ublCreditNoteXmlBuilder");

const getCreditNotesXml = async () => {
    const rows = await creditNoteRepository.getAllCreditNotes();
    return buildCreditNoteXml(rows, "No credit notes found");
};

const getSelectedCreditNotesXml = async (invoiceNumbers) => {
    const rows = await creditNoteRepository.getCreditNoteDetailsByNumbers(invoiceNumbers);
    return buildCreditNoteXml(rows, "No credit notes found");
};

const getSingleCreditNoteXml = async (invoiceNumber) => {
    const rows = await creditNoteRepository.getCreditNoteDetails(invoiceNumber);
    return buildCreditNoteXml(rows, "No credit notes found");
};

const getDashboard = async (fromDate, toDate) =>
    creditNoteRepository.getDashboardCounts(fromDate, toDate);
const getCreditNotes = async (type, fromDate, toDate) =>
    creditNoteRepository.getCreditNotesByType(type, fromDate, toDate);
const getCreditNoteDetails = async (invNumber) =>
    creditNoteRepository.getCreditNoteDetails(invNumber);

module.exports = {
    getCreditNotesXml,
    getSelectedCreditNotesXml,
    getSingleCreditNoteXml,
    getDashboard,
    getCreditNotes,
    getCreditNoteDetails
};
