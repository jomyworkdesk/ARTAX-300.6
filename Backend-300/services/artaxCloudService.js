const artaxPurchaseRepository = require("../repositories/artaxPurchaseRepository");

const ARTAX_TOKEN_URL =
    process.env.ARTAX_TOKEN_URL ;
const ARTAX_LOCAL_PURCHASE_URL =
    process.env.ARTAX_LOCAL_PURCHASE_URL
const ARTAX_LOCAL_STATUS_URL =
    process.env.ARTAX_LOCAL_STATUS_URL;
const ARTAX_ERROR_URL =
    process.env.ARTAX_ERROR_URL;

let isRunning = false;
let cachedToken = null;

const OUTBOUND_USER_AGENT = "ARTAX 300";

const logPrefix = () => `[ArtaxCloud ${new Date().toISOString()}]`;

const getClientId = () =>
    process.env.ARTAX_CLIENT_ID ||
    process.env.ARTAX_USERNAME ||
    process.env.client_id;

const getClientSecret = () =>
    process.env.ARTAX_SECRET ||
    process.env.ARTAX_PASSWORD ||
    process.env.artax_secret;

const parseResponseBody = async (response) => {
    const text = await response.text();
    if (!text) return null;

    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
};

const buildErrorMessage = (prefix, response, body) => {
    if (body && typeof body === "object") {
        return body.message || body.error_description || body.error || prefix;
    }

    if (typeof body === "string" && body.trim()) {
        return body;
    }

    return `${prefix}. HTTP ${response.status}`;
};

const getFetchErrorDetail = (error) => {
    const cause = error?.cause;
    const details = [
        cause?.code,
        cause?.errno,
        cause?.syscall,
        cause?.hostname,
        cause?.address,
        cause?.port
    ].filter(Boolean);

    return details.length ? ` (${details.join(", ")})` : "";
};

const normalizeParticipantId = (value) => {
    if (value === null || value === undefined) return value;

    const text = String(value).trim();
    const separator = "::";
    const separatorIndex = text.lastIndexOf(separator);

    return separatorIndex === -1
        ? text
        : text.slice(separatorIndex + separator.length).trim();
};

const fetchArtax = async (url, options, label) => {
    try {
        return await fetch(url, {
            ...options,
            headers: {
                "User-Agent": OUTBOUND_USER_AGENT,
                ...(options?.headers || {})
            }
        });
    } catch (error) {
        const target = (() => {
            try {
                return new URL(url).host;
            } catch {
                return url;
            }
        })();

        throw new Error(
            `${label} network request failed for ${target}: ${error.message}${getFetchErrorDetail(error)}`
        );
    }
};

const normalizeKey = (key) => String(key).replace(/[_\-\s]/g, "").toLowerCase();

const findValue = (source, aliases) => {
    if (!source || typeof source !== "object") return null;

    const normalizedAliases = aliases.map(normalizeKey);
    const stack = [source];

    while (stack.length) {
        const current = stack.pop();
        if (!current || typeof current !== "object") continue;

        for (const [key, value] of Object.entries(current)) {
            if (normalizedAliases.includes(normalizeKey(key))) {
                return value;
            }

            if (value && typeof value === "object") {
                stack.push(value);
            }
        }
    }

    return null;
};

const getTokenExpiresAt = (data) => {
    const expiresIn = findValue(data, ["expires_in", "expiresIn", "expires"]);
    const seconds = Number(expiresIn);
    if (!Number.isFinite(seconds) || seconds <= 0) return null;

    return Date.now() + seconds * 1000;
};

const requestAccessToken = async () => {
    const clientId = getClientId();
    const clientSecret = getClientSecret();

    if (!clientId || !clientSecret) {
        throw new Error("Artax cloud ARTAX_CLIENT_ID/ARTAX_SECRET is missing in .env");
    }

    const response = await fetchArtax(
        ARTAX_TOKEN_URL,
        {
            method: "POST",
            headers: {
                Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
                "Content-Type": "application/x-www-form-urlencoded",
                Accept: "application/json"
            },
            body: new URLSearchParams({
                grant_type: "client_credentials"
            })
        },
        "Artax token"
    );

    const data = await parseResponseBody(response);

    if (!response.ok) {
        throw new Error(buildErrorMessage("Failed to generate Artax cloud token", response, data));
    }

    const accessToken = findValue(data, ["access_token", "accessToken", "token"]);
    if (!accessToken) {
        throw new Error("Artax token response did not include access_token");
    }

    cachedToken = {
        accessToken,
        expiresAt: getTokenExpiresAt(data)
    };

    return cachedToken;
};

const getAccessToken = async () => {
    if (cachedToken?.accessToken) {
        const expiresAt = cachedToken.expiresAt;
        if (!expiresAt || expiresAt - Date.now() > 30000) {
            return cachedToken.accessToken;
        }
    }

    const token = await requestAccessToken();
    return token.accessToken;
};

const extractPurchaseRows = (data) => {
    if (!data) return [];
    if (Array.isArray(data)) return data;

    const nestedRows = findValue(data, [
        "data",
        "rows",
        "result",
        "results",
        "purchases",
        "purchase"
    ]);

    if (Array.isArray(nestedRows)) return nestedRows;
    if (nestedRows && typeof nestedRows === "object") return [nestedRows];
    if (typeof data === "object") return [data];

    return [];
};

const fetchLocalPurchases = async ({ token, peppolId }) => {
    const url = new URL(ARTAX_LOCAL_PURCHASE_URL);
    url.searchParams.set("peppolid", peppolId);

    const response = await fetchArtax(
        url.toString(),
        {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json"
            }
        },
        "Artax local purchase"
    );

    const data = await parseResponseBody(response);

    if (!response.ok) {
        throw new Error(buildErrorMessage("Failed to fetch Artax local purchase", response, data));
    }

    return extractPurchaseRows(data);
};

const postLocalStatus = async ({ token, queueId, instanceIdentifier, localId }) => {
    const response = await fetchArtax(
        ARTAX_LOCAL_STATUS_URL,
        {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                Accept: "application/json, text/plain, */*"
            },
            body: JSON.stringify({
                Queueid: queueId,
                instanceIdentifier,
                localId
            })
        },
        "Artax local status"
    );

    const data = await parseResponseBody(response);

    if (!response.ok) {
        throw new Error(buildErrorMessage("Failed to post Artax local status", response, data));
    }

    return data;
};

const postInvoiceValidationError = async (errorDetails) => {
    const token = await getAccessToken();

    const response = await fetchArtax(
        ARTAX_ERROR_URL,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                Accept: "application/json, text/plain, */*"
            },
            body: JSON.stringify({
                ReceiverId: normalizeParticipantId(errorDetails.SenderId),
                InstanceIdentifier: errorDetails.InstanceIdentifier,
                InvNumber: errorDetails.InvNumber,
                ErrorAt: errorDetails.ErrorAt,
                Customer: errorDetails.Customer,
                status: "Validation Error",
                Error: errorDetails.Error,
                InvoiceAmt: errorDetails.InvoiceAmt,
                InvDate: errorDetails.InvDate
            })
        },
        "Artax validation error"
    );

    const data = await parseResponseBody(response);

    if (!response.ok) {
        throw new Error(buildErrorMessage("Failed to post Artax validation error", response, data));
    }

    return data;
};

const getRowValue = (row, aliases) => findValue(row, aliases);

const processPurchaseRow = async ({ token, row }) => {
    const cloudQueueId = getRowValue(row, ["CloudQueueID", "QueueId"]);
    const instanceIdentifier = getRowValue(row, ["InstanceIdentifier"]);

    const existingPurchase = await artaxPurchaseRepository.findExistingPurchase({
        cloudQueueId,
        instanceIdentifier
    });

    if (existingPurchase) {
        await postLocalStatus({
            token,
            queueId: cloudQueueId || existingPurchase.CloudQueueID,
            instanceIdentifier: instanceIdentifier || existingPurchase.InstanceIdentifier,
            localId: existingPurchase.ID
        });

        return {
            skipped: true,
            cloudQueueId,
            instanceIdentifier,
            localId: existingPurchase.ID,
            message: "Purchase already exists locally; status posted"
        };
    }

    const inserted = await artaxPurchaseRepository.insertPurchase(row);

    await postLocalStatus({
        token,
        queueId: inserted.cloudQueueId,
        instanceIdentifier: inserted.instanceIdentifier,
        localId: inserted.id
    });

    return {
        skipped: false,
        cloudQueueId: inserted.cloudQueueId,
        instanceIdentifier: inserted.instanceIdentifier,
        localId: inserted.id
    };
};

const syncArtaxCloudPurchases = async () => {
    console.log(`${logPrefix()} running`);

    if (isRunning) {
        console.log(`${logPrefix()} skipped: previous run is still processing`);
        return {
            skipped: true,
            message: "Artax cloud sync is already running"
        };
    }

    isRunning = true;

    try {
        const peppolId = await artaxPurchaseRepository.getSellerPeppolId();
        if (!peppolId) {
            console.log(`${logPrefix()} skipped: E_Seller.ElectronicAddress is missing`);
            return {
                skipped: true,
                message: "E_Seller.ElectronicAddress is missing"
            };
        }

        const token = await getAccessToken();
        const rows = await fetchLocalPurchases({ token, peppolId });

        if (!rows.length) {
            console.log(`${logPrefix()} no local purchases found for ${peppolId}`);
            return {
                processed: 0,
                insertedCount: 0,
                skippedCount: 0
            };
        }

        const results = [];

        for (const row of rows) {
            const result = await processPurchaseRow({ token, row });
            results.push(result);

            if (!result.skipped) {
                console.log(
                    `${logPrefix()} inserted local purchase QueueId=${result.cloudQueueId}, localId=${result.localId}`
                );
            }
        }

        const insertedCount = results.filter((result) => !result.skipped).length;
        const skippedCount = results.length - insertedCount;

        return {
            processed: results.length,
            insertedCount,
            skippedCount,
            results
        };
    } finally {
        isRunning = false;
    }
};

module.exports = {
    postInvoiceValidationError,
    syncArtaxCloudPurchases
};
