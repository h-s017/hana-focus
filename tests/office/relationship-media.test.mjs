import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attachmentType,boundedBytes,extractAttachment,redact,types} from '../../supabase/functions/hana-automation/relationship-media.mjs';
import {sourceExcerpts,validateRelationshipOutput} from '../../supabase/functions/hana-automation/relationship-analysis.mjs';

test('extracts a real compressed DOCX package and preserves TXT rows', async()=>{
  // ZIP of word/document.xml with one synthetic paragraph.
  const data=new Uint8Array(Buffer.from('UEsDBBQAAAAIAFOqhF2QzsIgXwAAAHoAAAARAAAAd29yZC9kb2N1bWVudC54bWyzKbdKyU8uzU3NK1GoyM3JK7Yqt1UqLcqzSsusKCktSlWysym3SspPqQTRBSCiCESU2D2d0PGsY8LTBRufNu9UUEvMLbBWeLly+rMp22z0QdIgsghMFoBJiBH6CNvsAFBLAQIUAxQAAAAIAFOqhF2QzsIgXwAAAHoAAAARAAAAAAAAAAAAAACAAQAAAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAQABAD8AAACOAAAAAAA=','base64'));
  assert.equal(attachmentType('synthetic.docx',data),types.docx);
  assert.deepEqual(await extractAttachment({media_type:types.docx},data,null,false),[{at:'段落',text:'合成報價 & 驗收'}]);
  assert.throws(()=>attachmentType('document.pdf',data),{code:'ri_unsupported_file'});
  const encoded=new TextEncoder().encode('列 1\n列 2');
  assert.deepEqual(await extractAttachment({media_type:types.txt},encoded,null,false),[{at:'段落',text:'列 1\n列 2'}]);
});

test('rejects oversized streams, requires raw media consent and treats OCR as unverified',async()=>{
  await assert.rejects(boundedBytes(new Response(new Uint8Array(9)),8),{code:'ri_size'});
  await assert.rejects(extractAttachment({media_type:types.pdf},new Uint8Array([1]),null,false),{code:'ri_ocr_consent_required'});
  const text='電話：0912-345-678，sample-privacy@example.invalid，A123456789';
  const clean=redact(text);
  assert.equal(redact(clean),clean);
  assert.ok(!clean.includes('sample-privacy'));
  assert.ok(!clean.includes('0912'));
  const sources=sourceExcerpts({id:'fixture',filename:'synthetic.txt',date:'2026-12-04',parts:[{at:'段落',text:'合成窗口。'+text}]});
  const refs=[{source_id:sources[0].id,quote:'合成窗口。'}];
  const value={contacts:[{name:'合成窗口',refs}],organizations:[],roles:[]};
  assert.equal(validateRelationshipOutput(value,'identify',sources).contacts[0].evidence[0].grade,'E2');
  assert.throws(()=>validateRelationshipOutput({...value,contacts:[{name:'未出現在原文',refs}]},'identify',sources),{code:'ri_analysis_invalid'});
});
