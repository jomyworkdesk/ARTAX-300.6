const db = require("../db");

const normalizeText = (value) => {
    if (value === null || value === undefined || value === "") return null;
    return String(value);
};

const markSentByInvoiceNumber = async ({ invNumber, docType, instanceIdentifier }) => {
    if (!invNumber) return 0;

    if (docType === null || docType === undefined) {
        const affected = await db.execute`
            UPDATE E_InvoiceQueue
            SET [instanceIdentifier] = ${normalizeText(instanceIdentifier)},
                IsSent = 1,
                [Status] = 2,
                SentAt = GETDATE()
            WHERE InvNumber = ${normalizeText(invNumber)}
        `;

        return affected || 0;
    }

    const affected = await db.execute`
        UPDATE E_InvoiceQueue
        SET [instanceIdentifier] = ${normalizeText(instanceIdentifier)},
            IsSent = 1,
            [Status] = 2,
            SentAt = GETDATE()
        WHERE InvNumber = ${normalizeText(invNumber)}
          AND DocType = ${docType}
    `;

    return affected || 0;
};

const markArtaxErrorByInvoiceNumber = async ({ invNumber, docType, errorMessage }) => {
    if (!invNumber) return 0;

    const updateSageArtaxErrorStatus = async () => {
        if (docType === null || docType === undefined || Number(docType) === 4) {
            await db.execute`
                UPDATE oeo
                SET oeo.[VALUE] = ${normalizeText("Error")}
                FROM OEINVHO oeo
                INNER JOIN OEINVH oe ON oe.INVUNIQ = oeo.INVUNIQ
                INNER JOIN E_InvoiceQueue q ON q.InvNumber = oe.INVNUMBER
                WHERE oeo.OPTFIELD = 'EINVOICESTAT'
                  AND q.DocType = 4
                  AND q.InvNumber = ${normalizeText(invNumber)}
                  AND q.[Status] = 6
            `;
        }

        if (docType === null || docType === undefined || Number(docType) === 1) {
            await db.execute`
                UPDATE oeo
                SET oeo.[VALUE] = ${normalizeText("Error")}
                FROM OECRDHO oeo
                INNER JOIN E_InvoiceQueue q ON q.AutoIndex = oeo.CRDUNIQ
                WHERE oeo.OPTFIELD = 'CNEINVSTATUS'
                  AND q.DocType = 1
                  AND q.InvNumber = ${normalizeText(invNumber)}
                  AND q.[Status] = 6
            `;
        }
    };

    if (docType === null || docType === undefined) {
        const affected = await db.execute`
            UPDATE E_InvoiceQueue
            SET IsArtaxError = 1,
                IsArtaxErrorAt = GETDATE(),
                IsProcessing = 0,
                [Status] = 6,
                ErrorMessage = ${normalizeText(errorMessage)}
            WHERE InvNumber = ${normalizeText(invNumber)}
        `;

        await updateSageArtaxErrorStatus();
        return affected || 0;
    }

    const affected = await db.execute`
        UPDATE E_InvoiceQueue
        SET IsArtaxError = 1,
            IsArtaxErrorAt = GETDATE(),
            IsProcessing = 0,
            [Status] = 6,
            ErrorMessage = ${normalizeText(errorMessage)}
        WHERE InvNumber = ${normalizeText(invNumber)}
          AND DocType = ${docType}
    `;

    await updateSageArtaxErrorStatus();
    return affected || 0;
};

const markArtaxErrorsByInvoiceNumbers = async ({ invoiceNumbers, docType, errorMessage }) => {
    if (!Array.isArray(invoiceNumbers) || invoiceNumbers.length === 0) return 0;

    let affected = 0;
    for (const invNumber of invoiceNumbers) {
        affected += await markArtaxErrorByInvoiceNumber({
            invNumber,
            docType,
            errorMessage
        });
    }

    return affected;
};

const lockAutoSendQueue = async (client = db, batchSize = 5) => {
    const result = await client.query`
        ;WITH next_queue AS (
            SELECT TOP (${batchSize}) q.QueueID
            FROM E_InvoiceQueue q
            WHERE TRY_CONVERT(int, q.autosend) = 1
              AND q.DocType IN (1, 4)
              AND ISNULL(q.IsInvoiced, 0) = 1
              AND ISNULL(q.IsArtax, 0) = 0
              AND ISNULL(q.IsSent, 0) = 0
              AND ISNULL(q.IsProcessing, 0) = 0
              AND ISNULL(q.IsError, 0) = 0
              AND TRY_CONVERT(int, q.Status) = 1
              AND EXISTS (
                  SELECT 1
                  FROM E_Invoicing e
                  WHERE e.invoice_no = q.InvNumber
                    AND e.DocType = q.DocType
                    AND (
                        q.DocType <> 1
                        OR NULLIF(LTRIM(RTRIM(e.preceding_invoice_ref)), '') IS NOT NULL
                    )
              )
            ORDER BY q.QueueID ASC
        )
        UPDATE E_InvoiceQueue
        SET IsProcessing = 1
        OUTPUT inserted.QueueID, inserted.AutoIndex, inserted.DocType, inserted.InvNumber
        WHERE QueueID IN (SELECT QueueID FROM next_queue)
    `;

    return result;
};

const getAutoSendQueueStatus = async (client = db) => {
    const rows = await client.query`
        ;WITH queue_status AS (
            SELECT
                q.autosend,
                q.IsInvoiced,
                q.IsArtax,
                q.IsSent,
                q.IsProcessing,
                q.IsError,
                q.Status,
                CASE WHEN EXISTS (
                    SELECT 1
                    FROM E_Invoicing e
                    WHERE e.invoice_no = q.InvNumber
                      AND e.DocType = q.DocType
                      AND (
                          q.DocType <> 1
                          OR NULLIF(LTRIM(RTRIM(e.preceding_invoice_ref)), '') IS NOT NULL
                      )
                ) THEN 1 ELSE 0 END AS HasEInvoicing
            FROM E_InvoiceQueue q
        )
        SELECT
            COUNT(CASE WHEN TRY_CONVERT(int, autosend) = 1 THEN 1 END) AS autoSendOn,
            COUNT(CASE WHEN TRY_CONVERT(int, autosend) = 2 THEN 1 END) AS autoSendOff,
            COUNT(CASE WHEN TRY_CONVERT(int, autosend) = 1
                         AND ISNULL(IsInvoiced, 0) = 1
                         AND ISNULL(IsArtax, 0) = 0
                         AND ISNULL(IsSent, 0) = 0
                         AND ISNULL(IsProcessing, 0) = 0
                         AND ISNULL(IsError, 0) = 0
                         AND TRY_CONVERT(int, Status) = 1
                         AND HasEInvoicing = 1
                       THEN 1 END) AS readyToSend,
            COUNT(CASE WHEN TRY_CONVERT(int, autosend) = 1
                         AND ISNULL(IsInvoiced, 0) = 0
                       THEN 1 END) AS waitingForEInvoicing,
            COUNT(CASE WHEN TRY_CONVERT(int, autosend) = 1
                         AND ISNULL(IsProcessing, 0) = 1
                       THEN 1 END) AS processing,
            COUNT(CASE WHEN TRY_CONVERT(int, autosend) = 1
                         AND ISNULL(IsSent, 0) = 1
                       THEN 1 END) AS sent,
            COUNT(CASE WHEN TRY_CONVERT(int, autosend) = 1
                         AND ISNULL(IsError, 0) = 1
                       THEN 1 END) AS error
        FROM queue_status
    `;

    return rows[0] || {};
};

const releaseQueueEntries = async (client = db, queueRows = []) => {
    if (!queueRows.length) return 0;

    const queueClause = queueRows
        .map((row) => Number(row.QueueID))
        .filter(Number.isFinite)
        .join(",");

    if (!queueClause) return 0;

    return client.executeUnsafe(`
        UPDATE E_InvoiceQueue
        SET IsProcessing = 0
        WHERE QueueID IN (${queueClause})
    `);
};

const markResponseByInstanceIdentifier = async ({ instanceIdentifier, isSuccess }) => {
    if (!instanceIdentifier) return 0;
    const affected = await db.execute`
        UPDATE E_InvoiceQueue
        SET IsReceived = ${isSuccess ? 1 : 0},
            IsError = ${isSuccess ? 0 : 1},
            IsProcessing = 0,
            [Status] = ${isSuccess ? 3 : 4},
            ReceivedAt = CASE WHEN ${isSuccess ? 1 : 0} = 1 THEN GETDATE() ELSE ReceivedAt END,
            ErrorAt = CASE WHEN ${isSuccess ? 1 : 0} = 1 THEN ErrorAt ELSE GETDATE() END
        WHERE [instanceIdentifier] = ${normalizeText(instanceIdentifier)}
    `;

    const statusLabel = isSuccess ? "Success" : "Failed";

    // Mirror Taxilla's final result to the matching Sage optional field.
    await db.execute`
        UPDATE oeo
        SET oeo.[VALUE] = ${normalizeText(statusLabel)}
        FROM OEINVHO oeo
        INNER JOIN OEINVH oe ON oe.INVUNIQ = oeo.INVUNIQ
        INNER JOIN E_InvoiceQueue q ON q.InvNumber = oe.INVNUMBER
        WHERE oeo.OPTFIELD = 'EINVOICESTAT'
          AND q.[instanceIdentifier] = ${normalizeText(instanceIdentifier)}
          AND q.DocType = 4
    `;

    await db.execute`
        UPDATE oeo
        SET oeo.[VALUE] = ${normalizeText(statusLabel)}
        FROM OECRDHO oeo
        INNER JOIN E_InvoiceQueue q ON q.AutoIndex = oeo.CRDUNIQ
        WHERE oeo.OPTFIELD = 'CNEINVSTATUS'
          AND q.[instanceIdentifier] = ${normalizeText(instanceIdentifier)}
          AND q.DocType = 1
    `;

    return affected || 0;
};

module.exports = {
    lockAutoSendQueue,
    getAutoSendQueueStatus,
    releaseQueueEntries,
    markSentByInvoiceNumber,
    markArtaxErrorByInvoiceNumber,
    markArtaxErrorsByInvoiceNumbers,
    markResponseByInstanceIdentifier
};
