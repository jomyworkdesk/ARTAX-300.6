/**
 * Test script for invoice transaction type XML generation.
 * This checks:
 * 1. Free Trade Zone invoices (10000000) generate XML even when ASP-required fields are missing.
 * 2. PayeeParty is generated with beneficiary_id and principle_id.
 * 3. Disclosed Agent Billing can use principle_id as SellerSupplierParty ID.
 */

const { buildInvoiceXml } = require("./services/ublInvoiceXmlBuilder");

console.log("=== Testing Invoice Transaction Type XML Generation ===\n");

const baseInvoice = {
    invoice_issue_date: "2026-03-06",
    invoice_currency_code: "AED",
    seller_name: "Test Seller",
    seller_vat_id: "100000988400003",
    seller_elec_address: "1000009884",
    seller_city: "Dubai",
    seller_country_code: "AE",
    buyer_name: "Test Buyer",
    buyer_elec_address: "1050180205",
    buyer_city: "Abu Dhabi",
    buyer_country_code: "AE",
};

const assert = (condition, message, details = "") => {
    if (!condition) {
        console.log(`FAILED: ${message}`);
        if (details) console.log(details);
        process.exit(1);
    }

    console.log(`PASSED: ${message}`);
};

console.log("Test 1: Free Trade Zone invoice without beneficiary_id");
try {
    const xml = buildInvoiceXml([{
        ...baseInvoice,
        invoice_no: "TEST-001",
        unique_identifier_no: "uuid-001",
        invoice_txn_type_code: "10000000",
        principle_id: "0235",
    }]);

    assert(
        xml.includes("<cbc:ProfileExecutionID>10000000</cbc:ProfileExecutionID>"),
        "Generated Free Trade Zone XML without beneficiary_id",
        xml
    );
} catch (error) {
    assert(false, `Unexpected Free Trade Zone generation error: ${error.message}`);
}

console.log("\nTest 2: Free Trade Zone invoice without principle_id");
try {
    const xml = buildInvoiceXml([{
        ...baseInvoice,
        invoice_no: "TEST-002",
        unique_identifier_no: "uuid-002",
        invoice_txn_type_code: "10000000",
        beneficiary_id: "105018020500001",
    }]);

    assert(
        xml.includes("<cbc:ProfileExecutionID>10000000</cbc:ProfileExecutionID>"),
        "Generated Free Trade Zone XML without principle_id",
        xml
    );
} catch (error) {
    assert(false, `Unexpected Free Trade Zone generation error: ${error.message}`);
}

console.log("\nTest 3: Free Trade Zone invoice with beneficiary_id and principle_id");
try {
    const xml = buildInvoiceXml([{
        ...baseInvoice,
        invoice_no: "TEST-003",
        unique_identifier_no: "uuid-003",
        invoice_txn_type_code: "10000000",
        beneficiary_id: "105018020500001",
        principle_id: "0235",
        payee_name: "Test Payee",
    }]);

    assert(
        xml.includes("<cac:PayeeParty>") &&
            xml.includes("<cbc:ID schemeID=\"0235\">105018020500001</cbc:ID>") &&
            xml.includes("<cbc:ProfileExecutionID>10000000</cbc:ProfileExecutionID>"),
        "Generated Free Trade Zone PayeeParty",
        xml
    );
    assert(
        !xml.includes("<cac:AccountingSupplierParty>\n        <cac:Party>\n          <cbc:EndpointID schemeID=\"0235\">1000009884</cbc:EndpointID>\n          <cac:PartyIdentification>\n            <cbc:ID schemeID=\"0235\">105018020500001</cbc:ID>"),
        "Did not duplicate beneficiary_id under AccountingSupplierParty",
        xml
    );
} catch (error) {
    assert(false, `Unexpected Free Trade Zone error: ${error.message}`);
}

console.log("\nTest 4: Disclosed Agent Billing with principle_id");
try {
    const xml = buildInvoiceXml([{
        ...baseInvoice,
        invoice_no: "TEST-004",
        unique_identifier_no: "uuid-004",
        invoice_txn_type_code: "00000100",
        principle_id: "155667745601003",
    }]);

    assert(
        xml.includes("<cac:SellerSupplierParty>") &&
            xml.includes("<cbc:ID>155667745601003</cbc:ID>") &&
            xml.includes("<cbc:ProfileExecutionID>00000100</cbc:ProfileExecutionID>"),
        "Generated SellerSupplierParty from principle_id",
        xml
    );
} catch (error) {
    assert(false, `Unexpected Disclosed Agent Billing error: ${error.message}`);
}

console.log("\nTest 5: Commercial Tax Invoice without beneficiary_id");
try {
    const xml = buildInvoiceXml([{
        ...baseInvoice,
        invoice_no: "TEST-005",
        unique_identifier_no: "uuid-005",
        invoice_txn_type_code: "00000000",
        principle_id: "155667745601003",
    }]);

    assert(
        xml.includes("<cbc:ProfileExecutionID>00000000</cbc:ProfileExecutionID>"),
        "Generated Commercial Tax Invoice with standard transaction code"
    );
    assert(
        !xml.includes("<cac:SellerSupplierParty>"),
        "Did not generate SellerSupplierParty for Standard Tax Invoice",
        xml
    );
} catch (error) {
    assert(false, `Unexpected Commercial Tax Invoice error: ${error.message}`);
}

console.log("\n=== All tests passed ===");
