const sql = require("mssql");

const toBoolean = (value, defaultValue = false) => {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }

    if (typeof value === "boolean") {
        return value;
    }

    return String(value).toLowerCase() === "true";
};

const stripBraces = (value) => {
    if (typeof value !== "string") return value;
    if (value.startsWith("{") && value.endsWith("}")) {
        return value.slice(1, -1);
    }
    return value;
};

const parseDatabaseUrl = (databaseUrl) => {
    if (!databaseUrl) return null;

    const normalized = databaseUrl.replace(/^sqlserver:\/\//i, "");
    const [serverPart, ...segments] = normalized.split(";");
    const [server, portText] = serverPart.split(":");
    const values = {};

    for (const segment of segments) {
        const separatorIndex = segment.indexOf("=");
        if (separatorIndex === -1) continue;

        const key = segment.slice(0, separatorIndex).trim().toLowerCase();
        const value = segment.slice(separatorIndex + 1).trim();
        values[key] = stripBraces(value);
    }

    return {
        user: values.user,
        password: values.password,
        server,
        port: portText ? Number(portText) : 1433,
        database: values.database,
        options: {
            encrypt: toBoolean(values.encrypt, true),
            trustServerCertificate: toBoolean(
                values.trustservercertificate,
                true
            )
        }
    };
};

const getConfig = () => {
    if (
        process.env.DB_USER &&
        process.env.DB_PASSWORD &&
        process.env.DB_SERVER &&
        process.env.DB_NAME
    ) {
        return {
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            server: process.env.DB_SERVER,
            port: Number(process.env.DB_PORT) || 1433,
            database: process.env.DB_NAME,
            options: {
                encrypt: toBoolean(process.env.DB_ENCRYPT, true),
                trustServerCertificate: toBoolean(
                    process.env.DB_TRUST_CERT,
                    true
                )
            }
        };
    }

    return parseDatabaseUrl(process.env.DATABASE_URL);
};

const dbConfig = {
    ...(getConfig() || {}),
    pool: {
        max: Number(process.env.DB_POOL_MAX) || 10,
        min: Number(process.env.DB_POOL_MIN) || 0,
        idleTimeoutMillis: Number(process.env.DB_POOL_IDLE_MS) || 30000
    },
    requestTimeout: Number(process.env.DB_REQUEST_TIMEOUT) || 30000,
    connectionTimeout: Number(process.env.DB_CONNECTION_TIMEOUT) || 30000
};

let poolPromise;

const getPool = async () => {
    if (!poolPromise) {
        const pool = new sql.ConnectionPool(dbConfig);
        poolPromise = pool.connect();
    }

    return poolPromise;
};

const bindRequestValues = (request, values) => {
    values.forEach((value, index) => {
        request.input(`p${index}`, value);
    });
};

const buildParameterizedStatement = (strings, values) => {
    let statement = "";

    for (let index = 0; index < strings.length; index += 1) {
        statement += strings[index];

        if (index < values.length) {
            statement += `@p${index}`;
        }
    }

    return statement;
};

const extractRecordset = (result) => {
    if (Array.isArray(result.recordsets) && result.recordsets.length > 0) {
        for (let index = result.recordsets.length - 1; index >= 0; index -= 1) {
            if (result.recordsets[index]?.length) {
                return result.recordsets[index];
            }
        }

        return result.recordsets[result.recordsets.length - 1] || [];
    }

    return result.recordset || [];
};

const createClient = (requestFactory) => ({
    async query(strings, ...values) {
        const request = requestFactory();
        bindRequestValues(request, values);
        const statement = buildParameterizedStatement(strings, values);
        const result = await request.query(statement);
        return extractRecordset(result);
    },

    async execute(strings, ...values) {
        const request = requestFactory();
        bindRequestValues(request, values);
        const statement = buildParameterizedStatement(strings, values);
        const result = await request.query(statement);
        return Array.isArray(result.rowsAffected)
            ? result.rowsAffected.reduce((sum, count) => sum + count, 0)
            : 0;
    },

    async queryUnsafe(statement) {
        const request = requestFactory();
        const result = await request.query(statement);
        return extractRecordset(result);
    },

    async executeUnsafe(statement) {
        const request = requestFactory();
        const result = await request.query(statement);
        return Array.isArray(result.rowsAffected)
            ? result.rowsAffected.reduce((sum, count) => sum + count, 0)
            : 0;
    },

    async executeStatement(statement, values = []) {
        const request = requestFactory();
        bindRequestValues(request, values);
        const result = await request.query(statement);
        return Array.isArray(result.rowsAffected)
            ? result.rowsAffected.reduce((sum, count) => sum + count, 0)
            : 0;
    },

    async queryStatement(statement, values = []) {
        const request = requestFactory();
        bindRequestValues(request, values);
        const result = await request.query(statement);
        return extractRecordset(result);
    }
});

const rootClient = createClient(() => {
    throw new Error("Database connection has not been initialized");
});

rootClient.connect = async () => {
    const pool = await getPool();
    return pool;
};

rootClient.close = async () => {
    if (!poolPromise) return;
    const pool = await poolPromise;
    await pool.close();
    poolPromise = null;
};

rootClient.query = async (strings, ...values) => {
    const pool = await getPool();
    return createClient(() => pool.request()).query(strings, ...values);
};

rootClient.execute = async (strings, ...values) => {
    const pool = await getPool();
    return createClient(() => pool.request()).execute(strings, ...values);
};

rootClient.queryUnsafe = async (statement) => {
    const pool = await getPool();
    return createClient(() => pool.request()).queryUnsafe(statement);
};

rootClient.executeUnsafe = async (statement) => {
    const pool = await getPool();
    return createClient(() => pool.request()).executeUnsafe(statement);
};

rootClient.executeStatement = async (statement, values = []) => {
    const pool = await getPool();
    return createClient(() => pool.request()).executeStatement(statement, values);
};

rootClient.queryStatement = async (statement, values = []) => {
    const pool = await getPool();
    return createClient(() => pool.request()).queryStatement(statement, values);
};

rootClient.withTransaction = async (callback) => {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
        const txClient = createClient(() => new sql.Request(transaction));
        const result = await callback(txClient);
        await transaction.commit();
        return result;
    } catch (error) {
        // A SQL error can abort and roll back the transaction automatically.
        // Do not mask that original error by attempting a second rollback (EABORT).
        if (!transaction._aborted) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                if (rollbackError?.code !== "EABORT") throw rollbackError;
            }
        }
        throw error;
    }
};

module.exports = rootClient;
