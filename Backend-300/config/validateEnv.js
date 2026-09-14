require("dotenv").config();

const validateEnvironment = () => {
    const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);
    const hasDiscreteDbConfig = Boolean(
        process.env.DB_USER &&
            process.env.DB_PASSWORD &&
            process.env.DB_SERVER &&
            process.env.DB_NAME
    );

    const requiredEnvVars = ["JWT_SECRET", "PORT", "HOST"];
    const missingVars = requiredEnvVars.filter(
        (envVar) => !process.env[envVar]
    );

    if (!hasDatabaseUrl && !hasDiscreteDbConfig) {
        missingVars.unshift(
            "DATABASE_URL or DB_USER/DB_PASSWORD/DB_SERVER/DB_NAME"
        );
    }

    if (missingVars.length > 0) {
        throw new Error(
            `Missing required environment variables: ${missingVars.join(", ")}. ` +
                "Please check your .env file or create one based on .env.example"
        );
    }

    const port = Number(process.env.PORT);
    if (Number.isNaN(port) || port < 1 || port > 65535) {
        throw new Error(
            `PORT must be a valid number between 1 and 65535. Got: ${process.env.PORT}`
        );
    }

    if (process.env.JWT_SECRET === "art_gateway_secret_key") {
        console.warn(
            "WARNING: Using default JWT_SECRET. Please set a secure JWT_SECRET in production."
        );
    }

    console.log("Environment validation passed");
};

module.exports = validateEnvironment;
