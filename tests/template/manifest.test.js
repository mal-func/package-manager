import test from "node:test";
import assert from "node:assert/strict";
import { validateManifest } from "../../src/template/manifest.js";

const valid = {
 name:"test-template",schemaVersion:"1.0",
 frontends:[{id:"react",path:"front-end/react",default:true}],
 backends:[{id:"express",path:"back-end/express",default:true}],
 authentication:{selection:{required:true,default:"password-session"},options:[
  {id:"password-session",name:"Password/session",status:"available",default:true,frontendAdapters:{react:"front-end/react/src/auth"},backendAdapters:{express:"back-end/express/src"},compatibility:{react:["express"]}},
  {id:"oidc",name:"OIDC",status:"planned",frontendAdapters:{},backendAdapters:{}}
 ],machineIdentity:[{id:"api-key",status:"planned"}]}
};
test("accepts a valid manifest with auth catalogue",()=>assert.equal(validateManifest(valid),valid));
test("accepts legacy manifests without auth catalogue",()=>assert.doesNotThrow(()=>validateManifest({name:"legacy",schemaVersion:"1"})));
test("rejects unavailable auth default",()=>{const v=structuredClone(valid);v.authentication.options[0].status="planned";assert.throws(()=>validateManifest(v),/default must be an available option/);});
test("rejects unknown auth default",()=>{const v=structuredClone(valid);v.authentication.selection.default="missing";assert.throws(()=>validateManifest(v),/default must reference/);});
test("rejects invalid auth status",()=>{const v=structuredClone(valid);v.authentication.options[0].status="enabled";assert.throws(()=>validateManifest(v),/must have status/);});
test("rejects missing available adapters",()=>{const v=structuredClone(valid);delete v.authentication.options[0].frontendAdapters;assert.throws(()=>validateManifest(v),/must declare frontendAdapters/);});
test("rejects duplicate auth identifiers",()=>{const v=structuredClone(valid);v.authentication.options.push({...v.authentication.options[1]});assert.throws(()=>validateManifest(v),/Duplicate id/);});
