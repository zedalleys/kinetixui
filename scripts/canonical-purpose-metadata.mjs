/** Optional additive English/Arabic field-major purpose metadata; never a parity or publication fact. */
export function validateCanonicalPurpose(record,at){
 const errors=[];const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);const text=x=>typeof x==='string'&&x.trim().length>0;
 if(!own(record,'purpose')&&!own(record,'terms'))return errors;
 if(!own(record,'purpose')||!own(record,'terms'))return [`${at}: purpose and terms must be supplied together`];
 if(!obj(record.purpose)||!obj(record.terms))return [`${at}: purpose and terms require field-major locale objects`];
 for(const [field,value]of [['purpose',record.purpose],['terms',record.terms]])for(const locale of Object.keys(value))if(!['en','ar'].includes(locale))errors.push(`${at}: ${field} has unsupported locale ${locale}`);
 if(!text(record.purpose.en))errors.push(`${at}: purpose.en requires nonempty text`);
 if(!Array.isArray(record.terms.en))errors.push(`${at}: terms.en requires an array`);
 for(const[locale,value]of Object.entries(record.purpose))if(!text(value))errors.push(`${at}: purpose.${locale} requires nonempty text`);
 for(const[locale,value]of Object.entries(record.terms))if(!Array.isArray(value)||!value.every(text)||new Set(value).size!==value.length)errors.push(`${at}: terms.${locale} requires distinct nonempty strings`);
 if(Object.keys(record.purpose).some(k=>!own(record.terms,k))||Object.keys(record.terms).some(k=>!own(record.purpose,k)))errors.push(`${at}: purpose and terms locale sets must match`);
 return errors;
}
