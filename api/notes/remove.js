const { endpoint, removeNotes } = require('../_lib/dash.js');

module.exports = endpoint({ POST: removeNotes });
