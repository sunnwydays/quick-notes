const { endpoint, getCategories } = require('./_lib/dash.js');

module.exports = endpoint({ GET: getCategories });
