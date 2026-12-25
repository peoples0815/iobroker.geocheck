'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const config=require('../admin/jsonConfig.json');
test('native UI has responsive sizes, correct multiline property and wide native resident view',()=>{
 const settings=config.items.settings.items;
 for(const field of ['home','near','far']){assert.equal(settings[field].type,'number');assert.equal(settings[field].xs,12);assert.equal(settings[field].sm,4);assert.equal(settings[field].unit,'m');}
 assert.equal(settings.wifi.minRows,3);assert.equal(settings.wifi.maxRows,6);assert.ok(!('multiline' in settings.wifi));
 assert.equal(config.items.standardResidents.items._dm.type,'deviceManager');assert.equal(config.items.standardResidents.items._dm.smallCards,false);
 assert.equal(require('../io-package.json').common.adminUI.config,'json');
});
