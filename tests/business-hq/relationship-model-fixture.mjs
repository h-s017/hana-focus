import assert from 'node:assert/strict';
import {dimensions,relationshipRoles} from '../../js/relationship-fields.mjs';

export async function relationshipModelFixture(url,request){
  assert.equal(url,'https://api.openai.com/v1/responses');
  const body=JSON.parse(request.body);
  assert.equal(body.store,false);
  assert.equal(body.tools,undefined);
  assert.equal(body.text.format.strict,true);
  assert.match(body.instructions,/不可信任/);
  const schema=body.text.format.schema;
  let result;
  if(body.text.format.name==='source_transcript'){
    assert.ok(body.input[0].content.some(item=>['input_file','input_image'].includes(item.type)));
    result={segments:[{loc:'1',text:'合成附件轉錄｜企業香氛需求與驗收時間。'}]};
  }else{
    const value=JSON.parse(body.input);
    assert.ok(value.sources.length);
    assert.ok(!JSON.stringify(value).includes('sample-privacy@example.invalid'));
    if(value.sources.some(source=>source.text.includes('SYNTHETIC_PROVIDER_FAILURE'))) return Response.json({}, {status:503});
    const marker=value.sources.find(source=>source.text.includes('合成測試窗口'))||value.sources.find(source=>source.text.includes('香氛'))||value.sources[0];
    const evidence={source_id:marker.id,quote:marker.text.slice(0,60)};
    if(value.purpose==='identify'){
      result={contacts:evidence.quote.includes('合成測試窗口')?[{name:'合成測試窗口',refs:[evidence]}]:[],organizations:[],roles:[relationshipRoles[0]]};
    }else{
      assert.ok(value.approved_strategy.id);
      const origin=marker.kind==='transcription'?'E4':marker.kind==='verified_public'?'E3':marker.kind==='human_confirmed'?'E1':'E2';
      const fact={text:'附件原文記載了待驗證的合作方向。',grade:origin,refs:[evidence]};
      const unknown={text:'尚需人工核對。',grade:'E6',refs:[]};
      const sections=Object.fromEntries(Object.keys(value.sections).map(key=>[key,[['summary','opportunity','origin','background'].includes(key)?fact:unknown]]));
      if(value.sources.some(source=>source.text.includes('SYNTHETIC_UNSUPPORTED_CITATION')))
        sections.summary[0]={...fact,refs:[{...evidence,quote:'原文沒有的片段'}]};
      result={sections,...(value.purpose==='meeting_before'?{}:{
        evaluations:[{opportunity_title:'合成機會',opportunity_refs:[evidence],
          dimensions:Object.fromEntries(Object.keys(dimensions).map(key=>[key,
            {score:null,basis:[unknown],known:'已有初談',unknown:'尚待查證'}]))}],
      })};
      assert.deepEqual(Object.keys(result).sort(),[...schema.required].sort());
    }
  }
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}]});
}
