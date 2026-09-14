const { syncArtaxCloudPurchases } = require("../services/artaxCloudService");
const { saveCronLog } = require("../repositories/cronLogRepository");

const writeCronLog = async (logDetails) => {
    try {
        await saveCronLog({
            type: "artaxcloud",
            logDetails
        });
    } catch (logError) {
        console.error(
            `[ArtaxCloud ${new Date().toISOString()}] cron log error: ${logError.message || logError}`
        );
    }
};

async function artaxCloudJob() {
    try {
        const result = await syncArtaxCloudPurchases();

        await writeCronLog({
            status: result?.skipped ? "skipped" : "completed",
            ...result
        });

        return result;
    } catch (error) {
        console.error(
            `[ArtaxCloud ${new Date().toISOString()}] job error: ${error.message || error}`
        );

        await writeCronLog({
            status: "error",
            message: error.message || "Artax cloud sync cron failed"
        });
    }
}

module.exports = artaxCloudJob;
