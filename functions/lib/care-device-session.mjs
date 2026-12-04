// Opt-in, host-only browser credential; never returned in JSON or forwarded as a Cookie header.
// The underlying guest token is still validated by the existing private bridge on every action.
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const token=/^[0-9a-f]{64}$/;
const code=/^[0-9]{8}$/;
const prefix="__Host-mlcare-";
export function deviceCodeFromReference(reference){
 if(typeof reference!=="string"||!uuid.test(reference))return null;
 return String(parseInt(reference.slice(0,8),16)%100000000).padStart(8,"0");
}
export function readDeviceCredentials(request,deviceCode){
 if(typeof deviceCode!=="string"||!code.test(deviceCode))return null;
 const name=prefix+deviceCode+"=";
 const values=(request.headers.get("Cookie")||"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(name));
 if(values.length!==1)return null;
 const raw=values[0].slice(name.length),parts=raw.split(".");
 if(parts.length!==2||!uuid.test(parts[0])||!token.test(parts[1])||deviceCodeFromReference(parts[0])!==deviceCode)return null;
 return {reference:parts[0],token:parts[1]};
}
export function deviceCookie(deviceCode,credentials=null){
 if(typeof deviceCode!=="string"||!code.test(deviceCode))throw Error("Invalid device code");
 if(credentials&&(deviceCodeFromReference(credentials.reference)!==deviceCode||!token.test(credentials.token)))throw Error("Invalid credentials");
 return prefix+deviceCode+"="+(credentials?credentials.reference+"."+credentials.token:"")+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+(credentials?1209600:0);
}
