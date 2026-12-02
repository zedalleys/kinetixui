import fs from 'node:fs';
import net from 'node:net';
import tls from 'node:tls';
import dns from 'node:dns';
import {syncBuiltinESMExports}from'node:module';
export const guardEnabled=true;
function log(event){const p=process.env.P13_NETWORK_LOG;if(p)fs.appendFileSync(p,JSON.stringify({at:new Date().toISOString(),pid:process.pid,...event})+'\n');}
function deny(api,target){let host,port;try{if(typeof target==='string'&&target.includes('://')){const u=new URL(target);host=u.hostname;port=u.port;}else if(target&&typeof target==='object'){host=target.hostname||target.host;port=target.port;}}catch{}log({event:'outbound-denied',api,host,port});const e=new Error('P13_NETWORK_DENIED '+api);e.code='P13_NETWORK_DENIED';throw e;}
log({event:'guard-loaded',enabled:guardEnabled,node:process.version});
if(guardEnabled){
 globalThis.fetch=(url)=>deny('fetch',url);
 net.connect=(...a)=>deny('net.connect',a[0]);net.createConnection=(...a)=>deny('net.createConnection',a[0]);
 net.Socket.prototype.connect=function(...a){return deny('Socket.connect',a[0]);};
 tls.connect=(...a)=>deny('tls.connect',a[0]);
 dns.lookup=(...a)=>deny('dns.lookup',a[0]);dns.resolve=(...a)=>deny('dns.resolve',a[0]);
 dns.promises.lookup=(...a)=>deny('dns.promises.lookup',a[0]);dns.promises.resolve=(...a)=>deny('dns.promises.resolve',a[0]);
 syncBuiltinESMExports();
}
