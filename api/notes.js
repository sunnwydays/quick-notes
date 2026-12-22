const { endpoint, getNotes, postNotes } = require('./_lib/dash.js');

module.exports = endpoint({ GET: getNotes, POST: postNotes });
