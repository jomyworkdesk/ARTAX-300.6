const db = require("../db");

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
            CO.PHONE AS [seller_contact_phone],
            CS.ContactEmail AS [seller_contact_email]
        FROM [dbo].[CSCOM] CO
        LEFT JOIN [dbo].[E_Seller] CS ON CO.ORGID = CS.OrgID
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
            CO.PHONE AS [seller_contact_phone],
            CS.ContactEmail AS [seller_contact_email]
        FROM [dbo].[CSCOM] CO
        LEFT JOIN [dbo].[E_Seller] CS ON CO.ORGID = CS.OrgID
        WHERE CO.[ORGID] = ${orgId}
    `;

    return rows[0] || null;
};

const getSellerExtraDetailsByOrgId = async (orgId) => {
    const rows = await db.query`
        SELECT TOP (1)
            [OrgID],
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
            [PassportIssuingCountry],
            [ContactEmail]
        FROM [dbo].[E_Seller]
        WHERE [OrgID] = ${orgId}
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
                [PassportIssuingCountry] = ${passportIssuingCountryCode},
                [ContactEmail] = ${contactEmail}
            WHERE [OrgID] = ${orgId}
        `;
    } else {
        await db.execute`
            INSERT INTO [dbo].[E_Seller] (
                [OrgID],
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
                [PassportIssuingCountry],
                [ContactEmail]
            )
            VALUES (
                ${orgId},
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
                ${passportIssuingCountryCode},
                ${contactEmail}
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
        SELECT TOP (1)
            [ID],
            [IDCUST],
            [ElectronicAddress],
            [ElectronicAddressID],
            [BuyerIdentifier],
            [SchemeID],
            [LegalRegistrationID],
            [LegalSchemeID],
            [VATIdentifier],
            [CountrySubdivision],
            [CountryCode],
            [LegalRegistrationType],
            [TradeLicense],
            [EmiratesID],
            [PassportNo],
            [CabinetDecision],
            [AuthorityName],
            [PassportIssuingCountry]
        FROM [dbo].[E_Buyer]
        WHERE [IDCUST] = ${idCust}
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
    const existing = await getBuyerExtraById(idCust);

    if (existing) {
        await db.execute`
            UPDATE [dbo].[E_Buyer]
            SET [ElectronicAddress] = ${electronicAddress},
                [ElectronicAddressID] = ${electronicSchemeIdentifier},
                [BuyerIdentifier] = ${buyerIdentifier},
                [SchemeID] = ${schemeIdentifier},
                [LegalRegistrationID] = ${legalRegistrationIdentifier},
                [LegalSchemeID] = ${legalSchemeIdentifier},
                [VATIdentifier] = ${vatIdentifier},
                [CountrySubdivision] = ${countrySubdivision},
                [CountryCode] = ${countryCode},
                [LegalRegistrationType] = ${legalRegistrationType},
                [TradeLicense] = ${commercialTradeLicense},
                [EmiratesID] = ${emiratesId},
                [PassportNo] = ${passport},
                [CabinetDecision] = ${cabinetDecision},
                [AuthorityName] = ${authorityName},
                [PassportIssuingCountry] = ${passportIssuingCountryCode}
            WHERE [IDCUST] = ${idCust}
        `;
    } else {
        await db.execute`
            INSERT INTO [dbo].[E_Buyer] (
                [ID],
                [IDCUST],
                [ElectronicAddress],
                [ElectronicAddressID],
                [BuyerIdentifier],
                [SchemeID],
                [LegalRegistrationID],
                [LegalSchemeID],
                [VATIdentifier],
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
                CONVERT(VARCHAR(50), NEWID()),
                ${idCust},
                ${electronicAddress},
                ${electronicSchemeIdentifier},
                ${buyerIdentifier},
                ${schemeIdentifier},
                ${legalRegistrationIdentifier},
                ${legalSchemeIdentifier},
                ${vatIdentifier},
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
        SELECT [UNIT] AS [idUnits], [UNIT] AS [cUnitDescription]
        FROM [ICUCOD]
    `;

const getEMUnits = async () =>
    db.query`
        SELECT [AutoIndex], [Mapped], [Value], [DisplayName], [IsActive], [CreatedDate]
        FROM [EM_UnitOfMeasure_UNECE]
    `;

const updateEMUnitMapping = async (mappings) => {
    const validMappings = mappings.filter((mapping) =>
        mapping.Mapped !== undefined &&
        mapping.Mapped !== null &&
        `${mapping.Mapped}`.trim() !== ""
    );

    return runInTransaction(async (tx) => {
        for (const mapping of validMappings) {
            await tx.execute`
                UPDATE [EM_UnitOfMeasure_UNECE]
                SET [Mapped] = ''
                WHERE [Mapped] = ${mapping.Mapped}
            `;
        }

        for (const mapping of validMappings.filter((item) => item.AutoIndex !== 0)) {
            await tx.execute`
                UPDATE [EM_UnitOfMeasure_UNECE]
                SET [Mapped] = ${String(mapping.Mapped)}
                WHERE [AutoIndex] = ${mapping.AutoIndex}
            `;
        }

        return true;
    });
};

const getCurrencies = async () =>
    db.query`
        SELECT CURID as  [CurrencyLink], CURNAME as [Description]
        FROM [CSCCD]
    `;

const getEMCurrencyCodes = async () =>
    db.query`
        SELECT [AutoIndex], [Mapped], [DisplayName], [ModifiedDate]
        FROM [EM_CurrencyCode_ISO4217]
    `;

const updateEMCurrencyMapping = async (mappings) =>
    runInTransaction(async (tx) => {
        for (const mapping of mappings) {
            await tx.execute`
                UPDATE [EM_CurrencyCode_ISO4217]
                SET [Mapped] = 0,
                    [ModifiedDate] = GETDATE()
                WHERE [Mapped] = ${mapping.Mapped}
            `;
        }

        for (const mapping of mappings.filter((item) => item.AutoIndex !== 0)) {
            await tx.execute`
                UPDATE [EM_CurrencyCode_ISO4217]
                SET [Mapped] = ${mapping.Mapped},
                    [ModifiedDate] = GETDATE()
                WHERE [AutoIndex] = ${mapping.AutoIndex}
            `;
        }

        return true;
    });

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
    db.query`
        SELECT [idTaxRate], [Description], [TaxRate]
        FROM [TaxRate]
    `;

const getEMVat = async () =>
    db.query`
        SELECT [AutoIndex], [Mapped], [DisplayName], [Description], [ModifiedDate]
        FROM [EM_VATCategoryCode]
    `;

const updateEMVatMapping = async (mappings) => {
    const validMappings = mappings.filter((mapping) =>
        Number.isInteger(mapping.Mapped)
    );

    return runInTransaction(async (tx) => {
        for (const mapping of validMappings) {
            await tx.execute`
                UPDATE [EM_VATCategoryCode]
                SET [Mapped] = 0
                WHERE [Mapped] = ${mapping.Mapped}
            `;
        }

        for (const mapping of validMappings.filter((item) => item.AutoIndex !== 0)) {
            await tx.execute`
                UPDATE [EM_VATCategoryCode]
                SET [Mapped] = ${mapping.Mapped}
                WHERE [AutoIndex] = ${mapping.AutoIndex}
            `;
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
 
