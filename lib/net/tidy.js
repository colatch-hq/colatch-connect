// Cleans what people type into sheets. Used by the sheet import; migration 16 applies the same rules to creators already imported.
const FIX = { bangalore: 'Bengaluru', bengalore: 'Bengaluru', bombay: 'Mumbai', mumai: 'Mumbai', parel: 'Mumbai', 'mulund west': 'Mumbai', hyd: 'Hyderabad', hydrabad: 'Hyderabad', kolkota: 'Kolkata', calcutta: 'Kolkata',
  ahemedabad: 'Ahmedabad', ahemdabad: 'Ahmedabad', gurgaon: 'Gurugram', gurgoan: 'Gurugram', 'new delhi': 'Delhi', 'delhi ncr': 'Delhi', ncr: 'Delhi', 'delhi dwarka': 'Delhi', dwarka: 'Delhi', rohini: 'Delhi', 'delhi noida ncr': 'Delhi, Noida',
  'noida uttar pradesh': 'Noida', jalander: 'Jalandhar', jodhupur: 'Jodhpur', nasik: 'Nashik', nyc: 'New York', vizag: 'Visakhapatnam', viskhapatnam: 'Visakhapatnam', mangalore: 'Mangaluru', indirapuram: 'Ghaziabad', 'satna m.p': 'Satna', pondicherry: 'Puducherry' };
const STATE = { up: 'Uttar Pradesh', 'uttar pradesh': 'Uttar Pradesh', uttarpradesh: 'Uttar Pradesh', ap: 'Andhra Pradesh', gujrat: 'Gujarat', gujarat: 'Gujarat', kerala: 'Kerala', karnataka: 'Karnataka', punjab: 'Punjab', 'h.p': 'Himachal Pradesh',
  chattisgarh: 'Chhattisgarh', uttrakhand: 'Uttarakhand', uttarakhand: 'Uttarakhand', maharashtra: 'Maharashtra', rajasthan: 'Rajasthan', goa: 'Goa', california: 'California', utah: 'Utah', indiana: 'Indiana', florida: 'Florida', carolina: 'Carolina' };
const LANG = { kannad: 'Kannada', kannada: 'Kannada', telegu: 'Telugu', telugu: 'Telugu', tamil: 'Tamil', hindi: 'Hindi', malayalam: 'Malayalam', marathi: 'Marathi' };
const GENDER = { female: 'Female', male: 'Male' };
const NOISE = new Set(['west', 'east', 'north', 'south', 'globally', 'global', 'primary', 'available worldwide', 'worldwide', 'canada', 'india', 'food', 'travel blogger', 'blogger', 'na', 'n.a', 'none', '-']);

/** "Mumbai / Delhi" becomes "Mumbai, Delhi"; a state, language or gender typed as a city goes where it belongs. */
export function tidyCity(raw) {
  const out = { city: null, state: null, language: null, gender: null };
  const cities = [];
  for (const t of String(raw ?? '').normalize('NFKC').split(/\s*(?:\/|\||&|,|\(|\)|•|-|\band\b)\s*/i)) {
    const k = t.trim().toLowerCase();
    if (!k || NOISE.has(k)) continue;
    if (LANG[k]) out.language ??= LANG[k];
    else if (GENDER[k]) out.gender ??= GENDER[k];
    else if (STATE[k]) out.state ??= STATE[k];
    else for (const c of (FIX[k] || t.trim()).split(', ')) if (!cities.includes(c)) cities.push(c);
  }
  out.city = cities.join(', ') || null;
  return out;
}
/** Names typed in "fancy fonts" (𝑯𝒊𝒏𝒂) become normal letters, so they can be read, searched and sorted. */
export const tidyName = (s) => String(s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim() || null;
