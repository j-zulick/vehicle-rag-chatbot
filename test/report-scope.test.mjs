import test from 'node:test'
import assert from 'node:assert/strict'
import {identify} from '../buyer/identity.mjs'
for (const [result,labels] of Object.entries({
J100:['Toyota Land Cruiser','Land Cruiser','100 Series','100-Series','LC 100','LC100','J100','Land Cruiser 100','2007 LC100'],
UZJ100:['UZJ100','Toyota Land Cruiser UZJ100'],
exclude:['FJ Cruiser 100 Series','Lexus LX 470','Prado','4Runner','LX470 100 Series'],
hold:['100LC','100 LC','100','HDJ100','HZJ105','100 Series HDJ100','Land Cruiser 105','Land Cruiser 200 Series','2006 LC100','JDM LC100','LC100 Canada','LC1000','aUZJ100','', 'FZJ80 100 Series','100 Series 105 Series','2007 Land Cruiser 80 Series','LC100 UK','LC100 Australia','Land Cruiser UZJ1000']
})) for(const label of labels) test(result+' '+label,()=>assert.equal(identify(label,2007,'us'),result))
for(const year of [1997,1998,2007,2008,null,2006.5,'2007']) test('year '+typeof year+year,()=>assert.equal(identify('LC100',year,'US'),[1998,2007].includes(year)?'J100':'hold'))
for(const m of ['JP','CA','',null])test('market '+m,()=>assert.equal(identify('LC100',2007,m),'hold'))
