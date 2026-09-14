const appConfig = {
    port: Number(process.env.PORT),
    host: process.env.HOST || "0.0.0.0",
    jwtSecret: process.env.JWT_SECRET || "art_gateway_secret_key",
    invoiceSyncCron: process.env.INVOICE_SYNC_CRON || "*/30 * * * * *",
    autoSendCron: process.env.AUTO_SEND_CRON || "*/30 * * * * *",
    nodeEnv: process.env.NODE_ENV || "development",
    artaxCloudCron: process.env.ARTAX_CLOUD_CRON || "*/5 * * * * *",
    artaxCloudEnabled: String(process.env.ARTAX_CLOUD_ENABLED || "true").toLowerCase() !== "false",
};

module.exports = appConfig;
