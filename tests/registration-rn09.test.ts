import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistrationWithProfile,profileRegistrationContinuation } from '../server/cms/registrationWithProfile.ts';
import type { RegistrationResult } from '../server/cms/adminUserRegistration.ts';
import type { ProfilePhotoResult } from '../server/cms/userProfilePersistence.ts';
const rid='11111111-1111-4111-8111-111111111111',pid='22222222-2222-4222-8222-222222222222',operation='33333333-3333-4333-8333-333333333333';
const accepted:RegistrationResult={kind:'accepted',registrationId:rid,profileId:pid,status:'pending_invitation',role:'student',photoPersisted:false};
const photos:ProfilePhotoResult[]=[{kind:'absent'},{kind:'confirmed',photo:{container:'cms-profile-private',profileId:pid,operationId:operation,expectedVersion:1,objectKey:`profiles/${pid}/${operation}.png`,mediaType:'image/png',size:58,sha256:'a'.repeat(64)}},
 {kind:'failed',operationId:operation,preserveInput:true},{kind:'uncertain',operationId:operation,preserveInput:true},{kind:'stored-unassociated',operationId:operation,preserveInput:true},{kind:'reconciliation-required',operationId:operation,preserveInput:true}];
for(const photo of photos)test(`RN09 confirmed registration / ${photo.kind} permits ONLY future qualified orchestration`,async()=>{
 let registrations=0,photoCalls=0;
 const result=await createRegistrationWithProfile({registration:{register:async()=>{registrations++;return accepted;}},profiles:{photo:async()=>{photoCalls++;return photo;}}}).register([],{photo:null});
 assert.equal(result.continuation.eligibility,'may-proceed');assert.equal(result.continuation.requiresCurrentAuthorization,true);assert.equal(result.continuation.dispatch,'not-orchestrated');assert.equal(result.invitation,'not-orchestrated');
 assert.deepEqual(result.photo,photo);assert.equal(registrations,1);assert.equal(photoCalls,1);
 assert.equal(result.continuation.reconciliation.registration,false);
 assert.equal(result.continuation.reconciliation.photo,['uncertain','stored-unassociated','reconciliation-required'].includes(photo.kind));
 assert.equal(result.continuation.preservePhotoInput,!['absent','confirmed'].includes(photo.kind));
});
for(const photo of photos)test(`RN09 uncertain registration blocks despite photo ${photo.kind}`,()=>{
 const decision=profileRegistrationContinuation({kind:'uncertain',registrationId:rid},photo);
 assert.equal(decision.eligibility,'blocked');assert.equal(decision.reason,'registration-uncertain');assert.equal(decision.reconciliation.registration,true);assert.equal(decision.dispatch,'not-orchestrated');
});
for(const kind of ['unauthorized','invalid-data','duplicate-email','auth-reconciliation-required','conflict','unavailable'] as const)test(`RN09 registration ${kind} never starts photo or invitation`,async()=>{
 let photoCalls=0;
 const result=await createRegistrationWithProfile({registration:{register:async()=>({kind})},profiles:{photo:async()=>{photoCalls++;return {kind:'absent'};}}}).register([],{});
 assert.equal(result.continuation.eligibility,'blocked');assert.equal(photoCalls,0);assert.equal(result.photo,null);assert.equal(result.invitation,'not-orchestrated');
});
test('RN09 authorization denial during photo step is not mistaken for permission',async()=>{
 const result=await createRegistrationWithProfile({registration:{register:async()=>accepted},profiles:{photo:async()=>({kind:'unauthorized'})}}).register([],{});
 assert.equal(result.continuation.eligibility,'blocked');assert.equal(result.continuation.reason,'authorization-required');assert.equal(result.registration.kind,'accepted');assert.equal(result.photo?.kind,'unauthorized');
});
test('RN09 known photo failure is reported separately without a false uncertain-object claim',()=>{
 const result=profileRegistrationContinuation(accepted,{kind:'failed',operationId:operation,preserveInput:true});
 assert.equal(result.photoNotice,'photo-failed');assert.equal(result.reconciliation.photo,false);assert.equal(result.preservePhotoInput,true);assert.equal(result.eligibility,'may-proceed');
});
test('RN09 absent photo creates no storage follow-up, confirmed photo reference is preserved',()=>{
 const absent=profileRegistrationContinuation(accepted,{kind:'absent'});assert.equal(absent.photoNotice,'none');assert.equal(absent.reconciliation.photo,false);
 assert.equal(profileRegistrationContinuation(accepted,photos[1]).photoNotice,'photo-confirmed');
});
test('RN09 exception after committed registration permits continuation with explicit uncertainty, no retry',async()=>{
 let calls=0;
 const result=await createRegistrationWithProfile({registration:{register:async()=>accepted},profiles:{photo:async()=>{calls++;throw Error('synthetic failure');}}}).register([],{});
 assert.equal(calls,1);assert.equal(result.registration.kind,'accepted');assert.equal(result.photo?.kind,'uncertain');assert.equal(result.continuation.eligibility,'may-proceed');assert.equal(result.continuation.reconciliation.photo,true);
});
test('RN09 invalid photo after committed registration remains supplementary; no authority is manufactured',()=>{
 const result=profileRegistrationContinuation(accepted,{kind:'invalid-data'});assert.equal(result.eligibility,'may-proceed');assert.equal(result.photoNotice,'photo-invalid');assert.equal(result.requiresCurrentAuthorization,true);
});

test('RN09 missing photo result is not asserted as an unsought photo',()=>{
 const result=profileRegistrationContinuation(accepted,null);assert.equal(result.eligibility,'may-proceed');assert.equal(result.photoNotice,'photo-review-required');assert.equal(result.reconciliation.photo,true);assert.equal(result.requiresCurrentAuthorization,true);
});
