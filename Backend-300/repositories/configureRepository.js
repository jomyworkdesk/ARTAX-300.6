const db = require("../db");

const VAT_AUTHORITIES = [
    "VAT",
    "TAXAED",
    "USD",
    "TAXEUR",
    "FTA",
    "TAXUSD"

];
const DEFAULT_VAT_AUTHORITY = VAT_AUTHORITIES[0];

const getMasterMetadata = (type) => {
    const displayNameMap = {
        "State Master": "StateMaster",
        "Country Master": "CountryMaster",
        "Payment Master": "PaymentMaster",
        "General Ledger Type Master": "GeneralLedgerTypeMaster",
        "Account Receivable Type Master": "AccountReceivableTypeMaster",
        "Account Payable Type Master": "AccountPayableTypeMaster",
        "Other Invoice Type Master": "OtherInvoiceTypeMaster",
        "Invoice Transaction Master": "InvoiceTransactionMaster",
        "Currency Master": "CurrencyMaster",
        "Unit Master": "UnitMaster",
        "Vat Master": "VatMaster"    
        
    };

    return {
        displayName: displayNameMap[type] || type?.replace(/\s+/g, "")
    };
};

const runInTransaction = async (callback) => db.withTransaction(callback);

const getMasterToggle = async (value) => {
    const metadata = getMasterMetadata(value);
    const rows = await db.query`
        SELECT TOP (1) [AutoIndex], [DisplayName], [IsActive]
        FROM [EM_Masters]
        WHERE [DisplayName] = ${metadata.displayName}
        ORDER BY [AutoIndex]
    `;

    return rows[0] || null;
};

const updateMasterToggle = async (value, isActive) => {
    const metadata = getMasterMetadata(value);
    const bitValue = isActive ? 1 : 0;
    const existing = await getMasterToggle(value);

    if (existing) {
        await db.execute`
            UPDATE [EM_Masters]
            SET [DisplayName] = ${metadata.displayName},
                [IsActive] = ${bitValue}
            WHERE [AutoIndex] = ${existing.AutoIndex}
        `;
    } else {
        await db.execute`
            INSERT INTO [EM_Masters] ([DisplayName], [IsActive])
            VALUES (${metadata.displayName}, ${bitValue})
        `;
    }

    return getMasterToggle(value);
};

const getSellerDetails = async () => {
    const rows = await db.query`
        SELECT TOP (1)
            CO.[ORGID],
            CO.[CONAME],
            CO.[ADDR01],
            CO.[ADDR02],
            CO.[ADDR03],
            CO.[CITY],
            CO.[POSTAL],
            CO.[PHONE],
            CO.[CONTACT],
            CO.[TAXNBR],
            CO.[LEGALNAME],
            CS.ElectronicAddress AS [seller_elec_address],
            CS.ElectronicSchemeID AS [seller_elec_scheme_id],
            CS.SellerIdentifier AS [seller_id],
            CS.SchemeID AS [seller_scheme_id],
            CO.LEGALNAME AS [seller_trade_name],
            CO.ADDR01 AS [seller_addr_line1],
            CO.ADDR02 AS [seller_addr_line2],
            CO.ADDR03 AS [seller_addr_line3],
            CO.CITY AS [seller_city],
            CO.POSTAL AS [seller_post_code],
            CS.CountrySubdivision AS [seller_country_subdivision],
            CS.CountryCode AS [seller_country_code],
            CO.TAXNBR AS [seller_vat_id],
            CS.VATSchemeCode AS [seller_tax_scheme_code],
            CO.CONAME AS [seller_name],
            CS.LegalRegistrationID AS [seller_legal_reg_id],
            CS.LegalSchemeID AS [seller_legal_scheme_id],
            CS.AuthorityName AS [seller_authority_name],
            CS.PassportIssuingCountry AS [seller_passport_country_code],
            CS.LegalRegistrationType AS [seller_legal_reg_type],
            CO.CONTACT AS [seller_contact_point],
            CO.PHONE AS [seller_contact_phone]
        FROM [dbo].[CSCOM] CO
        OUTER APPLY (SELECT TOP (1) * FROM [dbo].[E_Seller]) CS
        ORDER BY CO.[ORGID]
    `;

    return rows[0] || null;
};

const getSellerDetailsByOrgId = async (orgId) => {
    const rows = await db.query`
        SELECT TOP (1)
            CO.[ORGID],
            CO.[CONAME],
            CO.[ADDR01],
            CO.[ADDR02],
            CO.[ADDR03],
            CO.[CITY],
            CO.[POSTAL],
            CO.[PHONE],
            CO.[CONTACT],
            CO.[TAXNBR],
            CO.[LEGALNAME],
            CS.ElectronicAddress AS [seller_elec_address],
            CS.ElectronicSchemeID AS [seller_elec_scheme_id],
            CS.SellerIdentifier AS [seller_id],
            CS.SchemeID AS [seller_scheme_id],
            CO.LEGALNAME AS [seller_trade_name],
            CO.ADDR01 AS [seller_addr_line1],
            CO.ADDR02 AS [seller_addr_line2],
            CO.ADDR03 AS [seller_addr_line3],
            CO.CITY AS [seller_city],
            CO.POSTAL AS [seller_post_code],
            CS.CountrySubdivision AS [seller_country_subdivision],
            CS.CountryCode AS [seller_country_code],
            CO.TAXNBR AS [seller_vat_id],
            CS.VATSchemeCode AS [seller_tax_scheme_code],
            CO.CONAME AS [seller_name],
            CS.LegalRegistrationID AS [seller_legal_reg_id],
            CS.LegalSchemeID AS [seller_legal_scheme_id],
            CS.AuthorityName AS [seller_authority_name],
            CS.PassportIssuingCountry AS [seller_passport_country_code],
            CS.LegalRegistrationType AS [seller_legal_reg_type],
            CO.CONTACT AS [seller_contact_point],
            CO.PHONE AS [seller_contact_phone]
        FROM [dbo].[CSCOM] CO
        OUTER APPLY (SELECT TOP (1) * FROM [dbo].[E_Seller]) CS
        WHERE CO.[ORGID] = ${orgId}
    `;

    return rows[0] || null;
};

const getSellerExtraDetailsByOrgId = async (orgId) => {
    const rows = await db.query`
        SELECT TOP (1)
            [ElectronicAddress],
            [ElectronicSchemeID],
            [SellerIdentifier],
            [SchemeID],
            [LegalRegistrationID],
            [LegalSchemeID],
            [VATSchemeCode],
            [CountrySubdivision],
            [CountryCode],
            [LegalRegistrationType],
            [TradeLicense],
            [EmiratesID],
            [PassportNo],
            [CabinetDecision],
            [AuthorityName],
            [PassportIssuingCountry]
        FROM [dbo].[E_Seller]
    `;

    return rows[0] || null;
};

const sellerMasterTables = {
    electronicSchemeIdentifiers: "EM_CEF_EAS",
    schemeIdentifiers: "EM_IdentifierScheme_ISO6523",
    legalSchemeIdentifiers: "EM_IdentifierScheme_ISO6523",
    countrySubdivisions: "EM_State",
    countryCodes: "EM_CountryCode",
    legalRegistrationTypes: "EM_SellerLegalRegType",
    passportIssuingCountryCodes: "EM_CountryCode"
};

const getSellerMasterOptions = async (tableName) =>
    db.queryUnsafe(`
        SELECT [Value], [DisplayName]
        FROM [dbo].[${tableName}]
        WHERE [Value] IS NOT NULL
        ORDER BY [DisplayName]
    `);

const getSellerDropdownOptions = async () => {
    const entries = await Promise.all(
        Object.entries(sellerMasterTables).map(async ([key, tableName]) => [
            key,
            await getSellerMasterOptions(tableName)
        ])
    );

    return Object.fromEntries(entries);
};

const updateSellerDetails = async ({
    orgId,
    coname,
    legalName,
    addr01,
    addr02,
    addr03,
    city,
    postal,
    phone,
    contact,
    taxNbr
}) => {
    await db.execute`
        UPDATE [dbo].[CSCOM]
        SET [CONAME] = ${coname},
            [LEGALNAME] = ${legalName},
            [ADDR01] = ${addr01},
            [ADDR02] = ${addr02},
            [ADDR03] = ${addr03},
            [CITY] = ${city},
            [POSTAL] = ${postal},
            [PHONE] = ${phone},
            [CONTACT] = ${contact},
            [TAXNBR] = ${taxNbr}
        WHERE [ORGID] = ${orgId}
    `;

    return getSellerDetailsByOrgId(orgId);
};

const upsertSellerExtraDetails = async ({
    orgId,
    electronicAddress,
    electronicSchemeIdentifier,
    sellerIdentifier,
    schemeIdentifier,
    legalRegistrationIdentifier,
    legalSchemeIdentifier,
    vatSchemeCode,
    countrySubdivision,
    countryCode,
    legalRegistrationType,
    commercialTradeLicense,
    emiratesId,
    passport,
    cabinetDecision,
    authorityName,
    passportIssuingCountryCode,
    contactEmail
}) => {
    const existing = await getSellerExtraDetailsByOrgId(orgId);

    if (existing) {
        await db.execute`
            UPDATE [dbo].[E_Seller]
            SET [ElectronicAddress] = ${electronicAddress},
                [ElectronicSchemeID] = ${electronicSchemeIdentifier},
                [SellerIdentifier] = ${sellerIdentifier},
                [SchemeID] = ${schemeIdentifier},
                [LegalRegistrationID] = ${legalRegistrationIdentifier},
                [LegalSchemeID] = ${legalSchemeIdentifier},
                [VATSchemeCode] = ${vatSchemeCode},
                [CountrySubdivision] = ${countrySubdivision},
                [CountryCode] = ${countryCode},
                [LegalRegistrationType] = ${legalRegistrationType},
                [TradeLicense] = ${commercialTradeLicense},
                [EmiratesID] = ${emiratesId},
                [PassportNo] = ${passport},
                [CabinetDecision] = ${cabinetDecision},
                [AuthorityName] = ${authorityName},
                [PassportIssuingCountry] = ${passportIssuingCountryCode}
        `;
    } else {
        await db.execute`
            INSERT INTO [dbo].[E_Seller] (
                [ElectronicAddress],
                [ElectronicSchemeID],
                [SellerIdentifier],
                [SchemeID],
                [LegalRegistrationID],
                [LegalSchemeID],
                [VATSchemeCode],
                [CountrySubdivision],
                [CountryCode],
                [LegalRegistrationType],
                [TradeLicense],
                [EmiratesID],
                [PassportNo],
                [CabinetDecision],
                [AuthorityName],
                [PassportIssuingCountry]
            )
            VALUES (
                ${electronicAddress},
                ${electronicSchemeIdentifier},
                ${sellerIdentifier},
                ${schemeIdentifier},
                ${legalRegistrationIdentifier},
                ${legalSchemeIdentifier},
                ${vatSchemeCode},
                ${countrySubdivision},
                ${countryCode},
                ${legalRegistrationType},
                ${commercialTradeLicense},
                ${emiratesId},
                ${passport},
                ${cabinetDecision},
                ${authorityName},
                ${passportIssuingCountryCode}
            )
        `;
    }

    return getSellerExtraDetailsByOrgId(orgId);
};

const getBuyerRows = async () =>
    db.query`
        SELECT
            [IDCUST],
            [TEXTSNAM],
            [NAMECUST],
            [TEXTSTRE1],
            [TEXTSTRE2],
            [TEXTSTRE3],
            [NAMECITY],
            [NAMECTAC],
            [TEXTPHON1]
        FROM [dbo].[ARCUS]
        ORDER BY [NAMECUST]
    `;

const getBuyerCoreById = async (idCust) => {
    const rows = await db.query`
        SELECT TOP (1)
            [IDCUST],
            [TEXTSNAM],
            [NAMECUST],
            [TEXTSTRE1],
            [TEXTSTRE2],
            [TEXTSTRE3],
            [NAMECITY],
            [CODEPSTL],
            [NAMECTAC],
            [TEXTPHON1],
            [EMAIL1]
        FROM [dbo].[ARCUS]
        WHERE [IDCUST] = ${idCust}
    `;

    return rows[0] || null;
};

const getBuyerExtraById = async (idCust) => {
    const rows = await db.query`
        SELECT
            ${idCust} AS [ID],
            [IDCUST],
            MAX(CASE WHEN [OPTFIELD] = 'ELECTRONICAD' THEN [VALUE] END) AS [ElectronicAddress],
            MAX(CASE WHEN [OPTFIELD] = 'SCHEMEIDENTI' THEN [VALUE] END) AS [ElectronicAddressID],
            MAX(CASE WHEN [OPTFIELD] = 'BUYERIDENTIF' THEN [VALUE] END) AS [BuyerIdentifier],
            MAX(CASE WHEN [OPTFIELD] = 'SCHEMEIDENTI' THEN [VALUE] END) AS [SchemeID],
            MAX(CASE WHEN [OPTFIELD] = 'LEGALREGISID' THEN [VALUE] END) AS [LegalRegistrationID],
            MAX(CASE WHEN [OPTFIELD] = 'SCHEMEIDENTI' THEN [VALUE] END) AS [LegalSchemeID],
            MAX(CASE WHEN [OPTFIELD] = 'VATIDENTIFIE' THEN [VALUE] END) AS [VATIdentifier],
            MAX(CASE WHEN [OPTFIELD] = 'COUNTRYSUBDI' THEN [VALUE] END) AS [CountrySubdivision],
            MAX(CASE WHEN [OPTFIELD] = 'COUNTRYCODE' THEN [VALUE] END) AS [CountryCode],
            MAX(CASE WHEN [OPTFIELD] = 'LEGALREGISTR' THEN [VALUE] END) AS [LegalRegistrationType],
            MAX(CASE WHEN [OPTFIELD] = 'TRADELICENSE' THEN [VALUE] END) AS [TradeLicense],
            MAX(CASE WHEN [OPTFIELD] = 'EMIRATESID' THEN [VALUE] END) AS [EmiratesID],
            MAX(CASE WHEN [OPTFIELD] = 'PASSPORTNO' THEN [VALUE] END) AS [PassportNo],
            MAX(CASE WHEN [OPTFIELD] = 'CABINETDECIS' THEN [VALUE] END) AS [CabinetDecision],
            MAX(CASE WHEN [OPTFIELD] = 'AUTHORITYNAM' THEN [VALUE] END) AS [AuthorityName],
            MAX(CASE WHEN [OPTFIELD] = 'PASSPORTISSU' THEN [VALUE] END) AS [PassportIssuingCountry]
        FROM [dbo].[ARCUSO]
        WHERE [IDCUST] = ${idCust}
        GROUP BY [IDCUST]
    `;

    return rows[0] || null;
};

const buyerMasterTables = {
    electronicSchemeIdentifiers: "EM_CEF_EAS",
    schemeIdentifiers: "EM_IdentifierScheme_ISO6523",
    legalSchemeIdentifiers: "EM_IdentifierScheme_ISO6523",
    countrySubdivisions: "EM_State",
    countryCodes: "EM_CountryCode",
    legalRegistrationTypes: "EM_BuyerLegalRegType",
    passportIssuingCountryCodes: "EM_CountryCode"
};

const getBuyerMasterOptions = async (tableName) =>
    db.queryUnsafe(`
        SELECT [Value], [DisplayName]
        FROM [dbo].[${tableName}]
        WHERE [Value] IS NOT NULL
        ORDER BY [DisplayName]
    `);

const getBuyerDropdownOptions = async () => {
    const entries = await Promise.all(
        Object.entries(buyerMasterTables).map(async ([key, tableName]) => [
            key,
            await getBuyerMasterOptions(tableName)
        ])
    );

    return Object.fromEntries(entries);
};

const updateBuyerCore = async ({
    idCust,
    buyerName,
    tradingName,
    addressLine1,
    addressLine2,
    addressLine3,
    city,
    postCode,
    contactPoint,
    contactNumber,
    contactEmail
}) => {
    await db.execute`
        UPDATE [dbo].[ARCUS]
        SET [TEXTSNAM] = ${buyerName},
            [NAMECUST] = ${tradingName},
            [TEXTSTRE1] = ${addressLine1},
            [TEXTSTRE2] = ${addressLine2},
            [TEXTSTRE3] = ${addressLine3},
            [NAMECITY] = ${city},
            [CODEPSTL] = ${postCode},
            [NAMECTAC] = ${contactPoint},
            [TEXTPHON1] = ${contactNumber},
            [EMAIL1] = ${contactEmail}
        WHERE [IDCUST] = ${idCust}
    `;

    return getBuyerCoreById(idCust);
};

const upsertBuyerExtra = async ({
    idCust,
    electronicAddress,
    electronicSchemeIdentifier,
    buyerIdentifier,
    schemeIdentifier,
    legalRegistrationIdentifier,
    legalSchemeIdentifier,
    vatIdentifier,
    countrySubdivision,
    countryCode,
    legalRegistrationType,
    commercialTradeLicense,
    emiratesId,
    passport,
    cabinetDecision,
    authorityName,
    passportIssuingCountryCode
}) => {
    await db.execute`
        UPDATE [dbo].[ARCUSO]
        SET [VALUE] = CASE [OPTFIELD]
            WHEN 'ELECTRONICAD' THEN ${electronicAddress}
            WHEN 'SCHEMEIDENTI' THEN COALESCE(${electronicSchemeIdentifier}, ${schemeIdentifier}, ${legalSchemeIdentifier})
            WHEN 'BUYERIDENTIF' THEN ${buyerIdentifier}
            WHEN 'LEGALREGISID' THEN ${legalRegistrationIdentifier}
            WHEN 'VATIDENTIFIE' THEN ${vatIdentifier}
            WHEN 'COUNTRYSUBDI' THEN ${countrySubdivision}
            WHEN 'COUNTRYCODE' THEN ${countryCode}
            WHEN 'LEGALREGISTR' THEN ${legalRegistrationType}
            WHEN 'TRADELICENSE' THEN ${commercialTradeLicense}
            WHEN 'EMIRATESID' THEN ${emiratesId}
            WHEN 'PASSPORTNO' THEN ${passport}
            WHEN 'CABINETDECIS' THEN ${cabinetDecision}
            WHEN 'AUTHORITYNAM' THEN ${authorityName}
            WHEN 'PASSPORTISSU' THEN ${passportIssuingCountryCode}
            ELSE [VALUE]
        END
        WHERE [IDCUST] = ${idCust}
          AND [OPTFIELD] IN (
              'ELECTRONICAD', 'SCHEMEIDENTI', 'BUYERIDENTIF', 'LEGALREGISID',
              'VATIDENTIFIE', 'COUNTRYSUBDI', 'COUNTRYCODE', 'LEGALREGISTR',
              'TRADELICENSE', 'EMIRATESID', 'PASSPORTNO', 'CABINETDECIS',
              'AUTHORITYNAM', 'PASSPORTISSU'
          )
    `;

    return getBuyerExtraById(idCust);
};

const getBtblStates = async () =>
    db.query`
        SELECT [idState], [cStateDescription]
        FROM [_btblState]
    `;

const getEMStates = async () =>
    db.query`
        SELECT [AutoIndex], [DisplayName], [Mapping], [ModifiedDate]
        FROM [EM_State]
    `;

const updateEMStateMapping = async (mappings) =>
    runInTransaction(async (tx) => {
        for (const mapping of mappings) {
            await tx.execute`
                UPDATE [EM_State]
                SET [Mapping] = 0,
                    [ModifiedDate] = GETDATE()
                WHERE [Mapping] = ${mapping.Mapping}
            `;
        }

        for (const mapping of mappings.filter((item) => item.AutoIndex !== 0)) {
            await tx.execute`
                UPDATE [EM_State]
                SET [Mapping] = ${mapping.Mapping},
                    [ModifiedDate] = GETDATE()
                WHERE [AutoIndex] = ${mapping.AutoIndex}
            `;
        }

        return true;
    });

const getUnits = async () =>
    db.query`
        SELECT DISTINCT
            RTRIM([UNIT]) AS [idUnits],
            RTRIM([UNIT]) AS [cUnitDescription]
        FROM [ICUCOD]
        WHERE NULLIF(RTRIM([UNIT]), '') IS NOT NULL
    `;

const getEMUnits = async () =>
    db.query`
        SELECT [AutoIndex], [Mapped], [Value], [DisplayName], [IsActive], [CreatedDate]
        FROM [EM_UnitOfMeasure_UNECE]
    `;

const updateEMUnitMapping = async (mappings) => {
    const validMappings = mappings
        .map((mapping) => ({
            ...mapping,
            AutoIndex: Number(mapping.AutoIndex) || 0,
            Mapped: String(mapping.Mapped ?? '').trim()
        }))
        .filter((mapping) => mapping.Mapped);

    return runInTransaction(async (tx) => {
        for (const mapping of validMappings) {
            await tx.execute`
                IF ${mapping.AutoIndex} = 0 OR EXISTS (
                    SELECT [Value], [DisplayName], [IsActive]
                    FROM [EM_UnitOfMeasure_UNECE]
                    WHERE [AutoIndex] = ${mapping.AutoIndex}

                    EXCEPT

                    SELECT [Value], [DisplayName], [IsActive]
                    FROM [EM_UnitOfMeasure_UNECE] WITH (UPDLOCK, HOLDLOCK)
                    WHERE [Mapped] = ${mapping.Mapped}
                )
                BEGIN
                    UPDATE [EM_UnitOfMeasure_UNECE] WITH (UPDLOCK, HOLDLOCK)
                    SET [Mapped] = NULL,
                        [ModifiedDate] = GETDATE()
                    WHERE [Mapped] = ${mapping.Mapped};

                    INSERT INTO [EM_UnitOfMeasure_UNECE]
                        ([Mapped], [Value], [DisplayName], [IsActive], [CreatedDate], [ModifiedDate])
                    SELECT ${mapping.Mapped}, [Value], [DisplayName], [IsActive], GETDATE(), GETDATE()
                    FROM [EM_UnitOfMeasure_UNECE]
                    WHERE [AutoIndex] = ${mapping.AutoIndex}
                      AND [AutoIndex] <> 0;
                END;
            `;
        }

        return true;
    });
};

const getCurrencies = async () =>
    db.query`
        SELECT DISTINCT
            RTRIM([CURID]) AS [CurrencyLink],
            RTRIM([CURNAME]) AS [Description]
        FROM [CSCCD]
        WHERE NULLIF(RTRIM([CURID]), '') IS NOT NULL
    `;

const getEMCurrencyCodes = async () =>
    db.query`
        SELECT [AutoIndex], [Mapped], [DisplayName], [ModifiedDate]
        FROM [EM_CurrencyCode_ISO4217]
    `;

const updateEMCurrencyMapping = async (mappings) => {
    const validMappings = mappings
        .map((mapping) => ({
            ...mapping,
            AutoIndex: Number(mapping.AutoIndex) || 0,
            Mapped: String(mapping.Mapped ?? '').trim()
        }))
        .filter((mapping) => mapping.Mapped);

    return runInTransaction(async (tx) => {
        for (const mapping of validMappings) {
            await tx.execute`
                UPDATE [EM_CurrencyCode_ISO4217]
                SET [Mapped] = NULL,
                    [ModifiedDate] = GETDATE()
                WHERE RTRIM([Mapped]) = ${mapping.Mapped}
            `;
        }

        for (const mapping of validMappings.filter((item) => item.AutoIndex !== 0)) {
            await tx.execute`
                UPDATE [EM_CurrencyCode_ISO4217]
                SET [Mapped] = ${mapping.Mapped},
                    [ModifiedDate] = GETDATE()
                WHERE [AutoIndex] = ${mapping.AutoIndex}
            `;
        }

        return true;
    });
};

const getRtblCountries = async () =>
    db.query`
        SELECT [idCountry], [cCountryName]
        FROM [_rtblCountry]
    `;

const getEMCountryCodes = async () =>
    db.query`
        SELECT [AutoIndex], [Mapped_rtbl], [DisplayName], [IsActive], [ModifiedDate]
        FROM [EM_CountryCode]
    `;

const updateEMCountryMapping = async (mappings) =>
    runInTransaction(async (tx) => {
        for (const mapping of mappings) {
            await tx.execute`
                UPDATE [EM_CountryCode]
                SET [Mapped_rtbl] = 0,
                    [ModifiedDate] = GETDATE()
                WHERE [Mapped_rtbl] = ${mapping.Mapping}
            `;
        }

        for (const mapping of mappings.filter((item) => item.AutoIndex !== 0)) {
            await tx.execute`
                UPDATE [EM_CountryCode]
                SET [Mapped_rtbl] = ${mapping.Mapping},
                    [ModifiedDate] = GETDATE()
                WHERE [AutoIndex] = ${mapping.AutoIndex}
            `;
        }

        return true;
    });

const getTrCodes = async () =>
    db.query`
        SELECT [idTrCodes], [Description], [iModule]
        FROM [TrCodes]
    `;

const getExistingTransactions = async () =>
    db.query`
        SELECT [Id], [Type]
        FROM [EM_ExistingTransactions]
        WHERE [Id] IS NOT NULL
        ORDER BY [Type]
    `;

const getEMInvoiceTypeCodes = async () =>
    db.query`
        SELECT [AutoIndex], [Mapping], [DisplayName], [IsActive], [ModifiedDate]
        FROM [EM_InvoiceTypeCode]
    `;

const updateEMInvoiceTypeMapping = async (mappings) =>
    runInTransaction(async (tx) => {
        for (const mapping of mappings) {
            await tx.execute`
                UPDATE [EM_InvoiceTypeCode]
                SET [Mapping] = '',
                    [ModifiedDate] = GETDATE()
                WHERE [Mapping] = ${mapping.Mapping}
            `;
        }

        for (const mapping of mappings.filter((item) => item.AutoIndex !== 0)) {
            await tx.execute`
                UPDATE [EM_InvoiceTypeCode]
                SET [Mapping] = ${mapping.Mapping},
                    [ModifiedDate] = GETDATE()
                WHERE [AutoIndex] = ${mapping.AutoIndex}
            `;
        }

        return true;
    });

const getVat = async () =>
    db.queryStatement(
        `
        SELECT
            RTRIM([AUTHORITY]) AS [AUTHORITY],
            CAST([CLASS] AS NVARCHAR(50)) AS [CLASS],
            RTRIM([DESC]) AS [DESC]
        FROM [TXCLASS]
        WHERE RTRIM([AUTHORITY]) IN (${VAT_AUTHORITIES.map((_, index) => `@p${index}`).join(", ")})
          AND [CLASSTYPE] = 1
          AND [CLASSAXIS] = 1
    `,
        VAT_AUTHORITIES
    );

const getEMVat = async () =>
    db.query`
        SELECT [AutoIndex], [AUTHORITY], [Mapped], [Value], [DisplayName], [Description], [IsActive], [CreatedDate], [ModifiedDate]
        FROM [EM_VATCategoryCode]
    `;

const updateEMVatMapping = async (mappings) => {
    const changes = mappings.map(mapping => ({
        AutoIndex: Number(mapping.AutoIndex),
        AUTHORITY: String(mapping.AUTHORITY ?? DEFAULT_VAT_AUTHORITY).trim(),
        Mapped: String(mapping.Mapped ?? '').trim()
    })).filter(row => row.AUTHORITY && row.Mapped)
        .sort((a, b) => a.AUTHORITY.localeCompare(b.AUTHORITY) || a.Mapped.localeCompare(b.Mapped));

    return runInTransaction(async (tx) => {
        for (const { AutoIndex, AUTHORITY, Mapped } of changes) {
            if (!Number.isInteger(AutoIndex) || AutoIndex < 0) throw new Error('Invalid VAT category.');

            const current = await tx.query`
                SELECT [AutoIndex], [Value]
                FROM [EM_VATCategoryCode] WITH (UPDLOCK, HOLDLOCK)
                WHERE RTRIM([AUTHORITY]) = ${AUTHORITY}
                  AND RTRIM(CAST([Mapped] AS NVARCHAR(50))) = ${Mapped}
                ORDER BY [AutoIndex]
            `;
            let retained;
            if (AutoIndex !== 0) {
                const [selected] = await tx.query`
                    SELECT [Value] FROM [EM_VATCategoryCode] WITH (HOLDLOCK)
                    WHERE [AutoIndex] = ${AutoIndex}
                `;
                const code = String(selected?.Value ?? '').trim();
                if (!code) throw new Error('The selected VAT category was not found.');
                retained = current.find(row => String(row.Value ?? '').trim() === code);
            }

            if (current.length > (retained ? 1 : 0)) {
                await tx.execute`
                    UPDATE [EM_VATCategoryCode]
                    SET [Mapped] = 0, [ModifiedDate] = GETDATE()
                    WHERE RTRIM([AUTHORITY]) = ${AUTHORITY}
                      AND RTRIM(CAST([Mapped] AS NVARCHAR(50))) = ${Mapped}
                      AND [AutoIndex] <> ${retained?.AutoIndex ?? 0}
                `;
            }

            // Copy the category, never move the selected row from another authority or class.
            if (AutoIndex !== 0 && !retained) {
                await tx.execute`
                    INSERT INTO [EM_VATCategoryCode]
                        ([AUTHORITY], [Mapped], [Value], [DisplayName], [Description], [IsActive], [CreatedDate], [ModifiedDate])
                    SELECT ${AUTHORITY}, ${Mapped}, [Value], [DisplayName], [Description], [IsActive], GETDATE(), GETDATE()
                    FROM [EM_VATCategoryCode]
                    WHERE [AutoIndex] = ${AutoIndex}
                `;
            }
        }

        return true;
    });
};

const getAutoSendConfig = async () => {
    const rows = await db.query`
        SELECT TOP (1) [autosend]
        FROM [E_config]
    `;

    return rows[0] || null;
};

const updateAutoSendConfig = async (autosend) => {
    await db.execute`
        UPDATE [E_config]
        SET [autosend] = ${autosend}
    `;

    return getAutoSendConfig();
};

const getSendValidationConfig = async () => {
    const rows = await db.query`
        SELECT TOP (1) [Ref]
        FROM [E_config]
        ORDER BY [id]
    `;

    return rows[0] || null;
};


module.exports = {
    getMasterToggle,
      getAutoSendConfig,
    updateAutoSendConfig,
    getSendValidationConfig,
    updateMasterToggle,
    getSellerDetails,
    getSellerDetailsByOrgId,
    getSellerExtraDetailsByOrgId,
    getSellerDropdownOptions,
    updateSellerDetails,
    upsertSellerExtraDetails,
    getBuyerRows,
    getBuyerCoreById,
    getBuyerExtraById,
    getBuyerDropdownOptions,
    updateBuyerCore,
    upsertBuyerExtra, 
    getBtblStates,
    getEMStates,
    updateEMStateMapping,
    getVat,
    getEMVat,
    updateEMVatMapping,
    getUnits,
    getEMUnits,
    updateEMUnitMapping,
    getCurrencies,
    getEMCurrencyCodes,
    updateEMCurrencyMapping,
    getRtblCountries,
    getEMCountryCodes,
    updateEMCountryMapping,
    getTrCodes,
    getExistingTransactions,
    getEMInvoiceTypeCodes,
    updateEMInvoiceTypeMapping
};
 
