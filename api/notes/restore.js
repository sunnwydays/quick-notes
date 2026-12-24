const { endpoint, restoreNotes } = require('../_lib/dash.js');

module.exports = endpoint({ POST: restoreNotes });
