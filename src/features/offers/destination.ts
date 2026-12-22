/** Syntax validation only; never requests or vouches for the destination. */
export function externalDestination(value: unknown): string | null {
 if(typeof value!=="string"||!value||value!==value.trim()||(/[\\\s]/u.test(value)||Array.from(value).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127))||!/^https?:\/\//i.test(value))return null;
 try { const url=new URL(value);if(!["http:","https:"].includes(url.protocol)||!url.hostname||url.username||url.password)return null;return url.href;}catch{return null;}
}
export function resolveOfferDestination(specific: string | null | undefined, website: unknown): string | null {
 return externalDestination(specific == null ? website : specific);
}
export function normalizeOfferDestination(value: string | null | undefined): string | undefined {
 if(value==null||value.trim()==="")return undefined;
 const result=externalDestination(value.trim());if(!result)throw new Error("Invalid offer destination");return result;
}
