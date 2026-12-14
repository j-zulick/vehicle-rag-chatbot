export function identify(label, year, market) {
 if(typeof label!=='string')return 'hold'
 const text=label.toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()
 if(/\b(FJ ?CRUISER|LEXUS|LX ?470|PRADO|4 ?RUNNER)\b/.test(text))return 'exclude'
 if(!Number.isInteger(year)||year<1998||year>2007||String(market).trim().toUpperCase()!=='US')return 'hold'
 const name=text.replace(new RegExp('^'+year+' '),'').replace(/^US /,'').replace(/^TOYOTA /,'')
 if(/^(LAND CRUISER )?UZJ100$/.test(name))return 'UZJ100'
 if(/^(LAND CRUISER( 100)?|(LAND CRUISER )?(J100|LC ?100|100 SERIES))$/.test(name))return 'J100'
 return 'hold'
}
