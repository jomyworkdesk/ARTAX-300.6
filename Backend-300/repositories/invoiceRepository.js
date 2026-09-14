const db = require("../db");
const INVOICE_DOC_TYPE = 4;
const PURCHASE_DOC_TYPE = 5;
const INVOICE_TABLE = "E_Invoicing";
const INVOICE_DETAIL_FIELDS = `
            e.*,
            e.invoice_no AS InvoiceNumber,
            e.invoice_issue_date AS InvoiceIssueDate,
            e.payment_due_date AS InvoicePaymentDueDate,
            e.invoice_currency_code AS InvoiceCurrencyCode,
            e.tax_account_currency AS TaxAccountCurrency,
            e.invoice_txn_type_code AS TransactionCode,
            e.buyer_name AS BuyerName,
            e.buyer_addr_line1 AS BuyerAddressline1,
            e.buyer_city AS BuyerCity,
            e.buyer_country_subdivision AS BuyerCountrySubdivision,
            e.buyer_country_code AS BuyerCountry,
            e.payment_means_type_code AS PaymentType,
            e.vat_cat_code AS VatCategory,
            e.invoice_line_id AS InvoiceLineIdentifier,
            e.invoiced_qty AS InvoicedQuantity,
            e.invoice_line_net_amt AS LineExtensionAmount,
            e.item_name AS ItemName,
            e.item_description AS ItemDescription,
            e.item_vat_cat_code AS ItemVatCategory,
            e.item_vat_rate AS ItemVatPrice,
            e.invoiced_qty_uom_code AS UOMCode,
            e.item_net_price AS PriceExcl,
            e.seller_name AS SellerName,
            e.seller_addr_line1 AS SellerAddressline1,
            e.seller_city AS SellerCity,
            e.seller_country_subdivision AS SellerCountrySubdivision,
            e.seller_country_code AS SellerCountryCode,
            e.invoice_total_without_tax AS InvTotExcl,
            e.invoice_total_tax_amt AS InvTotTax,
            e.invoice_total_with_tax AS InvTotIncl,
            e.invoice_line_net_amt AS LineNet,
            e.vat_line_amt_aed AS LineTax,
            e.invoice_line_amt_aed AS LineTotal,
            e.vat_cat_taxable_amt AS TotalInvoiceAmt`;

const getAllInvoices = async (docType = INVOICE_DOC_TYPE) => {
    return db.queryUnsafe(`
        SELECT ${INVOICE_DETAIL_FIELDS}
        FROM ${INVOICE_TABLE} e
        WHERE e.DocType = ${docType}
    `);
};

const getInvoiceDetailsByNumbers = async (invoiceNumbers, docType = INVOICE_DOC_TYPE) => {
    if (!Array.isArray(invoiceNumbers) || invoiceNumbers.length === 0) {
        return [];
    }

    const sanitizedInvoiceNumbers = invoiceNumbers
        .filter((value) => value !== null && value !== undefined && value !== "")
        .map((value) => String(value).replace(/'/g, "''"));

    if (sanitizedInvoiceNumbers.length === 0) {
        return [];
    }

    const inClause = sanitizedInvoiceNumbers
        .map((invoiceNumber) => `'${invoiceNumber}'`)
        .join(", ");

    return db.queryUnsafe(`
        SELECT
            ${INVOICE_DETAIL_FIELDS},
            q.Status,
            q.IsSent,
            q.IsReceived,
            q.IsInvoiced,
            q.IsError,
            q.ErrorMessage,
            q.InvoicedAt,
            q.SentAt,
            q.ReceivedAt,
            q.ErrorAt
        FROM ${INVOICE_TABLE} e
        LEFT JOIN E_InvoiceQueue q ON e.invoice_no = q.InvNumber AND e.DocType = q.DocType
        WHERE e.invoice_no IN (${inClause})
        AND e.DocType = ${docType}
        ORDER BY e.invoice_no ASC, e.ID ASC
    `);
};

const normalizeSqlDate = (value) => {
    if (typeof value !== "string") return null;
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
};

const buildInvoiceDateFilter = (fromDate, toDate, alias = "e") => {
    const safeFromDate = normalizeSqlDate(fromDate);
    const safeToDate = normalizeSqlDate(toDate);
    const conditions = [];

    if (safeFromDate) {
        conditions.push(`${alias}.invoice_issue_date >= '${safeFromDate}'`);
    }

    if (safeToDate) {
        conditions.push(`${alias}.invoice_issue_date < DATEADD(day, 1, '${safeToDate}')`);
    }

    return conditions.length ? ` AND ${conditions.join(" AND ")}` : "";
};

const buildQueueDateFilter = (fromDate, toDate, alias = "q") => {
    const safeFromDate = normalizeSqlDate(fromDate);
    const safeToDate = normalizeSqlDate(toDate);
    const conditions = [];

    if (safeFromDate) {
        conditions.push(`${alias}.InvDate >= '${safeFromDate}'`);
    }

    if (safeToDate) {
        conditions.push(`${alias}.InvDate < DATEADD(day, 1, '${safeToDate}')`);
    }

    return conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
};

const getDashboardCounts = async (fromDate, toDate, docType = INVOICE_DOC_TYPE) => {
    const dateFilter = buildQueueDateFilter(fromDate, toDate, "q");
    const result = await db.queryUnsafe(`
        SELECT
            COUNT(DISTINCT q.QueueID) AS total,
            COUNT(DISTINCT CASE WHEN TRY_CONVERT(int, q.Status) = 1 AND ISNULL(q.IsInvoiced, 0) = 1 THEN q.QueueID END) AS pending,
            COUNT(DISTINCT CASE WHEN TRY_CONVERT(int, q.Status) = 2 THEN q.QueueID END) AS sent,
            COUNT(DISTINCT CASE WHEN TRY_CONVERT(int, q.Status) = 3 THEN q.QueueID END) AS success,
            COUNT(DISTINCT CASE WHEN TRY_CONVERT(int, q.Status) = 3 THEN q.QueueID END) AS received,
            COUNT(DISTINCT CASE WHEN ISNULL(q.IsInvoiced, 0) = 1 THEN q.QueueID END) AS invoiced,
            COUNT(DISTINCT CASE WHEN TRY_CONVERT(int, q.Status) = 4 THEN q.QueueID END) AS failed,
            COUNT(DISTINCT CASE WHEN TRY_CONVERT(int, q.Status) = 4 THEN q.QueueID END) AS error
        FROM E_InvoiceQueue q
        WHERE q.DocType = ${docType}
        ${dateFilter.replace('WHERE', 'AND')}
    `);
    return result[0] || {};
};

const getInvoicesByType = async (type, fromDate, toDate, docType = INVOICE_DOC_TYPE) => {
    const dateFilter = buildInvoiceDateFilter(fromDate, toDate, "e");

    if (type === "pending" || type === "sent" || type === "success" || type === "received" || type === "error" || type === "failed") {
        const statusCodeMap = {
            pending: 1,
            sent: 2,
            success: 3,
            received: 3,
            error: 4,
            failed: 4
        };
        const statusCode = statusCodeMap[type];

        return db.queryUnsafe(`
            SELECT
                e.invoice_no AS InvoiceNumber,
                MAX(COALESCE(q.QueueID, 0)) AS QueueID,
                MAX(e.invoice_issue_date) AS InvoiceIssueDate,
                MAX(COALESCE(e.buyer_name, '')) AS Customer,
                MAX(e.invoice_total_without_tax) AS InvTotExcl,
                MAX(e.invoice_total_tax_amt) AS InvTotTax,
                MAX(e.invoice_total_with_tax) AS InvTotIncl,
                MAX(e.invoice_currency_code) AS InvoiceCurrencyCode,
                MAX(e.vat_cat_taxable_amt) AS TotalInvoiceAmt,
                MAX(e.tax_account_currency) AS TaxAccountCurrency,
                MAX(COALESCE(q.Status, '')) AS Status
            FROM ${INVOICE_TABLE} e
            INNER JOIN E_InvoiceQueue q
                ON e.invoice_no = q.InvNumber AND e.DocType = q.DocType
            WHERE TRY_CONVERT(int, q.Status) = ${statusCode}
            ${statusCode === 1 ? "AND ISNULL(q.IsInvoiced, 0) = 1" : ""}
            AND e.DocType = ${docType} AND q.DocType = ${docType}
            ${dateFilter}
            GROUP BY e.invoice_no
            ORDER BY MAX(COALESCE(q.QueueID, 0)) DESC
        `);
    }
    if (type === "invoiced") {
        return db.queryUnsafe(`
            SELECT
                e.invoice_no AS InvoiceNumber,
                MAX(COALESCE(q.QueueID, 0)) AS QueueID,
                MAX(e.invoice_issue_date) AS InvoiceIssueDate,
                MAX(COALESCE(e.buyer_name, '')) AS Customer,
                MAX(e.invoice_total_without_tax) AS InvTotExcl,
                MAX(e.invoice_total_tax_amt) AS InvTotTax,
                MAX(e.invoice_total_with_tax) AS InvTotIncl,
                MAX(e.invoice_currency_code) AS InvoiceCurrencyCode,
                MAX(e.vat_cat_taxable_amt) AS TotalInvoiceAmt,
                MAX(e.tax_account_currency) AS TaxAccountCurrency,
                MAX(COALESCE(q.Status, '')) AS Status
            FROM ${INVOICE_TABLE} e
            INNER JOIN E_InvoiceQueue q
                ON e.invoice_no = q.InvNumber AND e.DocType = q.DocType
            WHERE ISNULL(q.IsInvoiced, 0) = 1
            AND e.DocType = ${docType} AND q.DocType = ${docType}
            ${dateFilter}
            GROUP BY e.invoice_no
            ORDER BY MAX(COALESCE(q.QueueID, 0)) DESC
        `);
    }
    if (type === "error" || type === "failed") {
        // Only return queue status = 4 (Failed)
        // Also project fields required by the Errors screen.
        return db.queryUnsafe(`
            SELECT
                MAX(e.invoice_txn_type_code) AS EINVOICETYPE,
                e.invoice_no AS InvNumber,
                MAX(e.invoice_issue_date) AS InvDate,
                MAX(COALESCE(e.buyer_name, '')) AS BUYER_NAME,
                MAX(e.invoice_total_with_tax) AS INVOICE_TOTAL_WITH_TAX,
                MAX(e.invoice_currency_code) AS InvoiceCurrencyCode,
                MAX(e.tax_account_currency) AS TaxAccountCurrency,
                MAX(COALESCE(q.Status, '')) AS Status,
                MAX(COALESCE(q.QueueID, 0)) AS QueueID,
                MAX(q.ErrorMessage) AS ErrorMessage
            FROM ${INVOICE_TABLE} e
            INNER JOIN E_InvoiceQueue q
                ON e.invoice_no = q.InvNumber AND e.DocType = q.DocType
            WHERE TRY_CONVERT(int, q.Status) = 4
            AND e.DocType = ${docType} AND q.DocType = ${docType}
            ${dateFilter}
            GROUP BY e.invoice_no
            ORDER BY MAX(COALESCE(q.QueueID, 0)) DESC
        `);
    }
    return db.queryUnsafe(`
        SELECT
            e.invoice_no AS InvoiceNumber,
            MAX(COALESCE(q.QueueID, 0)) AS QueueID,
            MAX(e.invoice_issue_date) AS InvoiceIssueDate,
            MAX(COALESCE(e.buyer_name, '')) AS Customer,
            MAX(e.invoice_total_without_tax) AS InvTotExcl,
            MAX(e.invoice_total_tax_amt) AS InvTotTax,
            MAX(e.invoice_total_with_tax) AS InvTotIncl,
            MAX(e.invoice_currency_code) AS InvoiceCurrencyCode,
            MAX(e.vat_cat_taxable_amt) AS TotalInvoiceAmt,
            MAX(e.tax_account_currency) AS TaxAccountCurrency,
            MAX(COALESCE(q.Status, '')) AS Status
        FROM ${INVOICE_TABLE} e
        LEFT JOIN E_InvoiceQueue q
            ON e.invoice_no = q.InvNumber AND e.DocType = q.DocType
        WHERE 1 = 1
        AND e.DocType = ${docType}
        AND (q.QueueID IS NULL OR q.DocType = ${docType})
        AND (q.QueueID IS NULL OR ISNULL(TRY_CONVERT(int, q.Status), -1) <> 0)
        ${dateFilter}
        GROUP BY e.invoice_no
        ORDER BY MAX(COALESCE(q.QueueID, 0)) DESC
    `);
};

const getFailedInvoiceErrors = async (fromDate, toDate) => {
    const dateFilter = buildQueueDateFilter(fromDate, toDate, "EQ").replace("WHERE", "AND");

    return db.queryUnsafe(`
        SELECT
            EQ.InvNumber,
            MAX(EQ.InvDate) AS InvDate,
            MAX(E.EInvoiceType) AS EInvoiceType,
            MAX(E.buyer_name) AS buyer_name,
            MAX(E.invoice_total_with_tax) AS AMOUNT,
            MAX(E.invoice_currency_code) AS InvoiceCurrencyCode,
            MAX(E.tax_account_currency) AS TaxAccountCurrency
        FROM E_InvoiceQueue EQ
        LEFT JOIN E_Invoicing E
            ON EQ.INVNUMBER = E.invoice_no
        WHERE TRY_CONVERT(int, EQ.Status) = 4
        ${dateFilter}
        GROUP BY EQ.InvNumber
        ORDER BY MAX(EQ.InvDate) DESC, EQ.InvNumber DESC
    `);
};

const getInvoiceResponseLogs = async (invNumber) => {
    const sanitizedInvNumber = String(invNumber || "").replace(/'/g, "''");

    if (!sanitizedInvNumber) {
        return [];
    }

    return db.queryUnsafe(`
        SELECT
            [Id],
            [InvNumber],
            [status],
            [responseCreatedDate],
            [responseMessage]
        FROM [e_invoice_response_log]
        WHERE [InvNumber] = '${sanitizedInvNumber}'
        ORDER BY [Id] DESC
    `);
};

const getInvoiceDetails = async (invNumber, docType = INVOICE_DOC_TYPE) => {
    const sanitizedInvNumber = String(invNumber).replace(/'/g, "''");
    const result = await db.queryUnsafe(`
        SELECT
            ${INVOICE_DETAIL_FIELDS},
            q.Status,
            q.IsSent,
            q.IsReceived,
            q.IsInvoiced,
            q.IsError,
            q.ErrorMessage,
            q.InvoicedAt,
            q.SentAt,
            q.ReceivedAt,
            q.ErrorAt
        FROM ${INVOICE_TABLE} e
        LEFT JOIN E_InvoiceQueue q ON e.invoice_no = q.InvNumber AND e.DocType = q.DocType
        WHERE e.invoice_no = '${sanitizedInvNumber}'
        AND e.DocType = ${docType} AND (q.QueueID IS NULL OR q.DocType = ${docType})
        ORDER BY e.ID ASC
    `);
    return result;
};


module.exports = {
    INVOICE_DOC_TYPE,
    PURCHASE_DOC_TYPE,
    getAllInvoices,
    getInvoiceDetailsByNumbers,
    getDashboardCounts,
    getInvoicesByType,
    getFailedInvoiceErrors,
    getInvoiceResponseLogs,
    getInvoiceDetails
};
