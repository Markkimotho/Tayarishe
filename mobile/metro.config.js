const { getDefaultConfig } = require('expo/metro-config');
require('./scripts/prepare-math.cjs');
module.exports = getDefaultConfig(__dirname);
