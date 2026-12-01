import {handleGuest} from "../../lib/care-guest-gateway.mjs";
export function onRequest({request,env}){return handleGuest(request,env);}
