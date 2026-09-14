const db = require("../db");

let responseLogTableReady = false;
const responseLogTableName = "e_invoice_response_log";

const normalizeText = (value) => {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    return String(value);
};

const ensureResponseLogTable = async () => {
    if (responseLogTableReady) return;

    await db.executeUnsafe(`
        IF OBJECT_ID('${responseLogTableName}', 'U') IS NULL
        BEGIN
            CREATE TABLE dbo.e_invoice_response_log (
                Id INT IDENTITY(1,1) PRIMARY KEY,
                response_id UNIQUEIDENTIFIER,
                messageId NVARCHAR(255),
                instanceIdentifier NVARCHAR(255),
                invNumber NVARCHAR(255),
                senderParticipantID NVARCHAR(255),
                receiverParticipantID NVARCHAR(255),
                documentTypeID NVARCHAR(500),
                processID NVARCHAR(255),
                transmissionType NVARCHAR(50),
                status NVARCHAR(50),
                serviceProviderId UNIQUEIDENTIFIER,
                responseCreatedDate DATETIME2,
                responseMessage NVARCHAR(MAX),
                errorDetails NVARCHAR(MAX),
                createdby NVARCHAR(100),
                createdAt DATETIME DEFAULT GETDATE()
            )
        END
    `);

    responseLogTableReady = true;
};

const saveResponseLog = async ({
    responseId,
    messageId,
    instanceIdentifier,
    invNumber,
    senderParticipantID,
    receiverParticipantID,
    documentTypeID,
    processID,
    transmissionType,
    status,
    serviceProviderId,
    responseCreatedDate,
    responseMessage,
    errorDetails,
    createdBy
}) => {
    await ensureResponseLogTable();

    // instanceIdentifier is a unique key; update first, then insert as fallback
    const affected = await db.execute`
        UPDATE e_invoice_response_log
        SET
            response_id = ${responseId || null},
            messageId = ${normalizeText(messageId)},
            -- invNumber intentionally not updated on response (send-time only)
            senderParticipantID = ${normalizeText(senderParticipantID)},
            receiverParticipantID = ${normalizeText(receiverParticipantID)},
            documentTypeID = ${normalizeText(documentTypeID)},
            processID = ${normalizeText(processID)},
            transmissionType = ${normalizeText(transmissionType)},
            status = ${normalizeText(status)},
            serviceProviderId = ${serviceProviderId || null},
            responseCreatedDate = ${responseCreatedDate || null},
            responseMessage = ${normalizeText(responseMessage)},
            errorDetails = ${normalizeText(errorDetails)},
            createdby = ${normalizeText(createdBy)}
        WHERE instanceIdentifier = ${normalizeText(instanceIdentifier)}
    `;

    if (affected && affected > 0) return;

    await db.execute`
        INSERT INTO e_invoice_response_log (
            response_id,
            messageId,
            instanceIdentifier,
            invNumber,
            senderParticipantID,
            receiverParticipantID,
            documentTypeID,
            processID,
            transmissionType,
            status,
            serviceProviderId,
            responseCreatedDate,
            responseMessage,
            errorDetails,
            createdby,
            createdAt
        )
        VALUES (
            ${responseId || null},
            ${normalizeText(messageId)},
            ${normalizeText(instanceIdentifier)},
            ${normalizeText(invNumber)},
            ${normalizeText(senderParticipantID)},
            ${normalizeText(receiverParticipantID)},
            ${normalizeText(documentTypeID)},
            ${normalizeText(processID)},
            ${normalizeText(transmissionType)},
            ${normalizeText(status)},
            ${serviceProviderId || null},
            ${responseCreatedDate || null},
            ${normalizeText(responseMessage)},
            ${normalizeText(errorDetails)},
            ${normalizeText(createdBy)},
            CAST(DATEADD(HOUR, 4, SYSUTCDATETIME()) AS DATETIME)
        )
    `;
};

const upsertSendLogByInstanceIdentifier = async ({
    messageId,
    instanceIdentifier,
    invNumber,
    createdBy
}) => {
    await ensureResponseLogTable();

    const affected = await db.execute`
        UPDATE e_invoice_response_log
        SET
            messageId = ${normalizeText(messageId)},
            createdby = ${normalizeText(createdBy)},

            createdAt = CAST(DATEADD(HOUR, 4, SYSUTCDATETIME()) AS DATETIME)
        WHERE instanceIdentifier = ${normalizeText(instanceIdentifier)}
    `;

    if (affected && affected > 0) return;

    await db.execute`
        INSERT INTO e_invoice_response_log (
            messageId,
            instanceIdentifier,
            invNumber,
            createdby,
            createdAt
        )
        VALUES (
            ${normalizeText(messageId)},
            ${normalizeText(instanceIdentifier)},
            ${normalizeText(invNumber)},
            ${normalizeText(createdBy)},
            CAST(DATEADD(HOUR, 4, SYSUTCDATETIME()) AS DATETIME)
        )
    `;
};

const getValidationErrorNotificationDetails = async ({
    instanceIdentifier,
    invNumber,
    docType
}) => {
    await ensureResponseLogTable();

    const conditions = [];
    const values = [];

    if (instanceIdentifier) {
        conditions.push("q.[instanceIdentifier] = @p0");
        values.push(normalizeText(instanceIdentifier));
    }

    if (invNumber) {
        conditions.push(`e.[invoice_no] = @p${values.length}`);
        values.push(normalizeText(invNumber));
    }

    if (!conditions.length) return null;

    const docTypeClause =
        docType === null || docType === undefined
            ? ""
            : `AND e.[DocType] = @p${values.length}`;

    if (docTypeClause) {
        values.push(docType);
    }

    const fallbackInstanceIdentifierParam = `@p${values.length}`;
    values.push(normalizeText(instanceIdentifier));

    const rows = await db.queryStatement(
        `SELECT TOP (1)
            COALESCE(
                NULLIF(MAX(r.[receiverParticipantID]), ''),
                NULLIF(MAX(e.[buyer_elec_address]), ''),
                NULLIF(MAX(e.[buyer_id]), '')
            ) AS [ReceiverId],
            COALESCE(
                NULLIF(MAX(r.[senderParticipantID]), ''),
                NULLIF(MAX(e.[seller_elec_address]), ''),
                NULLIF(MAX(e.[seller_id]), '')
            ) AS [SenderId],
            COALESCE(MAX(q.[instanceIdentifier]), MAX(r.[instanceIdentifier]), ${fallbackInstanceIdentifierParam}) AS [InstanceIdentifier],
            MAX(e.[invoice_no]) AS [InvNumber],
            COALESCE(MAX(q.[ErrorAt]), MAX(r.[responseCreatedDate]), GETDATE()) AS [ErrorAt],
            COALESCE(NULLIF(MAX(e.[buyer_name]), ''), NULLIF(MAX(e.[buyer_trade_name]), '')) AS [Customer],
            COALESCE(NULLIF(MAX(r.[errorDetails]), ''), NULLIF(MAX(r.[responseMessage]), ''), MAX(q.[ErrorMessage])) AS [Error],
            COALESCE(MAX(e.[invoice_total_with_tax]), MAX(e.[vat_cat_taxable_amt])) AS [InvoiceAmt],
            MAX(e.[invoice_issue_date]) AS [InvDate]
         FROM [E_Invoicing] e
         LEFT JOIN [E_InvoiceQueue] q
            ON q.[InvNumber] = e.[invoice_no]
           AND q.[DocType] = e.[DocType]
         LEFT JOIN [e_invoice_response_log] r
            ON r.[instanceIdentifier] = q.[instanceIdentifier]
         WHERE (${conditions.join(" OR ")})
           ${docTypeClause}
         GROUP BY e.[invoice_no]
         ORDER BY MAX(COALESCE(q.[ErrorAt], r.[responseCreatedDate], q.[SentAt])) DESC`,
        values
    );

    return rows[0] || null;
};

module.exports = {
    saveResponseLog,
    upsertSendLogByInstanceIdentifier,
    getValidationErrorNotificationDetails
};
