const db = require("../db");

const PURCHASE_TABLE = "E_Purchase";

let selectableColumnsCache = null;
let exportColumnsCache = null;

const quoteIdentifier = (identifier) => `[${String(identifier).replace(/]/g, "]]")}]`;

const normalizeSqlDate = (value) => {
    if (typeof value !== "string") return null;
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
};

const normalizeInvoiceTypeCode = (value) => {
    const code = String(value || "").trim();
    return /^(380|381)$/.test(code) ? code : null;
};

const purchaseDateExpression =
    "COALESCE(e.[invoice_issue_date], e.[DocCreatedAt], e.[created_at])";

const getSelectableColumns = async () => {
    if (selectableColumnsCache) return selectableColumnsCache;

    const rows = await db.query`
        SELECT [COLUMN_NAME], [DATA_TYPE]
        FROM [INFORMATION_SCHEMA].[COLUMNS]
        WHERE [TABLE_NAME] = ${PURCHASE_TABLE}
        ORDER BY [ORDINAL_POSITION]
    `;

    selectableColumnsCache = rows.map((row) => {
        if (String(row.DATA_TYPE).toLowerCase() === "varbinary") {
            return `CASE WHEN e.${quoteIdentifier(row.COLUMN_NAME)} IS NULL THEN NULL ELSE 1 END AS ${quoteIdentifier(row.COLUMN_NAME)}`;
        }

        return `e.${quoteIdentifier(row.COLUMN_NAME)}`;
    });

    return selectableColumnsCache;
};

const buildPurchaseFilter = (fromDate, toDate, invoiceTypeCode) => {
    const conditions = [];
    const values = [];
    const safeInvoiceTypeCode = normalizeInvoiceTypeCode(invoiceTypeCode);

    if (normalizeSqlDate(fromDate)) {
        conditions.push(`${purchaseDateExpression} >= @p${values.length}`);
        values.push(fromDate);
    }

    if (normalizeSqlDate(toDate)) {
        conditions.push(`${purchaseDateExpression} < DATEADD(day, 1, @p${values.length})`);
        values.push(toDate);
    }

    if (safeInvoiceTypeCode) {
        conditions.push(`e.[invoice_type_code] = @p${values.length}`);
        values.push(safeInvoiceTypeCode);
    }

    return {
        sql: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
        values
    };
};

const buildExportFilter = (fromDate, toDate, search, invoiceTypeCode) => {
    const filter = buildPurchaseFilter(fromDate, toDate, invoiceTypeCode);
    const searchText = String(search || "").trim();

    if (searchText) {
        filter.sql = filter.sql || "WHERE 1 = 1";
        filter.sql += ` AND (
            e.[invoice_no] LIKE @p${filter.values.length}
            OR e.[seller_name] LIKE @p${filter.values.length}
            OR e.[buyer_name] LIKE @p${filter.values.length}
            OR e.[CloudID] LIKE @p${filter.values.length}
            OR e.[CloudQueueID] LIKE @p${filter.values.length}
            OR e.[SenderId] LIKE @p${filter.values.length}
            OR e.[ReceiverId] LIKE @p${filter.values.length}
        )`;
        filter.values.push(`%${searchText}%`);
    }

    return filter;
};

const getExportColumns = async () => {
    if (exportColumnsCache) return exportColumnsCache;

    const rows = await db.query`
        SELECT [COLUMN_NAME], [DATA_TYPE]
        FROM [INFORMATION_SCHEMA].[COLUMNS]
        WHERE [TABLE_NAME] = ${PURCHASE_TABLE}
        ORDER BY [ORDINAL_POSITION]
    `;

    exportColumnsCache = rows.map((row) => ({
        name: row.COLUMN_NAME,
        selectSql: ["binary", "varbinary", "image"].includes(String(row.DATA_TYPE).toLowerCase())
            ? `CONVERT(varchar(max), e.${quoteIdentifier(row.COLUMN_NAME)}, 1) AS ${quoteIdentifier(row.COLUMN_NAME)}`
            : `e.${quoteIdentifier(row.COLUMN_NAME)}`
    }));

    return exportColumnsCache;
};

const documentNumberExpression =
    "COALESCE(NULLIF(LTRIM(RTRIM(e.[invoice_no])), ''), NULLIF(LTRIM(RTRIM(e.[CloudID])), ''), CONVERT(varchar(50), e.[ID]))";

const getDashboardCounts = async (fromDate, toDate, invoiceTypeCode) => {
    const { sql, values } = buildPurchaseFilter(fromDate, toDate, invoiceTypeCode);

    const rows = await db.queryStatement(
        `SELECT
            COUNT(DISTINCT ${documentNumberExpression}) AS [total],
            COUNT(DISTINCT CASE
                WHEN LTRIM(RTRIM(COALESCE(CONVERT(varchar(50), e.[invoice_type_code]), ''))) = '380'
                THEN ${documentNumberExpression}
            END) AS [purchase],
            COUNT(DISTINCT CASE
                WHEN LTRIM(RTRIM(COALESCE(CONVERT(varchar(50), e.[invoice_type_code]), ''))) <> '380'
                THEN ${documentNumberExpression}
            END) AS [purchaseReturn]
         FROM [${PURCHASE_TABLE}] e
         ${sql}`,
        values
    );

    return {
        total: rows[0]?.total || 0,
        purchase: rows[0]?.purchase || 0,
        purchaseReturn: rows[0]?.purchaseReturn || 0
    };
};

const getPurchases = async (_type, fromDate, toDate, invoiceTypeCode) => {
    const { sql, values } = buildPurchaseFilter(fromDate, toDate, invoiceTypeCode);

    return db.queryStatement(
        `SELECT
            ${documentNumberExpression} AS [InvoiceNumber],
            MAX(e.[ID]) AS [AutoIndex],
            MAX(e.[CloudQueueID]) AS [QueueID],
            MAX(e.[invoice_issue_date]) AS [InvoiceIssueDate],
            MAX(COALESCE(NULLIF(e.[seller_name], ''), NULLIF(e.[SenderId], ''), '')) AS [Customer],
            MAX(e.[invoice_total_without_tax]) AS [InvTotExcl],
            MAX(e.[invoice_total_tax_amt]) AS [InvTotTax],
            MAX(e.[invoice_total_with_tax]) AS [InvTotIncl],
            MAX(e.[invoice_currency_code]) AS [InvoiceCurrencyCode],
            MAX(e.[vat_cat_taxable_amt]) AS [TotalInvoiceAmt],
            MAX(e.[CloudID]) AS [CloudID],
            MAX(e.[InstanceIdentifier]) AS [InstanceIdentifier],
            MAX(e.[DocCreatedAt]) AS [DocCreatedAt]
         FROM [${PURCHASE_TABLE}] e
         ${sql}
         GROUP BY ${documentNumberExpression}
         ORDER BY MAX(COALESCE(e.[DocCreatedAt], e.[created_at], e.[invoice_issue_date])) DESC, MAX(e.[ID]) DESC`,
        values
    );
};

const getPurchaseDetails = async (documentNumber, invoiceTypeCode) => {
    const selectableColumns = await getSelectableColumns();
    const safeDocumentNumber = String(documentNumber || "").trim();
    const safeInvoiceTypeCode = normalizeInvoiceTypeCode(invoiceTypeCode);

    if (!safeDocumentNumber) return [];

    const typeSql = safeInvoiceTypeCode ? "AND e.[invoice_type_code] = @p1" : "";
    const values = safeInvoiceTypeCode
        ? [safeDocumentNumber, safeInvoiceTypeCode]
        : [safeDocumentNumber];

    return db.queryStatement(
        `SELECT
            ${selectableColumns.join(",\n            ")},
            ${documentNumberExpression} AS [InvoiceNumber],
            e.[invoice_issue_date] AS [InvoiceIssueDate],
            e.[payment_due_date] AS [InvoicePaymentDueDate],
            e.[invoice_currency_code] AS [InvoiceCurrencyCode],
            e.[invoice_txn_type_code] AS [TransactionCode],
            e.[buyer_name] AS [BuyerName],
            e.[buyer_addr_line1] AS [BuyerAddressline1],
            e.[buyer_city] AS [BuyerCity],
            e.[buyer_country_subdivision] AS [BuyerCountrySubdivision],
            e.[buyer_country_code] AS [BuyerCountry],
            e.[payment_means_type_code] AS [PaymentType],
            e.[vat_cat_code] AS [VatCategory],
            e.[invoice_line_id] AS [InvoiceLineIdentifier],
            e.[invoiced_qty] AS [InvoicedQuantity],
            e.[invoice_line_net_amt] AS [LineExtensionAmount],
            e.[item_name] AS [ItemName],
            e.[item_description] AS [ItemDescription],
            e.[item_vat_cat_code] AS [ItemVatCategory],
            e.[item_vat_rate] AS [ItemVatPrice],
            e.[invoiced_qty_uom_code] AS [UOMCode],
            e.[item_net_price] AS [PriceExcl],
            e.[seller_name] AS [SellerName],
            e.[seller_addr_line1] AS [SellerAddressline1],
            e.[seller_city] AS [SellerCity],
            e.[seller_country_subdivision] AS [SellerCountrySubdivision],
            e.[seller_country_code] AS [SellerCountryCode],
            e.[invoice_total_without_tax] AS [InvTotExcl],
            e.[invoice_total_tax_amt] AS [InvTotTax],
            e.[invoice_total_with_tax] AS [InvTotIncl],
            e.[invoice_line_net_amt] AS [LineNet],
            e.[vat_line_amt_aed] AS [LineTax],
            e.[invoice_line_amt_aed] AS [LineTotal],
            e.[vat_cat_taxable_amt] AS [TotalInvoiceAmt]
         FROM [${PURCHASE_TABLE}] e
         WHERE ${documentNumberExpression} = @p0
         ${typeSql}
         ORDER BY e.[ID] ASC`,
        values
    );
};

const getPurchaseExportRows = async (fromDate, toDate, search, invoiceTypeCode) => {
    const exportColumns = await getExportColumns();
    const { sql, values } = buildExportFilter(fromDate, toDate, search, invoiceTypeCode);

    const rows = await db.queryStatement(
        `SELECT
            ${exportColumns.map((column) => column.selectSql).join(",\n            ")}
         FROM [${PURCHASE_TABLE}] e
         ${sql}
         ORDER BY COALESCE(e.[DocCreatedAt], e.[created_at], e.[invoice_issue_date]) DESC, e.[ID] DESC`,
        values
    );

    return {
        columns: exportColumns.map((column) => column.name),
        rows
    };
};

module.exports = {
    getDashboardCounts,
    getPurchases,
    getPurchaseDetails,
    getPurchaseExportRows
};
