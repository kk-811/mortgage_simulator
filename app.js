/* 住宅ローン返済シミュレーター
   v1.1 / GitHub Pages向け・外部ライブラリ不要 */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const STORE="mortgageSimulator_v3"; // 入力画面を初期状態（自由入力1プラン）で開始
const SCENARIOS=["超悲観的","悲観的","標準","楽観的","超楽観的"];
// Oct 2026を起点とする半年ごとの金利変化幅（%ポイント）。120期まで同じ終点で推移。
const SCENARIO_ANCHORS={
 "超悲観的":[[0,0],[2,0.8],[6,1.8],[12,2.8],[20,3.2],[40,3.2],[119,3.2]],
 "悲観的":[[0,0],[2,0.5],[6,1.1],[12,1.7],[20,1.9],[40,1.9],[119,1.9]],
 "標準":[[0,0],[2,0.25],[6,0.65],[12,0.9],[20,1.0],[40,1.0],[119,1.0]],
 "楽観的":[[0,0],[2,0.1],[6,0.25],[12,0.35],[20,0.4],[40,0.4],[119,0.4]],
 "超楽観的":[[0,0],[2,-0.15],[6,-0.35],[12,-0.5],[20,-0.6],[40,-0.6],[119,-0.6]]
};
function interp(anchors,i){let k=0;while(k<anchors.length-1&&i>anchors[k+1][0])k++;let a=anchors[k],b=anchors[Math.min(k+1,anchors.length-1)];if(a[0]===b[0])return a[1];return a[1]+(b[1]-a[1])*(i-a[0])/(b[0]-a[0]);}
function delta(s,i){return interp(SCENARIO_ANCHORS[s]||SCENARIO_ANCHORS["標準"],i);}
function ym(s){let [y,m]=s.split("-").map(Number);return y*12+m-1}
function fmtYM(v){let y=Math.floor(v/12),m=v%12+1;return `${y}-${String(m).padStart(2,"0")}`}
function money(n){return Math.round(n).toLocaleString("ja-JP")+"円"}
function pct(n){return Number(n).toFixed(3)+"%"}
function basePlan(i){return {id:(typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():String(Date.now()+i),name:"",manualName:false,preset:"custom",amount:5000,years:40,start:"2027-06",baseRateType:"free",baseRate:3.7,scenario:"標準",freeRates:false,fixed:true,fixedYears:3,fixedRate:1.35,fee:"定額型",rule:true,ruleStart:"2030-06",adjustments:[{sign:"-",rate:1.5,from:"2030-06",to:"2067-05"}],prepay:[]};}
const PRESETS=[
 ["北洋・固定3年・定額型・標準", "北洋",1.35,"定額型",1.5,0],
 ["北洋・固定3年・定率型・標準","北洋",1.00,"定率型",1.5,0],
 ["北洋・固定3年・定額型・連生がん","北洋",1.35,"定額型",1.5,.2],
 ["北洋・固定3年・定額型・エコ","北洋",1.33,"定額型",1.7,0],
 ["北洋・固定3年・定率型・エコ","北洋",.98,"定率型",1.7,0],
 ["北洋・固定3年・定額型・連生がん＋エコ","北洋",1.33,"定額型",1.7,.2],
 ["道銀・固定3年・定額型・標準","道銀",1.35,"定額型",1.5,0],
 ["道銀・固定3年・定率型・標準","道銀",1.00,"定率型",1.5,0],
 ["道銀・固定3年・定額型・エコ","道銀",1.33,"定額型",1.7,0],
 ["道銀・固定3年・定率型・エコ","道銀",.95,"定率型",1.7,0]
];
function presetPlan(p,idx){let x=basePlan(idx),v=PRESETS[p];x.name=v[0];x.manualName=false;x.preset=String(p);x.baseRateType=v[1]==="北洋"?"hokuyo":"道銀";x.baseRate=v[1]==="北洋"?3.825:3.575;x.fixedRate=v[2];x.fee=v[3];x.adjustments=[];if(v[5])x.adjustments.push({sign:"+",rate:v[5],from:x.start,to:"2067-05"});x.adjustments.push({sign:"-",rate:v[4],from:"2030-06",to:"2067-05"});x.ruleStart="2030-06";return x;}
// プリセット選択直後の条件を保存し、現在値と完全一致する場合だけプリセット名を使う。
const PRESET_COMPARE_KEYS=["amount","years","start","baseRateType","baseRate","scenario","fixed","fixedYears","fixedRate","fee","rule","ruleStart","freeRates","csvRates","adjustments","prepay"];
function presetCondition(p){return PRESET_COMPARE_KEYS.map(k=>p[k]??(k==="csvRates"?[]:null));}
function setPresetSnapshot(p){p.presetSnapshot=JSON.stringify(presetCondition(p));}
function presetUnchanged(p){
 if(p.preset==="custom"||!PRESETS[Number(p.preset)])return false;
 if(!p.presetSnapshot){
  // 旧版の保存データにも対応。プリセット適用時に引き継がれる借入額・期間・開始年月・繰上返済を考慮して基準値を再構成。
  let b=presetPlan(Number(p.preset),0);b.amount=p.amount;b.years=p.years;b.start=p.start;b.prepay=JSON.parse(JSON.stringify(p.prepay||[]));setPresetSnapshot(b);p.presetSnapshot=b.presetSnapshot;
 }
 return p.presetSnapshot===JSON.stringify(presetCondition(p));
}
let plans=[basePlan(0)],lastResults=[];
function loadState(){try{let s=JSON.parse(localStorage.getItem(STORE));if(s?.plans?.length)plans=s.plans.map(p=>({...basePlan(0),...p,baseRateType:p.baseRateType||"free",manualName:!!p.manualName}));if(Array.isArray(s?.results))lastResults=s.results;}catch(e){}}
function persist(){localStorage.setItem(STORE,JSON.stringify({plans,results:lastResults}));}
const BASE_RATES={hokuyo:3.825,standard:3.7,道銀:3.575};
function generatedName(p){let bank=p.baseRateType==="hokuyo"?"北洋金利":p.baseRateType==="standard"?"標準金利":p.baseRateType==="道銀"?"道銀金利":"金利";return `${p.years}年${Number(p.amount).toLocaleString("ja-JP")}万円 ${bank}${p.fixed?` 固定${p.fixedYears}年`:""} ${p.scenario}予測`;}
function planName(p){return p.manualName&&p.name?p.name:(presetUnchanged(p)?PRESETS[Number(p.preset)][0]:generatedName(p));}

function field(label,html){return `<label class="field">${label}${html}</label>`}
function renderPlans(){
 const root=$("#plans");root.innerHTML="";
 plans.forEach((p,i)=>{
  let card=document.createElement("article");card.className="plan-card";card.dataset.i=i;
  const name=planName(p);
  card.innerHTML=`<div class="plan-head"><h3>${esc(name)}</h3><div class="actions"><button data-act="toggle-name">${p.manualName?"自動命名に戻す":"自由入力"}</button><button data-act="copy">複製</button>${plans.length>1?'<button data-act="remove" class="danger">削除</button>':""}</div></div>
  <div class="grid">
   ${field("プラン名",`<input data-k="name" value="${esc(p.manualName?p.name:name)}" ${p.manualName?"":"disabled"} placeholder="自由入力ボタンで編集">`)}
   ${field("プリセット",`<select data-k="preset"><option value="custom" ${p.preset==="custom"?"selected":""}>自由設定</option>${PRESETS.map((v,j)=>`<option value="${j}" ${p.preset==j?"selected":""}>${v[0]}</option>`).join("")}</select>`)}
   ${field("借入額（万円）",`<input data-k="amount" type="number" min="1" step="1" value="${p.amount}">`)}
   ${field("返済期間（年）",`<input data-k="years" type="number" min="1" step="1" value="${p.years}">`)}
   ${field("返済開始年月",`<input data-k="start" type="month" value="${p.start}">`)}
   ${field("基準金利の種類",`<select data-k="baseRateType"><option value="hokuyo" ${p.baseRateType==="hokuyo"?"selected":""}>北洋（3.825%）</option><option value="standard" ${p.baseRateType==="standard"?"selected":""}>標準（3.7%）</option><option value="道銀" ${p.baseRateType==="道銀"?"selected":""}>道銀（3.575%）</option><option value="free" ${p.baseRateType==="free"?"selected":""}>自由入力</option></select>`)}
   ${p.baseRateType==="free"?field("基準金利（%）",`<input data-k="baseRate" type="number" step="0.001" value="${p.baseRate}">`):field("基準金利（%）",`<input value="${BASE_RATES[p.baseRateType]}" disabled>`)}
   ${field("金利シナリオ",`<select data-k="scenario">${SCENARIOS.map(s=>`<option ${p.scenario===s?"selected":""}>${s}</option>`).join("")}</select>`)}
   ${field("手数料区分（計算に影響なし）",`<select data-k="fee"><option ${p.fee==="定額型"?"selected":""}>定額型</option><option ${p.fee==="定率型"?"selected":""}>定率型</option></select>`)}
  </div>
  <div class="checkrow"><label><input data-k="fixed" type="checkbox" ${p.fixed?"checked":""}> 当初固定特約あり</label><label><input data-k="rule" type="checkbox" ${p.rule?"checked":""}> 5年ルール・125%ルールあり</label><label><input data-k="freeRates" type="checkbox" ${p.freeRates?"checked":""}> 金利を自由入力</label></div>
  <div class="grid">
   ${field("固定特約期間（年）",`<input data-k="fixedYears" type="number" min="1" value="${p.fixedYears}" ${p.fixed?"":"disabled"}>`)}
   ${field("固定特約金利（%）",`<input data-k="fixedRate" type="number" step="0.001" value="${p.fixedRate}" ${p.fixed?"":"disabled"}>`)}
   ${field("5年ルール起算年月",`<input data-k="ruleStart" type="month" value="${p.ruleStart||p.start}" ${p.rule?"":"disabled"}>`)}
  </div>
  <div class="subsection"><h4>金利自由入力（半年ごと・CSV対応）</h4><p class="small muted">CSVは1列目に金利（%）を入力。返済開始から終了までに必要な半年ごとの期間数と行数を一致させてください。未入力期間はシナリオ金利を使用します。</p>
  <textarea data-k="csvRates" rows="2" placeholder="例：3.825&#10;3.900&#10;4.000">${(p.csvRates||[]).join("\n")}</textarea><input type="file" data-csv accept=".csv,text/csv"></div>
  <div class="subsection"><h4>金利調整（割引・上乗せ）</h4><div class="rows" data-adjustments>${(p.adjustments||[]).map((a,j)=>adjustHTML(a,j)).join("")}</div><button data-act="add-adjust">＋ 金利調整を追加</button></div>
  <div class="subsection"><h4>繰上返済（返済額軽減型・通常返済前に実施）</h4><div class="rows" data-prepay>${(p.prepay||[]).map((a,j)=>prepayHTML(a,j)).join("")}</div><button data-act="add-prepay">＋ 繰上返済を追加</button></div>
  <p class="small muted">プリセットの固定金利・割引・上乗せ金利は比較用の入力値です。実際の金融機関の適用条件を保証するものではありません。</p>`;
  root.appendChild(card);
 });
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function adjustHTML(a,j){return `<div class="adjust-row" data-j="${j}"><label class="field">区分<select data-a="sign"><option ${a.sign==="-"?"selected":""} value="-">割引（−）</option><option ${a.sign==="+"?"selected":""} value="+">上乗せ（＋）</option></select></label><label class="field">金利（%）<input data-a="rate" type="number" step="0.001" value="${a.rate}"></label><label class="field">開始年月<input data-a="from" type="month" value="${a.from}"></label><label class="field">終了年月<input data-a="to" type="month" value="${a.to}"></label><button data-act="del-adjust">削除</button></div>`}
function prepayHTML(a,j){return `<div class="adjust-row" data-j="${j}"><label class="field">実施年月<input data-p="date" type="month" value="${a.date}"></label><label class="field">金額（円）<input data-p="amount" type="number" min="1" value="${a.amount}"></label><span></span><span></span><button data-act="del-prepay">削除</button></div>`}
function readCard(card){let i=+card.dataset.i,p=plans[i];card.querySelectorAll("[data-k]").forEach(el=>{let k=el.dataset.k;if(el.type==="checkbox")p[k]=el.checked;else if(k==="csvRates")p[k]=el.value.split(/\r?\n/).map(Number).filter(Number.isFinite);else if(["amount","years","baseRate","fixedYears","fixedRate"].includes(k))p[k]=Number(el.value);else p[k]=el.value;});p.adjustments=[...card.querySelectorAll("[data-a]")].reduce((a,e)=>{let row=e.closest("[data-j]"),j=+row.dataset.j;a[j]??={};a[j][e.dataset.a]=e.type==="number"?Number(e.value):e.value;return a;},p.adjustments||[]);p.prepay=[...card.querySelectorAll("[data-p]")].reduce((a,e)=>{let row=e.closest("[data-j]"),j=+row.dataset.j;a[j]??={};a[j][e.dataset.p]=e.type==="number"?Number(e.value):e.value;return a;},p.prepay||[]);}
function sync(){ $$("#plans .plan-card").forEach(readCard);plans.forEach(p=>{if(!p.manualName)p.name=generatedName(p);if(p.baseRateType!=="free"&&BASE_RATES[p.baseRateType]!=null)p.baseRate=BASE_RATES[p.baseRateType];});persist();}
$("#plans").addEventListener("change",e=>{
 let card=e.target.closest(".plan-card");if(!card)return;
 if(e.target.dataset.k==="preset"){let old=plans[+card.dataset.i];if(e.target.value!=="custom"){let fresh=presetPlan(+e.target.value,+card.dataset.i);fresh.amount=old.amount;fresh.years=old.years;fresh.start=old.start;fresh.prepay=old.prepay;setPresetSnapshot(fresh);plans[+card.dataset.i]=fresh;}else{old.preset="custom";delete old.presetSnapshot;old.manualName=false;old.name="";}renderPlans();persist();return;}
 if(e.target.dataset.k==="baseRateType"){let p=plans[+card.dataset.i];p.baseRateType=e.target.value;if(BASE_RATES[p.baseRateType]!=null)p.baseRate=BASE_RATES[p.baseRateType];sync();renderPlans();return;}
 if(e.target.matches("[data-csv]")){let f=e.target.files[0],i=+card.dataset.i;if(f){let r=new FileReader();r.onload=()=>{plans[i].csvRates=String(r.result).split(/\r?\n/).map(x=>Number(x.split(",")[0])).filter(Number.isFinite);renderPlans();persist();};r.readAsText(f);}return;}
 sync();renderPlans();
});
$("#plans").addEventListener("click",e=>{
 let b=e.target.closest("button[data-act]");if(!b)return;let c=b.closest(".plan-card"),i=+c.dataset.i,act=b.dataset.act;sync();
 if(act==="toggle-name"){plans[i].manualName=!plans[i].manualName;if(plans[i].manualName)plans[i].name=generatedName(plans[i]);else plans[i].name="";renderPlans();persist();return;}
 if(act==="remove"){if(plans.length===1){alert("最低1プラン必要です");return;}plans.splice(i,1);}
 if(act==="copy"){if(plans.length>=10){alert("最大10プランです");return;}let cp=JSON.parse(JSON.stringify(plans[i]));cp.id=String(Date.now());cp.manualName=false;cp.name="";plans.splice(i+1,0,cp);}
 if(act==="add-adjust")plans[i].adjustments.push({sign:"-",rate:0.2,from:plans[i].start,to:fmtYM(ym(plans[i].start)+plans[i].years*12-1)});
 if(act==="add-prepay")plans[i].prepay.push({date:plans[i].start,amount:1000000});
 if(act==="del-adjust")plans[i].adjustments.splice(+b.closest("[data-j]").dataset.j,1);
 if(act==="del-prepay")plans[i].prepay.splice(+b.closest("[data-j]").dataset.j,1);
 renderPlans();persist();
});
$("#addPlan").onclick=()=>{sync();if(plans.length>=10){alert("最大10プランです");return;}plans.push(basePlan(plans.length));renderPlans();persist();};
function ratePeriodIndex(monthIndex){let y=Math.floor(monthIndex/12),m=monthIndex%12+1;let abs=y*12+(m-1);let oct=2026*12+9;return Math.floor((abs-oct+6)/6);}
function rateFor(p,monthAbs){if(p.constantRate)return Number(p.baseRate);let start=ym(p.start),i=ratePeriodIndex(monthAbs),r=Number(p.baseRate)+delta(p.scenario,i);let fixedEnd=start+(p.fixed?p.fixedYears*12:0);if(p.fixed&&monthAbs<fixedEnd)r=Number(p.fixedRate);if(p.freeRates&&p.csvRates?.length){let anchor=2026*12+9;let firstHalf=Math.floor((ym(p.start)-anchor)/6);let cur=Math.floor((monthAbs-anchor)/6);let n=cur-firstHalf;if(n>=0&&n<p.csvRates.length)r=p.csvRates[n];}
 (p.adjustments||[]).forEach(a=>{if(monthAbs>=ym(a.from)&&monthAbs<=ym(a.to))r+=(a.sign==="+"?1:-1)*Number(a.rate);});return Math.max(0,r);}
function payment(P,annual,n){if(n<=0)return P;let r=annual/100/12;if(r===0)return P/n;let q=Math.pow(1+r,n);return P*r*q/(q-1);}
function calculate(p){
 const start=ym(p.start),nMonths=Math.max(1,Math.round(Number(p.years)*12)),end=start+nMonths-1;
 if(!(p.amount>0&&p.years>0))throw Error("借入額・返済期間は正の数で入力してください。");
 let bal=p.amount*10000,unpaid=0,scheduled=0,rows=[],prevReviewPay=0,ruleStart=p.rule?ym(p.ruleStart||p.start):start,firstVariable=start+(p.fixed?p.fixedYears*12:0);
 for(let k=0;k<nMonths;k++){
  let mo=start+k,rate=rateFor(p,mo),pre=0;
  (p.prepay||[]).filter(x=>ym(x.date)===mo).forEach(x=>pre+=Number(x.amount)||0);
  if(pre){let pay=Math.min(bal,pre);bal-=pay;}
  let variableMonth=mo>=firstVariable;
  let ruleActive=p.rule&&variableMonth&&mo>=ruleStart;
  let remaining=nMonths-k;
  let isReview=ruleActive&&((mo-ruleStart)%(60)===0);
  if(k===0||!p.rule||!ruleActive||isReview||pre>0&&!p.rule){
    let newPay=payment(bal,rate,remaining);
    if(isReview&&prevReviewPay>0)newPay=Math.min(newPay,prevReviewPay*1.25);
    scheduled=newPay;
    if(isReview)prevReviewPay=scheduled;
  }
  if(p.rule&&variableMonth&&mo===ruleStart){scheduled=payment(bal,rate,remaining);prevReviewPay=scheduled;}
  if(!p.rule&&k>0&&rate!==rows[k-1].rate)scheduled=payment(bal,rate,remaining);
  if(pre>0&&p.rule&&ruleActive){scheduled=payment(bal,rate,remaining);}
  let interest=bal*(rate/100/12),due=interest+unpaid;
  let actual=Math.min(bal+due,Math.max(0,scheduled));
  let interestPaid=Math.min(actual,due),principalPaid=Math.max(0,actual-interestPaid);
  unpaid=Math.max(0,due-interestPaid);bal=Math.max(0,bal-principalPaid);
  if(k===nMonths-1&&bal+unpaid>0){actual+=bal+unpaid;principalPaid+=bal;interestPaid+=unpaid;bal=0;unpaid=0;}
  rows.push({month:mo,rate,payment:actual,scheduled,interest:interestPaid,principal:principalPaid,balance:bal,prepay:pre,unpaid});
  if(bal<=0&&unpaid<=0)break;
 }
 return {name:p.constantRate?(p.name||"全期間固定金利"):planName(p),sourcePlan:JSON.parse(JSON.stringify(p)),rows,total:rows.reduce((s,r)=>s+r.payment+r.prepay,0),interest:rows.reduce((s,r)=>s+r.interest,0),principal:rows.reduce((s,r)=>s+r.principal,0),start,end:rows.length?rows[rows.length-1].month:end};
}
function benchmark(){let p={name:"固定金利ベンチマーク",amount:+$("#benchAmount").value,years:+$("#benchYears").value,start:$("#benchStart").value,baseRate:+$("#benchRate").value,scenario:"標準",fixed:false,constantRate:true,adjustments:[],prepay:[],rule:false};return calculate(p);}
function renderResults(){
 sync();let results=[];try{results.push(benchmark());plans.forEach(p=>results.push(calculate(p)));}catch(e){alert(e.message);return;}
 lastResults=results;persist();
 let all=results.flatMap(r=>r.rows.map(x=>x.month));let min=Math.min(...all),max=Math.max(...all);
 $("#interestStart").value=fmtYM(min);$("#interestEnd").value=fmtYM(max);
 $("#summary").innerHTML=`<p class="small muted">各サマリーをクリックすると、そのプランの入力条件を確認できます。</p><div class="summary-grid">${results.map((r,i)=>`<button type="button" class="summary-card" data-result-detail="${i}"><strong>${esc(r.name)}</strong><div>総返済額</div><div class="big">${money(r.total)}</div><div class="muted">利息 ${money(r.interest)} / 元金 ${money(r.principal)}</div><span class="small">条件詳細を見る ▼</span></button>`).join("")}</div><div id="resultDetail" class="result-detail" hidden></div>
 <div class="baseline-control"><label>比較の基準プラン<select id="baselineSelect">${results.map((r,i)=>`<option value="${i}" ${i===0?"selected":""}>${esc(r.name)}</option>`).join("")}</select></label><span class="small muted">総返済額の差額を基準プランとの差（＋多い／−少ない）で表示します。</span></div>
 <div class="table-scroll"><table><thead><tr><th>項目</th>${results.map(r=>`<th>${esc(r.name)}</th>`).join("")}</tr></thead><tbody>
 <tr><td>返済期間（月）</td>${results.map(r=>`<td>${r.rows.length}</td>`).join("")}</tr><tr><td>総返済額</td>${results.map(r=>`<td>${money(r.total)}</td>`).join("")}</tr><tr><td>基準との差額</td>${results.map((r,i)=>`<td data-diff-index="${i}">—</td>`).join("")}</tr><tr><td>うち利息</td>${results.map(r=>`<td>${money(r.interest)}</td>`).join("")}</tr><tr><td>うち元金</td>${results.map(r=>`<td>${money(r.principal)}</td>`).join("")}</tr>
 </tbody></table></div>`;
 $("#rangeStart").value=fmtYM(min);$("#rangeEnd").value=fmtYM(max);$("#inspectMonth").value=fmtYM(min);updateBaselineDiff();drawChart();showMonth();periodTotals();
}
function updateBaselineDiff(){let sel=$("#baselineSelect");if(!sel||!lastResults.length)return;let base=lastResults[Number(sel.value)];$$('[data-diff-index]').forEach(td=>{let i=Number(td.dataset.diffIndex),d=lastResults[i].total-base.total;td.textContent=(d>0?"＋":d<0?"−":"±")+money(Math.abs(d));td.className=d>0?"positive":d<0?"negative":"";});}
function conditionDetails(p){if(!p)return "条件情報がありません。";let rows=[['借入額',`${Number(p.amount).toLocaleString("ja-JP")}万円`],['返済期間',`${p.years}年`],['返済開始',p.start],['基準金利の種類',({hokuyo:'北洋',standard:'標準',道銀:'道銀',free:'自由入力'})[p.baseRateType]||(p.constantRate?'全期間固定':'—')],['基準金利',`${p.baseRate}%`],['金利シナリオ',p.constantRate?"全期間固定":p.scenario],['当初固定特約',p.fixed?`${p.fixedYears}年・${p.fixedRate}%`:"なし"],['5年・125%ルール',p.rule?`あり（起算 ${p.ruleStart||p.start}）`:"なし"],['手数料区分',p.fee||"—"],['金利自由入力',p.freeRates?"あり":"なし"],['プラン名',p.manualName?p.name:(presetUnchanged(p)?"プリセット名":"自動命名")]];
 let html=`<h3>入力条件：${esc(p.name||"全期間固定金利")}</h3><div class="table-scroll"><table><tbody>${rows.map(([k,v])=>`<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table></div>`;
 if(p.adjustments?.length)html+=`<h4>金利調整</h4><div class="table-scroll"><table><tr><th>区分</th><th>金利</th><th>開始</th><th>終了</th></tr>${p.adjustments.map(a=>`<tr><td>${a.sign==="+"?"上乗せ":"割引"}</td><td>${a.rate}%</td><td>${esc(a.from)}</td><td>${esc(a.to)}</td></tr>`).join("")}</table></div>`;
 if(p.prepay?.length)html+=`<h4>繰上返済</h4><div class="table-scroll"><table><tr><th>年月</th><th>金額</th></tr>${p.prepay.map(a=>`<tr><td>${esc(a.date)}</td><td>${money(Number(a.amount)||0)}</td></tr>`).join("")}</table></div>`;
 if(p.csvRates?.length)html+=`<h4>自由入力金利（半年ごと）</h4><p>${p.csvRates.map((v,i)=>`${i+1}期：${v}%`).join("、")}</p>`;
 return html;}
function drawChart(){
 if(!lastResults.length)return;let lo=ym($("#rangeStart").value),hi=ym($("#rangeEnd").value);if(hi<lo)[lo,hi]=[hi,lo];
 let w=1000,h=330,L=65,R=20,T=20,B=45,pw=w-L-R,ph=h-T-B;
 let vals=lastResults.flatMap(r=>r.rows.filter(x=>x.month>=lo&&x.month<=hi).map(x=>x.payment));let max=Math.max(1,...vals)*1.12;
 let colors=["#253f5b","#247ba0","#d1495b","#4b8f55","#8a5aa5","#d18b32","#3b8c91","#aa6f39","#6b7280","#b34b8b","#5b6f2c"];
 let lines=lastResults.map((r,i)=>{let pts=r.rows.filter(x=>x.month>=lo&&x.month<=hi).map(x=>`${L+(x.month-lo)/Math.max(1,hi-lo)*pw},${T+ph-x.payment/max*ph}`).join(" ");return `<polyline fill="none" stroke="${colors[i%colors.length]}" stroke-width="2" points="${pts}"/>`;}).join("");
 let ticks=5,grid=Array.from({length:ticks+1},(_,i)=>{let y=T+ph-i*ph/ticks,v=max*i/ticks;return `<line x1="${L}" y1="${y}" x2="${w-R}" y2="${y}" stroke="#e5e9ed"/><text x="${L-8}" y="${y+4}" text-anchor="end" font-size="11" fill="#5b6670">${Math.round(v/10000)}万円</text>`}).join("");
 let marker=ym($("#inspectMonth").value),mx=L+(marker-lo)/Math.max(1,hi-lo)*pw;
 $("#chart").innerHTML=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="月々の返済額グラフ">${grid}<line x1="${L}" y1="${T}" x2="${L}" y2="${T+ph}" stroke="#758391"/><line x1="${L}" y1="${T+ph}" x2="${w-R}" y2="${T+ph}" stroke="#758391"/>${lines}<line x1="${mx}" y1="${T}" x2="${mx}" y2="${T+ph}" stroke="#111" stroke-dasharray="5 4"/><text x="${L}" y="${h-12}" font-size="11" fill="#5b6670">${fmtYM(lo)}</text><text x="${w-R}" y="${h-12}" text-anchor="end" font-size="11" fill="#5b6670">${fmtYM(hi)}</text></svg><div class="small">${lastResults.map((r,i)=>`<span style="color:${colors[i%colors.length]}">●</span> ${esc(r.name)}`).join("　")}</div>`;
}
function showMonth(){let m=ym($("#inspectMonth").value);$("#selectedMonth").innerHTML=`<strong>${fmtYM(m)} の月々返済額</strong><div class="table-scroll"><table><tr><th>プラン</th><th>返済額</th><th>適用金利</th><th>元金</th><th>利息</th><th>返済後残高</th></tr>${lastResults.map(r=>{let x=r.rows.find(v=>v.month===m);return `<tr><td>${esc(r.name)}</td><td>${x?money(x.payment):"—"}</td><td>${x?pct(x.rate):"—"}</td><td>${x?money(x.principal):"—"}</td><td>${x?money(x.interest):"—"}</td><td>${x?money(x.balance):"—"}</td></tr>`}).join("")}</table></div>`;}
function periodTotals(){let a=ym($("#interestStart").value),b=ym($("#interestEnd").value);if(b<a)[a,b]=[b,a];$("#periodTotals").innerHTML=`<h3>指定期間の利息・返済額</h3><p class="small muted">グラフの表示期間とは独立して集計します。</p><div class="table-scroll"><table><tr><th>プラン</th><th>期間内元金</th><th>期間内利息</th><th>期間内返済額</th></tr>${lastResults.map(r=>{let xs=r.rows.filter(x=>x.month>=a&&x.month<=b);return `<tr><td>${esc(r.name)}</td><td>${money(xs.reduce((s,x)=>s+x.principal,0))}</td><td>${money(xs.reduce((s,x)=>s+x.interest,0))}</td><td>${money(xs.reduce((s,x)=>s+x.payment+x.prepay,0))}</td></tr>`}).join("")}</table></div>`;}
function download(name,obj){let blob=new Blob([JSON.stringify(obj,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
$("#saveJson").onclick=()=>{sync();download("mortgage-simulator-settings.json",{version:1,plans,results:lastResults});};
$("#exportResults").onclick=()=>download("mortgage-simulator-results.json",{version:1,plans,results:lastResults});
$("#loadJsonBtn").onclick=()=>$("#loadJson").click();
$("#loadJson").onchange=e=>{let f=e.target.files[0];if(!f)return;let r=new FileReader();r.onload=()=>{try{let d=JSON.parse(r.result);if(!Array.isArray(d.plans)||!d.plans.length||d.plans.length>10)throw Error();plans=d.plans.map(p=>({...basePlan(0),...p,baseRateType:p.baseRateType||"free",manualName:!!p.manualName}));if(Array.isArray(d.results))lastResults=d.results;renderPlans();persist();alert("読み込みました。結果データが含まれている場合は、結果比較タブで再表示できます。");}catch(err){alert("JSON形式が正しくないか、プラン数が範囲外です");}};r.readAsText(f);};
$("#calculate").onclick=renderResults;
$("#summary").addEventListener("click",e=>{let b=e.target.closest("[data-result-detail]");if(!b)return;let i=Number(b.dataset.resultDetail),box=$("#resultDetail"),html=conditionDetails(lastResults[i]?.sourcePlan);box.innerHTML=html;box.hidden=false;box.scrollIntoView({behavior:"smooth",block:"nearest"});});
$("#summary").addEventListener("change",e=>{if(e.target.id==="baselineSelect")updateBaselineDiff();});
["rangeStart","rangeEnd"].forEach(id=>$("#"+id).addEventListener("change",drawChart));
["interestStart","interestEnd"].forEach(id=>$("#"+id).addEventListener("change",periodTotals));
$("#inspectMonth").addEventListener("change",()=>{drawChart();showMonth();});
$$(".tab").forEach(b=>b.onclick=()=>{$$(".tab").forEach(x=>x.classList.toggle("active",x===b));$$(".panel").forEach(x=>x.classList.toggle("active",x.id===b.dataset.tab));if(b.dataset.tab==="results"&&!lastResults.length)renderResults();});
function renderScenarioTable(){$("#scenarioTable").innerHTML=`<div class="scenario-grid">${SCENARIOS.map(s=>`<div><strong>${s}</strong><p class="small muted">2026年10月からの金利変化幅</p>${[[0,"2026/10"],[2,"2027/10"],[6,"2029/10"],[12,"2032/10"],[20,"2036/10"],[40,"2046/10"]].map(([i,l])=>`<div class="small">${l}: ${delta(s,i).toFixed(2)}%</div>`).join("")}</div>`).join("")}</div>`;}
loadState();renderPlans();renderScenarioTable();persist();
