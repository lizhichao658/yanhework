const dictionary = require('./dictionary')
const { createEngine } = require('./rule-engine')
const engine = createEngine(dictionary)
module.exports = { engine, DICTIONARY_VERSION: dictionary.version }
