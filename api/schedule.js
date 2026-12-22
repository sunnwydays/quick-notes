const { endpoint, getSchedule } = require('./_lib/dash.js');

module.exports = endpoint({ GET: getSchedule });
