const configureService = require('../services/configureService');
const { asyncHandler } = require('../middleware/errorHandler');

const getMasters = asyncHandler(async (req, res) => {
    const data = await configureService.getMasters();
    res.json({ success: true, data });
});

const updateMaster = asyncHandler(async (req, res) => {
    const { type, isActive } = req.body;
    if (!type) {
        return res.status(400).json({ success: false, message: 'Type is required' });
    }
    const data = await configureService.updateMaster(type, isActive);
    res.json({ success: true, data });
});

const getSellerDetails = asyncHandler(async (req, res) => {
    const data = await configureService.getSellerDetails();
    res.json({ success: true, data });
});

const updateSellerDetails = asyncHandler(async (req, res) => {
    const { orgId, sellerName } = req.body;

    if (orgId === undefined || orgId === null || orgId === '') {
        return res.status(400).json({ success: false, message: 'orgId is required' });
    }

    if (!sellerName || !sellerName.trim()) {
        return res.status(400).json({ success: false, message: 'Seller Name is required' });
    }

    const data = await configureService.updateSellerDetails(req.body);
    res.json({ success: true, data });
});

const getBuyers = asyncHandler(async (req, res) => {
    const data = await configureService.getBuyers();
    res.json({ success: true, data });
});

const getBuyerDetails = asyncHandler(async (req, res) => {
    const data = await configureService.getBuyerDetails(req.params.idCust);
    res.json({ success: true, data });
});

const updateBuyerDetails = asyncHandler(async (req, res) => {
    const { idCust, id, buyerName } = req.body;

    if (!idCust && !id) {
        return res.status(400).json({ success: false, message: 'idCust is required' });
    }

    if (!buyerName || !buyerName.trim()) {
        return res.status(400).json({ success: false, message: 'Buyer Name is required' });
    }

    const data = await configureService.updateBuyerDetails(req.body);
    res.json({ success: true, data });
});

const getStateMapping = asyncHandler(async (req, res) => {
    const data = await configureService.getStateMapping();
    res.json({ success: true, data });
});

const updateStateMapping = asyncHandler(async (req, res) => {
    const { mappings } = req.body;
    if (!mappings || !Array.isArray(mappings)) {
        return res.status(400).json({ success: false, message: 'Mappings array is required' });
    }
    const data = await configureService.updateStateMapping(mappings);
    res.json({ success: true, data });
});

const getCountryMapping = asyncHandler(async (req, res) => {
    const data = await configureService.getCountryMapping();
    res.json({ success: true, data });
});

const updateCountryMapping = asyncHandler(async (req, res) => {
    const { mappings } = req.body;
    if (!mappings || !Array.isArray(mappings)) {
        return res.status(400).json({ success: false, message: 'Mappings array is required' });
    }
    const data = await configureService.updateCountryMapping(mappings);
    res.json({ success: true, data });
});

const getInvoiceTypeMapping = asyncHandler(async (req, res) => {
    const data = await configureService.getInvoiceTypeMapping();
    res.json({ success: true, data });
});

const updateInvoiceTypeMapping = asyncHandler(async (req, res) => {
    const { mappings } = req.body;
    await configureService.updateInvoiceTypeMapping(mappings);
    res.json({ success: true, message: 'Invoice Type mappings updated' });
});

const getAccountReceivableMapping = asyncHandler(async (req, res) => {
    const data = await configureService.getAccountReceivableMapping();
    res.json({ success: true, data });
});

const updateAccountReceivableMapping = asyncHandler(async (req, res) => {
    const { mappings } = req.body;
    if (!mappings || !Array.isArray(mappings)) {
        return res.status(400).json({ success: false, message: 'Mappings array is required' });
    }
    const data = await configureService.updateAccountReceivableMapping(mappings);
    res.json({ success: true, data });
});

const getUnitMapping = asyncHandler(async (req, res) => {
    const data = await configureService.getUnitMapping();
    res.json({ success: true, data });
});

const updateUnitMapping = asyncHandler(async (req, res) => {
    const { mappings } = req.body;
    if (!mappings || !Array.isArray(mappings)) {
        return res.status(400).json({ success: false, message: 'Mappings array is required' });
    }
    const data = await configureService.updateUnitMapping(mappings);
    res.json({ success: true, data });
});

const getCurrencyMapping = asyncHandler(async (req, res) => {
    const data = await configureService.getCurrencyMapping();
    res.json({ success: true, data });
});

const updateCurrencyMapping = asyncHandler(async (req, res) => {
    const { mappings } = req.body;
    if (!mappings || !Array.isArray(mappings)) {
        return res.status(400).json({ success: false, message: 'Mappings array is required' });
    }
    const data = await configureService.updateCurrencyMapping(mappings);
    res.json({ success: true, data });
});

const getVatMapping = asyncHandler(async (req, res) => {
    const data = await configureService.getVatMapping();
    res.json({ success: true, data });
});

const getAutoSend = asyncHandler(async (req, res) => {
    const data = await configureService.getAutoSend();
    res.json({ success: true, data });
});

const updateAutoSend = asyncHandler(async (req, res) => {
    const autosend = req.body?.autosend ?? req.body?.autoSendOn;
    if (autosend === undefined || autosend === null || autosend === '') {
        return res.status(400).json({ success: false, message: 'autosend is required' });
    }
    const normalized = Number(autosend);
    const isBooleanValue = autosend === true || autosend === false || String(autosend).toLowerCase() === 'true' || String(autosend).toLowerCase() === 'false';
    if (!isBooleanValue && normalized !== 1 && normalized !== 2) {
        return res.status(400).json({ success: false, message: 'autosend must be 1 or 2' });
    }

    const data = await configureService.updateAutoSend(autosend);
    res.json({ success: true, data });
});



const updateVatMapping = asyncHandler(async (req, res) => {
    const { mappings } = req.body;
    if (!mappings || !Array.isArray(mappings)) {
        return res.status(400).json({ success: false, message: 'Mappings array is required' });
    }
    const data = await configureService.updateVatMapping(mappings);
    res.json({ success: true, data });
});

module.exports = {
    getMasters,
    updateMaster,
    getSellerDetails,
    updateSellerDetails,
    getBuyers,
    getBuyerDetails,
    updateBuyerDetails,
    getStateMapping,
    updateStateMapping,
    getCountryMapping,
    updateCountryMapping,
    getInvoiceTypeMapping,
    updateInvoiceTypeMapping,
    getAccountReceivableMapping,
    updateAccountReceivableMapping,
    getUnitMapping,
    updateUnitMapping,
    getVatMapping,
    updateVatMapping,
    getCurrencyMapping,
    updateCurrencyMapping,
    getAutoSend,
    updateAutoSend,
};
