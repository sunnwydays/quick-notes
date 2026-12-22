const { endpoint, completeNotes } = require('../_lib/dash.js');

module.exports = endpoint({ POST: completeNotes });
