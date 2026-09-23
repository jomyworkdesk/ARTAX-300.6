SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF EXISTS (
    SELECT 1
    FROM sys.columns AS column_info
    INNER JOIN sys.types AS type_info
        ON column_info.user_type_id = type_info.user_type_id
    WHERE column_info.object_id = OBJECT_ID(N'[dbo].[EM_UnitOfMeasure_UNECE]')
      AND column_info.[name] = N'Mapped'
      AND type_info.[name] IN (N'tinyint', N'smallint', N'int', N'bigint')
)
BEGIN
    ALTER TABLE [dbo].[EM_UnitOfMeasure_UNECE]
        ALTER COLUMN [Mapped] NVARCHAR(10) NULL;

    -- Numeric values belong to the previous ERP and cannot identify Sage 300 UOM codes.
    UPDATE [dbo].[EM_UnitOfMeasure_UNECE]
    SET [Mapped] = NULL;
END;

IF EXISTS (
    SELECT 1
    FROM sys.columns AS column_info
    INNER JOIN sys.types AS type_info
        ON column_info.user_type_id = type_info.user_type_id
    WHERE column_info.object_id = OBJECT_ID(N'[dbo].[EM_CurrencyCode_ISO4217]')
      AND column_info.[name] = N'Mapped'
      AND type_info.[name] IN (N'tinyint', N'smallint', N'int', N'bigint')
)
BEGIN
    ALTER TABLE [dbo].[EM_CurrencyCode_ISO4217]
        ALTER COLUMN [Mapped] NVARCHAR(10) NULL;

    -- Numeric values belong to the previous ERP and cannot identify Sage 300 currency codes.
    UPDATE [dbo].[EM_CurrencyCode_ISO4217]
    SET [Mapped] = NULL;
END;

COMMIT TRANSACTION;
