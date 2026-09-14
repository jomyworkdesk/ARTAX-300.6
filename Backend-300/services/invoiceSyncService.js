const db = require("../db");
const invoiceSyncRepository = require("../repositories/invoiceSyncRepository");

let isRunning = false;

const normalizeAutoIndex = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const autoIndex = Number(value);
    return Number.isFinite(autoIndex) ? autoIndex : null;
};

const getDocumentKey = (document) => {
    const queueId = normalizeAutoIndex(document?.QueueID);
    if (queueId !== null) return `queue:${queueId}`;

    const autoIndex = normalizeAutoIndex(document?.AutoIndex);
    if (autoIndex !== null) return `auto:${autoIndex}`;

    return `inv:${document.InvNumber}::${document.DocType ?? ""}`;
};

const normalizeDocuments = (documents = [], defaultDocType = null) => {
    const seen = new Set();
    const normalized = [];

    documents.forEach((document) => {
        const rawInvNumber = typeof document === "object" ? document.InvNumber : document;
        const InvNumber = rawInvNumber === null || rawInvNumber === undefined
            ? rawInvNumber
            : String(rawInvNumber).trim();
        const QueueID = typeof document === "object" ? normalizeAutoIndex(document.QueueID) : null;
        const AutoIndex = typeof document === "object" ? normalizeAutoIndex(document.AutoIndex) : null;
        const rawDocType = typeof document === "object" ? document.DocType : defaultDocType;
        const DocType = rawDocType === null || rawDocType === undefined || rawDocType === ""
            ? null
            : Number(rawDocType);

        if (QueueID === null && AutoIndex === null && (InvNumber === null || InvNumber === undefined || InvNumber === "")) return;

        const normalizedDocument = {
            QueueID,
            InvNumber,
            AutoIndex,
            DocType: Number.isFinite(DocType) ? DocType : null
        };
        const key = getDocumentKey(normalizedDocument);

        if (!seen.has(key)) {
            seen.add(key);
            normalized.push(normalizedDocument);
        }
    });

    return normalized;
};

const syncInvoiceNumbers = async (documents = [], defaultDocType = null) => {
    const sanitizedDocuments = normalizeDocuments(documents, defaultDocType);

    if (sanitizedDocuments.length === 0) {
        return {
            requested: 0,
            processed: 0
        };
    }

    const rows = await invoiceSyncRepository.fetchInvoiceSourceRows(
        db,
        sanitizedDocuments
    );

    for (const row of rows) {
        await invoiceSyncRepository.upsertInvoiceRow(db, row);
    }

    const fetchedDocuments = [
        ...new Map(
            rows
                .filter((row) => row.InvoiceNumber)
                .map((row) => [
                    getDocumentKey({ QueueID: row.QueueID, AutoIndex: row.ReferenceNumber, InvNumber: row.InvoiceNumber, DocType: row.DocType }),
                    { QueueID: row.QueueID, AutoIndex: row.ReferenceNumber, InvNumber: row.InvoiceNumber, DocType: row.DocType }
                ])
        ).values()
    ];

    return {
        requested: sanitizedDocuments.length,
        processed: fetchedDocuments.length,
        fetchedInvoiceNumbers: [...new Set(fetchedDocuments.map((row) => row.InvNumber))],
        fetchedDocuments
    };
};

const syncInvoices = async () => {
    if (isRunning) {
        console.log("Job already running, skipping...");
        return {
            skipped: true,
            message: "Sage Transaction Sync is already running"
        };
    }

    isRunning = true;

    try {
        const queueData = await db.withTransaction((tx) =>
            invoiceSyncRepository.lockPendingQueue(tx)
        );

        if (queueData.length === 0) {
            return {
                requested: 0,
                processed: 0,
                matched: 0,
                unmatched: 0,
                noNewTransactions: true,
                message: "No new Transaction exist"
            };
        }

        console.log(`Sage Transaction Sync processing ${queueData.length} document(s)`);

        const syncResult = await syncInvoiceNumbers(queueData);
        const fetchedDocumentKeys = new Set(
            (syncResult.fetchedDocuments || []).map(getDocumentKey)
        );

        const matchedQueueRows = queueData.filter((queueRow) =>
            fetchedDocumentKeys.has(getDocumentKey(queueRow))
        );
        const unmatchedQueueRows = queueData.filter(
            (queueRow) => !fetchedDocumentKeys.has(getDocumentKey(queueRow))
        );

        await db.withTransaction(async (tx) => {
                await invoiceSyncRepository.markQueueInvoiced(tx, matchedQueueRows);
                await invoiceSyncRepository.releaseQueueEntries(tx, unmatchedQueueRows);
            });

        console.log("Sage Transaction Sync Completed");
        return {
            requested: queueData.length,
            processed: syncResult.processed,
            matched: matchedQueueRows.length,
            unmatched: unmatchedQueueRows.length
        };
    } catch (error) {
        console.error("Sync Error:", error);
        await invoiceSyncRepository.releaseStuckQueue();
        throw error;
    } finally {
        isRunning = false;
    }
};

const syncSelectedInvoices = async (invNumbers = []) => {
    if (isRunning) {
        throw new Error("Sage Transaction Sync is already running");
    }

    isRunning = true;

    try {
        return await syncInvoiceNumbers(invNumbers);
    } finally {
        isRunning = false;
    }
};

module.exports = {
    syncInvoices,
    syncSelectedInvoices
};
