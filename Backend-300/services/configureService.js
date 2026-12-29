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
    const creditNoteReasonMaster = await configureRepo.getMasterToggle('Credit Note Reason Master');
    const electronicAddressSchemeMaster = await configureRepo.getMasterToggle('Electronic Address Scheme Master');
    const objectIdentifierMaster = await configureRepo.getMasterToggle('Object Identifier Master');
    const rcmTypeMaster = await configureRepo.getMasterToggle('Rcm Type Master');
    const exemptReasonMaster = await configureRepo.getMasterToggle('Exempt Reason Master');
    const chargesMaster = await configureRepo.getMasterToggle('Charges Master');
    const tddScopeMaster = await configureRepo.getMasterToggle('TDD Scope Master');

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
        vatMaster: vatMaster?.IsActive || false,
        creditNoteReasonMaster: creditNoteReasonMaster?.IsActive || false,
        electronicAddressSchemeMaster: electronicAddressSchemeMaster?.IsActive || false,
        objectIdentifierMaster: objectIdentifierMaster?.IsActive || false,
        rcmTypeMaster: rcmTypeMaster?.IsActive || false,
        exemptReasonMaster: exemptReasonMaster?.IsActive || false,
        chargesMaster: chargesMaster?.IsActive || false,
        tddScopeMaster: tddScopeMaster?.IsActive || false
    };
};

const updateMaster = async (type, isActive) => {
    return configureRepo.updateMasterToggle(type, isActive);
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

const sendValidationMessages = {
    A12: 'ARTAX Subscription Expired - Please renew your subscription to continue using ARTAX.',
    D12: 'ARTAX Document Limit Exceeded - Please upgrade your plan to continue.'
};

const getSendValidationStatus = async () => {
    const config = await configureRepo.getSendValidationConfig();
    const ref = String(config?.Ref || '').trim().toUpperCase();

    if (ref === 'J12') {
        return {
            canSend: true,
            message: 'Allowed'
        };
    }

    return {
        canSend: false,
        message: sendValidationMessages[ref] || 'Sending is not allowed'
    };
};

const ensureCanSend = async () => {
    const status = await getSendValidationStatus();
    if (!status.canSend) {
        const error = new Error(status.message);
        error.statusCode = 403;
        error.name = 'SendValidationError';
        throw error;
    }

    return status;
};

const cleanText = (value) => value?.trim?.() || '';
const cleanNullableText = (value) => {
    const text = value?.trim?.() || '';
    return text || null;
};
const cleanNullableValue = (value) => {
    if (value === undefined || value === null || value === '') {
        return null;
    }

    return value;
};

const legalRegistrationTypeValues = {
    TL: 'Commercial/Trade license',
    EID: 'Emirates ID',
    PAS: 'Passport',
    CD: 'Cabinet Decision'
};

const getLegalRegistrationTypeCode = (value) => {
    const text = `${value || ''}`.toLowerCase();

    if (text.includes('trade') || text.includes('license') || text.includes('tl')) return 'TL';
    if (text.includes('emirates') || text.includes('eid')) return 'EID';
    if (text.includes('passport') || text.includes('pas')) return 'PAS';
    if (text.includes('cabinet') || text.includes('decision') || text.includes('cd')) return 'CD';

    return '';
};

const normalizeLegalRegistrationTypeValue = (value) => {
    if (value === undefined || value === null || value === '') return null;
    return getLegalRegistrationTypeCode(value) || value;
};

const mapDropdownOptions = (options = {}) =>
    Object.fromEntries(
        Object.entries(options).map(([key, rows]) => [
            key,
            rows.map((row) => {
                if (key === 'legalRegistrationTypes') {
                    const value = normalizeLegalRegistrationTypeValue(row.Value || row.DisplayName);
                    return {
                        value,
                        label: legalRegistrationTypeValues[value] || row.DisplayName || row.Value
                    };
                }

                return {
                    value: row.Value,
                    label: row.DisplayName
                };
            })
        ])
    );

const mapSellerRow = (row, extra = {}) => ({
    orgId: row?.ORGID ?? extra?.OrgID ?? null,
    sellerName: row?.CONAME || '',
    tradingName: row?.LEGALNAME || '',
    addressLine1: row?.ADDR01 || '',
    addressLine2: row?.ADDR02 || '',
    addressLine3: row?.ADDR03 || '',
    city: row?.CITY || '',
    postCode: row?.POSTAL || '',
    contactNumber: row?.PHONE || '',
    contactPoint: row?.CONTACT || '',
    vatIdentifier: row?.TAXNBR || '',
    electronicAddress: extra?.ElectronicAddress || '',
    electronicSchemeIdentifier: extra?.ElectronicSchemeID ?? null,
    sellerIdentifier: extra?.SellerIdentifier || '',
    schemeIdentifier: extra?.SchemeID ?? null,
    legalRegistrationIdentifier: extra?.LegalRegistrationID || '',
    legalSchemeIdentifier: extra?.LegalSchemeID ?? null,
    vatSchemeCode: extra?.VATSchemeCode || '',
    countrySubdivision: extra?.CountrySubdivision ?? null,
    countryCode: extra?.CountryCode ?? null,
    legalRegistrationType: normalizeLegalRegistrationTypeValue(extra?.LegalRegistrationType),
    commercialTradeLicense: extra?.TradeLicense || '',
    emiratesId: extra?.EmiratesID || '',
    passport: extra?.PassportNo || '',
    cabinetDecision: extra?.CabinetDecision || '',
    authorityName: extra?.AuthorityName || '',
    passportIssuingCountryCode: extra?.PassportIssuingCountry ?? null,
    contactEmail: extra?.ContactEmail || ''
});

const getSellerDetails = async () => {
    const seller = await configureRepo.getSellerDetails();
    const extra = seller
        ? await configureRepo.getSellerExtraDetailsByOrgId(seller.ORGID)
        : null;
    const options = await configureRepo.getSellerDropdownOptions();

    return {
        seller: seller ? mapSellerRow(seller, extra) : null,
        options: mapDropdownOptions(options)
    };
};

const saveSellerDetails = async (payload) => {
    const orgId = payload?.orgId;

    await configureRepo.updateSellerDetails({
        orgId,
        coname: cleanText(payload?.sellerName || payload?.name),
        legalName: cleanText(payload?.tradingName),
        addr01: cleanText(payload?.addressLine1),
        addr02: cleanText(payload?.addressLine2),
        addr03: cleanText(payload?.addressLine3),
        city: cleanText(payload?.city),
        postal: cleanText(payload?.postCode),
        phone: cleanText(payload?.contactNumber || payload?.phone),
        contact: cleanText(payload?.contactPoint),
        taxNbr: cleanText(payload?.vatIdentifier || payload?.vatId)
    });

    const extra = await configureRepo.upsertSellerExtraDetails({
        orgId,
        electronicAddress: cleanNullableText(payload?.electronicAddress),
        electronicSchemeIdentifier: cleanNullableValue(payload?.electronicSchemeIdentifier),
        sellerIdentifier: cleanNullableText(payload?.sellerIdentifier),
        schemeIdentifier: cleanNullableValue(payload?.schemeIdentifier),
        legalRegistrationIdentifier: cleanNullableText(payload?.legalRegistrationIdentifier || payload?.registrationId),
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
        contactEmail: cleanNullableText(payload?.contactEmail || payload?.email)
    });
    const seller = await configureRepo.getSellerDetailsByOrgId(orgId);
    const options = await configureRepo.getSellerDropdownOptions();

    return {
        seller: seller ? mapSellerRow(seller, extra) : null,
        options: mapDropdownOptions(options)
    };
};

const createSeller = async (payload) => saveSellerDetails(payload);

const mapBuyerRow = (row, extra = {}) => ({
    id: row?.IDCUST ?? extra?.IDCUST ?? null,
    idCust: row?.IDCUST ?? extra?.IDCUST ?? null,
    buyerName: row?.TEXTSNAM || '',
    tradingName: row?.NAMECUST || '',
    addressLine1: row?.TEXTSTRE1 || '',
    addressLine2: row?.TEXTSTRE2 || '',
    addressLine3: row?.TEXTSTRE3 || '',
    city: row?.NAMECITY || '',
    postCode: row?.CODEPSTL || '',
    contactPoint: row?.NAMECTAC || '',
    contactNumber: row?.TEXTPHON1 || '',
    contactEmail: row?.EMAIL1 || '',
    electronicAddress: extra?.ElectronicAddress || '',
    electronicSchemeIdentifier: extra?.ElectronicAddressID ?? null,
    buyerIdentifier: extra?.BuyerIdentifier || '',
    schemeIdentifier: extra?.SchemeID ?? null,
    legalRegistrationIdentifier: extra?.LegalRegistrationID || '',
    legalSchemeIdentifier: extra?.LegalSchemeID ?? null,
    vatIdentifier: extra?.VATIdentifier || '',
    countrySubdivision: extra?.CountrySubdivision ?? null,
    countryCode: extra?.CountryCode ?? null,
    legalRegistrationType: normalizeLegalRegistrationTypeValue(extra?.LegalRegistrationType),
    commercialTradeLicense: extra?.TradeLicense || '',
    emiratesId: extra?.EmiratesID || '',
    passport: extra?.PassportNo || '',
    cabinetDecision: extra?.CabinetDecision || '',
    authorityName: extra?.AuthorityName || '',
    passportIssuingCountryCode: extra?.PassportIssuingCountry ?? null
});

const getBuyers = async () => {
    const rows = await configureRepo.getBuyerRows();

    return rows.map((row) => ({
        id: row.IDCUST,
        idCust: row.IDCUST,
        buyerName: row.TEXTSNAM || row.NAMECUST || '',
        tradingName: row.NAMECUST || '',
        addressLine1: row.TEXTSTRE1 || '',
        addressLine2: row.TEXTSTRE2 || '',
        addressLine3: row.TEXTSTRE3 || '',
        city: row.NAMECITY || '',
        contactPoint: row.NAMECTAC || '',
        contactNumber: row.TEXTPHON1 || '',
        nameCust: row.NAMECUST || '',
        nameCity: row.NAMECITY || '',
        nameCtac: row.NAMECTAC || '',
        textPhon1: row.TEXTPHON1 || ''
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
        options: mapDropdownOptions(options)
    };
};

const updateBuyerDetails = async (payload) => {
    const idCust = payload?.idCust || payload?.id;

    await configureRepo.updateBuyerCore({
        idCust,
        buyerName: cleanText(payload?.buyerName || payload?.name),
        tradingName: cleanText(payload?.tradingName || payload?.buyerName || payload?.name),
        addressLine1: cleanText(payload?.addressLine1),
        addressLine2: cleanText(payload?.addressLine2),
        addressLine3: cleanText(payload?.addressLine3),
        city: cleanText(payload?.city),
        postCode: cleanText(payload?.postCode),
        contactPoint: cleanText(payload?.contactPoint),
        contactNumber: cleanText(payload?.contactNumber || payload?.phone),
        contactEmail: cleanText(payload?.contactEmail || payload?.email)
    });

    const extra = await configureRepo.upsertBuyerExtra({
        idCust,
        electronicAddress: cleanNullableText(payload?.electronicAddress),
        electronicSchemeIdentifier: cleanNullableValue(payload?.electronicSchemeIdentifier),
        buyerIdentifier: cleanNullableText(payload?.buyerIdentifier),
        schemeIdentifier: cleanNullableValue(payload?.schemeIdentifier),
        legalRegistrationIdentifier: cleanNullableText(payload?.legalRegistrationIdentifier || payload?.registrationId),
        legalSchemeIdentifier: cleanNullableValue(payload?.legalSchemeIdentifier),
        vatIdentifier: cleanNullableText(payload?.vatIdentifier || payload?.vatId),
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
        options: mapDropdownOptions(options)
    };
};

const createBuyer = async (payload) => updateBuyerDetails(payload);
const getBuyer = async (idCust) => getBuyerDetails(idCust);

const getStateMapping = async () => {
    const btblStates = await configureRepo.getBtblStates();
    const emStates = await configureRepo.getEMStates();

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
    return configureRepo.updateEMStateMapping(mappings);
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
    return configureRepo.updateEMCountryMapping(mappings);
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
    return configureRepo.updateEMInvoiceTypeMapping(mappings);
};

const getAccountReceivableMapping = async () => {
    const existingTransactions = await configureRepo.getExistingTransactions();
    const emInvoiceTypes = await configureRepo.getEMInvoiceTypeCodes();

    const tableData = existingTransactions.map((transaction, index) => {
        const transactionId = transaction.Id === null || transaction.Id === undefined
            ? ''
            : String(transaction.Id);
        const mapping = emInvoiceTypes.find(em => String(em.Mapping ?? '') === transactionId);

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
    return configureRepo.updateEMInvoiceTypeMapping(mappings);
};

const getUnitMapping = async () => {
    const units = await configureRepo.getUnits();
    const emUnits = await configureRepo.getEMUnits();

    const tableData = units.map(unit => {
        const unitId = String(unit.idUnits ?? '').trim();
        const mapping = emUnits.find(em => String(em.Mapped ?? '').trim() === unitId);
        return {
            slNo: unitId,
            id: unitId,
            description: unit.cUnitDescription,
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? mapping.DisplayName : null
        };
    });

    const dropdownOptionsByValue = new Map();
    for (const em of emUnits) {
        const value = String(em.Value ?? '').trim();
        if (!value || em.AutoIndex === 0) continue;

        const existing = dropdownOptionsByValue.get(value);
        if (!existing || em.AutoIndex < existing.AutoIndex) {
            dropdownOptionsByValue.set(value, {
                AutoIndex: em.AutoIndex,
                DisplayName: em.DisplayName,
                Value: value
            });
        }
    }

    return {
        tableData,
        dropdownOptions: [...dropdownOptionsByValue.values()],
        allEMUnits: emUnits
    };
};

const updateUnitMapping = async (mappings) => {
    return configureRepo.updateEMUnitMapping(mappings);
};

const getCurrencyMapping = async () => {
    const currencies = await configureRepo.getCurrencies();
    const emCurrencies = await configureRepo.getEMCurrencyCodes();

    const tableData = currencies.map(currency => {
        const currencyLink = currency.CurrencyLink === null || currency.CurrencyLink === undefined
            ? ''
            : String(currency.CurrencyLink).trim();
        const mapping = emCurrencies.find(em => String(em.Mapped ?? '').trim() === currencyLink);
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
        .filter(em => !String(em.Mapped ?? '').trim() && em.AutoIndex !== 0)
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
    return configureRepo.updateEMCurrencyMapping(mappings);
};

const getVatMapping = async () => {
    const vat = await configureRepo.getVat();
    const emVat = await configureRepo.getEMVat();

    // A category code can have a separate saved row for each authority and class.
    const optionsByCode = new Map();
    for (const category of emVat) {
        const code = String(category.Value ?? '').trim();
        const id = Number(category.AutoIndex);
        if (!code || !Number.isInteger(id) || id <= 0) continue;
        const existing = optionsByCode.get(code);
        if (!existing || id < existing.AutoIndex) {
            optionsByCode.set(code, { AutoIndex: id, Value: code, DisplayName: category.DisplayName || code });
        }
    }

    const tableData = vat.map(v => {
        const authority = String(v.AUTHORITY ?? '').trim();
        const classCode = String(v.CLASS ?? '').trim();
        const mapping = emVat.find(em =>
            String(em.AUTHORITY ?? '').trim() === authority &&
            String(em.Mapped ?? '').trim() === classCode
        );

        return {
            slNo: classCode,
            id: classCode,
            authority,
            classCode,
            description: v.DESC,
            mappedOptionId: optionsByCode.get(String(mapping?.Value ?? '').trim())?.AutoIndex ?? null,
            status: mapping ? true : false,
            mappedTo: mapping ? mapping.AutoIndex : null,
            mappedDisplayName: mapping ? mapping.DisplayName : null
        };
    });

    return {
        tableData,
        dropdownOptions: Array.from(optionsByCode.values()),
        allEMVat: emVat
    };
};

const updateVatMapping = async (mappings) => {
    return configureRepo.updateEMVatMapping(mappings);
};

const emptyMapping = (allKey) => ({
    tableData: [],
    dropdownOptions: [],
    [allKey]: []
});

const updateUnsupportedMapping = async () => true;

const getPaymentMapping = async () => emptyMapping('allEMPaymentTypes');
const updatePaymentMapping = updateUnsupportedMapping;

const getElectronicAddressSchemeMapping = async () => emptyMapping('allEMElectronicAddressSchemes');
const updateElectronicAddressSchemeMapping = updateUnsupportedMapping;

const getObjectIdentifierMapping = async () => emptyMapping('allEMObjectIdentifiers');
const updateObjectIdentifierMapping = updateUnsupportedMapping;

const getInvoiceTransactionMapping = async () => emptyMapping('allEMInvoiceTransactionTypes');
const updateInvoiceTransactionMapping = updateUnsupportedMapping;

const getCreditNoteReasonMapping = async () => emptyMapping('allEMCreditNoteReasons');
const updateCreditNoteReasonMapping = updateUnsupportedMapping;

const getChargesMapping = async () => emptyMapping('allEMChargeCodes');
const updateChargesMapping = updateUnsupportedMapping;

const getTddScopeMapping = async () => emptyMapping('allEMTddScopes');
const updateTddScopeMapping = updateUnsupportedMapping;

const getRcmTypeMapping = async () => emptyMapping('allEMGoodsServiceTypes');
const updateRcmTypeMapping = updateUnsupportedMapping;

const getExemptReasonMapping = async () => emptyMapping('allEMVATExemptionReasons');
const updateExemptReasonMapping = updateUnsupportedMapping;

module.exports = {
    getMasters,
    updateMaster,
    getAutoSend,
    updateAutoSend,
    getSendValidationStatus,
    ensureCanSend,
    getSellerDetails,
    saveSellerDetails,
    getStateMapping,
    updateStateMapping,
    getCountryMapping,
    updateCountryMapping,
    getPaymentMapping,
    updatePaymentMapping,
    getInvoiceTypeMapping,
    updateInvoiceTypeMapping,
    getElectronicAddressSchemeMapping,
    updateElectronicAddressSchemeMapping,
    getObjectIdentifierMapping,
    updateObjectIdentifierMapping,
    getInvoiceTransactionMapping,
    updateInvoiceTransactionMapping,
    getCreditNoteReasonMapping,
    updateCreditNoteReasonMapping,
    getChargesMapping,
    updateChargesMapping,
    getTddScopeMapping,
    updateTddScopeMapping,
    getRcmTypeMapping,
    updateRcmTypeMapping,
    getExemptReasonMapping,
    updateExemptReasonMapping,
    getAccountReceivableMapping,
    updateAccountReceivableMapping,
    getUnitMapping,
    updateUnitMapping,
    getCurrencyMapping,
    updateCurrencyMapping,
    getVatMapping,
    updateVatMapping,
    createSeller,
    createBuyer,
    getBuyers,
    getBuyer,
    getBuyerDetails,
    updateBuyerDetails
};
