require("dotenv").config();

// Validate environment variables immediately
const validateEnvironment = require("./config/validateEnv");
validateEnvironment();

const express = require("express");
const cors = require("cors");
const db = require("./db");
const appConfig = require("./config/appConfig");

const cron = require("node-cron");
const syncInvoicesJob = require("./CronJobs/invoiceSyncJob");
const autoSendJob = require("./CronJobs/autoSendJob");
const artaxCloudJob = require("./CronJobs/artaxCloudJob");

const logger = require("./utils/logger");

const app = express();

app.use(cors());
app.use(express.json());

// Logging middleware
app.use(logger.logHttpRequest);

// Error handling middleware (must be before routes)

const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");




// Routes-----------------------------------------------------------------------------------
const invoiceRoute = require("./routes/invoice");
const authRoute = require("./routes/auth");
const configureRoute = require("./routes/configure");
const organizationRoute = require("./routes/organization");
const creditNoteRoute = require("./routes/creditNote");
const purchaseRoute = require("./routes/purchase");
const logRoute = require("./routes/logs");

// Use routes--------------------------------------------------------------------------------
app.use("/api", invoiceRoute);
app.use("/api/invoice", invoiceRoute);
// Support auth endpoints under both /api/* and /api/auth/* for frontend/backward compatibility.
app.use("/api", authRoute);
app.use("/api/auth", authRoute);
app.use("/api/configure", configureRoute);
app.use("/api/organization", organizationRoute);
app.use("/api/creditnote", creditNoteRoute);
app.use("/api/purchase", purchaseRoute);
app.use("/api/logs", logRoute);

// Health check endpoint
app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok", timestamp: new Date() });
});

// 404 handler (must be after all routes)
app.use(notFoundHandler);

// Error handling middleware (must be last)
app.use(errorHandler);







db
    .connect()
    .then(() => {
        logger.info("Database connected successfully");

        cron.schedule(appConfig.invoiceSyncCron, async () => {
            await syncInvoicesJob();
        });

        cron.schedule(appConfig.autoSendCron, async () => {
            await autoSendJob();
        });

         if (appConfig.artaxCloudEnabled) {
            cron.schedule(appConfig.artaxCloudCron, async () => {
                await artaxCloudJob();
            });
        }

        app.listen(appConfig.port, appConfig.host, () => {
            logger.info(`Server running on ${appConfig.host}:${appConfig.port}`);
        });
    })
    .catch((err) => {
        logger.error("Database connection failed", { error: err.message });
        process.exit(1);
    });
