import { fullName, whatsappUrl, type Profile } from './model.ts';

const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/([;,])/g, '\\$1');
const bytes = new TextEncoder();
function fold(line: string) {
  let result = '';
  let length = 0;
  for (const character of line) {
    const width = bytes.encode(character).length;
    if (length + width > 75) {
      result += '\r\n ';
      length = 1;
    }
    result += character;
    length += width;
  }
  return result;
}

export function vcard(profile: Profile) {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'UID:bodrockwebdesign.com-bodrock-contact',
    'N:' + [profile.lastName, profile.firstName, '', '', ''].map(escape).join(';'),
    'FN:' + escape(fullName(profile)), 'ORG:' + escape(profile.company), 'TITLE:' + escape(profile.role)];
  if (profile.phone) lines.push('TEL;TYPE=WORK,VOICE:' + escape(profile.phone));
  if (profile.email) lines.push('EMAIL;TYPE=INTERNET,WORK:' + escape(profile.email));
  if (profile.website) lines.push('URL:' + profile.website);
  if (profile.whatsapp && profile.whatsapp !== profile.phone) {
    lines.push('item1.TEL;TYPE=CELL:' + escape(profile.whatsapp), 'item1.X-ABLabel:WhatsApp');
  }
  if (profile.whatsapp) lines.push('item2.URL:' + whatsappUrl(profile.whatsapp), 'item2.X-ABLabel:WhatsApp');
  lines.push('END:VCARD');
  return lines.map(fold).join('\r\n') + '\r\n';
}
