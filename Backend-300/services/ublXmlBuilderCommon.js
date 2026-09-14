const { create } = require("xmlbuilder2");
const { randomUUID } = require("crypto");

const SBDH_NS = "http://www.unece.org/cefact/namespaces/StandardBusinessDocumentHeader";
const XSI_NS = "http://www.w3.org/2001/XMLSchema-instance";
const CAC_NS = "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2";
const CBC_NS = "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2";

/**
 * Generate unique instance identifier.
 * Required format:
 * invnumber-date-timestamp
 * - date: YYYY-MM-DD (current invoice date)
 * - timestamp: epoch milliseconds (current time, with milli seconds)
 */
const generateInstanceIdentifier = (invNumber, invoiceDate) => {
    const safeInvNumber = hasValue(invNumber) ? String(invNumber).trim() : "";
    const safeInvoiceDate = hasValue(invoiceDate) ? String(dateText(invoiceDate)).trim() : "";

    const timestamp = Date.now(); // epoch milliseconds
    return `${safeInvNumber}-${safeInvoiceDate}-${timestamp}`;
};


const DEFAULT_SBDH = {
    processId: "urn:peppol:bis:billing",
    countryC1: "AE",
    mlsTo: "0242:000539",
    mlsType: "ALWAYS_SEND"
};

const isEmpty = (value) => value === null || value === undefined;
const hasValue = (value) => !isEmpty(value) && value !== "";

const text = (value) => {
    if (isEmpty(value)) return "";
    if (value instanceof Date) return value.toISOString();
    return String(value);
};

const decimalText = (value, defaultValue = 0) => {
    if (isEmpty(value) || value === "") return String(defaultValue);
    const decimal = Number(value);
    return Number.isFinite(decimal) ? String(value) : String(defaultValue);
};

const dateText = (value) => {
    if (isEmpty(value) || value === "") return "";
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    const raw = String(value);
    return raw.includes("T") ? raw.slice(0, 10) : raw;
};

const timeText = (value) => {
    if (isEmpty(value) || value === "") return "";
    if (value instanceof Date) return value.toISOString().slice(11, 19);
    const raw = String(value);
    if (/^\d{2}:\d{2}$/.test(raw)) return `${raw}:00`;
    const match = raw.match(/\b(\d{2}:\d{2}:\d{2})(?:\.\d+)?\b/);
    if (match) return match[1];
    return raw;
};

const currentTimestampText = () => {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");

    return [
        now.getFullYear(),
        pad(now.getMonth() + 1),
        pad(now.getDate())
    ].join("-") + "T" + [
        pad(now.getHours()),
        pad(now.getMinutes()),
        pad(now.getSeconds())
    ].join(":");
};

const node = (name, value, attrs = null) => {
    if (!attrs) return { [name]: text(value) };
    return { [name]: { ...attrs, "#": text(value) } };
};

const currencyNode = (name, value, currency) =>
    node(name, decimalText(value), { "@currencyID": text(currency) });

const optionalSchemeNode = (name, value, schemeColumn, schemeAttr = "@schemeID") => {
    const attrs = {};
    if (!isEmpty(schemeColumn) && schemeColumn !== "") attrs[schemeAttr] = text(schemeColumn);
    return node(name, value, attrs);
};

const compact = (items) => items.filter(Boolean);

const firstFilled = (...values) =>
    values.find((value) => !isEmpty(value) && value !== "") ?? "";

const buildParticipantId = (schemeId, electronicAddress) => {
    if (!hasValue(electronicAddress)) return "";

    const address = text(electronicAddress).trim();
    if (address.includes(":")) return address;

    return `${text(fallback(schemeId, "0235")).trim()}:${address}`;
};

const cleanEmpty = (value) => {
    if (value === "" || value === null || value === undefined) return undefined;
    if (Array.isArray(value)) {
        const items = value.map(cleanEmpty).filter((item) => item !== undefined);
        return items.length ? items : undefined;
    }
    if (typeof value === "object" && !(value instanceof Date)) {
        const entries = Object.entries(value)
            .map(([key, item]) => [key, cleanEmpty(item)])
            .filter(([, item]) => item !== undefined);
        return entries.length ? Object.fromEntries(entries) : undefined;
    }
    return value;
};

const isPositiveNumber = (value) => Number(value) > 0;
const hasMeaningfulAmount = (...values) => values.some(isPositiveNumber);
const isForeignCurrencyDocument = (h) =>
    hasValue(h.invoice_currency_code)
    && text(h.invoice_currency_code).trim().toUpperCase() !== "AED";

const fallback = (value, defaultValue) => (hasValue(value) ? value : defaultValue);

const defaultTaxPointDate = (taxPointDate, issueDate) => {
    const taxDate = dateText(taxPointDate);
    const invDate = dateText(issueDate);

    if (taxDate && (!invDate || taxDate < invDate)) return taxDate;
    if (!invDate) return "";

    const date = new Date(`${invDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 1);
    return date.toISOString().slice(0, 10);
};

const priceAmountForLine = (line) => {
    const qty = Number(line.invoiced_qty);
    const baseQty = Number(line.item_price_base_qty || 1);
    const lineNet = Number(line.invoice_line_net_amt);

    if (
        qty > 0 &&
        baseQty > 0 &&
        Number.isFinite(lineNet) &&
        !hasMeaningfulAmount(line.line_charge_amount, line.line_allow_amount)
    ) {
        return (lineNet * baseQty / qty).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
    }

    return line.item_net_price;
};

const taxableAmountForHeader = (h) =>
    firstFilled(h.invoice_total_without_tax, h.vat_cat_taxable_amt);

const taxAmountForHeader = (h) => firstFilled(h.vat_cat_tax_amt, h.invoice_total_tax_amt);

const groupByInvoice = (rows) => {
    const grouped = new Map();

    rows.forEach((row) => {
        const key = text(row.invoice_no || row.InvoiceNumber || row.InvNumber || row.ID);
        if (!grouped.has(key)) grouped.set(key, { header: row, lines: [] });
        grouped.get(key).lines.push(row);
    });

    return [...grouped.values()];
};

const buildAdditionalDocumentReferences = (h) =>
    compact([
        hasValue(h.invoiced_obj_id) || hasValue(h.document_type_code) ? {
            ...optionalSchemeNode("cbc:ID", h.invoiced_obj_id, h.invoiced_obj_scheme_id),
            "cbc:DocumentTypeCode": text(h.document_type_code)
        } : null,
        hasValue(h.external_doc_location) ? {
            "cbc:ID": text(h.support_doc_ref),
            "cbc:DocumentDescription": text(h.support_doc_desc),
            "cac:Attachment": {
                "cac:ExternalReference": {
                    "cbc:URI": text(h.external_doc_location)
                }
            }
        } : null,
        hasValue(h.attached_document) ? {
            "cbc:ID": text(h.support_doc_ref),
            "cbc:DocumentDescription": text(h.support_doc_desc),
            "cac:Attachment": {
                "cbc:EmbeddedDocumentBinaryObject": {
                    "@mimeCode": text(h.attached_doc_mime_code),
                    "@filename": text(h.attached_doc_filename),
                    "#": text(h.attached_document)
                }
            }
        } : null,
        isForeignCurrencyDocument(h) && (
            hasValue(h.invoice_obj_identifier)
            || hasValue(h.invoice_doc_type_code)
            || hasValue(h.invocie_doc_description)
        ) ? {
            "cbc:ID": text(h.invoice_obj_identifier),
            "cbc:DocumentTypeCode": text(h.invoice_doc_type_code),
            "cbc:DocumentDescription": text(h.invocie_doc_description)
        } : null
    ]);

const buildParty = (prefix, h, isSeller) => {
    const scheme = fallback(h[`${prefix}_elec_scheme_id`], "0235");
    const idScheme = h[`${prefix}_scheme_id`];
    const legalScheme = h[`${prefix}_legal_scheme_id`];
    const vatId = h[`${prefix}_vat_id`];
    const endpointId = h[`${prefix}_elec_address`];
    const legalRegId = h[`${prefix}_legal_reg_id`];
    const legalRegType = h[`${prefix}_legal_reg_type`];
    const legalAgencyName = firstFilled(
        h[`${prefix}_authority_name`],
        h[`${prefix}_passport_country_code`]
    );

    return {
        "cac:Party": {
            ...optionalSchemeNode("cbc:EndpointID", endpointId, scheme),
            "cac:PartyIdentification": compact([
                { ...optionalSchemeNode("cbc:ID", h[`${prefix}_id`], idScheme) }
            ]),
            "cac:PartyName": {
                "cbc:Name": text(h[`${prefix}_trade_name`])
            },
            "cac:PostalAddress": {
                "cbc:StreetName": text(h[`${prefix}_addr_line1`]),
                "cbc:AdditionalStreetName": text(h[`${prefix}_addr_line2`]),
                "cbc:CityName": text(h[`${prefix}_city`]),
                "cbc:PostalZone": text(h[`${prefix}_post_code`]),
                "cbc:CountrySubentity": text(h[`${prefix}_country_subdivision`]),
                "cac:AddressLine": {
                    "cbc:Line": text(h[`${prefix}_addr_line3`])
                },
                "cac:Country": {
                    "cbc:IdentificationCode": text(h[`${prefix}_country_code`])
                }
            },
            ...(hasValue(vatId) ? { "cac:PartyTaxScheme": {
                "cbc:CompanyID": text(vatId),
                "cac:TaxScheme": {
                    "cbc:ID": text(fallback(h[`${prefix}_tax_scheme_code`], "VAT"))
                }
            } } : {}),
            "cac:PartyLegalEntity": {
                "cbc:RegistrationName": text(h[`${prefix}_name`]),
                ...(hasValue(legalRegId) ? { "cbc:CompanyID": {
                    "@schemeAgencyID": text(legalRegType),
                    "@schemeAgencyName": text(legalAgencyName),
                    ...(hasValue(legalScheme) ? { "@schemeID": text(legalScheme) } : {}),
                    "#": text(legalRegId)
                } } : {})
            },
            "cac:Contact": {
                "cbc:Name": text(h[`${prefix}_contact_point`]),
                "cbc:Telephone": text(h[`${prefix}_contact_phone`]),
                "cbc:ElectronicMail": text(h[`${prefix}_contact_email`])
            }
        }
    };
};

const buildDocumentAllowanceCharge = (h, chargeIndicator) => {
    const prefix = chargeIndicator ? "doc_charge" : "doc_allow";
    if (!hasMeaningfulAmount(h[`${prefix}_amount`], h[`${prefix}_base_amount`])) return null;

    return {
        "cac:AllowanceCharge": {
            "cbc:ChargeIndicator": String(chargeIndicator),
            "cbc:AllowanceChargeReasonCode": text(h[`${prefix}_reason_code`]),
            "cbc:AllowanceChargeReason": text(h[`${prefix}_reason`]),
            "cbc:MultiplierFactorNumeric": text(h[`${prefix}_percent`]),
            ...currencyNode("cbc:Amount", h[`${prefix}_amount`], h.invoice_currency_code),
            ...currencyNode("cbc:BaseAmount", h[`${prefix}_base_amount`], h.invoice_currency_code),
            "cac:TaxCategory": {
                "cbc:ID": text(fallback(h[`${prefix}_vat_cat_code`], h.vat_cat_code || "S")),
                "cbc:Percent": text(fallback(h[`${prefix}_vat_rate`], h.vat_cat_rate || "5")),
                "cbc:TaxExemptionReasonCode": text(h[`${prefix}_vat_exempt_code`]),
                "cbc:TaxExemptionReason": text(h[`${prefix}_vat_exempt_text`]),
                "cac:TaxScheme": {
                    "cbc:ID": text(fallback(h[`${prefix}_tax_scheme_code`], "VAT"))
                }
            }
        }
    };
};

const buildLineAllowanceCharge = (line, chargeIndicator, currency) => {
    const prefix = chargeIndicator ? "line_charge" : "line_allow";
    if (!hasMeaningfulAmount(line[`${prefix}_amount`], line[`${prefix}_base_amount`])) return null;

    return {
        "cac:AllowanceCharge": {
            "cbc:ChargeIndicator": String(chargeIndicator),
            "cbc:AllowanceChargeReasonCode": text(line[`${prefix}_reason_code`]),
            "cbc:AllowanceChargeReason": text(line[`${prefix}_reason`]),
            "cbc:MultiplierFactorNumeric": text(line[`${prefix}_percent`]),
            ...currencyNode("cbc:Amount", line[`${prefix}_amount`], currency),
            ...currencyNode("cbc:BaseAmount", line[`${prefix}_base_amount`], currency)
        }
    };
};

const buildStandardBusinessDocumentHeader = (profile, instanceIdentifier = null, h = {}) => {
    const senderPrefix = profile.senderPrefix || "seller";
    const receiverPrefix = profile.receiverPrefix || "buyer";

    return {
    "StandardBusinessDocumentHeader": {
        "HeaderVersion": "1.0",
        "Sender": {
            "Identifier": {
                "@Authority": "iso6523-actorid-upis",
                "#": buildParticipantId(
                    h[`${senderPrefix}_elec_scheme_id`],
                    h[`${senderPrefix}_elec_address`]
                )
            }
        },
        "Receiver": {
            "Identifier": {
                "@Authority": "iso6523-actorid-upis",
                "#": buildParticipantId(
                    h[`${receiverPrefix}_elec_scheme_id`],
                    h[`${receiverPrefix}_elec_address`]
                )
            }
        },
        "DocumentIdentification": {
            "Standard": profile.standard,
            "TypeVersion": "2.1",
            "InstanceIdentifier": instanceIdentifier || generateInstanceIdentifier(),
            "Type": profile.type,
            "CreationDateAndTime": currentTimestampText()
        },
        "BusinessScope": {
            "Scope": [
                {
                    "Type": "DOCUMENTID",
                    "InstanceIdentifier": profile.documentTypeId,
                    "Identifier": "peppol-doctype-wildcard"
                },
                {
                    "Type": "PROCESSID",
                    "InstanceIdentifier": fallback(h.business_process_type, profile.processId || DEFAULT_SBDH.processId),
                    "Identifier": "cenbii-procid-ubl"
                },
                {
                    "Type": "COUNTRY_C1",
                    "InstanceIdentifier": DEFAULT_SBDH.countryC1
                },
                {
                    "Type": "MLS_TO",
                    "InstanceIdentifier": DEFAULT_SBDH.mlsTo,
                    "Identifier": "iso6523-actorid-upis"
                },
                {
                    "Type": "MLS_TYPE",
                    "InstanceIdentifier": DEFAULT_SBDH.mlsType
                }
            ]
        }
    }
    };
};

const buildPayeeParty = (h) => {
    const txnTypeCode = firstFilled(h.invoice_txn_type_code, h.TransactionCode, h.transaction_code, h.syntax_binding_qualifier);
    if (txnTypeCode === "10000000") return {};

    // For other transaction types, use payee_id and payee_name if available
    if (hasValue(h.payee_name) || hasValue(h.payee_id)) {
        return {
            "cac:PayeeParty": {
                "cac:PartyIdentification": {
                    ...optionalSchemeNode("cbc:ID", h.payee_id, h.payee_scheme_id)
                },
                "cac:PartyName": {
                    "cbc:Name": text(h.payee_name)
                },
                "cac:PartyLegalEntity": {
                    ...optionalSchemeNode("cbc:CompanyID", h.payee_legal_reg_id, h.payee_legal_scheme_id)
                }
            }
        };
    }
    
    return {};
};

const buildBuyerCustomerParty = (h) => {
    if (getTransactionTypeCode(h) !== "10000000" || !hasValue(h.beneficiary_id)) return {};

    return {
        "cac:BuyerCustomerParty": {
            "cac:Party": {
                "cac:PartyIdentification": {
                    "cbc:ID": text(h.beneficiary_id)
                }
            }
        }
    };
};

const getTransactionTypeCode = (h) =>
    text(firstFilled(h.invoice_txn_type_code, h.TransactionCode, h.transaction_code, h.syntax_binding_qualifier)).trim();

const buildDelivery = (h) => {
    if (getTransactionTypeCode(h) !== "00000001") return {};

    const requiredDeliveryFields = [
        "deliver_to_addr_line1",
        "deliver_to_city",
        "deliver_to_country_code"
    ];
    const missingFields = requiredDeliveryFields.filter((field) => !hasValue(h[field]));

    if (missingFields.length) {
        throw new Error(`Export invoice delivery details missing required field(s): ${missingFields.join(", ")}`);
    }

    return {
        "cac:Delivery": {
            ...(hasValue(h.actual_delivery_date) ? { "cbc:ActualDeliveryDate": dateText(h.actual_delivery_date) } : {}),
            "cac:DeliveryLocation": {
                ...(hasValue(h.deliver_to_location_id)
                    ? optionalSchemeNode("cbc:ID", h.deliver_to_location_id, h.deliver_to_scheme_id)
                    : {}),
                "cac:Address": {
                    "cbc:StreetName": text(h.deliver_to_addr_line1),
                    ...(hasValue(h.deliver_to_addr_line2) ? { "cbc:AdditionalStreetName": text(h.deliver_to_addr_line2) } : {}),
                    "cbc:CityName": text(h.deliver_to_city),
                    ...(hasValue(h.deliver_to_post_code) ? { "cbc:PostalZone": text(h.deliver_to_post_code) } : {}),
                    "cbc:CountrySubentity": text(h.deliver_to_country_subdivision),
                    ...(hasValue(h.deliver_to_addr_line3) ? { "cac:AddressLine": {
                        "cbc:Line": text(h.deliver_to_addr_line3)
                    } } : {}),
                    "cac:Country": {
                        "cbc:IdentificationCode": text(h.deliver_to_country_code)
                    }
                }
            },
            ...(hasValue(h.deliver_to_party_name) || hasValue(h.deliver_to_party_id) ? { "cac:DeliveryParty": {
                ...(hasValue(h.deliver_to_party_id) ? { "cac:PartyIdentification": {
                    "cbc:ID": text(h.deliver_to_party_id)
                } } : {}),
                ...(hasValue(h.deliver_to_party_name) ? { "cac:PartyName": {
                    "cbc:Name": text(h.deliver_to_party_name)
                } } : {})
            } } : {})
        }
    };
};

const buildDeliveryAndParties = (h) => ({
    "cac:AccountingSupplierParty": buildParty("seller", h, true),
    "cac:AccountingCustomerParty": buildParty("buyer", h, false),
    ...buildBuyerCustomerParty(h),
    ...buildPayeeParty(h),
    ...(hasValue(h.seller_tax_rep_name) ? { "cac:TaxRepresentativeParty": {
        "cac:PartyName": {
            "cbc:Name": text(h.seller_tax_rep_name)
        },
        "cac:PostalAddress": {
            "cbc:StreetName": text(h.tax_rep_addr_line1),
            "cbc:AdditionalStreetName": text(h.tax_rep_addr_line2),
            "cbc:CityName": text(h.tax_rep_city),
            "cbc:PostalZone": text(h.tax_rep_post_code),
            "cbc:CountrySubentity": text(h.tax_rep_country_subdivision),
            "cac:AddressLine": {
                "cbc:Line": text(h.tax_rep_addr_line3)
            },
            "cac:Country": {
                "cbc:IdentificationCode": text(h.tax_rep_country_code)
            }
        },
        "cac:PartyTaxScheme": {
            "cbc:CompanyID": text(h.seller_tax_rep_vat_id),
            "cac:TaxScheme": {
                "cbc:ID": text(fallback(h.tax_rep_tax_scheme_code, "VAT"))
            }
        }
    } } : {}),
    ...buildDelivery(h),
    ...(hasValue(h.incoterms) ? { "cac:DeliveryTerms": {
        ...optionalSchemeNode("cbc:ID", h.incoterms, h.incoterms_scheme_id)
    } } : {})
});

const buildDocumentTotals = (h, { includeTaxIncludedIndicator }) => ({
    "cac:AllowanceCharge": compact([
        buildDocumentAllowanceCharge(h, true)?.["cac:AllowanceCharge"],
        buildDocumentAllowanceCharge(h, false)?.["cac:AllowanceCharge"]
    ]),
    ...(hasValue(h.source_currency_code) && hasValue(h.target_currency_code) ? { "cac:TaxExchangeRate": {
        "cbc:SourceCurrencyCode": text(h.source_currency_code),
        "cbc:TargetCurrencyCode": text(h.target_currency_code),
        ...(isPositiveNumber(h.calculation_rate)
            ? { "cbc:CalculationRate": text(h.calculation_rate) }
            : {})
    } } : {}),
    "cac:TaxTotal": [
        {
            ...currencyNode("cbc:TaxAmount", h.invoice_total_tax_amt, h.invoice_currency_code),
            ...(includeTaxIncludedIndicator ? { "cbc:TaxIncludedIndicator": "false" } : {}),
            "cac:TaxSubtotal": {
                ...currencyNode("cbc:TaxableAmount", taxableAmountForHeader(h), h.invoice_currency_code),
                ...currencyNode("cbc:TaxAmount", taxAmountForHeader(h), h.invoice_currency_code),
                "cac:TaxCategory": {
                    "cbc:ID": text(fallback(h.vat_cat_code, "S")),
                    "cbc:Percent": text(fallback(h.vat_cat_rate, "5")),
                    "cac:TaxScheme": {
                        "cbc:ID": text(fallback(h.vat_cat_tax_scheme_code, "VAT"))
                    }
                }
            }
        },
        isForeignCurrencyDocument(h) && hasValue(h.invoice_total_vat_tax_currency) ? {
            ...currencyNode("cbc:TaxAmount", h.invoice_total_vat_tax_currency, "AED")
        } : null
    ].filter(Boolean),
    "cac:LegalMonetaryTotal": {
        ...currencyNode("cbc:LineExtensionAmount", h.invoice_line_net_total, h.invoice_currency_code),
        ...currencyNode("cbc:TaxExclusiveAmount", h.invoice_total_without_tax, h.invoice_currency_code),
        ...currencyNode("cbc:TaxInclusiveAmount", h.invoice_total_with_tax, h.invoice_currency_code),
        ...currencyNode("cbc:AllowanceTotalAmount", h.total_doc_allowances, h.invoice_currency_code),
        ...currencyNode("cbc:ChargeTotalAmount", h.total_doc_charges, h.invoice_currency_code),
        ...currencyNode("cbc:PrepaidAmount", h.paid_amount, h.invoice_currency_code),
        ...currencyNode("cbc:PayableRoundingAmount", h.rounding_amount, h.invoice_currency_code),
        ...currencyNode("cbc:PayableAmount", h.amount_due, h.invoice_currency_code)
    }
});

const buildItemBlock = (line, h, defaultTaxCategory = "S") => ({
    "cac:Item": {
        "cbc:Description": text(line.item_description),
        "cbc:Name": text(line.item_name),
        "cac:BuyersItemIdentification": {
            "cbc:ID": text(line.item_buyer_id)
        },
        "cac:SellersItemIdentification": {
            "cbc:ID": text(line.item_seller_id)
        },
        ...(hasValue(line.item_standard_id) ? { "cac:StandardItemIdentification": {
            ...optionalSchemeNode("cbc:ID", line.item_standard_id, line.item_scheme_id)
        } } : {}),
        ...(hasValue(line.service_acc_code) ? { "cac:AdditionalItemIdentification": {
            ...optionalSchemeNode("cbc:ID", line.service_acc_code, line.service_acc_scheme_id || "SAC")
        } } : {}),
        ...(hasValue(line.item_country_origin) ? { "cac:OriginCountry": {
            "cbc:IdentificationCode": text(line.item_country_origin)
        } } : {}),
        "cac:CommodityClassification": [
            hasValue(line.goods_service_type) || hasValue(line.item_type) ? {
                "cbc:NatureCode": text(line.goods_service_type),
                "cbc:CommodityCode": text(line.item_type)
            } : null,
            hasValue(line.item_classification_id) ? {
                "cbc:ItemClassificationCode": {
                    "@listID": text(line.item_classification_scheme_id || "HS"),
                    "#": text(line.item_classification_id)
                }
            } : null
        ].filter(Boolean),
        "cac:ClassifiedTaxCategory": {
            "cbc:ID": text(fallback(line.item_vat_cat_code, defaultTaxCategory)),
            "cbc:Percent": text(fallback(line.item_vat_rate, "5")),
            "cbc:TaxExemptionReasonCode": text(line.vat_exempt_reason_code),
            "cbc:TaxExemptionReason": text(line.vat_exempt_reason_text),
            "cac:TaxScheme": {
                "cbc:ID": text(fallback(line.item_tax_scheme, "VAT"))
            }
        },
        "cac:AdditionalItemProperty": {
            "cbc:Name": text(line.item_attribute_name),
            "cbc:Value": text(line.item_attribute_value)
        }
    },
    "cac:Price": {
        ...currencyNode("cbc:PriceAmount", priceAmountForLine(line), h.invoice_currency_code),
        "cbc:BaseQuantity": {
            "@unitCode": text(firstFilled(line.item_price_base_uom_code, line.invoiced_qty_uom_code)),
            "#": text(line.item_price_base_qty)
        },
        "cac:AllowanceCharge": {
            "cbc:ChargeIndicator": "false",
            ...currencyNode("cbc:Amount", line.item_price_discount, h.invoice_currency_code),
            ...currencyNode(
                "cbc:BaseAmount",
                Number(priceAmountForLine(line)) + Number(line.item_price_discount || 0),
                h.invoice_currency_code
            )
        }
    },
    "cac:ItemPriceExtension": {
        ...currencyNode("cbc:Amount", line.invoice_line_amt_aed, h.invoice_currency_code),
        "cac:TaxTotal": {
            ...currencyNode("cbc:TaxAmount", line.vat_line_amt_aed, h.invoice_currency_code)
        }
    }
});

const serializeDocuments = (rows, buildDocument, emptyMessage) => {
    if (!rows.length) {
        return create({ Message: emptyMessage }).end({ prettyPrint: true });
    }

    const grouped = groupByInvoice(rows);
    const documentObjects = grouped.map(buildDocument);
    const xmlObj = grouped.length === 1
        ? documentObjects[0]
        : { StandardBusinessDocuments: documentObjects };

    return create({ version: "1.0", encoding: "UTF-8" }, cleanEmpty(xmlObj)).end({
        prettyPrint: true,
        allowEmptyTags: false
    });
};

module.exports = {
    SBDH_NS,
    XSI_NS,
    CAC_NS,
    CBC_NS,
    randomUUID,
    generateInstanceIdentifier,
    text,
    dateText,
    timeText,
    fallback,
    hasValue,
    compact,
    firstFilled,
    isForeignCurrencyDocument,
    optionalSchemeNode,
    currencyNode,
    defaultTaxPointDate,
    buildAdditionalDocumentReferences,
    buildLineAllowanceCharge,
    buildStandardBusinessDocumentHeader,
    buildDeliveryAndParties,
    buildDocumentTotals,
    buildItemBlock,
    serializeDocuments
};
