import test from "node:test";
import assert from "node:assert/strict";
import { resolveAuthenticationSelection, validateAuthenticationCompatibility } from "../../src/template/selection.js";
const manifest={name:"test",schemaVersion:"1",authentication:{selection:{required:true,default:"password-session"},options:[
{id:"password-session",status:"available",default:true,frontendAdapters:{react:"front-end/react/src/auth"},backendAdapters:{express:"back-end/express/src"},compatibility:{react:["express"]}},
{id:"oidc",status:"planned"}]}};
const technologySelection={frontend:{id:"react"},backend:{id:"express"}};
test("resolves manifest default authentication",()=>assert.equal(resolveAuthenticationSelection(manifest).id,"password-session"));
test("resolves available explicit authentication",()=>assert.equal(resolveAuthenticationSelection(manifest,"password-session").id,"password-session"));
test("rejects unknown authentication",()=>assert.throws(()=>resolveAuthenticationSelection(manifest,"unknown"),/Unknown authentication/));
test("rejects planned authentication",()=>assert.throws(()=>resolveAuthenticationSelection(manifest,"oidc"),/not implemented yet/));
test("validates auth and stack compatibility",()=>assert.equal(validateAuthenticationCompatibility(manifest.authentication.options[0],technologySelection),true));
test("rejects incompatible auth and stack",()=>assert.throws(()=>validateAuthenticationCompatibility({id:"password-session",compatibility:{react:["fastapi"]}},technologySelection),/not supported/));
