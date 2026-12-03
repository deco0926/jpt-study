import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Run the actual quiz controller against a small DOM and a controllable clock.
// No browser accounts or production grades are used by these tests.
function harness({count=100,scopes=['vocab','grammar'],rows=['k'],difficulty='normal'}={}) {
  let clock=1000, timer=0;
  const nodes=new Map(), storage=new Map(), timers=new Set();
  function node(selector){
    if(!nodes.has(selector)){
      const classes=new Set();
      const n={value:'',textContent:'',innerHTML:'',disabled:false,checked:true,dataset:{},
        classList:{add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x)),
          toggle:(x,force)=>{const set=force ?? !classes.has(x);set?classes.add(x):classes.delete(x);return set;},contains:x=>classes.has(x)},
        addEventListener(){},focus(){},querySelectorAll(){return [];}};
      nodes.set(selector,n);
    }
    return nodes.get(selector);
  }
  const document={querySelector:node,querySelectorAll:selector=>{
    if(selector==='.scope-option input:checked')return scopes.map(value=>({value}));
    if(selector==='.kana-row-input:checked')return rows.map(value=>({value}));
    return [];
  }};
  node('#questionCount').value=String(count);
  node('input[name="difficulty"]:checked').value=difficulty;
  const context=vm.createContext({document,window:{scrollTo(){}},console,Date,Math,
    performance:{now:()=>clock},setInterval:()=>{timers.add(++timer);return timer;},clearInterval:id=>timers.delete(id),
    localStorage:{getItem:key=>storage.get(key) ?? null,setItem:(key,value)=>storage.set(key,value)},confirm:()=>true});
  const source=fs.readFileSync(new URL('../site/quiz.js',import.meta.url),'utf8')
    .replace(/\nrenderHistory\(\);\s*\nloadTodayLesson\(\);\s*$/,'\n');
  vm.runInContext(source,context);
  const run=code=>vm.runInContext(code,context);
  const read=code=>JSON.parse(run(`JSON.stringify(${code})`));
  return {run,read,node,timers,advance:ms=>{clock+=ms;},answer:()=>{clock+=1000;run('selectedIndex=0;nextQuestion()');},
    records:()=>JSON.parse(storage.get('jpt-selftest-history-v1') || '[]')};
}

test('100 questions stop at all five boundaries and save one complete result',()=>{
  const h=harness();h.run('startTest()');assert.equal(h.read('questions.length'),100);
  for(let group=1;group<=5;group++){
    for(let i=0;i<20;i++)h.answer();
    assert.equal(h.read('answers.length'),group*20);
    assert.equal(h.read('reviewingBatch'),true);
    assert.equal(h.timers.size,0);
    assert.equal(h.records().length,0);
    assert.equal((h.node('#batchAnswerList').innerHTML.match(/class="batch-answer /g)||[]).length,20);
    assert.match(h.node('#batchReviewTitle').textContent,new RegExp(`第 ${group} / 5`));
    assert.ok(h.node('#batchAnswerList').innerHTML.includes(`第 ${(group-1)*20+1} 題`));
    h.run('nextQuestion()');assert.equal(h.read('answers.length'),group*20);
    h.advance(90000);h.run('updateTimer()');
    assert.equal(h.node('#elapsedTime').textContent,`0${Math.floor(group*20/60)}:${String(group*20%60).padStart(2,'0')}`);
    h.run('continueAfterBatch();continueAfterBatch()');
    if(group<5){assert.equal(h.read('currentIndex'),group*20);assert.equal(h.read('reviewingBatch'),false);}
  }
  const [record]=h.records();
  assert.equal(record.count,100);assert.equal(record.totalTime,100);assert.equal(record.avgTime,1);
  assert.equal(record.reviewTime,450);assert.equal(record.batches.length,5);
  assert.equal(record.batches.reduce((s,b)=>s+b.count,0),100);
  assert.equal(record.batches.reduce((s,b)=>s+b.score,0),record.score);
  h.run('finishTest();continueAfterBatch()');assert.equal(h.records().length,1);
});

test('5, 20 and 30 questions finish directly without intermediate review',()=>{
  for(const count of [5,20,30]){
    const h=harness({count});h.run('startTest()');for(let i=0;i<count;i++)h.answer();
    assert.equal(h.read('reviewingBatch'),false);assert.equal(h.records()[0].count,count);
    assert.equal(h.records()[0].batches,undefined);
    assert.equal(h.node('#resultBatchCard').classList.contains('hidden'),true);
  }
});

test('100-question kana choices stay within the selected row, including repeats',()=>{
  const h=harness({scopes:['hira'],difficulty:'hard'});h.run('startTest()');
  const allowed=new Set(['か','き','く','け','こ','ka','ki','ku','ke','ko']);
  for(const q of h.read('questions')){
    assert.equal(q.row,'k');assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);
    assert.ok(q.options.every(o=>allowed.has(o)));
    assert.equal(q.options.filter(o=>o===q.answer).length,1);
  }
});

test('quitting a review discards the run and a new run resets review timing',()=>{
  const h=harness();h.run('startTest()');for(let i=0;i<20;i++)h.answer();
  h.advance(60000);h.run('quitCurrentTest()');assert.equal(h.records().length,0);
  assert.equal(h.node('#batchReviewView').classList.contains('hidden'),true);
  h.run('startTest()');assert.equal(h.read('totalReviewMs'),0);assert.equal(h.read('answers.length'),0);
  assert.equal(h.read('testFinished'),false);
});

test('particle explanations describe grammar rather than just kana pronunciation',()=>{
  const h=harness();
  assert.match(h.read('questionExplanation({category:"grammar",topic:"は",answer:"標示主題"})'),/主題/);
  assert.match(h.read('questionExplanation({category:"hira",topic:"は",answer:"ha"})'),/ha/);
});
