const { endpoint, moveNote } = require('../_lib/dash.js');

module.exports = endpoint({ POST: moveNote });
