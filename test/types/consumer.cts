import api = require('simhash-fast')
const pair: api.Packed = api.simhash64Packed(['cat'])
const same: boolean = api.isSimilar(pair, pair)
