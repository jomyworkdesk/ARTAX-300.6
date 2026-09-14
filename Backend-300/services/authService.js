const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const authRepository = require("../repositories/authRepository");
const appConfig = require("../config/appConfig");

const backgroundInsertLoginLog = (data) => {
    authRepository.insertLoginLog(data).catch((err) => {
        console.error("Background log error:", err);
    });
};

const getTokenExpirySecondsUntilMidnight = () => {
    const now = new Date();
    const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0
    );
    return Math.floor((midnight.getTime() - now.getTime()) / 1000);
};

/**
 * Get all active agents without web login (for signup)
 */
const getAgents = async () => {
    const agents = await authRepository.getActiveAgentsWithoutWebLogin();
    return {
        success: true,
        count: agents.length,
        data: agents
    };
};

/**
 * Create a new web login (signup)
 */
const signup = async ({ AgentId, UserName, Password }) => {
    if (!UserName || !Password) {
        return {
            status: 400,
            body: {
                success: false,
                message: "UserName and Password are required"
            }
        };
    }

    if (AgentId !== undefined && typeof AgentId !== "number") {
        return {
            status: 400,
            body: {
                success: false,
                message: "AgentId must be a number when provided"
            }
        };
    }

    const existingUser = await authRepository.findActiveWebLoginByUserName(UserName);
    if (existingUser) {
        return {
            status: 409,
            body: {
                success: false,
                message: "UserName already exists"
            }
        };
    }

    const effectiveAgentId = typeof AgentId === "number"
        ? AgentId
        : await authRepository.getNextWebLoginAgentId();

    const duplicate = await authRepository.findWebLoginByAgentIdOrUserName({
        AgentId: effectiveAgentId,
        UserName
    });

    if (duplicate) {
        return {
            status: 409,
            body: {
                success: false,
                message: "User already exists for this agent or username"
            }
        };
    }

    const hashedPassword = await bcrypt.hash(Password, 10);
    const created = await authRepository.createWebLogin({
        AgentId: effectiveAgentId,
        UserName,
        hashedPassword
    });

    return {
        status: 201,
        body: {
            success: true,
            message: "Signup created successfully",
            data: {
                AutoIndex: created?.AutoIndex || null,
                AgentId: effectiveAgentId,
                UserName,
                IsActive: true
            }
        }
    };
};

/**
 * Login with username and password (web login)
 */
const login = async ({
    UserName,
    Password,
    IPAddress,
    Browser,
    Country,
    City,
    Latitude,
    Longitude
}) => {
    if (!UserName || !Password) {
        return {
            status: 400,
            body: {
                success: false,
                message: "UserName and Password are required"
            }
        };
    }

    const user = await authRepository.findActiveWebLoginByUserName(UserName);

    if (!user) {
        backgroundInsertLoginLog({
            UserName,
            LoginStatus: "Failed",
            FailureReason: "Invalid username or password",
            IPAddress,
            Browser,
            Country,
            City,
            Latitude,
            Longitude
        });
        return {
            status: 401,
            body: {
                success: false,
                message: "Invalid username or password"
            }
        };
    }

    const isPasswordValid = await bcrypt.compare(Password, user.Password);
    if (!isPasswordValid) {
        backgroundInsertLoginLog({
            UserName,
            LoginStatus: "Failed",
            FailureReason: "Invalid username or password",
            IPAddress,
            Browser,
            Country,
            City,
            Latitude,
            Longitude
        });
        return {
            status: 401,
            body: {
                success: false,
                message: "Invalid username or password"
            }
        };
    }

    const SessionId = uuidv4();
    const token = jwt.sign(
        { AgentId: user.AgentId, UserName: user.UserName, SessionId },
        appConfig.jwtSecret,
        { expiresIn: getTokenExpirySecondsUntilMidnight() }
    );

    backgroundInsertLoginLog({
        AgentId: user.AgentId,
        UserName: user.UserName,
        LoginStatus: "Success",
        SessionId,
        IPAddress,
        Browser,
        Country,
        City,
        Latitude,
        Longitude
    });

    return {
        status: 200,
        body: {
            success: true,
            message: "Login successful",
            data: {
                AgentId: user.AgentId,
                UserName: user.UserName,
                IsActive: user.IsActive,
                token,
                SessionId
            }
        }
    };
};

/**
 * Validate reset password identity details against the agents table
 */
const validateResetDetails = async ({ UserName, FirstName, DisplayName }) => {
    if (!UserName || !FirstName || !DisplayName) {
        return {
            status: 400,
            body: {
                success: false,
                message: "UserName, FirstName and DisplayName are required"
            }
        };
    }

    const agent = await authRepository.findAgentByResetDetails({
        UserName,
        FirstName,
        DisplayName
    });

    if (!agent) {
        return {
            status: 404,
            body: {
                success: false,
                message: "Agent details do not match our records"
            }
        };
    }

    return {
        status: 200,
        body: {
            success: true,
            message: "Agent details verified successfully",
            data: {
                AgentId: agent.idAgents,
                UserName: agent.cAgentName,
                FirstName: agent.cFirstName,
                DisplayName: agent.cDisplayName
            }
        }
    };
};

/**
 * Reset password by validating details and saving into E_WebLogin
 */
const resetPassword = async ({ UserName, FirstName, DisplayName, Password }) => {
    const validationResult = await validateResetDetails({
        UserName,
        FirstName,
        DisplayName
    });

    if (validationResult.status !== 200) {
        return validationResult;
    }

    const hashedPassword = await bcrypt.hash(Password, 10);
    const saved = await authRepository.upsertWebLoginPassword({
        AgentId: validationResult.body.data.AgentId,
        UserName: validationResult.body.data.UserName,
        hashedPassword
    });

    return {
        status: 200,
        body: {
            success: true,
            message: "Password updated successfully",
            data: saved
        }
    };
};

/**
 * Insert a login log entry
 */
const insertLoginLog = async (payload) => {
    const created = await authRepository.insertLoginLog(payload);
    return {
        success: true,
        message: "Login log inserted successfully",
        LogID: created?.LogID || null
    };
};

/**
 * Update logout time for a login log
 */
const logout = async ({ LogID, SessionId, AgentId }) => {
    if (!LogID && !SessionId) {
        return {
            status: 400,
            body: {
                success: false,
                message: "LogID or SessionId is required"
            }
        };
    }

    const updatedRows = await authRepository.updateLogoutTime({
        LogID,
        SessionId,
        AgentId
    });

    if (updatedRows === 0) {
        return {
            status: 404,
            body: {
                success: false,
                message: "Log record not found"
            }
        };
    }

    return {
        status: 200,
        body: {
            success: true,
            message: "Logout time updated successfully"
        }
    };
};

module.exports = {
    getAgents,
    signup,
    login,
    validateResetDetails,
    resetPassword,
    insertLoginLog,
    logout
};
