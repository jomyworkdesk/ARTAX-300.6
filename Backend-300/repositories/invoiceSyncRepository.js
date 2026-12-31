const db = require("../db");
const { AR_QUEUE_EXISTS, isArDocType, fetchArInvoiceSourceRows } = require("./arInvoiceSyncRepository");
const SYNC_BATCH_SIZE = 2;
const SPEC_IDENTIFIER = "urn:peppol:pint:billing-1@ae-1";
const BUSINESS_PROCESS_TYPE = "urn:peppol:bis:billing";
const VAT_TAX_SCHEME_CODE = "VAT";

const buildSqlStringList = (values) =>
    values
        .filter((value) => value !== null && value !== undefined && value !== "")
        .map((value) => `'${String(value).replace(/'/g, "''")}'`)
        .join(",");

const normalizeAutoIndex = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const autoIndex = Number(value);
    return Number.isFinite(autoIndex) && autoIndex > 0 ? autoIndex : null;
};

const getSourceRowKey = ({ QueueID, DocType, ReferenceNumber }) => {
    const queueId = normalizeAutoIndex(QueueID);
    if (queueId !== null) return `queue:${queueId}`;

    return `document:${DocType ?? ""}:${ReferenceNumber}`;
};

const buildDocFilter = (documents) =>
    documents
        .filter((doc) => {
            const queueId = normalizeAutoIndex(doc?.QueueID);
            const autoIndex = normalizeAutoIndex(doc?.AutoIndex);
            return queueId !== null
                || autoIndex !== null
                || (doc?.InvNumber !== null && doc?.InvNumber !== undefined && doc?.InvNumber !== "");
        })
        .map((doc) => {
            const queueId = normalizeAutoIndex(doc.QueueID);
            const autoIndex = normalizeAutoIndex(doc.AutoIndex);

            if (queueId !== null) {
                return `(EQ.QueueID = ${queueId})`;
            }

            const docType = doc.DocType == null || doc.DocType === "" ? null : Number(doc.DocType);
            const invNumber = String(doc.InvNumber ?? "").trim().replace(/'/g, "''");
            if (autoIndex !== null) {
                if (isArDocType(docType)) {
                    return `(EQ.AutoIndex = ${autoIndex} AND EQ.DocType = ${docType} AND EQ.InvNumber = '${invNumber}')`;
                }
                if (Number.isFinite(docType)) {
                    return `(EQ.AutoIndex = ${autoIndex} AND EQ.DocType = ${docType})`;
                }
                return `(EQ.AutoIndex = ${autoIndex} AND (EQ.DocType NOT IN (11, 13) OR EQ.InvNumber = '${invNumber}'))`;
            }

            if (Number.isFinite(docType)) {
                return `(RTRIM(EQ.InvNumber) = '${invNumber}' AND EQ.DocType = ${docType})`;
            }
            return `(RTRIM(EQ.InvNumber) = '${invNumber}')`;
        })
        .join(" OR ");

const toDecimal = (value, fallback = 0) => {
    if (value === null || value === undefined || value === "") return fallback;
    const normalized = typeof value === "string"
        ? value.replace(/,/g, "").match(/-?\d+(\.\d+)?/)?.[0]
        : value;
    const decimal = Number(normalized);
    return Number.isFinite(decimal) ? decimal : fallback;
};

// Sage provides the issue date but not the invoice period.  The e-invoice
// period is the complete calendar month containing that issue date.
const getInvoicePeriod = (invoiceIssueDate) => {
    const match = String(invoiceIssueDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) {
        return { start: null, end: null };
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const issueDate = new Date(Date.UTC(year, month - 1, day));

    if (
        month < 1 || month > 12 || day < 1 ||
        issueDate.getUTCFullYear() !== year ||
        issueDate.getUTCMonth() !== month - 1 ||
        issueDate.getUTCDate() !== day
    ) {
        return { start: null, end: null };
    }

    const formatDate = (date) => date.toISOString().slice(0, 10);
    return {
        start: formatDate(new Date(Date.UTC(year, month - 1, 1))),
        end: formatDate(new Date(Date.UTC(year, month, 0)))
    };
};

const buildDecimalValues = (row) => ({
    contract_value: toDecimal(row.ContractValue),
    doc_allow_percent: toDecimal(row.DocAllowPercent),
    doc_allow_amount: toDecimal(row.DocAllowAmount),
    doc_allow_base_amount: toDecimal(row.DocAllowBaseAmount),
    doc_allow_vat_rate: toDecimal(row.DocAllowVatRate),
    doc_charge_percent: toDecimal(row.DocChargePercent),
    doc_charge_amount: toDecimal(row.DocChargeAmount),
    doc_charge_base_amount: toDecimal(row.DocChargeBaseAmount),
    doc_charge_vat_rate: toDecimal(row.DocChargeVatRate),
    calculation_rate: toDecimal(row.CalculationRate),
    invoice_total_tax_amt: toDecimal(row.InvoiceTotalTaxAmount ?? row.InvTotTax),
    vat_cat_taxable_amt: toDecimal(row.VatCatTaxableAmount ?? row.LineExtensionAmount),
    vat_cat_tax_amt: toDecimal(row.VatCatTaxAmount ?? row.LineTax),
    vat_cat_rate: toDecimal(row.ItemVatPrice),
    invoice_total_vat_tax_currency: toDecimal(row.InvTotTax),
    invoice_line_net_total: toDecimal(row.InvoiceLineNetTotal ?? row.InvTotExcl),
    invoice_total_without_tax: toDecimal(row.InvTotExcl),
    invoice_total_with_tax: toDecimal(row.InvTotIncl),
    total_doc_allowances: toDecimal(row.TotalDocAllowances),
    total_doc_charges: toDecimal(row.TotalDocCharges),
    paid_amount: toDecimal(row.PaidAmount),
    rounding_amount: toDecimal(row.RoundingAmount),
    amount_due: toDecimal(row.AmountDue ?? row.InvTotIncl),
    invoiced_qty: toDecimal(row.InvoicedQuantity),
    invoice_line_net_amt: toDecimal(row.VatCatTaxableAmount ?? row.LineExtensionAmount),
    line_allow_percent: toDecimal(row.LineAllowPercent),
    line_allow_amount: toDecimal(row.LineAllowAmount),
    line_allow_base_amount: toDecimal(row.LineAllowBaseAmount),
    line_charge_percent: toDecimal(row.LineChargePercent),
    line_charge_amount: toDecimal(row.LineChargeAmount),
    line_charge_base_amount: toDecimal(row.LineChargeBaseAmount),
    item_vat_rate: toDecimal(row.ItemVatPrice),
    item_price_base_qty: toDecimal(row.ItemPriceBaseQty, 1),
    item_price_discount: toDecimal(row.ItemPriceDiscount),
    item_gross_price: toDecimal(row.ItemGrossPrice),
    invoice_line_amt_aed: toDecimal(row.InvoiceLineAmountAed,
        toDecimal(row.VatCatTaxableAmount ?? row.LineExtensionAmount)
            + toDecimal(row.VatCatTaxAmount ?? row.LineTax)),
    vat_line_amt_aed: toDecimal(row.VatLineAmountAed ?? row.VatCatTaxAmount ?? row.LineTax)
});

const lockPendingQueue = async (client = db) => {
    const result = await client.queryStatement(`
        ;WITH next_queue AS (
            SELECT TOP (@p0) QueueID
            FROM E_InvoiceQueue EQ
            WHERE ISNULL(EQ.IsInvoiced, 0) = 0
              AND ISNULL(EQ.IsProcessing, 0) = 0
              AND (
                  (EQ.DocType = 4 AND EXISTS (
                      SELECT 1
                      FROM OEINVH OE
                      WHERE OE.INVUNIQ = EQ.AutoIndex
                  ))
                  OR
                  (EQ.DocType = 1 AND EXISTS (
                      SELECT 1
                      FROM OECRDH CR
                      WHERE CR.CRDUNIQ = EQ.AutoIndex
                  ))
                  OR ${AR_QUEUE_EXISTS}
              )
            ORDER BY QueueID ASC
        )
        UPDATE E_InvoiceQueue
        SET IsProcessing = 1,
            Status = '0'
        OUTPUT inserted.QueueID, inserted.AutoIndex, inserted.InvNumber, inserted.DocType
        WHERE QueueID IN (SELECT QueueID FROM next_queue)
    `, [SYNC_BATCH_SIZE]);
    return result;
};

const fetchInvoiceSourceRows = async (client = db, documents) => {
    if (!documents.length) return [];

    const normalizedDocuments = documents.map((doc) =>
        typeof doc === "object"
            ? doc
            : {
                InvNumber: doc,
                AutoIndex: null,
                DocType: null
            }
    );

    const docFilter = buildDocFilter(normalizedDocuments);

    if (!docFilter) return [];

    const sellerRows = await client.queryUnsafe(`
        SELECT TOP (1)
            CS.ElectronicAddress AS SellerElectronicAddress,
            CS.ElectronicSchemeID AS SellerElectronicSchemeId,
            CS.SellerIdentifier AS SellerId,
            CS.SchemeID AS SellerSchemeId,
            CO.LEGALNAME AS SellerTradeName,
            CO.CONAME AS SellerName,
            CO.ADDR01 AS SellerAddressline1,
            CO.ADDR02 AS SellerAddressline2,
            CO.ADDR03 AS SellerAddressline3,
            CO.CITY AS SellerCity,
            CO.POSTAL AS SellerPostCode,
            CS.CountrySubdivision AS SellerCountrySubdivision,
            CS.CountryCode AS SellerCountryCode,
            CO.TAXNBR AS SellerVatId,
            CS.VATSchemeCode AS SellerTaxSchemeCode,
            CS.LegalRegistrationID AS SellerLegalRegistrationId,
            CS.LegalSchemeID AS SellerLegalSchemeId,
            CS.AuthorityName AS SellerAuthorityName,
            CS.PassportIssuingCountry AS SellerPassportCountryCode,
            CS.LegalRegistrationType AS SellerLegalRegistrationType,
            CO.CONTACT AS SellerContactPoint,
            CAST(NULL AS VARCHAR(255)) AS SellerContactEmail,
            CO.PHONE AS SellerContactPhone
        FROM CSCOM CO
        OUTER APPLY (SELECT TOP (1) * FROM E_Seller) CS
        ORDER BY CO.ORGID
    `);

    const seller = sellerRows[0] || {};
    const oeRows = normalizedDocuments.some((doc) => !isArDocType(doc.DocType))
        ? await fetchOeInvoiceSourceRows(client, docFilter)
        : [];
    const arRows = normalizedDocuments.some((doc) => doc.DocType == null || isArDocType(doc.DocType))
        ? await fetchArInvoiceSourceRows(client, docFilter)
        : [];

    return [...oeRows, ...arRows].map((row) => ({ ...row, ...seller }));
};

const fetchOeInvoiceSourceRows = async (client, docFilter) => {
    const headerRows = await client.queryUnsafe(`
        SELECT
            EQ.QueueID AS QueueID,
            EQ.DocType AS DocType,
            CASE
                WHEN EQ.DocType = 4 THEN 'Sale Order'
                ELSE 'Credit Note'
            END AS EInvoiceType,
            OE.INVUNIQ AS ReferenceNumber,
            CONVERT(VARCHAR(10), CONVERT(DATE, CAST(OE.INVDATE AS VARCHAR(8))), 23) AS InvoiceIssueDate,
            CONVERT(VARCHAR(8), EQ.CreatedAt, 108) AS InvoiceIssueTime,
            OE.INVNUMBER AS InvoiceNumber,
            CAST(NULL AS VARCHAR(10)) AS InvoicePeriodStart,
            CAST(NULL AS VARCHAR(10)) AS InvoicePeriodEnd,
            CONVERT(VARCHAR(10), CONVERT(DATE, CAST(OE.INVDATE AS VARCHAR(8))), 23) AS ActualDeliveryDate,
            CONVERT(VARCHAR(10), CONVERT(DATE, CAST(AR.DATEDUE AS VARCHAR(8))), 23) AS InvoicePaymentDueDate,
            OE.INSOURCURR AS InvoiceCurrencyCode,
            'AED' AS TaxAccountCurrency,
            FX.CalculationRate,
            CASE
                WHEN UPPER(LTRIM(RTRIM(ISNULL(OE.INSOURCURR, '')))) <> 'AED'
                    THEN OE.INSOURCURR
                ELSE NULL
            END AS SourceCurrencyCode,
            CASE
                WHEN UPPER(LTRIM(RTRIM(ISNULL(OE.INSOURCURR, '')))) <> 'AED'
                    THEN 'AED'
                ELSE NULL
            END AS TargetCurrencyCode,
            OE1.VALUE AS TransactionCode,
            OE2.VALUE AS InvoiceTypeCode,
            OE.REFERENCE AS InvoiceNote,
            CAST(NULL AS VARCHAR(50)) AS CreditNoteReasonCode,
            CAST(NULL AS VARCHAR(100)) AS PrecedingInvoiceRef,
            CAST(NULL AS VARCHAR(10)) AS PrecedingInvoiceDate,
            OE.INVETAXTOT AS InvTotTax,
            OE.TEAMOUNT1 AS InvoiceTotalTaxAmount,
            OE.INVDISCBAS AS InvoiceLineNetTotal,
            OE.INVNET AS InvTotExcl,
            OE.INVNETWTX AS InvTotIncl,
            CONVERT(VARCHAR(40), CAST(OE.INVNETWTX * FX.CalculationRate AS DECIMAL(38, 2))) AS InvoiceTotalWithTaxAed,
            CASE WHEN OE.INVDISCPER > 0 THEN DISC.VALUE ELSE NULL END AS DocAllowReason,
            CASE WHEN OE.INVDISCPER > 0 THEN OE.INVDISCPER ELSE 0 END AS DocAllowPercent,
            CASE WHEN OE.INVDISCPER > 0 THEN OE.INVDISCAMT ELSE 0 END AS DocAllowAmount,
            CASE WHEN OE.INVDISCPER > 0 THEN OE.INVDISCBAS ELSE 0 END AS DocAllowBaseAmount,
            CASE WHEN OE.INVDISCPER > 0 THEN 'S' ELSE NULL END AS DocAllowVatCatCode,
            CASE WHEN OE.INVDISCPER > 0 THEN 5.00 ELSE 0 END AS DocAllowVatRate,
            CASE WHEN OE.INVDISCPER > 0 THEN 'VAT' ELSE NULL END AS DocAllowTaxSchemeCode,
            CASE WHEN OE.INVDISCPER > 0 THEN OE.INVDISCAMT ELSE 0 END AS TotalDocAllowances,

            CU1.VALUE AS BuyerElectronicAddress,
            CU2.VALUE AS BuyerElectronicSchemeId,
            CU3.VALUE AS BuyerId,
            CU2.VALUE AS BuyerSchemeId,
            CU.NAMECUST AS BuyerTradeName,
            CU.TEXTSTRE1 AS BuyerAddressline1,
            CU.TEXTSTRE2 AS BuyerAddressline2,
            CU.TEXTSTRE3 AS BuyerAddressline3,
            CU.NAMECITY AS BuyerCity,
            CU.CODEPSTL AS BuyerPostCode,
            CU4.VALUE AS BuyerCountrySubdivision,
            CU5.VALUE AS BuyerCountry,
            CU6.VALUE AS BuyerVatId,
            'VAT' AS BuyerTaxSchemeCode,
            CU.NAMECUST AS BuyerName,
            CU9.VALUE AS BuyerLegalRegistrationId,
            CU2.VALUE AS BuyerLegalSchemeId,
            CU7.VALUE AS BuyerAuthorityName,
            CU12.VALUE AS BuyerPassportCountryCode,
            CU11.VALUE AS BuyerLegalRegistrationType,
            CU.NAMECTAC AS BuyerContactPoint,
            CU.CTACPHONE AS BuyerContactPhone,
            CU.EMAIL1 AS BuyerContactEmail,

            OE5.VALUE AS PayeeId,
            OE9.VALUE AS PayeeSchemeId,
            OE6.VALUE AS PayeeName,
            OE8.VALUE AS PayeeLegalRegId,
            OE9.VALUE AS PayeeLegalSchemeId,
            OE7.VALUE AS PrincipleId,
            OE3.VALUE AS BeneficiaryId,
            OE10.VALUE AS PaymentType,
            CAST(NULL AS VARCHAR(50)) AS VatCategory

        FROM [E_InvoiceQueue] EQ
        LEFT JOIN OEINVH OE ON EQ.AutoIndex = OE.INVUNIQ
        LEFT JOIN ARIBH AR ON AR.IDINVC = OE.INVNUMBER AND AR.IDCUST = OE.CUSTOMER
        LEFT JOIN ARCUS CU ON CU.IDCUST = OE.CUSTOMER
        LEFT JOIN OEINVHO OE1 ON EQ.AutoIndex = OE1.INVUNIQ AND OE1.OPTFIELD = 'INVOICETRANS'
        LEFT JOIN OEINVHO OE2 ON EQ.AutoIndex = OE2.INVUNIQ AND OE2.OPTFIELD = 'INVOICETYP'
        LEFT JOIN OEINVHO OE3 ON EQ.AutoIndex = OE3.INVUNIQ AND OE3.OPTFIELD = 'BENEFICIARYI'
        LEFT JOIN OEINVHO OE5 ON EQ.AutoIndex = OE5.INVUNIQ AND OE5.OPTFIELD = 'PAYEEID'
        LEFT JOIN OEINVHO OE6 ON EQ.AutoIndex = OE6.INVUNIQ AND OE6.OPTFIELD = 'PAYEENAME'
        LEFT JOIN OEINVHO OE7 ON EQ.AutoIndex = OE7.INVUNIQ AND OE7.OPTFIELD = 'PAYEEPRINCIP'
        LEFT JOIN OEINVHO OE8 ON EQ.AutoIndex = OE8.INVUNIQ AND OE8.OPTFIELD = 'PAYEEREG'
        LEFT JOIN OEINVHO OE9 ON EQ.AutoIndex = OE9.INVUNIQ AND OE9.OPTFIELD = 'PAYEESCHEMEI'
        LEFT JOIN OEINVHO OE10 ON EQ.AutoIndex = OE10.INVUNIQ AND OE10.OPTFIELD = 'PAYMENTMODE'
        LEFT JOIN OEINVHO DISC ON OE.INVUNIQ = DISC.INVUNIQ AND DISC.OPTFIELD = 'DISCOUNTREAS'
        CROSS APPLY (
            SELECT CASE
                WHEN UPPER(LTRIM(RTRIM(ISNULL(OE.INHOMECURR, '')))) = 'AED' THEN OE.INRATE
                ELSE (
                    SELECT TOP (1) CSCRD.RATE
                    FROM CSCRD
                    WHERE CSCRD.HOMECUR = 'AED'
                      AND CSCRD.SOURCECUR = OE.INSOURCURR
                    ORDER BY CSCRD.RATEDATE DESC
                )
            END AS CalculationRate
        ) FX
        LEFT JOIN ARCUSO CU1 ON CU.IDCUST = CU1.IDCUST AND CU1.OPTFIELD = 'ELECTRONICAD'
        LEFT JOIN ARCUSO CU2 ON CU.IDCUST = CU2.IDCUST AND CU2.OPTFIELD = 'SCHEMEIDENTI'
        LEFT JOIN ARCUSO CU3 ON CU.IDCUST = CU3.IDCUST AND CU3.OPTFIELD = 'BUYERIDENTIF'
        LEFT JOIN ARCUSO CU4 ON CU.IDCUST = CU4.IDCUST AND CU4.OPTFIELD = 'COUNTRYSUBDI'
        LEFT JOIN ARCUSO CU5 ON CU.IDCUST = CU5.IDCUST AND CU5.OPTFIELD = 'COUNTRYCODE'
        LEFT JOIN ARCUSO CU6 ON CU.IDCUST = CU6.IDCUST AND CU6.OPTFIELD = 'VATIDENTIFIE'
        LEFT JOIN ARCUSO CU7 ON CU.IDCUST = CU7.IDCUST AND CU7.OPTFIELD = 'AUTHORITYNAM'
        LEFT JOIN ARCUSO CU9 ON CU.IDCUST = CU9.IDCUST AND CU9.OPTFIELD = 'LEGALREGISID'
        LEFT JOIN ARCUSO CU11 ON CU.IDCUST = CU11.IDCUST AND CU11.OPTFIELD = 'LEGALREGISTR'
        LEFT JOIN ARCUSO CU12 ON CU.IDCUST = CU12.IDCUST AND CU12.OPTFIELD = 'PASSPORTISSU'
        WHERE (${docFilter})
          AND OE.INVUNIQ IS NOT NULL
          AND EQ.DocType = 4
    `);


    const lineRows = await client.queryUnsafe(`
        SELECT
            EQ.QueueID AS QueueID,
            OE.INVNUMBER AS InvoiceNumber,
            OE.INVUNIQ AS ReferenceNumber,
            EQ.DocType AS DocType,
            OD.LINENUM AS InvoiceLineIdentifier,
            OD.QTYSHIPPED AS InvoicedQuantity,
            OD.TBASE1 AS LineExtensionAmount,
            OD.[DESC] AS ItemName,
            OD.[DESC] AS ItemDescription,
            VAT.Value AS VatCategory,
            VAT.Value AS ItemVatCategory,
            OD.TRATE1 AS ItemVatPrice,
            UOM.Value AS UOMCode,
            1 AS ItemPriceBaseQty,
            OD.UNITPRICE AS PriceExcl,
            0 AS ItemPriceDiscount,
            OD.TBASE1 AS LineNet,
            OD.TAMOUNT1 AS LineTax,
            OD.TBASE1 + OD.TAMOUNT1 AS LineAmountAed,
            OD.UNITPRICE AS ItemGrossPrice,
            OD.EXTINVMISC AS LineTotal,
            OD.EXTINVMISC - OD.INVDISC AS VatCatTaxableAmount,
            (OD.EXTINVMISC - OD.INVDISC) * OD.TRATE1 / 100.0 AS VatCatTaxAmount,
            CASE WHEN OD.DISCPER > 0 THEN DISC.VALUE ELSE NULL END AS LineAllowReason,
            CASE WHEN OD.DISCPER > 0 THEN OD.INVDISC ELSE 0 END AS LineAllowAmount,
            CASE WHEN OD.DISCPER > 0 THEN OD.DISCPER ELSE 0 END AS LineAllowPercent,
            CASE WHEN OD.DISCPER > 0 THEN OD.EXTINVMISC ELSE 0 END AS LineAllowBaseAmount
        FROM [E_InvoiceQueue] EQ
        INNER JOIN OEINVH OE ON EQ.AutoIndex = OE.INVUNIQ
        INNER JOIN OEINVD OD ON OE.INVUNIQ = OD.INVUNIQ
        LEFT JOIN OEINVHO DISC ON OD.INVUNIQ = DISC.INVUNIQ AND DISC.OPTFIELD = 'DISCOUNTREAS'
        LEFT JOIN EM_UnitOfMeasure_UNECE UOM ON OD.BASEUNIT = UOM.Mapped
        LEFT JOIN EM_VATCategoryCode VAT ON OD.TCLASS1 = VAT.Mapped AND OD.TAUTH1 = VAT.AUTHORITY
        WHERE (${docFilter})
          AND EQ.DocType = 4
    `);

    // DocType 1 is a Sage credit note.  Its header and detail records live in
    // OECRDH / OECRDD rather than the OEINVH / OEINVD sales-invoice tables.
    const creditHeaderRows = await client.queryUnsafe(`
        SELECT
            EQ.QueueID AS QueueID,
            EQ.DocType AS DocType,
            'Credit Note' AS EInvoiceType,
            CR.CRDUNIQ AS ReferenceNumber,
            CONVERT(VARCHAR(10), TRY_CONVERT(DATE, CONVERT(VARCHAR(8), CR.RETDATE), 112), 23) AS InvoiceIssueDate,
            CONVERT(VARCHAR(8), EQ.CreatedAt, 108) AS InvoiceIssueTime,
            CR.CRDNUMBER AS InvoiceNumber,
            CAST(NULL AS VARCHAR(10)) AS InvoicePeriodStart,
            CAST(NULL AS VARCHAR(10)) AS InvoicePeriodEnd,
            CONVERT(VARCHAR(10), TRY_CONVERT(DATE, CONVERT(VARCHAR(8), CR.INVDATE), 112), 23) AS ActualDeliveryDate,
            CONVERT(VARCHAR(10), TRY_CONVERT(DATE, CONVERT(VARCHAR(8), AR.DATEDUE), 112), 23) AS InvoicePaymentDueDate,
            CR.CRSOURCURR AS InvoiceCurrencyCode,
            'AED' AS TaxAccountCurrency,
            FX.CalculationRate,
            CASE
                WHEN UPPER(LTRIM(RTRIM(ISNULL(CR.CRSOURCURR, '')))) <> 'AED'
                    THEN CR.CRSOURCURR
                ELSE NULL
            END AS SourceCurrencyCode,
            CASE
                WHEN UPPER(LTRIM(RTRIM(ISNULL(CR.CRSOURCURR, '')))) <> 'AED'
                    THEN 'AED'
                ELSE NULL
            END AS TargetCurrencyCode,
            CAST(NULL AS VARCHAR(50)) AS TransactionCode,
            OE2.VALUE AS InvoiceTypeCode,
            CR.REFERENCE AS InvoiceNote,
            OE1.VALUE AS CreditNoteReasonCode,
            CR.INVNUMBER AS PrecedingInvoiceRef,
            CONVERT(VARCHAR(10), TRY_CONVERT(DATE, CONVERT(VARCHAR(8), CR.INVDATE), 112), 23) AS PrecedingInvoiceDate,
            CR.CRDETAXTOT AS InvTotTax,
            CR.CRDNET AS InvTotExcl,
            CR.CRDNETWTX AS InvTotIncl,
            CONVERT(VARCHAR(40), CAST(CR.CRDNETWTX * FX.CalculationRate AS DECIMAL(38, 2))) AS InvoiceTotalWithTaxAed,

            CU1.VALUE AS BuyerElectronicAddress,
            CU2.VALUE AS BuyerElectronicSchemeId,
            CU3.VALUE AS BuyerId,
            CU2.VALUE AS BuyerSchemeId,
            CU.NAMECUST AS BuyerTradeName,
            CU.TEXTSTRE1 AS BuyerAddressline1,
            CU.TEXTSTRE2 AS BuyerAddressline2,
            CU.TEXTSTRE3 AS BuyerAddressline3,
            CU.NAMECITY AS BuyerCity,
            CU.CODEPSTL AS BuyerPostCode,
            CU4.VALUE AS BuyerCountrySubdivision,
            CU5.VALUE AS BuyerCountry,
            CU6.VALUE AS BuyerVatId,
            'VAT' AS BuyerTaxSchemeCode,
            CU.NAMECUST AS BuyerName,
            CU9.VALUE AS BuyerLegalRegistrationId,
            CU2.VALUE AS BuyerLegalSchemeId,
            CU7.VALUE AS BuyerAuthorityName,
            CU12.VALUE AS BuyerPassportCountryCode,
            CU11.VALUE AS BuyerLegalRegistrationType,
            CU.NAMECTAC AS BuyerContactPoint,
            CU.CTACPHONE AS BuyerContactPhone,
            CU.EMAIL1 AS BuyerContactEmail,

            CAST(NULL AS VARCHAR(100)) AS PayeeId,
            CAST(NULL AS VARCHAR(100)) AS PayeeSchemeId,
            CAST(NULL AS VARCHAR(100)) AS PayeeName,
            CAST(NULL AS VARCHAR(100)) AS PayeeLegalRegId,
            CAST(NULL AS VARCHAR(100)) AS PayeeLegalSchemeId,
            CAST(NULL AS VARCHAR(100)) AS PrincipleId,
            CAST(NULL AS VARCHAR(100)) AS BeneficiaryId,
            CAST(NULL AS VARCHAR(50)) AS PaymentType,
            CAST(NULL AS VARCHAR(50)) AS VatCategory
        FROM E_InvoiceQueue EQ
        INNER JOIN OECRDH CR ON EQ.AutoIndex = CR.CRDUNIQ
        CROSS APPLY (
            SELECT CASE
                WHEN UPPER(LTRIM(RTRIM(CR.CRSOURCURR))) = 'AED' THEN 1
                WHEN UPPER(LTRIM(RTRIM(CR.CRHOMECURR))) = 'AED' THEN
                    CASE WHEN CR.CRRATEREP = 2 THEN 1.0 / NULLIF(CR.CRRATE, 0) ELSE CR.CRRATE END
                ELSE (
                    SELECT TOP (1)
                        CASE WHEN RATEOPER = 2 THEN 1.0 / NULLIF(RATE, 0) ELSE RATE END
                    FROM CSCRD
                    WHERE HOMECUR = 'AED' AND SOURCECUR = CR.CRSOURCURR
                    ORDER BY RATEDATE DESC
                )
            END AS CalculationRate
        ) FX
        LEFT JOIN ARIBH AR ON AR.IDINVC = CR.CRDNUMBER AND AR.IDCUST = CR.CUSTOMER
        LEFT JOIN OECRDHO OE1 ON CR.CRDUNIQ = OE1.CRDUNIQ AND OE1.OPTFIELD = 'CRNREASON'
        LEFT JOIN OECRDHO OE2 ON CR.CRDUNIQ = OE2.CRDUNIQ AND OE2.OPTFIELD = 'CNINVOICETYP'
        LEFT JOIN ARCUS CU ON CR.CUSTOMER = CU.IDCUST
        LEFT JOIN ARCUSO CU1 ON CU.IDCUST = CU1.IDCUST AND CU1.OPTFIELD = 'ELECTRONICAD'
        LEFT JOIN ARCUSO CU2 ON CU.IDCUST = CU2.IDCUST AND CU2.OPTFIELD = 'SCHEMEIDENTI'
        LEFT JOIN ARCUSO CU3 ON CU.IDCUST = CU3.IDCUST AND CU3.OPTFIELD = 'BUYERIDENTIF'
        LEFT JOIN ARCUSO CU4 ON CU.IDCUST = CU4.IDCUST AND CU4.OPTFIELD = 'COUNTRYSUBDI'
        LEFT JOIN ARCUSO CU5 ON CU.IDCUST = CU5.IDCUST AND CU5.OPTFIELD = 'COUNTRYCODE'
        LEFT JOIN ARCUSO CU6 ON CU.IDCUST = CU6.IDCUST AND CU6.OPTFIELD = 'VATIDENTIFIE'
        LEFT JOIN ARCUSO CU7 ON CU.IDCUST = CU7.IDCUST AND CU7.OPTFIELD = 'AUTHORITYNAM'
        LEFT JOIN ARCUSO CU9 ON CU.IDCUST = CU9.IDCUST AND CU9.OPTFIELD = 'LEGALREGISID'
        LEFT JOIN ARCUSO CU11 ON CU.IDCUST = CU11.IDCUST AND CU11.OPTFIELD = 'LEGALREGISTR'
        LEFT JOIN ARCUSO CU12 ON CU.IDCUST = CU12.IDCUST AND CU12.OPTFIELD = 'PASSPORTISSU'
        WHERE (${docFilter}) AND EQ.DocType = 1
    `);

    const creditLineRows = await client.queryUnsafe(`
        SELECT
            EQ.QueueID AS QueueID,
            CR.CRDNUMBER AS InvoiceNumber,
            CR.CRDUNIQ AS ReferenceNumber,
            EQ.DocType AS DocType,
            OD.LINENUM AS InvoiceLineIdentifier,
            OD.QTYSHIPPED AS InvoicedQuantity,
            OD.TBASE1 AS LineExtensionAmount,
            OD.[DESC] AS ItemName,
            OD.[DESC] AS ItemDescription,
            VAT.Value AS VatCategory,
            VAT.Value AS ItemVatCategory,
            OD.TRATE1 AS ItemVatPrice,
            UOM.Value AS UOMCode,
            OD.QTYSHIPPED AS ItemPriceBaseQty,
            OD.TBASE1 AS PriceExcl,
            OD.TBASE1 AS LineNet,
            OD.TAMOUNT1 AS LineTax,
            OD.TBASE1 + OD.TAMOUNT1 AS LineAmountAed,
            OD.EXTCRDMISC AS ItemGrossPrice,
            OD.EXTCRDMISC AS LineTotal
        FROM E_InvoiceQueue EQ
        INNER JOIN OECRDH CR ON EQ.AutoIndex = CR.CRDUNIQ
        INNER JOIN OECRDD OD ON CR.CRDUNIQ = OD.CRDUNIQ
        LEFT JOIN EM_UnitOfMeasure_UNECE UOM ON OD.BASEUNIT = UOM.Mapped
        LEFT JOIN EM_VATCategoryCode VAT ON OD.TCLASS1 = VAT.Mapped AND OD.TAUTH1 = VAT.AUTHORITY
        WHERE (${docFilter}) AND EQ.DocType = 1
    `);

    const allHeaderRows = [...headerRows, ...creditHeaderRows];
    const allLineRows = [...lineRows, ...creditLineRows];
    const headerMap = new Map(
        allHeaderRows.map((row) => [getSourceRowKey(row), row])
    );
    const totalsByInvoice = new Map();

    for (const line of allLineRows) {
        const rowKey = getSourceRowKey(line);
        const currentTotal = totalsByInvoice.get(rowKey) || 0;
        totalsByInvoice.set(
            rowKey,
            currentTotal + Number(line.LineExtensionAmount || 0)
        );
    }

    return allLineRows
        .map((line) => {
            const rowKey = getSourceRowKey(line);
            const header = headerMap.get(rowKey);
            if (!header) return null;

            return {
                ...header,
                ...line,
                TotalInvoiceAmt: totalsByInvoice.get(rowKey) || 0
            };
        })
        .filter(Boolean);
};

const upsertInvoiceRow = async (client = db, row) => {
    const decimals = buildDecimalValues(row);
    const invoicePeriod = getInvoicePeriod(row.InvoiceIssueDate);
    const isInvoice = [4, 11].includes(Number(row.DocType));
    const invoiceLineId = isInvoice ? row.InvoiceLineIdentifier : null;
    const isForeignDocument = Boolean(row.SourceCurrencyCode?.trim());
    const invoiceObjIdentifier = isForeignDocument ? "AED" : null;
    const invoiceDocTypeCode = isForeignDocument ? "aedtotal-incl-vat" : null;
    const invoiceDocDescription = isForeignDocument ? row.InvoiceTotalWithTaxAed : null;
    const docAllowanceIndicator = decimals.doc_allow_percent > 0 ? "false" : null;
    const lineChargeIndicator = decimals.line_allow_percent > 0 ? false : null;

    // Sage 300 reuses line numbers across documents. Match older rows by document number.
    await client.execute`
        IF EXISTS (
            SELECT 1 FROM E_Invoicing
            WHERE DocType = ${row.DocType}
              AND invoice_line_id = ${row.InvoiceLineIdentifier}
              AND (DocType NOT IN (11, 13) OR invoice_no = ${row.InvoiceNumber})
              AND (AutoIndex = ${row.ReferenceNumber}
                   OR ((AutoIndex IS NULL OR AutoIndex = 0) AND invoice_no = ${row.InvoiceNumber}))
        )
        BEGIN
            UPDATE E_Invoicing
            SET AutoIndex = ${row.ReferenceNumber},
                invoice_issue_date = ${row.InvoiceIssueDate},
                vat_tax_point_date = ${row.InvoiceIssueDate},
                vat_cat_tax_scheme_code = ${VAT_TAX_SCHEME_CODE},
                item_tax_scheme = ${VAT_TAX_SCHEME_CODE},
                actual_delivery_date = ${row.ActualDeliveryDate},
                invoice_issue_time = ${row.InvoiceIssueTime},
                invoice_period_start = ${invoicePeriod.start},
                invoice_period_end = ${invoicePeriod.end},
                invoice_no = ${row.InvoiceNumber},
                payment_due_date = ${row.InvoicePaymentDueDate},
                invoice_currency_code = ${row.InvoiceCurrencyCode},
                tax_account_currency = ${row.TaxAccountCurrency},
                source_currency_code = ${row.SourceCurrencyCode},
                target_currency_code = ${row.TargetCurrencyCode},
                invoice_obj_identifier = COALESCE(${invoiceObjIdentifier}, invoice_obj_identifier),
                invoice_doc_type_code = COALESCE(${invoiceDocTypeCode}, invoice_doc_type_code),
                invocie_doc_description = CASE WHEN ${isForeignDocument} = 1
                    THEN ${invoiceDocDescription} ELSE invocie_doc_description END,
                invoice_txn_type_code = ${row.TransactionCode},
                invoice_type_code = ${row.InvoiceTypeCode},
                invoice_note = ${row.InvoiceNote},
                credit_note_reason_code = ${row.CreditNoteReasonCode},
                preceding_invoice_ref = ${row.PrecedingInvoiceRef},
                preceding_invoice_date = ${row.PrecedingInvoiceDate},
                buyer_elec_address = ${row.BuyerElectronicAddress},
                buyer_elec_scheme_id = ${row.BuyerElectronicSchemeId},
                buyer_id = ${row.BuyerId},
                buyer_scheme_id = ${row.BuyerSchemeId},
                buyer_trade_name = ${row.BuyerTradeName},
                buyer_name = ${row.BuyerName},
                buyer_addr_line1 = ${row.BuyerAddressline1},
                buyer_addr_line2 = ${row.BuyerAddressline2},
                buyer_addr_line3 = ${row.BuyerAddressline3},
                buyer_city = ${row.BuyerCity},
                buyer_post_code = ${row.BuyerPostCode},
                buyer_country_subdivision = ${row.BuyerCountrySubdivision},
                buyer_country_code = ${row.BuyerCountry},
                deliver_to_addr_line1 = ${row.BuyerAddressline1},
                deliver_to_addr_line2 = ${row.BuyerAddressline2},
                deliver_to_addr_line3 = ${row.BuyerAddressline3},
                deliver_to_city = ${row.BuyerCity},
                deliver_to_post_code = ${row.BuyerPostCode},
                deliver_to_country_subdivision = ${row.BuyerCountrySubdivision},
                deliver_to_country_code = ${row.BuyerCountry},
                buyer_vat_id = ${row.BuyerVatId},
                buyer_tax_scheme_code = ${row.BuyerTaxSchemeCode},
                buyer_legal_reg_id = ${row.BuyerLegalRegistrationId},
                buyer_legal_scheme_id = ${row.BuyerLegalSchemeId},
                buyer_authority_name = ${row.BuyerAuthorityName},
                buyer_passport_country_code = ${row.BuyerPassportCountryCode},
                buyer_legal_reg_type = ${row.BuyerLegalRegistrationType},
                buyer_contact_point = ${row.BuyerContactPoint},
                buyer_contact_phone = ${row.BuyerContactPhone},
                buyer_contact_email = ${row.BuyerContactEmail},
                payee_id = ${row.PayeeId},
                payee_scheme_id = ${row.PayeeSchemeId},
                payee_name = ${row.PayeeName},
                payee_legal_reg_id = ${row.PayeeLegalRegId},
                payee_legal_scheme_id = ${row.PayeeLegalSchemeId},
                principle_id = ${row.PrincipleId},
                beneficiary_id = ${row.BeneficiaryId},
                payment_means_type_code = ${row.PaymentType},
                vat_cat_code = ${row.VatCategory},
                contract_value = ${decimals.contract_value},
                syntax_binding_qualifier = ${docAllowanceIndicator},
                doc_allow_reason = ${row.DocAllowReason ?? null},
                doc_allow_percent = ${decimals.doc_allow_percent},
                doc_allow_amount = ${decimals.doc_allow_amount},
                doc_allow_base_amount = ${decimals.doc_allow_base_amount},
                doc_allow_vat_cat_code = ${row.DocAllowVatCatCode ?? null},
                doc_allow_vat_rate = ${decimals.doc_allow_vat_rate},
                doc_allow_tax_scheme_code = ${row.DocAllowTaxSchemeCode ?? null},
                doc_charge_percent = ${decimals.doc_charge_percent},
                doc_charge_amount = ${decimals.doc_charge_amount},
                doc_charge_base_amount = ${decimals.doc_charge_base_amount},
                doc_charge_vat_rate = ${decimals.doc_charge_vat_rate},
                calculation_rate = ${decimals.calculation_rate},
                total_doc_allowances = ${decimals.total_doc_allowances},
                total_doc_charges = ${decimals.total_doc_charges},
                paid_amount = ${decimals.paid_amount},
                rounding_amount = ${decimals.rounding_amount},
                InvoiceLineid = COALESCE(${invoiceLineId}, InvoiceLineid),
                invoiced_qty = ${decimals.invoiced_qty},
                invoice_line_net_amt = ${decimals.invoice_line_net_amt},
                line_allow_reason = ${row.LineAllowReason},
                line_allow_percent = ${decimals.line_allow_percent},
                charge_indicator = ${lineChargeIndicator},
                line_allow_amount = ${decimals.line_allow_amount},
                line_allow_base_amount = ${decimals.line_allow_base_amount},
                line_charge_percent = ${decimals.line_charge_percent},
                line_charge_amount = ${decimals.line_charge_amount},
                line_charge_base_amount = ${decimals.line_charge_base_amount},
                item_name = ${row.ItemName},
                item_description = ${row.ItemDescription},
                item_vat_cat_code = ${row.ItemVatCategory},
                item_vat_rate = ${decimals.item_vat_rate},
                invoiced_qty_uom_code = ${row.UOMCode},
                item_net_price = ${toDecimal(row.PriceExcl)},
                item_price_base_qty = ${decimals.item_price_base_qty},
                item_price_discount = ${decimals.item_price_discount},
                item_gross_price = ${decimals.item_gross_price},
                seller_elec_address = ${row.SellerElectronicAddress},
                seller_elec_scheme_id = ${row.SellerElectronicSchemeId},
                seller_id = ${row.SellerId},
                seller_scheme_id = ${row.SellerSchemeId},
                seller_trade_name = ${row.SellerTradeName},
                seller_name = ${row.SellerName},
                seller_addr_line1 = ${row.SellerAddressline1},
                seller_addr_line2 = ${row.SellerAddressline2},
                seller_addr_line3 = ${row.SellerAddressline3},
                seller_city = ${row.SellerCity},
                seller_post_code = ${row.SellerPostCode},
                seller_country_subdivision = ${row.SellerCountrySubdivision},
                seller_country_code = ${row.SellerCountryCode},
                seller_vat_id = ${row.SellerVatId},
                seller_tax_scheme_code = ${row.SellerTaxSchemeCode},
                seller_legal_reg_id = ${row.SellerLegalRegistrationId},
                seller_legal_scheme_id = ${row.SellerLegalSchemeId},
                seller_authority_name = ${row.SellerAuthorityName},
                seller_passport_country_code = ${row.SellerPassportCountryCode},
                seller_legal_reg_type = ${row.SellerLegalRegistrationType},
                seller_contact_point = ${row.SellerContactPoint},
                seller_contact_email = ${row.SellerContactEmail},
                seller_contact_phone = ${row.SellerContactPhone},
                invoice_line_net_total = ${decimals.invoice_line_net_total},
                invoice_total_without_tax = ${decimals.invoice_total_without_tax},
                invoice_total_tax_amt = ${decimals.invoice_total_tax_amt},
                invoice_total_with_tax = ${decimals.invoice_total_with_tax},
                invoice_total_vat_tax_currency = ${decimals.invoice_total_vat_tax_currency},
                invoice_line_amt_aed = ${decimals.invoice_line_amt_aed},
                vat_line_amt_aed = ${decimals.vat_line_amt_aed},
                amount_due = ${decimals.amount_due},
                vat_cat_taxable_amt = ${decimals.vat_cat_taxable_amt},
                vat_cat_tax_amt = ${decimals.vat_cat_tax_amt},
                spec_identifier = ${SPEC_IDENTIFIER},
                business_process_type = ${BUSINESS_PROCESS_TYPE},
                vat_cat_rate = ${decimals.vat_cat_rate},
                DocType = ${row.DocType},
                EInvoiceType = ${row.EInvoiceType},
                updated_at = GETDATE()
            WHERE DocType = ${row.DocType}
              AND invoice_line_id = ${row.InvoiceLineIdentifier}
              AND (DocType NOT IN (11, 13) OR invoice_no = ${row.InvoiceNumber})
              AND (AutoIndex = ${row.ReferenceNumber}
                   OR ((AutoIndex IS NULL OR AutoIndex = 0) AND invoice_no = ${row.InvoiceNumber}))
        END
        ELSE
        BEGIN
            INSERT INTO E_Invoicing (

                spec_identifier,
                business_process_type,
                vat_cat_tax_scheme_code,
                item_tax_scheme,
                AutoIndex,
                invoice_issue_date,
                vat_tax_point_date,
                actual_delivery_date,
                invoice_issue_time,
                invoice_period_start,
                invoice_period_end,
                invoice_no,
                payment_due_date,
                invoice_currency_code,
                tax_account_currency,
                source_currency_code,
                target_currency_code,
                invoice_obj_identifier,
                invoice_doc_type_code,
                invocie_doc_description,
                invoice_txn_type_code,
                invoice_type_code,
                invoice_note,
                credit_note_reason_code,
                preceding_invoice_ref,
                preceding_invoice_date,
                buyer_elec_address,
                buyer_elec_scheme_id,
                buyer_id,
                buyer_scheme_id,
                buyer_trade_name,
                buyer_name,
                buyer_addr_line1,
                buyer_addr_line2,
                buyer_addr_line3,
                buyer_city,
                buyer_post_code,
                buyer_country_subdivision,
                buyer_country_code,
                deliver_to_addr_line1,
                deliver_to_addr_line2,
                deliver_to_addr_line3,
                deliver_to_city,
                deliver_to_post_code,
                deliver_to_country_subdivision,
                deliver_to_country_code,
                buyer_vat_id,
                buyer_tax_scheme_code,
                buyer_legal_reg_id,
                buyer_legal_scheme_id,
                buyer_authority_name,
                buyer_passport_country_code,
                buyer_legal_reg_type,
                buyer_contact_point,
                buyer_contact_phone,
                buyer_contact_email,
                payee_id,
                payee_scheme_id,
                payee_name,
                payee_legal_reg_id,
                payee_legal_scheme_id,
                principle_id,
                beneficiary_id,
                payment_means_type_code,
                vat_cat_code,
                contract_value,
                syntax_binding_qualifier,
                doc_allow_reason,
                doc_allow_percent,
                doc_allow_amount,
                doc_allow_base_amount,
                doc_allow_vat_cat_code,
                doc_allow_vat_rate,
                doc_allow_tax_scheme_code,
                doc_charge_percent,
                doc_charge_amount,
                doc_charge_base_amount,
                doc_charge_vat_rate,
                calculation_rate,
                total_doc_allowances,
                total_doc_charges,
                paid_amount,
                rounding_amount,
                invoice_line_id,
                InvoiceLineid,
                invoiced_qty,
                invoice_line_net_amt,
                line_allow_reason,
                line_allow_percent,
                charge_indicator,
                line_allow_amount,
                line_allow_base_amount,
                line_charge_percent,
                line_charge_amount,
                line_charge_base_amount,
                item_name,
                item_description,
                item_vat_cat_code,
                item_vat_rate,
                invoiced_qty_uom_code,
                item_net_price,
                item_price_base_qty,
                item_price_discount,
                item_gross_price,
                seller_elec_address,
                seller_elec_scheme_id,
                seller_id,
                seller_scheme_id,
                seller_trade_name,
                seller_name,
                seller_addr_line1,
                seller_addr_line2,
                seller_addr_line3,
                seller_city,
                seller_post_code,
                seller_country_subdivision,
                seller_country_code,
                seller_vat_id,
                seller_tax_scheme_code,
                seller_legal_reg_id,
                seller_legal_scheme_id,
                seller_authority_name,
                seller_passport_country_code,
                seller_legal_reg_type,
                seller_contact_point,
                seller_contact_email,
                seller_contact_phone,
                invoice_line_net_total,
                invoice_total_without_tax,
                invoice_total_tax_amt,
                invoice_total_with_tax,
                invoice_total_vat_tax_currency,
                invoice_line_amt_aed,
                vat_line_amt_aed,
                amount_due,
                vat_cat_taxable_amt,
                vat_cat_tax_amt,
                vat_cat_rate,
                DocType,
                EInvoiceType,
                created_at,
                updated_at
            )
            VALUES (
               ${SPEC_IDENTIFIER},
                ${BUSINESS_PROCESS_TYPE},
                ${VAT_TAX_SCHEME_CODE},
                ${VAT_TAX_SCHEME_CODE},
                ${row.ReferenceNumber},
                ${row.InvoiceIssueDate},
                ${row.InvoiceIssueDate},
                ${row.ActualDeliveryDate},
                ${row.InvoiceIssueTime},
                ${invoicePeriod.start},
                ${invoicePeriod.end},
                ${row.InvoiceNumber},
                ${row.InvoicePaymentDueDate},
                ${row.InvoiceCurrencyCode},
                ${row.TaxAccountCurrency},
                ${row.SourceCurrencyCode},
                ${row.TargetCurrencyCode},
                ${invoiceObjIdentifier},
                ${invoiceDocTypeCode},
                ${invoiceDocDescription},
                ${row.TransactionCode},
                ${row.InvoiceTypeCode},
                ${row.InvoiceNote},
                ${row.CreditNoteReasonCode},
                ${row.PrecedingInvoiceRef},
                ${row.PrecedingInvoiceDate},
                ${row.BuyerElectronicAddress},
                ${row.BuyerElectronicSchemeId},
                ${row.BuyerId},
                ${row.BuyerSchemeId},
                ${row.BuyerTradeName},
                ${row.BuyerName},
                ${row.BuyerAddressline1},
                ${row.BuyerAddressline2},
                ${row.BuyerAddressline3},
                ${row.BuyerCity},
                ${row.BuyerPostCode},
                ${row.BuyerCountrySubdivision},
                ${row.BuyerCountry},
                ${row.BuyerAddressline1},
                ${row.BuyerAddressline2},
                ${row.BuyerAddressline3},
                ${row.BuyerCity},
                ${row.BuyerPostCode},
                ${row.BuyerCountrySubdivision},
                ${row.BuyerCountry},
                ${row.BuyerVatId},
                ${row.BuyerTaxSchemeCode},
                ${row.BuyerLegalRegistrationId},
                ${row.BuyerLegalSchemeId},
                ${row.BuyerAuthorityName},
                ${row.BuyerPassportCountryCode},
                ${row.BuyerLegalRegistrationType},
                ${row.BuyerContactPoint},
                ${row.BuyerContactPhone},
                ${row.BuyerContactEmail},
                ${row.PayeeId},
                ${row.PayeeSchemeId},
                ${row.PayeeName},
                ${row.PayeeLegalRegId},
                ${row.PayeeLegalSchemeId},
                ${row.PrincipleId},
                ${row.BeneficiaryId},
                ${row.PaymentType},
                ${row.VatCategory},
                ${decimals.contract_value},
                ${docAllowanceIndicator},
                ${row.DocAllowReason ?? null},
                ${decimals.doc_allow_percent},
                ${decimals.doc_allow_amount},
                ${decimals.doc_allow_base_amount},
                ${row.DocAllowVatCatCode ?? null},
                ${decimals.doc_allow_vat_rate},
                ${row.DocAllowTaxSchemeCode ?? null},
                ${decimals.doc_charge_percent},
                ${decimals.doc_charge_amount},
                ${decimals.doc_charge_base_amount},
                ${decimals.doc_charge_vat_rate},
                ${decimals.calculation_rate},
                ${decimals.total_doc_allowances},
                ${decimals.total_doc_charges},
                ${decimals.paid_amount},
                ${decimals.rounding_amount},
                ${row.InvoiceLineIdentifier},
                ${invoiceLineId},
                ${decimals.invoiced_qty},
                ${decimals.invoice_line_net_amt},
                ${row.LineAllowReason},
                ${decimals.line_allow_percent},
                ${lineChargeIndicator},
                ${decimals.line_allow_amount},
                ${decimals.line_allow_base_amount},
                ${decimals.line_charge_percent},
                ${decimals.line_charge_amount},
                ${decimals.line_charge_base_amount},
                ${row.ItemName},
                ${row.ItemDescription},
                ${row.ItemVatCategory},
                ${decimals.item_vat_rate},
                ${row.UOMCode},
                ${toDecimal(row.PriceExcl)},
                ${decimals.item_price_base_qty},
                ${decimals.item_price_discount},
                ${decimals.item_gross_price},
                ${row.SellerElectronicAddress},
                ${row.SellerElectronicSchemeId},
                ${row.SellerId},
                ${row.SellerSchemeId},
                ${row.SellerTradeName},
                ${row.SellerName},
                ${row.SellerAddressline1},
                ${row.SellerAddressline2},
                ${row.SellerAddressline3},
                ${row.SellerCity},
                ${row.SellerPostCode},
                ${row.SellerCountrySubdivision},
                ${row.SellerCountryCode},
                ${row.SellerVatId},
                ${row.SellerTaxSchemeCode},
                ${row.SellerLegalRegistrationId},
                ${row.SellerLegalSchemeId},
                ${row.SellerAuthorityName},
                ${row.SellerPassportCountryCode},
                ${row.SellerLegalRegistrationType},
                ${row.SellerContactPoint},
                ${row.SellerContactEmail},
                ${row.SellerContactPhone},
                ${decimals.invoice_line_net_total},
                ${decimals.invoice_total_without_tax},
                ${decimals.invoice_total_tax_amt},
                ${decimals.invoice_total_with_tax},
                ${decimals.invoice_total_vat_tax_currency},
                ${decimals.invoice_line_amt_aed},
                ${decimals.vat_line_amt_aed},
                ${decimals.amount_due},
                ${decimals.vat_cat_taxable_amt},
                ${decimals.vat_cat_tax_amt},
                ${decimals.vat_cat_rate},
                ${row.DocType},
                ${row.EInvoiceType},
                GETDATE(),
                GETDATE()
            )
        END
    `;
};

const markQueueInvoiced = async (client = db, queueData) => {
    if (!queueData.length) return;
    const queueClause = queueData.map((q) => Number(q.QueueID)).join(",");
    await client.executeUnsafe(`
        UPDATE E_InvoiceQueue
        SET IsInvoiced = 1,
            IsProcessing = 0,
            InvoicedAt = GETDATE(),
            Status = '1'
        WHERE QueueID IN (${queueClause})
    `);
};

const releaseQueueEntries = async (client = db, queueData) => {
    if (!queueData.length) return;
    const queueClause = queueData.map((q) => Number(q.QueueID)).join(",");
    await client.executeUnsafe(`
        UPDATE E_InvoiceQueue
        SET IsProcessing = 0
        WHERE QueueID IN (${queueClause})
    `);
};

const releaseStuckQueue = async (client = db) => {
    await client.execute`
        UPDATE E_InvoiceQueue
        SET IsProcessing = 0,
            Status = '0'
        WHERE IsProcessing = 1 AND IsInvoiced = 0
    `;
};

module.exports = {
    lockPendingQueue,
    fetchInvoiceSourceRows,
    upsertInvoiceRow,
    markQueueInvoiced,
    releaseQueueEntries,
    releaseStuckQueue
};
