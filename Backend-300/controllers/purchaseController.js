const purchaseService = require("../services/purchaseService");

const getDashboard = async (req, res) => {
    try {
        const dashboard = await purchaseService.getDashboard(
            req.query.fromDate,
            req.query.toDate,
            req.query.invoiceTypeCode
        );
        return res.json(dashboard);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getPurchases = async (req, res) => {
    try {
        const purchases = await purchaseService.getPurchases(
            req.query.type,
            req.query.fromDate,
            req.query.toDate,
            req.query.invoiceTypeCode
        );
        return res.json(purchases);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const getPurchaseDetails = async (req, res) => {
    try {
        const purchaseDetails = await purchaseService.getPurchaseDetails(
            req.params.invNumber,
            req.query.invoiceTypeCode
        );
        return res.json(purchaseDetails);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

const exportPurchases = async (req, res) => {
    try {
        const excel = await purchaseService.exportPurchases(
            req.query.fromDate,
            req.query.toDate,
            req.query.search,
            req.query.invoiceTypeCode
        );

        const today = new Date().toISOString().slice(0, 10);
        res.set(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
        res.set(
            "Content-Disposition",
            `attachment; filename="cloud-purchases-${today}.xlsx"`
        );
        return res.send(excel);
    } catch (error) {
        return res.status(500).send(error.message);
    }
};

module.exports = {
    getDashboard,
    getPurchases,
    getPurchaseDetails,
    exportPurchases
};
