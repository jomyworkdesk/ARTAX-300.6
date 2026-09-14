const db = require("../db");
const {
    getUnqualifiedIdentifier,
    resolveIdentifier
} = require("../config/databaseSchema");

const PURCHASE_TABLE = "E_Purchase";
const SELLER_TABLE = "E_Seller";

const columnCache = new Map();
const columnMetadataCache = new Map();

const quoteIdentifier = (identifier) => `[${String(identifier).replace(/]/g, "]]")}]`;

const normalizeKey = (value) =>
    String(value || "")
        .replace(/[_\-\s]/g, "")
        .toLowerCase();

const getTableColumns = async (tableName) => {
    const physicalTableName = getUnqualifiedIdentifier(resolveIdentifier(tableName));

    if (columnCache.has(physicalTableName)) {
        return columnCache.get(physicalTableName);
    }

    const rows = await db.query`
        SELECT [COLUMN_NAME]
        FROM [INFORMATION_SCHEMA].[COLUMNS]
        WHERE [TABLE_NAME] = ${physicalTableName}
        ORDER BY [ORDINAL_POSITION]
    `;

    const columns = rows.map((row) => row.COLUMN_NAME);
    columnCache.set(physicalTableName, columns);
    return columns;
};

const getTableColumnMetadata = async (tableName) => {
    const physicalTableName = getUnqualifiedIdentifier(resolveIdentifier(tableName));

    if (columnMetadataCache.has(physicalTableName)) {
        return columnMetadataCache.get(physicalTableName);
    }

    const rows = await db.query`
        SELECT
            C.[COLUMN_NAME],
            C.[DATA_TYPE],
            COLUMNPROPERTY(OBJECT_ID(C.[TABLE_SCHEMA] + '.' + C.[TABLE_NAME]), C.[COLUMN_NAME], 'IsIdentity') AS [IsIdentity]
        FROM [INFORMATION_SCHEMA].[COLUMNS] C
        WHERE C.[TABLE_NAME] = ${physicalTableName}
        ORDER BY [ORDINAL_POSITION]
    `;

    columnMetadataCache.set(physicalTableName, rows);
    return rows;
};

const isBinaryColumn = (columnMetadata, columnName) => {
    const metadata = columnMetadata.find(
        (column) => normalizeKey(column.COLUMN_NAME) === normalizeKey(columnName)
    );

    return ["binary", "varbinary", "image"].includes(
        String(metadata?.DATA_TYPE || "").toLowerCase()
    );
};

const isIdentityColumn = (columnMetadata, columnName) => {
    const metadata = columnMetadata.find(
        (column) => normalizeKey(column.COLUMN_NAME) === normalizeKey(columnName)
    );

    return Number(metadata?.IsIdentity) === 1;
};

const findColumn = (columns, name) => {
    const normalizedName = normalizeKey(name);
    return columns.find((column) => normalizeKey(column) === normalizedName);
};

const getSellerPeppolId = async () => {
    const columns = await getTableColumns(SELLER_TABLE);
    const electronicAddressColumn = findColumn(columns, "ElectronicAddress");
    const idColumn =
        findColumn(columns, "idEntities") ||
        findColumn(columns, "ID") ||
        columns[0];

    if (!electronicAddressColumn) {
        throw new Error("E_Seller.ElectronicAddress column was not found");
    }

    const rows = await db.queryStatement(
        `SELECT TOP (1) ${quoteIdentifier(electronicAddressColumn)} AS [ElectronicAddress]
         FROM ${quoteIdentifier(SELLER_TABLE)}
         WHERE NULLIF(LTRIM(RTRIM(${quoteIdentifier(electronicAddressColumn)})), '') IS NOT NULL
         ORDER BY ${quoteIdentifier(idColumn)}`,
        []
    );

    const electronicAddress = rows[0]?.ElectronicAddress;
    if (!electronicAddress) return null;

    const value = String(electronicAddress).trim();
    return value.startsWith("0235:") ? value : `0235:${value}`;
};

const getMappedValue = (purchaseRow, targetColumn) => {
    const specialMappings = {
        CloudID: "ID",
        CloudQueueID: "QueueId"
    };

    const sourceKey = specialMappings[targetColumn] || targetColumn;
    const rowKey = Object.keys(purchaseRow || {}).find(
        (key) => normalizeKey(key) === normalizeKey(sourceKey)
    );

    return rowKey ? purchaseRow[rowKey] : undefined;
};

const findExistingPurchase = async ({ cloudQueueId, instanceIdentifier }) => {
    const columns = await getTableColumns(PURCHASE_TABLE);
    const idColumn = findColumn(columns, "ID");
    const queueIdColumn = findColumn(columns, "CloudQueueID") || findColumn(columns, "QueueId");
    const instanceIdentifierColumn = findColumn(columns, "InstanceIdentifier");

    if (!idColumn || (!queueIdColumn && !instanceIdentifierColumn)) return null;

    const conditions = [];
    const values = [];

    if (queueIdColumn && cloudQueueId !== undefined && cloudQueueId !== null && cloudQueueId !== "") {
        conditions.push(`${quoteIdentifier(queueIdColumn)} = @p${values.length}`);
        values.push(cloudQueueId);
    }

    if (
        instanceIdentifierColumn &&
        instanceIdentifier !== undefined &&
        instanceIdentifier !== null &&
        instanceIdentifier !== ""
    ) {
        conditions.push(`${quoteIdentifier(instanceIdentifierColumn)} = @p${values.length}`);
        values.push(instanceIdentifier);
    }

    if (!conditions.length) return null;

    const rows = await db.queryStatement(
        `SELECT TOP (1)
            ${quoteIdentifier(idColumn)} AS [ID],
            ${queueIdColumn ? `${quoteIdentifier(queueIdColumn)} AS [CloudQueueID],` : ""}
            ${instanceIdentifierColumn ? `${quoteIdentifier(instanceIdentifierColumn)} AS [InstanceIdentifier]` : "NULL AS [InstanceIdentifier]"}
         FROM ${quoteIdentifier(PURCHASE_TABLE)}
         WHERE ${conditions.join(" OR ")}`,
        values
    );

    return rows[0] || null;
};

const insertPurchase = async (purchaseRow) => {
    const columns = await getTableColumns(PURCHASE_TABLE);
    const columnMetadata = await getTableColumnMetadata(PURCHASE_TABLE);
    const idColumn = findColumn(columns, "ID");

    if (!idColumn) {
        throw new Error("E_Purchase.ID column was not found");
    }

    const valuesByColumn = {};

    for (const column of columns) {
        if (isIdentityColumn(columnMetadata, column)) {
            continue;
        }

        const value = getMappedValue(purchaseRow, column);
        if (value !== undefined) {
            valuesByColumn[column] = value === "" ? null : value;
        }
    }

    const insertColumns = Object.keys(valuesByColumn);
    if (!insertColumns.length) {
        throw new Error("No matching E_Purchase columns found in Artax purchase row");
    }

    const columnSql = insertColumns.map(quoteIdentifier).join(", ");
    const valueSql = insertColumns
        .map((column, index) =>
            isBinaryColumn(columnMetadata, column)
                ? `CONVERT(varbinary(max), @p${index})`
                : `@p${index}`
        )
        .join(", ");
    const values = insertColumns.map((column) => valuesByColumn[column]);

    const rows = await db.queryStatement(
        `INSERT INTO ${quoteIdentifier(PURCHASE_TABLE)} (${columnSql})
         OUTPUT INSERTED.${quoteIdentifier(idColumn)} AS [ID]
         VALUES (${valueSql})`,
        values
    );

    return {
        id: rows[0]?.ID ?? valuesByColumn[idColumn],
        cloudQueueId: getMappedValue(purchaseRow, "CloudQueueID"),
        instanceIdentifier: getMappedValue(purchaseRow, "InstanceIdentifier")
    };
};

module.exports = {
    findExistingPurchase,
    getSellerPeppolId,
    insertPurchase
};
