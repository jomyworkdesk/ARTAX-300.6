// Older clients send only the number and use the OE type for the endpoint.
const parseDocType = (value, oeType, arType) => {
    if (value == null || value === '') return oeType;
    const docType = Number(value);
    if (docType === oeType || docType === arType) return docType;
    throw Object.assign(new Error("Invalid document type for this endpoint"), { statusCode: 400 });
};

const invoiceDocType = (value) => parseDocType(value, 4, 11);
const creditNoteDocType = (value) => parseDocType(value, 1, 13);

const getSendDocuments = (invoiceNumbers, parseType) => invoiceNumbers.map((item) => {
    const invoiceNumber = typeof item === "object" ? item?.InvNumber : item;
    if (!String(invoiceNumber ?? "").trim()) {
        throw Object.assign(new Error("Document number is required"), { statusCode: 400 });
    }
    return { invoiceNumber, docType: parseType(item?.DocType) };
});

module.exports = { invoiceDocType, creditNoteDocType, getSendDocuments };
