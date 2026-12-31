const isArDocType = (docType) => [11, 13].includes(Number(docType));

const AR_DOCUMENT_LINES = `
    FROM ARIBH AR
    INNER JOIN ARIBD D ON D.CNTBTCH = AR.CNTBTCH AND D.CNTITEM = AR.CNTITEM
`;

// A batch can contain multiple invoices and credit notes with the same line numbers.
const AR_QUEUE_MATCH = `
    AR.CNTBTCH = EQ.AutoIndex
    AND AR.IDINVC = EQ.InvNumber
    AND ((EQ.DocType = 11 AND AR.INVCSTTS = 1)
      OR (EQ.DocType = 13 AND AR.INVCSTTS = 3))
`;

// Leave incomplete entries pending until their lines are available.
const AR_QUEUE_EXISTS = `EXISTS (SELECT 1 ${AR_DOCUMENT_LINES} WHERE ${AR_QUEUE_MATCH})`;

const fetchArInvoiceSourceRows = async (client, docFilter) =>
    client.queryUnsafe(`
        SELECT
            EQ.QueueID,
            EQ.DocType,
            CASE WHEN EQ.DocType = 11 THEN 'Invoice' ELSE 'Credit Note' END AS EInvoiceType,
            AR.CNTBTCH AS ReferenceNumber,
            RTRIM(AR.IDINVC) AS InvoiceNumber,
            CONVERT(VARCHAR(10), TRY_CONVERT(DATE, CONVERT(VARCHAR(8), AR.DATEINVC), 112), 23) AS InvoiceIssueDate,
            CONVERT(VARCHAR(8), EQ.CreatedAt, 108) AS InvoiceIssueTime,
            CONVERT(VARCHAR(10), TRY_CONVERT(DATE, CONVERT(VARCHAR(8),
                COALESCE(Original.DATEINVC, AR.DATEINVC)), 112), 23) AS ActualDeliveryDate,
            CONVERT(VARCHAR(10), TRY_CONVERT(DATE, CONVERT(VARCHAR(8), AR.DATEDUE), 112), 23) AS InvoicePaymentDueDate,
            AR.CODECURN AS InvoiceCurrencyCode,
            'AED' AS TaxAccountCurrency,
            FX.CalculationRate,
            CASE WHEN AR.CODECURN <> 'AED' THEN AR.CODECURN END AS SourceCurrencyCode,
            CASE WHEN AR.CODECURN <> 'AED' THEN 'AED' END AS TargetCurrencyCode,
            CASE WHEN EQ.DocType = 11 THEN Opt.TransactionCode END AS TransactionCode,
            CASE WHEN EQ.DocType = 11 THEN Opt.InvoiceTypeCode ELSE Opt.CreditNoteTypeCode END AS InvoiceTypeCode,
            AR.INVCDESC AS InvoiceNote,
            CASE WHEN EQ.DocType = 13 THEN Opt.CreditNoteReasonCode END AS CreditNoteReasonCode,
            CASE WHEN EQ.DocType = 13 THEN NULLIF(RTRIM(AR.INVCAPPLTO), '') END AS PrecedingInvoiceRef,
            CONVERT(VARCHAR(10), TRY_CONVERT(DATE, CONVERT(VARCHAR(8), Original.DATEINVC), 112), 23) AS PrecedingInvoiceDate,
            AR.AMTINVCTOT AS InvTotExcl,
            AR.AMTTAXTOT AS InvoiceTotalTaxAmount,
            ROUND(AR.AMTTAXTOT * FX.CalculationRate, 2) AS InvTotTax,
            AR.AMTNETTOT AS InvTotIncl,
            CONVERT(VARCHAR(40), CAST(AR.AMTNETTOT * FX.CalculationRate AS DECIMAL(38, 2))) AS InvoiceTotalWithTaxAed,
            AR.AMTPPD AS PaidAmount,
            AR.AMTNETTOT - ISNULL(AR.AMTPPD, 0) AS AmountDue,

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
            Opt.PayeeId,
            Opt.PayeeSchemeId,
            Opt.PayeeName,
            Opt.PayeeLegalRegId,
            Opt.PayeeSchemeId AS PayeeLegalSchemeId,
            Opt.PrincipleId,
            Opt.BeneficiaryId,
            Opt.PaymentType,

            D.CNTLINE AS InvoiceLineIdentifier,
            COALESCE(NULLIF(D.QTYINVC, 0), 1) AS InvoicedQuantity,
            D.AMTTXBL AS LineExtensionAmount,
            D.TOTTAX AS LineTax,
            ROUND((D.AMTTXBL + D.TOTTAX) * FX.CalculationRate, 2) AS InvoiceLineAmountAed,
            ROUND(D.TOTTAX * FX.CalculationRate, 2) AS VatLineAmountAed,
            RTRIM(GL.ACCTDESC) AS ItemName,
            COALESCE(NULLIF(RTRIM(D.TEXTDESC), ''), RTRIM(GL.ACCTDESC)) AS ItemDescription,
            VAT.Value AS VatCategory,
            VAT.Value AS ItemVatCategory,
            D.RATETAX1 AS ItemVatPrice,
            'EA' AS UOMCode,
            -- The price covers the full line quantity.
            CASE WHEN D.QTYINVC > 0 THEN D.QTYINVC ELSE 1 END AS ItemPriceBaseQty,
            D.AMTTXBL AS PriceExcl,
            D.AMTTXBL AS ItemGrossPrice,
            NULL AS LineAllowReason
        ${AR_DOCUMENT_LINES}
        INNER JOIN E_InvoiceQueue EQ ON ${AR_QUEUE_MATCH}
        LEFT JOIN GLAMF GL ON GL.ACCTID = D.IDACCTREV
        OUTER APPLY (
            SELECT
                MAX(CASE WHEN O.OPTFIELD = 'INVOICETRANS' THEN O.VALUE END) AS TransactionCode,
                MAX(CASE WHEN O.OPTFIELD = 'INVOICETYP' THEN O.VALUE END) AS InvoiceTypeCode,
                MAX(CASE WHEN O.OPTFIELD = 'CNINVOICETYP' THEN O.VALUE END) AS CreditNoteTypeCode,
                MAX(CASE WHEN O.OPTFIELD = 'CRNREASON' THEN O.VALUE END) AS CreditNoteReasonCode,
                MAX(CASE WHEN O.OPTFIELD = 'PAYEEID' THEN O.VALUE END) AS PayeeId,
                MAX(CASE WHEN O.OPTFIELD = 'PAYEESCHEMEI' THEN O.VALUE END) AS PayeeSchemeId,
                MAX(CASE WHEN O.OPTFIELD = 'PAYEENAME' THEN O.VALUE END) AS PayeeName,
                MAX(CASE WHEN O.OPTFIELD = 'PAYEEREG' THEN O.VALUE END) AS PayeeLegalRegId,
                MAX(CASE WHEN O.OPTFIELD = 'PAYEEPRINCIP' THEN O.VALUE END) AS PrincipleId,
                MAX(CASE WHEN O.OPTFIELD = 'BENEFICIARYI' THEN O.VALUE END) AS BeneficiaryId,
                MAX(CASE WHEN O.OPTFIELD = 'PAYMENTMODE' THEN O.VALUE END) AS PaymentType
            FROM ARIBHO O
            WHERE O.CNTBTCH = AR.CNTBTCH AND O.CNTITEM = AR.CNTITEM
        ) Opt
        OUTER APPLY (
            SELECT TOP (1) P.DATEINVC
            FROM ARIBH P
            WHERE EQ.DocType = 13 AND P.INVCSTTS = 1
              AND P.IDCUST = AR.IDCUST AND P.IDINVC = NULLIF(AR.INVCAPPLTO, '')
            ORDER BY P.CNTBTCH DESC, P.CNTITEM DESC
        ) Original
        CROSS APPLY (
            SELECT CASE
                WHEN AR.CODECURN = 'AED' THEN 1
                WHEN (SELECT TOP (1) HOMECUR FROM CSCOM ORDER BY ORGID) = 'AED' THEN
                    CASE WHEN AR.CUROPER = 2 THEN 1.0 / NULLIF(AR.EXCHRATEHC, 0) ELSE AR.EXCHRATEHC END
                ELSE (
                    SELECT TOP (1) RATE FROM CSCRD
                    WHERE HOMECUR = 'AED' AND SOURCECUR = AR.CODECURN
                    ORDER BY RATEDATE DESC
                )
            END AS CalculationRate
        ) FX
        LEFT JOIN ARCUS CU ON CU.IDCUST = AR.IDCUST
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
        LEFT JOIN EM_VATCategoryCode VAT ON D.TAXSTTS1 = VAT.Mapped AND AR.CODETAX1 = VAT.AUTHORITY
        WHERE (${docFilter})
    `);

module.exports = { AR_QUEUE_EXISTS, isArDocType, fetchArInvoiceSourceRows };
