const configureRepo = require('../repositories/configureRepository');

const joinLabelParts = (...parts) => parts
    .filter(part => part !== null && part !== undefined && `${part}`.trim() !== '')
    .join('-');

const getMasters = async () => {
    const stateMaster = await configureRepo.getMasterToggle('State Master');
    const countryMaster = await configureRepo.getMasterToggle('Country Master');
    const paymentMaster = await configureRepo.getMasterToggle('Payment Master');
    const generalLedgerMaster = await configureRepo.getMasterToggle('General Ledger Type Master');
    const accountReceivableMaster = await configureRepo.getMasterToggle('Account Receivable Type Master');
    const accountPayableMaster = await configureRepo.getMasterToggle('Account Payable Type Master');
    const otherInvoiceTypeMaster = await configureRepo.getMasterToggle('Other Invoice Type Master');
    const invoiceTransactionMaster = await configureRepo.getMasterToggle('Invoice Transaction Master');
    const currencyMaster = await configureRepo.getMasterToggle('Currency Master');
    const unitMaster = await configureRepo.getMasterToggle('Unit Master');
    const vatMaster = await configureRepo.getMasterToggle('Vat Master');

    return {
        stateMaster: stateMaster?.IsActive || false,
        countryMaster: countryMaster?.IsActive || false,
        paymentMaster: paymentMaster?.IsActive || false,
        generalLedgerMaster: generalLedgerMaster?.IsActive || false,
        accountReceivableMaster: accountReceivableMaster?.IsActive || false,
        accountPayableMaster: accountPayableMaster?.IsActive || false,
        otherInvoiceTypeMaster: otherInvoiceTypeMaster?.IsActive || false,
        invoiceTransactionMaster: invoiceTransactionMaster?.IsActive || false,
        currencyMaster: currencyMaster?.IsActive || false,
        unitMaster: unitMaster?.IsActive || false,
        vatMaster: vatMaster?.IsActive || false
    };
};

const updateMaster = async (type, isActive) => {
    return await configureRepo.updateMasterToggle(type, isActive);
};

const cleanText = (value) => value?.trim?.() || "";
const cleanNullableText = (value) => {
    const text = value?.trim?.() || "";
    return text || null;
};
const cleanNullableValue = (value) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    return value;
};

const mapSellerOptions = (options = {}) =>
    Object.fromEntries(
        Object.entries(options).map(([key, rows]) => [
            key,
            rows.map((row) => ({
                value: row.Value,
                label: row.DisplayName
            }))
        ])
    );

const mapSellerRow = (row, extra = {}) => ({
    orgId: row?.ORGID ?? extra?.OrgID ?? null,
    sellerName: row?.CONAME || "",
    tradingName: row?.LEGALNAME || "",
    addressLine1: row?.ADDR01 || "",
    addressLine2: row?.ADDR02 || "",
    addressLine3: row?.ADDR03 || "",
    city: row?.CITY || "",
    postCode: row?.POSTAL || "",
    contactNumber: row?.PHONE || "",
    contactPoint: row?.CONTACT || "",
    vatIdentifier: row?.TAXNBR || "",
    electronicAddress: extra?.ElectronicAddress || "",
    electronicSchemeIdentifier: extra?.ElectronicSchemeID ?? null,
    sellerIdentifier: extra?.SellerIdentifier || "",
    schemeIdentifier: extra?.SchemeID ?? null,
    legalRegistrationIdentifier: extra?.LegalRegistrationID || "",
    legalSchemeIdentifier: extra?.LegalSchemeID ?? null,
    vatSchemeCode: extra?.VATSchemeCode || "",
    countrySubdivision: extra?.CountrySubdivision ?? null,
    countryCode: extra?.CountryCode ?? null,
    legalRegistrationType: extra?.LegalRegistrationType ?? null,
    commercialTradeLicense: extra?.TradeLicense || "",
    emiratesId: extra?.EmiratesID || "",
    passport: extra?.PassportNo || "",
    cabinetDecision: extra?.CabinetDecision || "",
    authorityName: extra?.AuthorityName || "",
    passportIssuingCountryCode: extra?.PassportIssuingCountry ?? null,
    contactEmail: extra?.ContactEmail || ""
});

const getSellerDetails = async () => {
    const seller = await configureRepo.getSellerDetails();
    const extra = seller
        ? await configureRepo.getSellerExtraDetailsByOrgId(seller.ORGID)
        : null;
    const options = await configureRepo.getSellerDropdownOptions();

    return {
        seller: seller ? mapSellerRow(seller, extra) : null,
        options: mapSellerOptions(options)
    };
};

const updateSellerDetails = async (payload) => {
    const orgId = payload?.orgId;

    await configureRepo.updateSellerDetails({
        orgId,
        coname: cleanText(payload?.sellerName),
        legalName: cleanText(payload?.tradingName),
        addr01: cleanText(payload?.addressLine1),
        addr02: cleanText(payload?.addressLine2),
        addr03: cleanText(payload?.addressLine3),
        city: cleanText(payload?.city),
        postal: cleanText(payload?.postCode),
        phone: cleanText(payload?.contactNumber),
        contact: cleanText(payload?.contactPoint),
        taxNbr: cleanText(payload?.vatIdentifier)
    });

    const extra = await configureRepo.upsertSellerExtraDetails({
        orgId,
        electronicAddress: cleanNullableText(payload?.electronicAddress),
        electronicSchemeIdentifier: cleanNullableValue(payload?.electronicSchemeIdentifier),
        sellerIdentifier: cleanNullableText(payload?.sellerIdentifier),
        schemeIdentifier: cleanNullableValue(payload?.schemeIdentifier),
        legalRegistrationIdentifier: cleanNullableText(payload?.legalRegistrationIdentifier),
        legalSchemeIdentifier: cleanNullableValue(payload?.legalSchemeIdentifier),
        vatSchemeCode: cleanNullableText(payload?.vatSchemeCode),
        countrySubdivision: cleanNullableValue(payload?.countrySubdivision),
        countryCode: cleanNullableValue(payload?.countryCode),
        legalRegistrationType: cleanNullableValue(payload?.legalRegistrationType),
        commercialTradeLicense: cleanNullableText(payload?.commercialTradeLicense),
        emiratesId: cleanNullableText(payload?.emiratesId),
        passport: cleanNullableText(payload?.passport),
        cabinetDecision: cleanNullableText(payload?.cabinetDecision),
        authorityName: cleanNullableText(payload?.authorityName),
        passportIssuingCountryCode: cleanNullableValue(payload?.passportIssuingCountryCode),
        contactEmail: cleanNullableText(payload?.contactEmail)
    });
    const seller = await configureRepo.getSellerDetailsByOrgId(orgId);
    const options = await configureRepo.getSellerDropdownOptions();

    return {
        seller: seller ? mapSellerRow(seller, extra) : null,
        options: mapSellerOptions(options)
    };
};

const mapBuyerOptions = (options = {}) =>
    Object.fromEntries(
        Object.entries(options).map(([key, rows]) => [
            key,
            rows.map((row) => ({
                value: row.Value,
                label: row.DisplayName
            }))
        ])
    );

const mapBuyerRow = (row, extra = {}) => ({
    id: row?.IDCUST ?? extra?.IDCUST ?? null,
    idCust: row?.IDCUST ?? extra?.IDCUST ?? null,
    buyerName: row?.TEXTSNAM || "",
    tradingName: row?.NAMECUST || "",
    addressLine1: row?.TEXTSTRE1 || "",
    addressLine2: row?.TEXTSTRE2 || "",
    addressLine3: row?.TEXTSTRE3 || "",
    city: row?.NAMECITY || "",
    postCode: row?.CODEPSTL || "",
    contactPoint: row?.NAMECTAC || "",
    contactNumber: row?.TEXTPHON1 || "",
    contactEmail: row?.EMAIL1 || "",
    electronicAddress: extra?.ElectronicAddress || "",
    electronicSchemeIdentifier: extra?.ElectronicAddressID ?? null,
    buyerIdentifier: extra?.BuyerIdentifier || "",
    schemeIdentifier: extra?.SchemeID ?? null,
    legalRegistrationIdentifier: extra?.LegalRegistrationID || "",
    legalSchemeIdentifier: extra?.LegalSchemeID ?? null,
    vatIdentifier: extra?.VATIdentifier || "",
    countrySubdivision: extra?.CountrySubdivision ?? null,
    countryCode: extra?.CountryCode ?? null,
    legalRegistrationType: extra?.LegalRegistrationType ?? null,
    commercialTradeLicense: extra?.TradeLicense || "",
    emiratesId: extra?.EmiratesID || "",
    passport: extra?.PassportNo || "",
    cabinetDecision: extra?.CabinetDecision || "",
    authorityName: extra?.AuthorityName || "",
    passportIssuingCountryCode: extra?.PassportIssuingCountry ?? null
});

const getBuyers = async () => {
    const rows = await configureRepo.getBuyerRows();

    return rows.map((row) => ({
        id: row.IDCUST,
        idCust: row.IDCUST,
        buyerName: row.TEXTSNAM || row.NAMECUST || "",
        tradingName: row.NAMECUST || "",
        city: row.NAMECITY || "",
        contactPoint: row.NAMECTAC || "",
        contactNumber: row.TEXTPHON1 || "",
        nameCust: row.NAMECUST || "",
        nameCity: row.NAMECITY || "",
        nameCtac: row.NAMECTAC || "",
        textPhon1: row.TEXTPHON1 || ""
    }));
};

const getBuyerDetails = async (idCust) => {
    const buyer = await configureRepo.getBuyerCoreById(idCust);
    const extra = buyer
        ? await configureRepo.getBuyerExtraById(buyer.IDCUST)
        : null;
    const options = await configureRepo.getBuyerDropdownOptions();

    return {
        buyer: buyer ? mapBuyerRow(buyer, extra) : null,
        options: mapBuyerOptions(options)
    };
};

const updateBuyerDetails = async (payload) => {
    const idCust = payload?.idCust || payload?.id;

    await configureRepo.updateBuyerCore({
        idCust,
        buyerName: cleanText(payload?.buyerName),
        tradingName: cleanText(payload?.tradingName),
        addressLine1: cleanText(payload?.addressLine1),
        addressLine2: cleanText(payload?.addressLine2),
        addressLine3: cleanText(payload?.addressLine3),
        city: cleanText(payload?.city),
        postCode: cleanText(payload?.postCode),
        contactPoint: cleanText(payload?.contactPoint),
        contactNumber: cleanText(payload?.contactNumber),
        contactEmail: cleanText(payload?.contactEmail)
    });

    const extra = await configureRepo.upsertBuyerExtra({
        idCust,
        electronicAddress: cleanNullableText(payload?.electronicAddress),
        electronicSchemeIdentifier: cleanNullableValue(payload?.electronicSchemeIdentifier),
        buyerIdentifier: cleanNullableText(payload?.buyerIdentifier),
        schemeIdentifier: cleanNullableValue(payload?.schemeIdentifier),
        legalRegistrationIdentifier: cleanNullableText(payload?.legalRegistrationIdentifier),
        legalSchemeIdentifier: cleanNullableValue(payload?.legalSchemeIdentifier),
        vatIdentifier: cleanNullableText(payload?.vatIdentifier),
        countrySubdivision: cleanNullableValue(payload?.countrySubdivision),
        countryCode: cleanNullableValue(payload?.countryCode),
        legalRegistrationType: cleanNullableValue(payload?.legalRegistrationType),
        commercialTradeLicense: cleanNullableText(payload?.commercialTradeLicense),
        emiratesId: cleanNullableText(payload?.emiratesId),
        passport: cleanNullableText(payload?.passport),
        cabinetDecision: cleanNullableText(payload?.cabinetDecision),
        authorityName: cleanNullableText(payload?.authorityName),
        passportIssuingCountryCode: cleanNullableValue(payload?.passportIssuingCountryCode)
    });
    const buyer = await configureRepo.getBuyerCoreById(idCust);
    const options = await configureRepo.getBuyerDropdownOptions();

    return {
        buyer: buyer ? mapBuyerRow(buyer, extra) : null,
        options: mapBuyerOptions(options)
    };
};

const getStateMapping = async () => {
    const btblStates = await configureRepo.getBtblStates();
    const emStates = await configureRepo.getEMStates();

    // Map the combined data
    const tableData = btblStates.map(state => {
        const mapping = emStates.find(em => em.Mapping === state.idState);
        return {
            slNo: state.idState,
            id: state.idState,
            description: state.cStateDescription,
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? mapping.DisplayName : null
        };
    });

    const unmappedDropdownOptions = emStates
        .filter(em => (!em.Mapping || em.Mapping === 0) && em.AutoIndex !== 0)
        .map(em => ({
            AutoIndex: em.AutoIndex,
            DisplayName: em.DisplayName
        }));

    return {
        tableData,
        dropdownOptions: unmappedDropdownOptions,
        allEMStates: emStates
    };
};

const updateStateMapping = async (mappings) => {
    return await configureRepo.updateEMStateMapping(mappings);
};

const getUnitMapping = async () => {
    const units = await configureRepo.getUnits();
    const emUnits = await configureRepo.getEMUnits();

    const tableData = units.map(unit => {
        const unitId = String(unit.idUnits ?? "");
        const mapping = emUnits.find(em => String(em.Mapped ?? "") === unitId);
        return {
            slNo: unitId,
            id: unitId,
            description: unit.cUnitDescription,
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? mapping.DisplayName : null
        };
    });

    const unmappedDropdownOptions = emUnits
        .filter(em => (!em.Mapped || em.Mapped === 0 || em.Mapped === "0") && em.AutoIndex !== 0)
        .map(em => ({
            AutoIndex: em.AutoIndex,
            DisplayName: em.DisplayName
        }));

    return {
        tableData,
        dropdownOptions: unmappedDropdownOptions,
        allEMUnits: emUnits
    };
};

const updateUnitMapping = async (mappings) => {
    return await configureRepo.updateEMUnitMapping(mappings);
};

const getCurrencyMapping = async () => {
    const currencies = await configureRepo.getCurrencies();
    const emCurrencies = await configureRepo.getEMCurrencyCodes();

    const tableData = currencies.map(currency => {
        const currencyLink = currency.CurrencyLink === null || currency.CurrencyLink === undefined
            ? ""
            : String(currency.CurrencyLink);
        const mapping = emCurrencies.find(em => String(em.Mapped ?? "") === currencyLink);
        return {
            slNo: currency.CurrencyLink,
            id: currency.CurrencyLink,
            description: currency.Description,
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? mapping.DisplayName : null
        };
    });

    const unmappedDropdownOptions = emCurrencies
        .filter(em => (!em.Mapped || em.Mapped === 0 || em.Mapped === "0") && em.AutoIndex !== 0)
        .map(em => ({
            AutoIndex: em.AutoIndex,
            DisplayName: em.DisplayName
        }));

    return {
        tableData,
        dropdownOptions: unmappedDropdownOptions,
        allEMCurrencies: emCurrencies
    };
};

const updateCurrencyMapping = async (mappings) => {
    return await configureRepo.updateEMCurrencyMapping(mappings);
};

const getCountryMapping = async () => {
    const countries = await configureRepo.getRtblCountries();
    const emCountries = await configureRepo.getEMCountryCodes();

    const tableData = countries.map(country => {
        const mapping = emCountries.find(em => em.Mapped_rtbl === country.idCountry);
        return {
            slNo: country.idCountry,
            id: country.idCountry,
            description: country.cCountryName,
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? mapping.DisplayName : null
        };
    });

    const unmappedDropdownOptions = emCountries
        .filter(em => (!em.Mapped_rtbl || em.Mapped_rtbl === 0) && em.AutoIndex !== 0)
        .map(em => ({
            AutoIndex: em.AutoIndex,
            DisplayName: em.DisplayName
        }));

    return {
        tableData,
        dropdownOptions: unmappedDropdownOptions,
        allEMCountries: emCountries
    };
};

const updateCountryMapping = async (mappings) => {
    return await configureRepo.updateEMCountryMapping(mappings);
};

const getInvoiceTypeMapping = async () => {
    const trCodes = await configureRepo.getTrCodes();
    const emInvoiceTypes = await configureRepo.getEMInvoiceTypeCodes();

    const tableData = trCodes.map((trCode, index) => {
        const mapping = emInvoiceTypes.find(em => em.Mapping == trCode.idTrCodes);
        return {
            slNo: index + 1,
            id: trCode.idTrCodes,
            description: trCode.Description,
            iModule: trCode.iModule,
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? mapping.DisplayName : null
        };
    });

    const unmappedDropdownOptions = emInvoiceTypes
        .filter(em => !em.Mapping && em.AutoIndex !== 0)
        .map(em => ({
            AutoIndex: em.AutoIndex,
            DisplayName: em.DisplayName
        }));

    return {
        tableData,
        dropdownOptions: unmappedDropdownOptions,
        allEMInvoiceTypes: emInvoiceTypes
    };
};

const updateInvoiceTypeMapping = async (mappings) => {
    return await configureRepo.updateEMInvoiceTypeMapping(mappings);
};

const getAccountReceivableMapping = async () => {
    const existingTransactions = await configureRepo.getExistingTransactions();
    const emInvoiceTypes = await configureRepo.getEMInvoiceTypeCodes();

    const tableData = existingTransactions.map((transaction, index) => {
        const transactionId = transaction.Id === null || transaction.Id === undefined
            ? ""
            : String(transaction.Id);
        const mapping = emInvoiceTypes.find(em => String(em.Mapping ?? "") === transactionId);

        return {
            slNo: index + 1,
            id: transaction.Id,
            description: transaction.Type,
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? mapping.DisplayName : null
        };
    });

    const unmappedDropdownOptions = emInvoiceTypes
        .filter(em => !em.Mapping && em.AutoIndex !== 0)
        .map(em => ({
            AutoIndex: em.AutoIndex,
            DisplayName: em.DisplayName
        }));

    return {
        tableData,
        dropdownOptions: unmappedDropdownOptions,
        allEMAccountReceivableTypes: emInvoiceTypes
    };
};

const updateAccountReceivableMapping = async (mappings) => {
    return await configureRepo.updateEMInvoiceTypeMapping(mappings);
};

const getVatMapping = async () => {
    const vat = await configureRepo.getVat();
    const emVat = await configureRepo.getEMVat();

    const tableData = vat.map(v => {
        const mapping = emVat.find(em => em.Mapped === v.idTaxRate);
        return {
            slNo: v.idTaxRate,
            id: v.idTaxRate,
            description: joinLabelParts(v.Description, v.TaxRate),
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? joinLabelParts(mapping.DisplayName, mapping.Description) : null
        };
    });

    const unmappedDropdownOptions = emVat
        .filter(em => (!em.Mapped || em.Mapped === 0) && em.AutoIndex !== 0)
        .map(em => ({
            AutoIndex: em.AutoIndex,
            DisplayName: joinLabelParts(em.DisplayName, em.Description)
        }));

    return {
        tableData,
        dropdownOptions: unmappedDropdownOptions,
        allEMVat: emVat.map(em => ({
            ...em,
            DisplayName: joinLabelParts(em.DisplayName, em.Description)
        }))
    };
};

const updateVatMapping = async (mappings) => {
    return await configureRepo.updateEMVatMapping(mappings);
};

const normalizeAutoSendValue = (value) => {
    const numericValue = Number(value);
    if (numericValue === 1 || numericValue === 2) return numericValue;

    if (value === true || String(value).toLowerCase() === 'true') return 1;
    if (value === false || String(value).toLowerCase() === 'false') return 2;

    throw new Error('Autosend must be 1 or 2');
};

const getAutoSend = async () => {
    const config = await configureRepo.getAutoSendConfig();
    const autosend = normalizeAutoSendValue(config?.autosend ?? 2);

    return {
        autosend,
        autoSendOn: autosend === 1
    };
};

const updateAutoSend = async (value) => {
    const autosend = normalizeAutoSendValue(value);
    const config = await configureRepo.updateAutoSendConfig(autosend);
    const savedValue = normalizeAutoSendValue(config?.autosend ?? autosend);

    return {
        autosend: savedValue,
        autoSendOn: savedValue === 1
    };
};


module.exports = {
    getMasters,
      getAutoSend,
    updateAutoSend,
    updateMaster,
    getSellerDetails,
    updateSellerDetails,
    getBuyers,
    getBuyerDetails,
    updateBuyerDetails,
    getStateMapping,
    updateStateMapping,
    getCountryMapping,
    updateCountryMapping,
    getInvoiceTypeMapping,
    updateInvoiceTypeMapping,
    getAccountReceivableMapping,
    updateAccountReceivableMapping,
    getUnitMapping,
    updateUnitMapping,
    getCurrencyMapping,
    updateCurrencyMapping,
    getVatMapping,
    updateVatMapping
};
