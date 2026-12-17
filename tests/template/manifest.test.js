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

test("rejects invalid machine identity status",()=>{const v=structuredClone(valid);v.authentication.machineIdentity[0].status="enabled";assert.throws(()=>validateManifest(v),/Machine identity option.*must have status/);});
test("requires backend adapters before machine identity is marked available",()=>{const v=structuredClone(valid);v.authentication.machineIdentity[0].status="available";assert.throws(()=>validateManifest(v),/non-empty object of adapter paths/);});
test("accepts available machine identity with backend adapter",()=>{const v=structuredClone(valid);v.authentication.machineIdentity[0]={id:"api-key",status:"available",backendAdapters:{express:"back-end/express/src/machine-auth"}};assert.equal(validateManifest(v),v);});
test("rejects machine identity adapter paths containing backslashes",()=>{const v=structuredClone(valid);v.authentication.machineIdentity[0].backendAdapters={express:"back-end\\express\\src"};assert.throws(()=>validateManifest(v),/unsafe adapter path/);});
test("rejects authentication generation paths containing a single backslash",()=>{const v=structuredClone(valid);v.authentication.options[0].generation={excludePaths:["front-end\\react"]};assert.throws(()=>validateManifest(v),/safe relative paths/);});

test("rejects authentication adapters for undeclared technologies",()=>{const v=structuredClone(valid);v.authentication.options[0].frontendAdapters={angular:"front-end/angular/src/auth"};assert.throws(()=>validateManifest(v),/references unknown technology/);});
test("rejects authentication adapter paths outside their technology root",()=>{const v=structuredClone(valid);v.authentication.options[0].backendAdapters.express="back-end/fastapi/app";assert.throws(()=>validateManifest(v),/unsafe adapter path/);});
test("rejects traversal in machine identity adapter paths",()=>{const v=structuredClone(valid);v.authentication.machineIdentity[0]={id:"api-key",status:"available",backendAdapters:{express:"back-end/express/../../outside"}};assert.throws(()=>validateManifest(v),/unsafe adapter path/);});

test("validates machine identity generation exclusions and replacements", () => {
 const v=structuredClone(valid);
 v.authentication.machineIdentity[0] = {
  id:"api-key",status:"planned",
  generation:{excludePaths:["back-end/express/src/machine-auth"]}
 };
 assert.equal(validateManifest(v),v);
});
test("rejects traversal in machine identity generation exclusions", () => {
 const v=structuredClone(valid);
 v.authentication.machineIdentity[0] = {
  id:"api-key",status:"planned",
  generation:{excludePaths:["back-end/express/../../outside"]}
 };
 assert.throws(()=>validateManifest(v),/Machine identity exclusions/);
});
test("rejects invalid machine identity replacement paths", () => {
 const v=structuredClone(valid);
 v.authentication.machineIdentity[0] = {
  id:"api-key",status:"planned",
  generation:{replacements:{"../outside.ts":"unsafe"}}
 };
 assert.throws(()=>validateManifest(v),/Machine identity replacement/);
});


test("accepts safe default machine identity exclusions and replacements", () => {
 const v=structuredClone(valid);
 v.authentication.machineIdentityDefaults = {
  generation:{
   excludePaths:["back-end/express/src/routes/machineApiKey.routes.ts"],
   replacements:{"back-end/express/src/routes/index.ts":"export const apiV1Router = Router();"}
  }
 };
 assert.equal(validateManifest(v),v);
});
test("rejects traversal in default machine identity exclusions", () => {
 const v=structuredClone(valid);
 v.authentication.machineIdentityDefaults = {generation:{excludePaths:["back-end/express/../../outside"]}};
 assert.throws(()=>validateManifest(v),/Default machine identity exclusions/);
});
test("rejects traversal in default machine identity replacement paths", () => {
 const v=structuredClone(valid);
 v.authentication.machineIdentityDefaults = {generation:{replacements:{"../outside.ts":"unsafe"}}};
 assert.throws(()=>validateManifest(v),/Default machine identity replacement/);
});

test("accepts safe manifest text transformations", () => {
 const v=structuredClone(valid);
 v.authentication.machineIdentityDefaults = {
  generation:{textReplacements:{
   "back-end/express/prisma/schema.prisma":[{find:"model MachineApiKey {}",replace:""}]
  }}
 };
 assert.equal(validateManifest(v),v);
});
test("rejects unsafe paths and malformed manifest text transformations", () => {
 const v=structuredClone(valid);
 v.authentication.machineIdentityDefaults = {
  generation:{textReplacements:{"../schema.prisma":[{find:"unsafe",replace:""}]}}
 };
 assert.throws(()=>validateManifest(v),/invalid text replacement configuration/);
 const malformed=structuredClone(valid);
 malformed.authentication.machineIdentityDefaults = {
  generation:{textReplacements:{"back-end/express/schema.prisma":[{find:"",replace:""}]}}
 };
 assert.throws(()=>validateManifest(malformed),/invalid text replacement/);
 const backslash=structuredClone(valid);
 backslash.authentication.machineIdentityDefaults = {
  generation:{textReplacements:{"back-end\\express\\schema.prisma":[{find:"x",replace:""}]}}
 };
 assert.throws(()=>validateManifest(backslash),/invalid text replacement configuration/);
});
