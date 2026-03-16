import { useState, useRef, useCallback, useMemo, useEffect } from "react";

// ─── Storage keys ─────────────────────────────────────────────────────────────
const SCENARIOS_KEY = "pgm_scenarios";
const AUTOSAVE_KEY  = "pgm_autosave";

// ─── Time constants ───────────────────────────────────────────────────────────
const MS_WEEK    = 7*24*3600*1000;
const PROG_START = new Date(2026,0,5).getTime(); // Jan 5 2026 — first Monday; change as needed
const PROG_END   = new Date(2028,11,31).getTime();
const TODAY      = Date.now();

const WEEKS = [];
for (let t = PROG_START; t <= PROG_END; t += MS_WEEK) WEEKS.push(t);

const MONTHS = [];
WEEKS.forEach(ts => {
  const d = new Date(ts), key = `${d.getFullYear()}-${d.getMonth()}`;
  const lbl = d.toLocaleString("en-US", { month:"short", year:"2-digit" });
  if (!MONTHS.length || MONTHS[MONTHS.length-1].key !== key)
    MONTHS.push({ key, label:lbl, startTs:ts, endTs:ts });
  else MONTHS[MONTHS.length-1].endTs = ts;
});

const snapTs  = ts => { let b=WEEKS[0],bd=Infinity; for(const w of WEEKS){const d=Math.abs(ts-w);if(d<bd){b=w;bd=d;}} return b; };
const tsToWi  = ts => Math.round((ts-PROG_START)/MS_WEEK);
const wiToTs  = wi => PROG_START + Math.max(0,Math.min(WEEKS.length-1,wi))*MS_WEEK;
const fmt     = ts => { const d=new Date(ts); return `${d.getMonth()+1}/${d.getDate()}`; };
const fmtFull = ts => { const d=new Date(ts); return `${d.getMonth()+1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}`; };
const fmtInput= ts => { const d=new Date(ts); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const parseInput = s => { const d=new Date(s); return isNaN(d)?null:snapTs(d.getTime()); };

const tsToMi = ts => { const d=new Date(ts); return MONTHS.findIndex(m=>m.key===`${d.getFullYear()}-${d.getMonth()}`); };
const tsToMiFrac = ts => {
  const mi=tsToMi(ts); if(mi<0) return 0;
  const m=MONTHS[mi], span=(m.endTs-m.startTs)||MS_WEEK;
  return mi+Math.max(0,Math.min(1,(ts-m.startTs)/(span+MS_WEEK)));
};
const tsToPx      = (ts,cw,vm) => vm==="monthly" ? tsToMiFrac(ts)*cw : tsToWi(ts)*cw;
const tsToPxExact = (ts,cw,vm) => vm==="monthly" ? tsToMiFrac(ts)*cw : ((ts-PROG_START)/MS_WEEK)*cw;
const durationPx = (s,e,cw,vm) => {
  if(vm==="monthly") return Math.max(cw*0.15,(tsToMiFrac(e)-tsToMiFrac(s))*cw+cw*0.05);
  return Math.max(cw*0.5,(tsToWi(e)-tsToWi(s)+1)*cw);
};

// ─── Layout constants ─────────────────────────────────────────────────────────
const CW_WEEK=40, CW_MONTH=100, ROW_H=44, BAR_H=28;
const LW=180, C1=74, C2=74, C3=44, C4=50;
const FIXED_W = LW+C1+C2+C3+C4;

// ─── Default workstream colors / names / types ───────────────────────────────
const WS_COLORS_BASE = {
  ws_alpha:  "#ea580c",
  ws_beta:   "#f59e0b",
  ws_gamma:  "#16a34a",
  ws_delta:  "#2563eb",
  ws_epsilon:"#db2777",
  ws_zeta:   "#7c3aed",
  ws_eta:    "#0891b2",
  ws_mgmt:   "#475569",
};
const WS_NAMES_BASE = {
  ws_alpha:  "Site Alpha",
  ws_beta:   "Site Beta",
  ws_gamma:  "Site Gamma",
  ws_delta:  "Site Delta",
  ws_epsilon:"Site Epsilon",
  ws_zeta:   "Site Zeta",
  ws_eta:    "Site Eta",
  ws_mgmt:   "Program Oversight",
};
const WS_TYPE_BASE = {
  ws_alpha:  "Type A",
  ws_beta:   "Type B",
  ws_gamma:  "Type A",
  ws_delta:  "Type B",
  ws_epsilon:"Type B",
  ws_zeta:   "Type A",
  ws_eta:    "Type B",
  ws_mgmt:   "Oversight",
};
const WS_KEYS_BASE = Object.keys(WS_COLORS_BASE);

const TYPE_STYLE = {
  "Type A":   { bg:"#dbeafe", color:"#1e40af", border:"#93c5fd" },
  "Type B":   { bg:"#fef3c7", color:"#92400e", border:"#fcd34d" },
  "Oversight":{ bg:"#f1f5f9", color:"#475569", border:"#cbd5e1" },
};

// ─── Roles / Teams ────────────────────────────────────────────────────────────
const ROLES  = ["Manager","Consultant","Sr. Analyst","Analyst"];
const TEAMS  = ["Oversight","Team A","Team B","Team C","Strike Team 1","Strike Team 2"];
const TEAM_COLOR = {
  "Oversight":     "#475569",
  "Team A":        "#f59e0b",
  "Team B":        "#2563eb",
  "Team C":        "#16a34a",
  "Strike Team 1": "#7c3aed",
  "Strike Team 2": "#db2777",
};

const DEFAULT_BUDGETS = { Manager:306.8, Consultant:484.8, "Sr. Analyst":756.0, Analyst:375.6 };

// ─── Week helper ──────────────────────────────────────────────────────────────
const W = n => PROG_START + n * MS_WEEK;

// ─── Initial workstream data ──────────────────────────────────────────────────
const INIT_WS = [
  { key:"ws_alpha",   startTs:W(0),  numWeeks:5  },
  { key:"ws_beta",    startTs:W(2),  numWeeks:8  },
  { key:"ws_gamma",   startTs:W(5),  numWeeks:22 },
  { key:"ws_delta",   startTs:W(5),  numWeeks:17 },
  { key:"ws_epsilon", startTs:W(9),  numWeeks:13 },
  { key:"ws_zeta",    startTs:W(18), numWeeks:17 },
  { key:"ws_eta",     startTs:W(22), numWeeks:8  },
];

// ─── Initial resource data ────────────────────────────────────────────────────
const INIT_RES = [
  {id:"r0",  name:"Manager 1",       role:"Manager",    named:false, team:"Oversight",    segs:[{wsKey:"ws_mgmt",    startTs:W(0),  endTs:W(36)}]},
  {id:"r1",  name:"Manager 2",       role:"Manager",    named:false, team:"Oversight",    segs:[{wsKey:"ws_mgmt",    startTs:W(5),  endTs:W(27)}]},
  {id:"r2",  name:"Consultant 1",    role:"Consultant", named:false, team:"Team C",       segs:[{wsKey:"ws_alpha",   startTs:W(0),  endTs:W(4)}, {wsKey:"ws_gamma",  startTs:W(5), endTs:W(26)}]},
  {id:"r3",  name:"Consultant 2",    role:"Consultant", named:false, team:"Team A",       segs:[{wsKey:"ws_beta",    startTs:W(2),  endTs:W(8)}, {wsKey:"ws_epsilon",startTs:W(9), endTs:W(21)}]},
  {id:"r4",  name:"Consultant 3",    role:"Consultant", named:false, team:"Team B",       segs:[{wsKey:"ws_delta",   startTs:W(5),  endTs:W(21)},{wsKey:"ws_eta",     startTs:W(22),endTs:W(29)}]},
  {id:"r5",  name:"Consultant 4",    role:"Consultant", named:false, team:"Team C",       segs:[{wsKey:"ws_zeta",    startTs:W(18), endTs:W(33)}]},
  {id:"r6",  name:"Sr. Analyst 1",   role:"Sr. Analyst",named:false, team:"Strike Team 1",segs:[{wsKey:"ws_alpha",   startTs:W(0),  endTs:W(4)}, {wsKey:"ws_gamma",  startTs:W(5), endTs:W(17)}]},
  {id:"r7",  name:"Sr. Analyst 2",   role:"Sr. Analyst",named:false, team:"Team A",       segs:[{wsKey:"ws_beta",    startTs:W(2),  endTs:W(8)}, {wsKey:"ws_epsilon",startTs:W(9), endTs:W(21)}]},
  {id:"r8",  name:"Sr. Analyst 3",   role:"Sr. Analyst",named:false, team:"Team B",       segs:[{wsKey:"ws_delta",   startTs:W(5),  endTs:W(21)},{wsKey:"ws_eta",     startTs:W(22),endTs:W(29)}]},
  {id:"r9",  name:"Sr. Analyst 4",   role:"Sr. Analyst",named:false, team:"Team B",       segs:[{wsKey:"ws_delta",   startTs:W(5),  endTs:W(21)},{wsKey:"ws_eta",     startTs:W(22),endTs:W(29)}]},
  {id:"r10", name:"Sr. Analyst 5",   role:"Sr. Analyst",named:false, team:"Strike Team 1",segs:[{wsKey:"ws_gamma",   startTs:W(5),  endTs:W(18)},{wsKey:"ws_zeta",    startTs:W(19),endTs:W(26)}]},
  {id:"r11", name:"Sr. Analyst 6",   role:"Sr. Analyst",named:false, team:"Strike Team 2",segs:[{wsKey:"ws_gamma",   startTs:W(18), endTs:W(27)},{wsKey:"ws_zeta",    startTs:W(28),endTs:W(34)}]},
  {id:"r12", name:"Analyst 1",       role:"Analyst",    named:false, team:"Team A",       segs:[{wsKey:"ws_beta",    startTs:W(2),  endTs:W(8)}, {wsKey:"ws_epsilon",startTs:W(9), endTs:W(21)}]},
  {id:"r13", name:"Analyst 2",       role:"Analyst",    named:false, team:"Strike Team 1",segs:[{wsKey:"ws_gamma",   startTs:W(5),  endTs:W(18)},{wsKey:"ws_zeta",    startTs:W(19),endTs:W(26)}]},
  {id:"r14", name:"Analyst 3",       role:"Analyst",    named:false, team:"Strike Team 2",segs:[{wsKey:"ws_gamma",   startTs:W(18), endTs:W(27)},{wsKey:"ws_zeta",    startTs:W(28),endTs:W(34)}]},
];

// ─── Utility functions ────────────────────────────────────────────────────────
const rSegWeeks = r => r.segs.reduce((s,seg)=>s+Math.max(1,Math.round((seg.endTs-seg.startTs)/MS_WEEK)+1),0);
const rStart = r => Math.min(...r.segs.map(s=>s.startTs));
const rEnd   = r => Math.max(...r.segs.map(s=>s.endTs));

const hasGap = segs => {
  const s=[...segs].sort((a,b)=>a.startTs-b.startTs);
  for(let i=1;i<s.length;i++) if(s[i].startTs-s[i-1].endTs>MS_WEEK+1000) return true;
  return false;
};
const enforceNoOverlap = segs => {
  const s=[...segs].sort((a,b)=>a.startTs-b.startTs);
  for(let i=1;i<s.length;i++){
    if(s[i].startTs<s[i-1].endTs+MS_WEEK){
      const dur=s[i].endTs-s[i].startTs;
      s[i]={...s[i],startTs:s[i-1].endTs+MS_WEEK,endTs:s[i-1].endTs+MS_WEEK+dur};
    }
  }
  return s;
};

const capWsMove = (key, desiredStart, desiredNum, allWs, deps) => {
  let cappedStart=desiredStart;
  (deps[key]||[]).forEach(depKey=>{
    const dep=allWs.find(w=>w.key===depKey); if(!dep) return;
    const depEnd=dep.startTs+(dep.numWeeks-1)*MS_WEEK;
    if(cappedStart<=depEnd) cappedStart=depEnd+MS_WEEK;
  });
  return {cappedStart,cappedNum:desiredNum};
};

// ─── Inline edit cells ────────────────────────────────────────────────────────
function DateCell({ts,onSave,style={}}) {
  const [editing,setEditing]=useState(false);
  const [val,setVal]=useState("");
  const ref=useRef();
  const open=()=>{ setVal(fmtInput(ts)); setEditing(true); setTimeout(()=>ref.current?.focus(),0); };
  const save=()=>{ const p=parseInput(val); if(p) onSave(p); setEditing(false); };
  if(!editing) return <span onClick={open} style={{cursor:"pointer",textDecoration:"underline dotted",textUnderlineOffset:2,...style}}>{fmtFull(ts)}</span>;
  return <input ref={ref} type="date" value={val} onChange={e=>setVal(e.target.value)}
    onBlur={save} onKeyDown={e=>{if(e.key==="Enter")save();if(e.key==="Escape")setEditing(false);}}
    style={{fontSize:10,border:"1px solid #3b82f6",borderRadius:3,padding:"1px 3px",outline:"none",width:110}}/>;
}

function NumCell({value,onSave,style={},suffix=""}) {
  const [editing,setEditing]=useState(false);
  const [val,setVal]=useState("");
  const ref=useRef();
  const open=()=>{ setVal(String(value)); setEditing(true); setTimeout(()=>{ref.current?.focus();ref.current?.select();},0); };
  const save=()=>{ const n=parseFloat(val); if(!isNaN(n)&&n>0) onSave(n); setEditing(false); };
  if(!editing) return <span onClick={open} style={{cursor:"pointer",textDecoration:"underline dotted",textUnderlineOffset:2,...style}}>{value}{suffix}</span>;
  return <input ref={ref} type="number" min="1" value={val} onChange={e=>setVal(e.target.value)}
    onBlur={save} onKeyDown={e=>{if(e.key==="Enter")save();if(e.key==="Escape")setEditing(false);}}
    style={{fontSize:10,border:"1px solid #3b82f6",borderRadius:3,padding:"1px 3px",outline:"none",width:54}}/>;
}

function EditCell({value,onSave,placeholder="Click to edit"}) {
  const [editing,setEditing]=useState(false); const [val,setVal]=useState(value); const ref=useRef();
  useEffect(()=>{ if(editing){setVal(value);setTimeout(()=>ref.current?.select(),0);} },[editing,value]);
  if(!editing) return <span onClick={()=>setEditing(true)} style={{cursor:"pointer",color:value?"inherit":"#94a3b8",fontStyle:value?"normal":"italic",fontSize:12}}>{value||placeholder}</span>;
  return <input ref={ref} value={val} onChange={e=>setVal(e.target.value)}
    onBlur={()=>{onSave(val);setEditing(false);}}
    onKeyDown={e=>{if(e.key==="Enter"){onSave(val);setEditing(false);}if(e.key==="Escape")setEditing(false);}}
    style={{width:"100%",fontSize:12,border:"1px solid #3b82f6",borderRadius:3,padding:"1px 4px",outline:"none",boxSizing:"border-box"}}/>;
}

function SelectCell({value,options,onSave}) {
  const [editing,setEditing]=useState(false);
  if(!editing) return <span onClick={()=>setEditing(true)} style={{cursor:"pointer",fontSize:10,color:"#64748b"}}>{value}</span>;
  return <select autoFocus value={value} onChange={e=>{onSave(e.target.value);setEditing(false);}} onBlur={()=>setEditing(false)}
    style={{fontSize:10,border:"1px solid #3b82f6",borderRadius:3,outline:"none",maxWidth:90,padding:"0 2px"}}>
    {options.map(o=><option key={o} value={o}>{o}</option>)}
  </select>;
}

// ─── Workstream picker popup ──────────────────────────────────────────────────
function WsPicker({x,y,current,wsColors,wsNames,wsKeys,onSelect,onDelete,onClose}) {
  const ref=useRef();
  useEffect(()=>{ const h=e=>{if(ref.current&&!ref.current.contains(e.target))onClose();}; document.addEventListener("mousedown",h); return ()=>document.removeEventListener("mousedown",h); },[onClose]);
  return (
    <div ref={ref} style={{position:"fixed",left:x,top:y,zIndex:1000,background:"#fff",border:"1px solid #e2e8f0",borderRadius:8,boxShadow:"0 8px 24px rgba(0,0,0,0.15)",padding:8,minWidth:170}} onMouseDown={e=>e.stopPropagation()}>
      <div style={{fontSize:10,fontWeight:700,color:"#94a3b8",padding:"2px 6px 6px",textTransform:"uppercase"}}>Assign Workstream</div>
      {wsKeys.map(k=>(
        <div key={k} onClick={()=>onSelect(k)} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 8px",borderRadius:5,cursor:"pointer",background:current===k?"#f0f9ff":"transparent"}}>
          <div style={{width:10,height:10,borderRadius:2,background:wsColors[k]||"#94a3b8",flexShrink:0}}/>
          <span style={{fontSize:12,color:"#0f172a",flex:1}}>{wsNames[k]||k}</span>
          {current===k&&<span style={{fontSize:10,color:"#2563eb",fontWeight:700}}>✓</span>}
        </div>
      ))}
      {onDelete&&<><div style={{height:1,background:"#f1f5f9",margin:"6px 0"}}/>
        <div onClick={onDelete} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 8px",borderRadius:5,cursor:"pointer",color:"#dc2626"}}>
          <span style={{fontSize:12,fontWeight:600}}>✕ Remove this segment</span>
        </div></>}
    </div>
  );
}

// ─── Grid background ──────────────────────────────────────────────────────────
function GridBg({cw,viewMode,weekShade,dynWeeks,dynMonths}) {
  const cols=viewMode==="monthly"?dynMonths:dynWeeks;
  return (
    <div style={{position:"absolute",top:0,bottom:0,left:FIXED_W,display:"flex",pointerEvents:"none",zIndex:0}}>
      {cols.map((_,i)=><div key={i} style={{width:cw,flexShrink:0,height:"100%",background:viewMode==="monthly"?(i%2===0?"rgba(248,250,252,0.9)":"rgba(241,245,249,0.7)"):(weekShade[i]?"rgba(248,250,252,0.9)":"rgba(241,245,249,0.7)"),borderRight:"1px solid #f0f2f5"}}/>)}
    </div>
  );
}

// ─── Today line ───────────────────────────────────────────────────────────────
function TodayLine({todayX}) {
  if(todayX<0) return null;
  return (
    <div style={{position:"absolute",left:FIXED_W+todayX,top:0,bottom:0,width:2,background:"#ef4444",zIndex:4,pointerEvents:"none"}}>
      <div style={{position:"absolute",top:4,left:-22,background:"#ef4444",color:"#fff",fontSize:9,fontWeight:700,padding:"2px 4px",borderRadius:3,whiteSpace:"nowrap"}}>Today</div>
    </div>
  );
}

// ─── Gantt header row(s) ──────────────────────────────────────────────────────
function GanttHeader({cw,viewMode,monthSpans,weekShade,dynWeeks,dynMonths,cols}) {
  return (
    <>
      <div style={{display:"flex",background:"#f8fafc",borderBottom:"1px solid #e2e8f0",position:"sticky",top:0,zIndex:5}}>
        {cols.map((c,i)=><div key={i} style={{width:c.w,flexShrink:0,padding:"7px 8px",fontSize:11,fontWeight:600,color:"#475569",textAlign:i===0?"left":"center",borderRight:i===cols.length-1?"2px solid #cbd5e1":"1px solid #e2e8f0",background:"#f8fafc"}}>{c.label}</div>)}
        {viewMode==="weekly"
          ?monthSpans.map((ms,i)=><div key={i} style={{width:cw*ms.count,flexShrink:0,padding:"7px 0",fontSize:11,fontWeight:700,color:"#334155",textAlign:"center",borderLeft:"1px solid #e2e8f0",background:i%2===0?"#f8fafc":"#f1f5f9"}}>{ms.label}</div>)
          :dynMonths.map((m,i)=><div key={i} style={{width:cw,flexShrink:0,padding:"7px 0",fontSize:11,fontWeight:700,color:"#334155",textAlign:"center",borderLeft:"1px solid #e2e8f0",background:i%2===0?"#f8fafc":"#f1f5f9"}}>{m.label}</div>)
        }
      </div>
      {viewMode==="weekly"&&(
        <div style={{display:"flex",background:"#fff",borderBottom:"2px solid #e2e8f0"}}>
          <div style={{width:FIXED_W,flexShrink:0,borderRight:"2px solid #cbd5e1"}}/>
          {dynWeeks.map((ts,i)=><div key={i} style={{width:cw,flexShrink:0,padding:"3px 0",fontSize:9,color:"#94a3b8",textAlign:"center",background:weekShade[i]?"#fafbfc":"#f4f6f8"}}>{fmt(ts)}</div>)}
        </div>
      )}
    </>
  );
}

// ─── Dependency arrows overlay ────────────────────────────────────────────────
function DependencyArrows({deps,wsList,CW,viewMode,wsColors}) {
  const arrows=[];
  Object.entries(deps).forEach(([succKey,prereqs])=>{
    prereqs.forEach(predKey=>{
      const predIdx=wsList.findIndex(w=>w.key===predKey);
      const succIdx=wsList.findIndex(w=>w.key===succKey);
      if(predIdx<0||succIdx<0) return;
      const predWs=wsList[predIdx], succWs=wsList[succIdx];
      const predEnd=predWs.startTs+(predWs.numWeeks-1)*MS_WEEK;
      const x1=tsToPx(predWs.startTs,CW,viewMode)+durationPx(predWs.startTs,predEnd,CW,viewMode);
      const x2=tsToPx(succWs.startTs,CW,viewMode);
      const y1=predIdx*ROW_H+ROW_H/2;
      const y2=succIdx*ROW_H+ROW_H/2;
      arrows.push({x1,y1,x2,y2,id:`${predKey}-${succKey}`,color:wsColors[predKey]||"#64748b"});
    });
  });
  if(!arrows.length) return null;
  const totalH=wsList.length*ROW_H;
  return (
    <svg style={{position:"absolute",top:0,left:FIXED_W,width:"100%",height:totalH,pointerEvents:"none",zIndex:3,overflow:"visible"}}>
      <defs>
        {arrows.map(a=>(
          <marker key={a.id} id={`ah-${a.id}`} markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
            <polygon points="0 0, 8 3, 0 6" fill={a.color} opacity="0.85"/>
          </marker>
        ))}
      </defs>
      {arrows.map(a=>{
        const cx=a.x1+12;
        const d=`M ${a.x1} ${a.y1} L ${cx} ${a.y1} L ${cx} ${a.y2} L ${a.x2} ${a.y2}`;
        return <path key={a.id} d={d} fill="none" stroke={a.color} strokeWidth="1.5" strokeDasharray="5 3" opacity="0.75" strokeLinejoin="round" markerEnd={`url(#ah-${a.id})`}/>;
      })}
    </svg>
  );
}

// ─── Dependencies modal ───────────────────────────────────────────────────────
function DepsModal({deps,wsKeys,wsNames,wsColors,onAdd,onRemove,onClose}) {
  const ref=useRef();
  const [from,setFrom]=useState(wsKeys[0]||"");
  const [to,setTo]=useState(wsKeys[1]||wsKeys[0]||"");
  useEffect(()=>{ const h=e=>{if(ref.current&&!ref.current.contains(e.target))onClose();}; document.addEventListener("mousedown",h); return ()=>document.removeEventListener("mousedown",h); },[onClose]);

  const depList=[];
  Object.entries(deps).forEach(([key,prereqs])=>prereqs.forEach(pre=>depList.push({key,pre})));

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:2000,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div ref={ref} style={{background:"#fff",borderRadius:12,boxShadow:"0 16px 48px rgba(0,0,0,0.2)",padding:24,minWidth:420,maxWidth:520,width:"90vw"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16}}>
          <div>
            <div style={{fontSize:15,fontWeight:800,color:"#0f172a"}}>Workstream Dependencies</div>
            <div style={{fontSize:11,color:"#64748b",marginTop:2}}>A workstream cannot start before all its prerequisites finish</div>
          </div>
          <button onClick={onClose} style={{width:28,height:28,border:"none",borderRadius:6,background:"#f1f5f9",cursor:"pointer",fontSize:16,color:"#64748b",display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
        </div>
        {depList.length===0
          ? <div style={{fontSize:12,color:"#94a3b8",fontStyle:"italic",padding:"8px 0 12px"}}>No dependencies set — workstreams move freely.</div>
          : <div style={{marginBottom:16}}>
              {depList.map(({key,pre},i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 8px",borderRadius:7,background:"#f8fafc",border:"1px solid #e2e8f0",marginBottom:6}}>
                  <div style={{width:8,height:8,borderRadius:2,background:wsColors[key]||"#94a3b8",flexShrink:0}}/>
                  <span style={{fontSize:12,fontWeight:700,color:"#0f172a",flex:1}}>{wsNames[key]||key}</span>
                  <span style={{fontSize:11,color:"#64748b"}}>starts after</span>
                  <div style={{width:8,height:8,borderRadius:2,background:wsColors[pre]||"#94a3b8",flexShrink:0}}/>
                  <span style={{fontSize:12,fontWeight:700,color:"#0f172a",flex:1}}>{wsNames[pre]||pre}</span>
                  <button onClick={()=>onRemove(key,pre)} style={{width:22,height:22,border:"none",borderRadius:4,background:"#fee2e2",color:"#dc2626",cursor:"pointer",fontSize:13,fontWeight:700,flexShrink:0,padding:0,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
                </div>
              ))}
            </div>
        }
        <div style={{borderTop:"1px solid #f1f5f9",paddingTop:14}}>
          <div style={{fontSize:11,fontWeight:700,color:"#64748b",marginBottom:8,textTransform:"uppercase",letterSpacing:0.5}}>Add Dependency</div>
          <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
            <select value={from} onChange={e=>setFrom(e.target.value)} style={{flex:1,minWidth:120,fontSize:12,border:"1px solid #e2e8f0",borderRadius:6,padding:"5px 8px",outline:"none"}}>
              {wsKeys.map(k=><option key={k} value={k}>{wsNames[k]||k}</option>)}
            </select>
            <span style={{fontSize:11,color:"#64748b",flexShrink:0}}>starts after</span>
            <select value={to} onChange={e=>setTo(e.target.value)} style={{flex:1,minWidth:120,fontSize:12,border:"1px solid #e2e8f0",borderRadius:6,padding:"5px 8px",outline:"none"}}>
              {wsKeys.map(k=><option key={k} value={k}>{wsNames[k]||k}</option>)}
            </select>
            <button onClick={()=>{ if(from!==to) onAdd(from,to); }} disabled={from===to}
              style={{padding:"5px 14px",borderRadius:6,border:"none",background:from===to?"#e2e8f0":"#2563eb",color:from===to?"#94a3b8":"#fff",fontSize:12,fontWeight:700,cursor:from===to?"default":"pointer",flexShrink:0}}>
              Add
            </button>
          </div>
          {from===to&&<div style={{fontSize:10,color:"#ef4444",marginTop:4}}>A workstream cannot depend on itself</div>}
        </div>
      </div>
    </div>
  );
}

// ─── Scenarios modal ──────────────────────────────────────────────────────────
function ScenarioModal({currentState,onLoad,activeScenarioId,onSetActive,onClose}) {
  const [scenarios,setScenarios]=useState(()=>{
    try{ return JSON.parse(localStorage.getItem(SCENARIOS_KEY)||"[]"); }catch{ return []; }
  });
  const [name,setName]=useState("");
  const [editingId,setEditingId]=useState(null);
  const [editName,setEditName]=useState("");
  const ref=useRef(), nameRef=useRef();

  useEffect(()=>{ const h=e=>{if(ref.current&&!ref.current.contains(e.target))onClose();}; document.addEventListener("mousedown",h); return ()=>document.removeEventListener("mousedown",h); },[onClose]);

  const persist=updated=>{ setScenarios(updated); localStorage.setItem(SCENARIOS_KEY,JSON.stringify(updated)); };
  const save=()=>{
    const n=name.trim(); if(!n) return;
    const entry={id:Date.now().toString(),name:n,savedAt:new Date().toISOString(),state:currentState};
    persist([...scenarios,entry]);
    onSetActive({id:entry.id,name:entry.name});
    setName(""); nameRef.current?.focus();
  };
  const del=id=>{ persist(scenarios.filter(s=>s.id!==id)); if(id===activeScenarioId) onSetActive(null); };
  const load=s=>{ onLoad(s.state,{id:s.id,name:s.name}); onClose(); };
  const startRename=s=>{ setEditingId(s.id); setEditName(s.name); };
  const commitRename=id=>{
    const n=editName.trim(); if(!n){ setEditingId(null); return; }
    const updated=scenarios.map(s=>s.id===id?{...s,name:n}:s);
    persist(updated);
    if(id===activeScenarioId) onSetActive({id,name:n});
    setEditingId(null);
  };
  const fmtDate=iso=>new Date(iso).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:2000,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div ref={ref} style={{background:"#fff",borderRadius:12,boxShadow:"0 16px 48px rgba(0,0,0,0.2)",padding:24,width:520,maxWidth:"94vw",maxHeight:"80vh",display:"flex",flexDirection:"column",gap:0}}>
        <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",marginBottom:16}}>
          <div>
            <div style={{fontSize:15,fontWeight:800,color:"#0f172a"}}>Scenarios</div>
            <div style={{fontSize:11,color:"#64748b",marginTop:2}}>Save and restore named versions of your timeline</div>
          </div>
          <button onClick={onClose} style={{width:28,height:28,border:"none",borderRadius:6,background:"#f1f5f9",cursor:"pointer",fontSize:16,color:"#64748b",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
        </div>
        <div style={{flex:1,overflowY:"auto",marginBottom:16,minHeight:60}}>
          {scenarios.length===0
            ?<div style={{fontSize:12,color:"#94a3b8",fontStyle:"italic",padding:"6px 0"}}>No saved scenarios yet — save one below.</div>
            :scenarios.map(s=>{
              const isActive=s.id===activeScenarioId;
              return (
                <div key={s.id} style={{display:"flex",alignItems:"center",gap:8,padding:"9px 10px",borderRadius:8,border:isActive?"1.5px solid #2563eb":"1px solid #e2e8f0",marginBottom:6,background:isActive?"#eff6ff":"#f8fafc"}}>
                  <div style={{flex:1,minWidth:0}}>
                    {editingId===s.id
                      ?<div style={{display:"flex",gap:6,alignItems:"center"}}>
                          <input autoFocus value={editName} onChange={e=>setEditName(e.target.value)}
                            onKeyDown={e=>{ if(e.key==="Enter") commitRename(s.id); if(e.key==="Escape") setEditingId(null); }}
                            style={{fontSize:12,border:"1px solid #93c5fd",borderRadius:5,padding:"3px 8px",outline:"none",color:"#0f172a",flex:1,minWidth:0}}/>
                          <button onClick={()=>commitRename(s.id)} style={{padding:"2px 10px",borderRadius:5,border:"none",background:"#2563eb",color:"#fff",fontSize:11,fontWeight:700,cursor:"pointer",flexShrink:0}}>OK</button>
                          <button onClick={()=>setEditingId(null)} style={{padding:"2px 8px",borderRadius:5,border:"1px solid #e2e8f0",background:"#fff",color:"#64748b",fontSize:11,cursor:"pointer",flexShrink:0}}>Cancel</button>
                        </div>
                      :<div style={{display:"flex",alignItems:"center",gap:5}}>
                          <div style={{fontSize:13,fontWeight:700,color:isActive?"#1d4ed8":"#0f172a",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{s.name}</div>
                          {isActive&&<span style={{fontSize:9,fontWeight:700,background:"#2563eb",color:"#fff",borderRadius:4,padding:"1px 5px",flexShrink:0,textTransform:"uppercase",letterSpacing:0.5}}>active</span>}
                          <button onClick={()=>startRename(s)} title="Rename" style={{padding:"1px 6px",borderRadius:4,border:"1px solid #e2e8f0",background:"#fff",color:"#64748b",fontSize:10,cursor:"pointer",flexShrink:0,lineHeight:1.4}}>✏</button>
                        </div>
                    }
                    {editingId!==s.id&&<div style={{fontSize:10,color:"#94a3b8",marginTop:1}}>{fmtDate(s.savedAt)}</div>}
                  </div>
                  {editingId!==s.id&&<>
                    {isActive
                      ?<span style={{padding:"4px 12px",borderRadius:5,border:"1px solid #16a34a",background:"#dcfce7",color:"#15803d",fontSize:11,fontWeight:700,flexShrink:0,userSelect:"none"}}>Current</span>
                      :<button onClick={()=>load(s)} style={{padding:"4px 12px",borderRadius:5,border:"1px solid #2563eb",background:"#eff6ff",color:"#2563eb",fontSize:11,fontWeight:700,cursor:"pointer",flexShrink:0}}>Load</button>
                    }
                    <button onClick={()=>del(s.id)} style={{width:24,height:24,border:"none",borderRadius:4,background:"#fee2e2",color:"#dc2626",cursor:"pointer",fontSize:13,fontWeight:700,flexShrink:0,padding:0,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
                  </>}
                </div>
              );
            })
          }
        </div>
        <div style={{borderTop:"1px solid #f1f5f9",paddingTop:14}}>
          <div style={{fontSize:11,fontWeight:700,color:"#64748b",marginBottom:8,textTransform:"uppercase",letterSpacing:0.5}}>Save Current State As</div>
          <div style={{display:"flex",gap:8}}>
            <input ref={nameRef} value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&save()}
              placeholder="e.g. Baseline, Draft v2, Accelerated…"
              style={{flex:1,fontSize:12,border:"1px solid #e2e8f0",borderRadius:6,padding:"6px 10px",outline:"none",color:"#0f172a"}}/>
            <button onClick={save} disabled={!name.trim()} style={{padding:"6px 18px",borderRadius:6,border:"none",background:name.trim()?"#2563eb":"#e2e8f0",color:name.trim()?"#fff":"#94a3b8",fontSize:12,fontWeight:700,cursor:name.trim()?"pointer":"default",flexShrink:0}}>
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Drag hook ────────────────────────────────────────────────────────────────
function useDrag(onDelta,cw,onDragStart,onDragEnd) {
  const ref=useRef(null);
  return useCallback((e,payload)=>{
    e.preventDefault(); e.stopPropagation();
    ref.current={x0:e.clientX,last:0,payload,moved:false};
    onDragStart?.();
    const onMove=ev=>{
      const dw=Math.round((ev.clientX-ref.current.x0)/cw),delta=dw-ref.current.last;
      if(!delta) return;
      ref.current.last=dw; ref.current.moved=true;
      onDelta(delta,ref.current.payload);
    };
    const onUp=()=>{ onDragEnd?.(ref.current.moved); window.removeEventListener("mousemove",onMove); window.removeEventListener("mouseup",onUp); };
    window.addEventListener("mousemove",onMove); window.addEventListener("mouseup",onUp);
  },[onDelta,cw]);
}

// ─── Workstream bar ───────────────────────────────────────────────────────────
function WsBar({ws,editing,cw,viewMode,wsColors,wsNames,wsTypes,onCommit,onReorder,onRemove,onRename,onTypeChange,isFirst,isLast,resList}) {
  const {key,startTs,numWeeks}=ws;
  const color=wsColors[key]||"#64748b", name=wsNames[key]||key, type=wsTypes[key]||"Type B";
  const ts=TYPE_STYLE[type]||TYPE_STYLE["Type B"];
  const [live,setLive]=useState(null);
  const cur=live??{startTs,numWeeks};
  const endTs=cur.startTs+(cur.numWeeks-1)*MS_WEEK;

  const uncoveredWeeks=useMemo(()=>{
    if(!resList?.length) return [];
    const wsWeeks=[];
    for(let i=0;i<cur.numWeeks;i++) wsWeeks.push(cur.startTs+i*MS_WEEK);
    return wsWeeks.filter(wkTs=>!resList.some(r=>r.segs.some(s=>s.wsKey===key&&s.startTs<=wkTs&&s.endTs>=wkTs)));
  },[cur.startTs,cur.numWeeks,resList,key]);

  const onDelta=useCallback((delta,t)=>{
    setLive(prev=>{
      const c=prev??{startTs,numWeeks};
      if(t==="move") return {...c,startTs:wiToTs(tsToWi(c.startTs)+delta)};
      if(t==="left"){ const nwi=tsToWi(c.startTs)+delta; return {startTs:wiToTs(nwi),numWeeks:Math.max(1,c.numWeeks-delta)}; }
      return {...c,numWeeks:Math.max(1,c.numWeeks+delta)};
    });
  },[startTs,numWeeks]);

  const drag=useDrag(onDelta,cw);
  const commit=()=>{ if(live){onCommit(key,live.startTs,live.numWeeks);setLive(null);} };
  const lx=tsToPx(cur.startTs,cw,viewMode);
  const wx=durationPx(cur.startTs,endTs,cw,viewMode);

  return (
    <div style={{display:"flex",height:ROW_H,borderBottom:"1px solid #f0f2f5",background:"#fff",alignItems:"center"}} onMouseUp={commit}>
      <div style={{width:LW,flexShrink:0,display:"flex",alignItems:"center",gap:5,padding:"0 8px 0 12px",height:"100%",borderRight:"1px solid #e2e8f0",background:"#fff"}}>
        {editing&&(
          <div style={{display:"flex",flexDirection:"column",gap:1,flexShrink:0}}>
            <button onClick={()=>onReorder(key,-1)} disabled={isFirst} style={{width:15,height:13,border:"1px solid #e2e8f0",borderRadius:2,background:"#fff",cursor:isFirst?"default":"pointer",fontSize:8,color:isFirst?"#d1d5db":"#64748b",padding:0}}>▲</button>
            <button onClick={()=>onReorder(key,1)}  disabled={isLast}  style={{width:15,height:13,border:"1px solid #e2e8f0",borderRadius:2,background:"#fff",cursor:isLast?"default":"pointer",fontSize:8,color:isLast?"#d1d5db":"#64748b",padding:0}}>▼</button>
          </div>
        )}
        <div style={{width:10,height:10,borderRadius:2,background:color,flexShrink:0}}/>
        <div style={{flex:1,overflow:"hidden",minWidth:0}}>
          {editing?<EditCell value={name} placeholder="Workstream name" onSave={v=>onRename(key,v)}/>
            :<span style={{fontSize:12,fontWeight:700,color:"#0f172a",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",display:"block"}}>{name}</span>}
        </div>
        {editing?<SelectCell value={type} options={["Type A","Type B","Oversight"]} onSave={v=>onTypeChange(key,v)}/>
          :<span style={{fontSize:9,fontWeight:700,padding:"1px 5px",borderRadius:4,background:ts.bg,color:ts.color,border:`1px solid ${ts.border}`,whiteSpace:"nowrap",flexShrink:0}}>{type}</span>}
        {editing&&<button onClick={()=>onRemove(key)} style={{width:18,height:18,border:"none",borderRadius:3,background:"#fee2e2",color:"#dc2626",cursor:"pointer",fontSize:13,fontWeight:700,flexShrink:0,padding:0,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>}
      </div>
      <div style={{width:C1,flexShrink:0,textAlign:"center",fontSize:10,color:"#475569",borderRight:"1px solid #f0f2f5",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>
        <DateCell ts={cur.startTs} onSave={newTs=>{ const s=snapTs(newTs); const n=Math.max(1,numWeeks+Math.round((startTs-s)/MS_WEEK)); onCommit(key,s,n); }} style={{fontSize:10,color:"#475569"}}/>
      </div>
      <div style={{width:C2,flexShrink:0,textAlign:"center",fontSize:10,color:"#475569",borderRight:"1px solid #f0f2f5",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>
        <DateCell ts={endTs} onSave={newTs=>{ const s=snapTs(newTs); const n=Math.max(1,Math.round((s-startTs)/MS_WEEK)+1); onCommit(key,startTs,n); }} style={{fontSize:10,color:"#475569"}}/>
      </div>
      <div style={{width:C3+C4,flexShrink:0,textAlign:"center",fontSize:11,fontWeight:600,color:"#0f172a",borderRight:"2px solid #cbd5e1",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>
        <NumCell value={cur.numWeeks} onSave={n=>onCommit(key,startTs,Math.round(n))} suffix="w" style={{fontSize:11,fontWeight:600,color:"#0f172a"}}/>
      </div>
      <div style={{flex:1,position:"relative",height:"100%",overflow:"visible"}}>
        <div style={{position:"absolute",left:lx,width:wx,top:(ROW_H-BAR_H)/2,height:BAR_H,background:color,borderRadius:6,display:"flex",alignItems:"center",cursor:editing?(live?"grabbing":"grab"):"default",boxShadow:live?`0 4px 16px ${color}55`:"0 1px 3px rgba(0,0,0,0.15)",userSelect:"none",zIndex:live?10:1,overflow:"hidden",boxSizing:"border-box"}}
          onMouseDown={e=>editing&&drag(e,"move")}>
          {uncoveredWeeks.map((wkTs,i)=>{
            const wkLx=tsToPx(wkTs,cw,viewMode)-lx;
            const wkWx=viewMode==="monthly"?Math.max(2,cw/4.5):cw;
            return <div key={i} style={{position:"absolute",left:wkLx,width:wkWx,top:0,bottom:0,background:"repeating-linear-gradient(45deg,rgba(0,0,0,0) 0px,rgba(0,0,0,0) 4px,rgba(255,255,255,0.55) 4px,rgba(255,255,255,0.55) 7px)",borderLeft:"1px solid rgba(255,255,255,0.3)",zIndex:2,pointerEvents:"none"}}/>;
          })}
          {editing&&<>
            <div onMouseDown={e=>drag(e,"left")}  style={{position:"absolute",left:0,top:0,bottom:0,width:10,cursor:"ew-resize",background:"rgba(0,0,0,0.15)",borderRadius:"6px 0 0 6px",zIndex:3,display:"flex",alignItems:"center",justifyContent:"center"}}><div style={{width:2,height:12,borderRadius:1,background:"rgba(255,255,255,0.7)"}}/></div>
            <div onMouseDown={e=>drag(e,"right")} style={{position:"absolute",right:0,top:0,bottom:0,width:10,cursor:"ew-resize",background:"rgba(0,0,0,0.15)",borderRadius:"0 6px 6px 0",zIndex:3,display:"flex",alignItems:"center",justifyContent:"center"}}><div style={{width:2,height:12,borderRadius:1,background:"rgba(255,255,255,0.7)"}}/></div>
          </>}
          <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 14px",overflow:"hidden",zIndex:1,position:"relative"}}>
            <span style={{fontSize:11,fontWeight:700,color:"#fff",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{name}</span>
            <span style={{fontSize:9,color:"rgba(255,255,255,0.85)",whiteSpace:"nowrap",flexShrink:0,marginLeft:8}}>{fmt(cur.startTs)}–{fmt(endTs)} · {cur.numWeeks}w</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Resource bar ─────────────────────────────────────────────────────────────
function ResourceBar({res,editing,cw,viewMode,wsColors,wsNames,wsKeys,wsList,onUpdate,onRemove,onUpdateField,onLive,onLiveClear}) {
  const wsEndMap=useMemo(()=>{ const m={}; wsList.forEach(ws=>{ m[ws.key]=ws.startTs+(ws.numWeeks-1)*MS_WEEK; }); return m; },[wsList]);
  const wsStartMap=useMemo(()=>{ const m={}; wsList.forEach(ws=>{ m[ws.key]=ws.startTs; }); return m; },[wsList]);
  const sorted=useMemo(()=>[...res.segs].sort((a,b)=>a.startTs-b.startTs),[res.segs]);
  const gap=hasGap(sorted);
  const [live,setLive]=useState(null);
  const [picker,setPicker]=useState(null);
  const liveSegs=live?.segs??sorted;
  const dragging=useRef(false);

  const onDelta=useCallback((delta,{type,segIdx})=>{
    setLive(prev=>{
      const base=(prev?.segs??sorted).map(s=>({...s}));
      if(type==="whole"){
        const moved=base.map(s=>({...s,startTs:snapTs(s.startTs+delta*MS_WEEK),endTs:snapTs(s.endTs+delta*MS_WEEK)}));
        const result=[];
        for(let i=0;i<moved.length;i++){
          const s=moved[i];
          const ownWs=wsList.find(w=>w.key===s.wsKey);
          const wsCap=ownWs?ownWs.startTs+(ownWs.numWeeks-1)*MS_WEEK:wiToTs(WEEKS.length-1);
          const wsStart=ownWs?ownWs.startTs:PROG_START;
          const dur=s.endTs-s.startTs;
          let st=s.startTs,en=s.endTs;
          if(en>wsCap){en=wsCap;st=Math.max(wsStart,en-dur);}
          if(st<wsStart){st=wsStart;en=Math.min(wsCap,st+dur);}
          if(i>0){ const ps=result[i-1]; if(st<=ps.endTs+MS_WEEK){st=ps.endTs+MS_WEEK;en=Math.min(wsCap,st+dur);} }
          result.push({...s,startTs:st,endTs:en});
        }
        return {segs:result};
      }
      if(type==="seg"&&base[segIdx]){
        const s=base[segIdx];
        const ownWs=wsList.find(w=>w.key===s.wsKey);
        const wsCap=ownWs?ownWs.startTs+(ownWs.numWeeks-1)*MS_WEEK:wiToTs(WEEKS.length-1);
        const wsStart=ownWs?ownWs.startTs:PROG_START;
        const dur=s.endTs-s.startTs;
        let st=snapTs(s.startTs+delta*MS_WEEK);
        st=Math.max(wsStart,Math.min(wsCap-dur,st));
        const en=Math.min(wsCap,st+dur);
        base[segIdx]={...s,startTs:st,endTs:en};
        return {segs:base};
      }
      if(type==="engLeft") return {segs:enforceNoOverlap(base.map((s,i)=>i===0?{...s,startTs:wiToTs(tsToWi(s.startTs)+delta)}:s))};
      if(type==="engRight"){
        const lastSeg=base[base.length-1];
        const wsCap=wsEndMap[lastSeg.wsKey]??wiToTs(WEEKS.length-1);
        return {segs:enforceNoOverlap(base.map((s,i)=>i===base.length-1?{...s,endTs:Math.min(wiToTs(tsToWi(s.endTs)+delta),wsCap)}:s))};
      }
      if(type==="segRight"&&base[segIdx]){
        const nextSegCap=base[segIdx+1]?base[segIdx+1].startTs-MS_WEEK:wiToTs(WEEKS.length-1);
        const wsCap=wsEndMap[base[segIdx].wsKey]??wiToTs(WEEKS.length-1);
        base[segIdx]={...base[segIdx],endTs:Math.min(wiToTs(tsToWi(base[segIdx].endTs)+delta),Math.min(nextSegCap,wsCap))};
        return {segs:enforceNoOverlap(base)};
      }
      if(type==="segLeft"&&base[segIdx]){
        const prevSeg=base[segIdx-1];
        const floor=prevSeg?prevSeg.endTs+MS_WEEK:wiToTs(0);
        const newStart=Math.max(wiToTs(tsToWi(base[segIdx].startTs)+delta),floor);
        base[segIdx]={...base[segIdx],startTs:newStart};
        if(prevSeg&&newStart<=prevSeg.endTs+MS_WEEK) base[segIdx-1]={...base[segIdx-1],endTs:newStart-MS_WEEK};
        return {segs:base};
      }
      return {segs:base};
    });
  },[sorted,wsList,wsEndMap]);

  const drag=useDrag(onDelta,cw,()=>{dragging.current=false;},(moved)=>{dragging.current=moved;});

  useEffect(()=>{
    if(live){
      const sw=rSegWeeks({...res,segs:live.segs});
      onLive?.(res.id,sw);
    }
  },[live]);

  const commit=()=>{ if(live){onUpdate(res.id,live.segs);onLiveClear?.(res.id);setLive(null);} };
  const reassign=(si,wsKey)=>{ onUpdate(res.id,sorted.map((s,i)=>i===si?{...s,wsKey}:s)); setPicker(null); };
  const deleteSeg=si=>{ const ns=sorted.filter((_,i)=>i!==si); if(!ns.length) onRemove(res.id); else onUpdate(res.id,ns); setPicker(null); };
  const addSeg=wsKey=>{
    const wsEntry=wsList.find(w=>w.key===wsKey);
    const wsCap=wsEntry?wsEntry.startTs+(wsEntry.numWeeks-1)*MS_WEEK:wiToTs(WEEKS.length-1);
    const wsStart=wsEntry?wsEntry.startTs:PROG_START;
    const lastEnd=sorted.length?Math.max(...sorted.map(s=>s.endTs)):0;
    const newStart=Math.max(wsStart,lastEnd>0?lastEnd+MS_WEEK:wsStart);
    if(newStart>wsCap){setPicker(null);return;}
    const newEnd=Math.min(newStart+7*MS_WEEK,wsCap);
    onUpdate(res.id,enforceNoOverlap([...sorted,{wsKey,startTs:newStart,endTs:newEnd}]));
    setPicker(null);
  };

  const handleSegStartSave=(si,newTs)=>{
    const s=sorted[si];
    const ownWs=wsList.find(w=>w.key===s.wsKey);
    const wsStart=ownWs?ownWs.startTs:PROG_START;
    const wsCap=ownWs?ownWs.startTs+(ownWs.numWeeks-1)*MS_WEEK:wiToTs(WEEKS.length-1);
    const snapped=Math.max(wsStart,Math.min(wsCap,snapTs(newTs)));
    onUpdate(res.id,enforceNoOverlap(sorted.map((seg,i)=>i===si?{...seg,startTs:snapped}:seg)));
  };
  const handleSegEndSave=(si,newTs)=>{
    const s=sorted[si];
    const ownWs=wsList.find(w=>w.key===s.wsKey);
    const wsCap=ownWs?ownWs.startTs+(ownWs.numWeeks-1)*MS_WEEK:wiToTs(WEEKS.length-1);
    const snapped=Math.min(wsCap,Math.max(s.startTs,snapTs(newTs)));
    onUpdate(res.id,enforceNoOverlap(sorted.map((seg,i)=>i===si?{...seg,endTs:snapped}:seg)));
  };

  const engStart=Math.min(...liveSegs.map(s=>s.startTs));
  const engEnd=Math.max(...liveSegs.map(s=>s.endTs));
  const elx=tsToPx(engStart,cw,viewMode);
  const ewx=durationPx(engStart,engEnd,cw,viewMode);
  const segWks=rSegWeeks(res);

  return (
    <div style={{display:"flex",height:ROW_H,minHeight:ROW_H,maxHeight:ROW_H,borderBottom:"1px solid #f0f2f5",background:"#fff",alignItems:"center",position:"relative",overflow:"hidden"}} onMouseUp={commit}>
      <div style={{width:LW,flexShrink:0,padding:"0 8px 0 12px",display:"flex",alignItems:"center",gap:5,height:"100%",borderRight:"1px solid #e2e8f0",background:"#fff"}}>
        <div style={{flex:1,overflow:"hidden",minWidth:0}}>
          {editing?<EditCell value={res.name} placeholder="Resource name" onSave={v=>onUpdateField(res.id,"name",v)}/>
            :<div style={{fontSize:12,fontWeight:res.named?700:500,color:res.named?"#0f172a":"#475569",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{res.name||<span style={{color:"#94a3b8",fontStyle:"italic"}}>Unnamed</span>}</div>}
          {editing
            ?<div style={{display:"flex",gap:4,marginTop:2}}>
                <SelectCell value={res.role} options={ROLES} onSave={v=>onUpdateField(res.id,"role",v)}/>
                <span style={{fontSize:10,color:"#94a3b8"}}>·</span>
                <SelectCell value={res.team} options={TEAMS} onSave={v=>onUpdateField(res.id,"team",v)}/>
              </div>
            :<div style={{fontSize:10,color:"#94a3b8"}}>{res.role} · {res.team}</div>}
        </div>
        {gap&&<span title="Resource has unassigned bench time between workstreams" style={{fontSize:10,color:"#f59e0b",fontWeight:700,flexShrink:0,cursor:"help"}}>⚠</span>}
        {editing&&<button onClick={e=>{e.stopPropagation();setPicker({mode:"add",x:e.clientX,y:e.clientY});}} style={{width:18,height:18,border:"1px solid #16a34a",borderRadius:3,background:"#f0fdf4",color:"#16a34a",cursor:"pointer",fontSize:13,fontWeight:700,flexShrink:0,padding:0,display:"flex",alignItems:"center",justifyContent:"center"}}>+</button>}
        {editing&&<button onClick={()=>onRemove(res.id)} style={{width:18,height:18,border:"none",borderRadius:3,background:"#fee2e2",color:"#dc2626",cursor:"pointer",fontSize:13,fontWeight:700,flexShrink:0,padding:0,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>}
      </div>
      <div style={{width:C1,flexShrink:0,textAlign:"center",fontSize:10,color:"#475569",borderRight:"1px solid #f0f2f5",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>
        <DateCell ts={engStart} onSave={ts=>handleSegStartSave(0,ts)} style={{fontSize:10,color:"#475569"}}/>
      </div>
      <div style={{width:C2,flexShrink:0,textAlign:"center",fontSize:10,color:"#475569",borderRight:"1px solid #f0f2f5",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>
        <DateCell ts={engEnd} onSave={ts=>handleSegEndSave(sorted.length-1,ts)} style={{fontSize:10,color:"#475569"}}/>
      </div>
      <div style={{width:C3,flexShrink:0,textAlign:"center",fontSize:11,fontWeight:600,color:"#0f172a",borderRight:"1px solid #f0f2f5",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>{segWks}</div>
      <div style={{width:C4,flexShrink:0,textAlign:"center",fontSize:11,fontWeight:600,color:"#0f172a",borderRight:"2px solid #cbd5e1",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>{segWks*5}</div>
      <div style={{flex:1,position:"relative",height:"100%",overflow:"visible"}}>
        <div style={{position:"absolute",left:elx,width:ewx,top:(ROW_H-BAR_H)/2,height:BAR_H,borderRadius:6,background:"#f1f5f9",border:"1px dashed #cbd5e1",cursor:editing?"grab":"default",userSelect:"none",zIndex:0,boxSizing:"border-box"}}
          onMouseDown={e=>editing&&drag(e,{type:"whole"})}>
          {editing&&<>
            <div onMouseDown={e=>{e.stopPropagation();drag(e,{type:"engLeft"});}} style={{position:"absolute",left:0,top:0,bottom:0,width:8,cursor:"ew-resize",background:"rgba(0,0,0,0.08)",borderRadius:"6px 0 0 6px",zIndex:2}}/>
            <div onMouseDown={e=>{e.stopPropagation();drag(e,{type:"engRight"});}} style={{position:"absolute",right:0,top:0,bottom:0,width:8,cursor:"ew-resize",background:"rgba(0,0,0,0.08)",borderRadius:"0 6px 6px 0",zIndex:2}}/>
          </>}
        </div>
        {liveSegs.map((seg,si)=>{
          const lx=tsToPx(seg.startTs,cw,viewMode);
          const wx=durationPx(seg.startTs,seg.endTs,cw,viewMode);
          const col=wsColors[seg.wsKey]||"#94a3b8";
          return (
            <div key={si} style={{position:"absolute",left:lx,width:wx,top:(ROW_H-BAR_H)/2+2,height:BAR_H-4,borderRadius:5,background:col,zIndex:1,display:"flex",alignItems:"center",overflow:"hidden",cursor:editing?"grab":"pointer",userSelect:"none",boxSizing:"border-box",boxShadow:"0 1px 3px rgba(0,0,0,0.15)"}}
              onMouseDown={e=>editing&&drag(e,{type:"seg",segIdx:si})}
              onClick={e=>{ e.stopPropagation(); if(!dragging.current) setPicker({segIdx:si,x:e.clientX,y:e.clientY}); }}>
              {editing&&<>
                <div onMouseDown={e=>{e.stopPropagation();drag(e,{type:"segLeft",segIdx:si});}} style={{position:"absolute",left:0,top:0,bottom:0,width:8,cursor:"ew-resize",background:"rgba(0,0,0,0.15)",borderRadius:"5px 0 0 5px",zIndex:3}}/>
                <div onMouseDown={e=>{e.stopPropagation();drag(e,{type:"segRight",segIdx:si});}} style={{position:"absolute",right:0,top:0,bottom:0,width:8,cursor:"ew-resize",background:"rgba(0,0,0,0.15)",borderRadius:"0 5px 5px 0",zIndex:3}}/>
              </>}
              <span style={{fontSize:10,fontWeight:700,color:"rgba(255,255,255,0.95)",padding:"0 10px",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",pointerEvents:"none"}}>{wsNames[seg.wsKey]||seg.wsKey}</span>
            </div>
          );
        })}
        {editing&&(
          <div style={{position:"absolute",left:tsToPx(engEnd,cw,viewMode)+durationPx(engEnd,engEnd,cw,viewMode)+2,top:(ROW_H-BAR_H)/2+2,zIndex:2}}>
            <button onClick={e=>{e.stopPropagation();setPicker({mode:"add",x:e.clientX,y:e.clientY});}}
              style={{width:20,height:BAR_H-4,border:"1px dashed #16a34a",borderRadius:4,background:"#f0fdf4",color:"#16a34a",cursor:"pointer",fontSize:14,fontWeight:700,padding:0,display:"flex",alignItems:"center",justifyContent:"center"}}>+</button>
          </div>
        )}
        {liveSegs.map((seg,i)=>{
          if(!i) return null;
          const prev=liveSegs[i-1];
          if(seg.startTs-prev.endTs<=MS_WEEK+1000) return null;
          const gx=tsToPx(prev.endTs,cw,viewMode)+durationPx(prev.endTs,prev.endTs,cw,viewMode);
          const gw=tsToPx(seg.startTs,cw,viewMode)-gx;
          if(gw<=0) return null;
          return <div key={`g${i}`} style={{position:"absolute",left:gx,width:gw,top:(ROW_H-BAR_H)/2+2,height:BAR_H-4,borderRadius:4,background:"repeating-linear-gradient(45deg,#fef3c7,#fef3c7 4px,#fde68a 4px,#fde68a 8px)",border:"1px solid #f59e0b",zIndex:1,display:"flex",alignItems:"center",justifyContent:"center"}}><span style={{fontSize:9,fontWeight:700,color:"#92400e"}}>GAP</span></div>;
        })}
      </div>
      {picker&&(
        picker.mode==="add"
          ?<WsPicker x={picker.x} y={picker.y} current={null} wsColors={wsColors} wsNames={wsNames} wsKeys={wsKeys} onSelect={wk=>addSeg(wk)} onDelete={null} onClose={()=>setPicker(null)}/>
          :<WsPicker x={picker.x} y={picker.y} current={sorted[picker.segIdx]?.wsKey} wsColors={wsColors} wsNames={wsNames} wsKeys={wsKeys} onSelect={wk=>reassign(picker.segIdx,wk)} onDelete={()=>deleteSeg(picker.segIdx)} onClose={()=>setPicker(null)}/>
      )}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [wsList,    setWsList]   = useState(INIT_WS);
  const [resList,   setResList]  = useState(INIT_RES);
  const [liveWks,   setLiveWks]  = useState({});
  const [wsColors,  setWsColors] = useState({...WS_COLORS_BASE});
  const [wsNames,   setWsNames]  = useState({...WS_NAMES_BASE});
  const [wsTypes,   setWsTypes]  = useState({...WS_TYPE_BASE});
  const [wsKeys,    setWsKeys]   = useState([...WS_KEYS_BASE]);
  const [budgets,   setBudgets]  = useState({...DEFAULT_BUDGETS});
  const [editing,   setEditing]  = useState(false);
  const [viewMode,  setViewMode] = useState("weekly");
  const [resView,   setResView]  = useState("role");
  const [ganttWidth,setGanttWidth]=useState(0);
  const [deps,           setDeps]          = useState({});
  const [showDeps,       setShowDeps]      = useState(false);
  const [showScenarios,  setShowScenarios] = useState(false);
  const [activeScenario, setActiveScenario]= useState(null);
  const [subtitle,       setSubtitle]      = useState("Program Year · Resource Staffing Plan");
  const [editingSubtitle,setEditingSubtitle]=useState(false);
  const [subtitleInput,  setSubtitleInput] = useState("");
  const [editingTitle,   setEditingTitle]  = useState(false);
  const [titleInput,     setTitleInput]    = useState("");

  const scrolling=useRef(false), wsRef=useRef(null), resRef=useRef(null);

  const dynEnd=useMemo(()=>{
    const maxEnd=wsList.reduce((m,ws)=>Math.max(m,ws.startTs+(ws.numWeeks)*MS_WEEK),PROG_START);
    return Math.max(maxEnd+MS_WEEK*4,PROG_START+MS_WEEK);
  },[wsList]);
  const dynWeeks=useMemo(()=>WEEKS.filter(t=>t<=dynEnd),[dynEnd]);
  const dynMonths=useMemo(()=>{
    const months=[];
    dynWeeks.forEach(ts=>{
      const d=new Date(ts),key=`${d.getFullYear()}-${d.getMonth()}`;
      const lbl=d.toLocaleString("en-US",{month:"short",year:"2-digit"});
      if(!months.length||months[months.length-1].key!==key) months.push({key,label:lbl,startTs:ts,endTs:ts});
      else months[months.length-1].endTs=ts;
    });
    return months;
  },[dynWeeks]);

  const CW_MONTH_DYN = ganttWidth > FIXED_W + dynMonths.length * CW_MONTH
    ? (ganttWidth - FIXED_W) / dynMonths.length
    : CW_MONTH;
  const CW=viewMode==="monthly"?CW_MONTH_DYN:CW_WEEK;
  const totalPx=(viewMode==="monthly"?dynMonths:dynWeeks).length*CW;

  const syncScroll=useCallback(src=>{
    if(scrolling.current) return; scrolling.current=true;
    const tgt=src===wsRef.current?resRef.current:wsRef.current;
    if(tgt) tgt.scrollLeft=src.scrollLeft;
    requestAnimationFrame(()=>{ scrolling.current=false; });
  },[]);

  useEffect(()=>{
    if(wsRef.current) wsRef.current.scrollLeft=0;
    if(resRef.current) resRef.current.scrollLeft=0;
  },[viewMode]);

  useEffect(()=>{
    const el=wsRef.current; if(!el) return;
    const ro=new ResizeObserver(([entry])=>setGanttWidth(entry.contentRect.width));
    ro.observe(el);
    return ()=>ro.disconnect();
  },[]);

  useEffect(()=>{
    try{
      const saved=localStorage.getItem(AUTOSAVE_KEY);
      if(!saved) return;
      const s=JSON.parse(saved);
      if(s.wsList)         setWsList(s.wsList);
      if(s.resList)        setResList(s.resList);
      if(s.wsColors)       setWsColors(s.wsColors);
      if(s.wsNames)        setWsNames(s.wsNames);
      if(s.wsTypes)        setWsTypes(s.wsTypes);
      if(s.wsKeys)         setWsKeys(s.wsKeys);
      if(s.budgets)        setBudgets(s.budgets);
      if(s.deps)           setDeps(s.deps);
      if(s.activeScenario) setActiveScenario(s.activeScenario);
      if(s.subtitle)       setSubtitle(s.subtitle);
    }catch{}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  useEffect(()=>{
    const t=setTimeout(()=>{
      try{
        localStorage.setItem(AUTOSAVE_KEY,JSON.stringify({wsList,resList,wsColors,wsNames,wsTypes,wsKeys,budgets,deps,activeScenario,subtitle}));
      }catch{}
    },1500);
    return ()=>clearTimeout(t);
  },[wsList,resList,wsColors,wsNames,wsTypes,wsKeys,budgets,deps,activeScenario,subtitle]);

  const loadState=useCallback((s,meta)=>{
    if(s.wsList)   setWsList(s.wsList);
    if(s.resList)  setResList(s.resList);
    if(s.wsColors) setWsColors(s.wsColors);
    if(s.wsNames)  setWsNames(s.wsNames);
    if(s.wsTypes)  setWsTypes(s.wsTypes);
    if(s.wsKeys)   setWsKeys(s.wsKeys);
    if(s.budgets)  setBudgets(s.budgets);
    if(s.deps)     setDeps(s.deps);
    else           setDeps({});
    setActiveScenario(meta||null);
  },[]);

  const renameActiveScenario=useCallback(newName=>{
    const n=newName.trim(); if(!n||!activeScenario) return;
    setActiveScenario(prev=>({...prev,name:n}));
    try{
      const list=JSON.parse(localStorage.getItem(SCENARIOS_KEY)||"[]");
      localStorage.setItem(SCENARIOS_KEY,JSON.stringify(list.map(s=>s.id===activeScenario.id?{...s,name:n}:s)));
    }catch{}
  },[activeScenario]);

  const currentState=useMemo(()=>({wsList,resList,wsColors,wsNames,wsTypes,wsKeys,budgets,deps}),
    [wsList,resList,wsColors,wsNames,wsTypes,wsKeys,budgets,deps]);

  const weekShade=useMemo(()=>{ let odd=false,lastMo=-1; return dynWeeks.map(ts=>{ const mo=new Date(ts).getMonth(); if(mo!==lastMo){odd=!odd;lastMo=mo;} return odd; }); },[dynWeeks]);
  const monthSpans=useMemo(()=>{ const s=[]; let cur=null; dynWeeks.forEach(ts=>{ const lbl=new Date(ts).toLocaleString("en-US",{month:"short",year:"2-digit"}); if(!cur||cur.label!==lbl){cur={label:lbl,count:1};s.push(cur);}else cur.count++; }); return s; },[dynWeeks]);
  const todayX=tsToPxExact(TODAY,CW,viewMode);

  const commitWs=useCallback((key,newStart,newNum)=>{
    setWsList(prevWs=>{
      const old=prevWs.find(w=>w.key===key); if(!old) return prevWs;
      const {cappedStart,cappedNum}=capWsMove(key,newStart,newNum,prevWs,deps);
      const newPos=new Map();
      newPos.set(key,{startTs:cappedStart,numWeeks:cappedNum});
      const queue=[key];
      const visited=new Set([key]);
      while(queue.length){
        const curKey=queue.shift();
        const cur=newPos.get(curKey);
        const curEnd=cur.startTs+(cur.numWeeks-1)*MS_WEEK;
        Object.entries(deps).forEach(([succKey,prereqs])=>{
          if(!prereqs.includes(curKey)||visited.has(succKey)) return;
          const succWs=prevWs.find(w=>w.key===succKey); if(!succWs) return;
          const existing=newPos.get(succKey)||{startTs:succWs.startTs,numWeeks:succWs.numWeeks};
          if(existing.startTs<=curEnd){
            newPos.set(succKey,{startTs:curEnd+MS_WEEK,numWeeks:succWs.numWeeks});
            queue.push(succKey); visited.add(succKey);
          }
        });
      }
      setResList(prevRes=>prevRes.map(r=>{
        const segs=[...r.segs].sort((a,b)=>a.startTs-b.startTs);
        let changed=false;
        const newSegs=segs.map(s=>{
          const pos=newPos.get(s.wsKey); if(!pos) return s;
          const origWs=prevWs.find(w=>w.key===s.wsKey); if(!origWs) return s;
          const ds=pos.startTs-origWs.startTs; if(ds===0) return s;
          changed=true;
          const wsStart=pos.startTs,wsEnd=pos.startTs+(pos.numWeeks-1)*MS_WEEK;
          const newSt=snapTs(s.startTs+ds),newEn=snapTs(s.endTs+ds);
          const clampedSt=Math.max(wsStart,Math.min(wsEnd,newSt));
          const clampedEn=Math.min(wsEnd,Math.max(clampedSt,newEn));
          return {...s,startTs:clampedSt,endTs:clampedEn};
        }).filter(Boolean);
        if(!changed) return r;
        return {...r,segs:enforceNoOverlap(newSegs)};
      }));
      return prevWs.map(w=>{ const pos=newPos.get(w.key); return pos?{...w,...pos}:w; });
    });
  },[resList,deps]);

  const reorderWs=useCallback((key,dir)=>{ setWsList(prev=>{ const i=prev.findIndex(w=>w.key===key); if(i+dir<0||i+dir>=prev.length) return prev; const n=[...prev];[n[i],n[i+dir]]=[n[i+dir],n[i]];return n; }); },[]);
  const removeWs=useCallback((key)=>{ setWsList(prev=>prev.filter(w=>w.key!==key)); setResList(prev=>prev.map(r=>({...r,segs:r.segs.filter(s=>s.wsKey!==key)})).filter(r=>r.segs.length>0)); setWsKeys(prev=>prev.filter(k=>k!==key)); },[]);
  const addWs=useCallback(()=>{
    const id=`ws_${Date.now()}`;
    const col=["#0ea5e9","#8b5cf6","#f43f5e","#10b981","#f97316"][Math.floor(Math.random()*5)];
    setWsColors(p=>({...p,[id]:col}));
    setWsNames(p=>({...p,[id]:"New Workstream"}));
    setWsTypes(p=>({...p,[id]:"Type B"}));
    setWsKeys(p=>[...p,id]);
    setWsList(prev=>[...prev,{key:id,startTs:W(5),numWeeks:8}]);
  },[]);

  const updateRes=useCallback((id,segs)=>setResList(prev=>prev.map(r=>r.id===id?{...r,segs}:r)),[]);
  const updateResField=useCallback((id,field,val)=>setResList(prev=>prev.map(r=>r.id===id?{...r,[field]:val,named:field==="name"?true:r.named}:r)),[]);
  const removeRes=useCallback((id)=>setResList(prev=>prev.filter(r=>r.id!==id)),[]);
  const addRes=useCallback((groupLabel)=>{
    const id=`r_${Date.now()}`;
    let role="Analyst",team="Team A",wsKey=wsList[0]?.key||wsKeys[0];
    if(resView==="role"){
      const map={"Managers":"Manager","Consultants":"Consultant","Sr. Analysts":"Sr. Analyst","Analysts":"Analyst"};
      role=map[groupLabel]||"Analyst";
      if(role==="Manager") team="Oversight";
      else if(role==="Consultant") team="Team C";
    } else if(resView==="team"){
      team=groupLabel;
      if(team==="Oversight") role="Manager";
      else if(team.includes("Strike")) role="Sr. Analyst";
      else role="Consultant";
    } else if(resView==="workstream"){
      const ws=wsList.find(w=>(wsNames[w.key]||w.key)===groupLabel);
      wsKey=ws?.key||wsList[0]?.key||wsKeys[0];
    }
    const wsEntry=wsList.find(w=>w.key===wsKey);
    const segStart=wsEntry?wsEntry.startTs:W(5);
    const segEnd=wsEntry?wsEntry.startTs+(wsEntry.numWeeks-1)*MS_WEEK:W(15);
    setResList(prev=>[...prev,{id,name:"",role,named:false,team,segs:[{wsKey,startTs:segStart,endTs:segEnd}]}]);
  },[wsList,wsNames,wsKeys,resView]);

  const resGroups=useMemo(()=>{
    if(resView==="role") return ROLES.map(role=>({label:role+"s",color:null,items:resList.filter(r=>r.role===role),wsRow:null})).filter(g=>g.items.length);
    if(resView==="team") return TEAMS.map(team=>({label:team,color:TEAM_COLOR[team],items:resList.filter(r=>r.team===team),wsRow:null})).filter(g=>g.items.length);
    return wsList.map(ws=>{
      const items=resList.filter(r=>r.segs.some(s=>s.wsKey===ws.key));
      if(!items.length) return null;
      return {label:wsNames[ws.key]||ws.key,color:wsColors[ws.key]||"#94a3b8",items,wsRow:{key:ws.key,startTs:ws.startTs,endTs:ws.startTs+(ws.numWeeks-1)*MS_WEEK,numWeeks:ws.numWeeks}};
    }).filter(Boolean);
  },[resView,resList,wsList,wsNames,wsColors]);

  const scheduledDays=useCallback((role)=>
    resList.filter(r=>r.role===role).reduce((s,r)=>{
      const sw=liveWks[r.id]??rSegWeeks(r);
      return s+sw*5;
    },0)
  ,[resList,liveWks]);

  const totalSegWks=resList.reduce((s,r)=>s+(liveWks[r.id]??rSegWeeks(r)),0);

  const tbtn=(active,fn,lbl)=><button onClick={fn} style={{padding:"4px 12px",borderRadius:4,border:"none",cursor:"pointer",fontSize:11,fontWeight:600,background:active?"#fff":"transparent",color:active?"#0f172a":"#64748b",boxShadow:active?"0 1px 2px rgba(0,0,0,0.1)":"none"}}>{lbl}</button>;
  const wsHdrCols=[{label:"Workstream",w:LW},{label:"Start",w:C1},{label:"End",w:C2},{label:"Dur",w:C3+C4}];
  const resHdrCols=[{label:"Resource",w:LW},{label:"Start",w:C1},{label:"End",w:C2},{label:"Wks",w:C3},{label:"Days",w:C4}];

  return (
    <>
    <div style={{fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",background:"#f8fafc",minHeight:"100vh",padding:16}}>
      <div style={{maxWidth:1600,margin:"0 auto"}}>

        {/* Header */}
        <div style={{marginBottom:14}}>
          <div style={{margin:"0 0 3px",minHeight:28,display:"flex",alignItems:"center"}}>
            {editingTitle
              ?<input autoFocus value={titleInput}
                  onChange={e=>setTitleInput(e.target.value)}
                  onBlur={()=>{ renameActiveScenario(titleInput); setEditingTitle(false); }}
                  onKeyDown={e=>{ if(e.key==="Enter"){ renameActiveScenario(titleInput); setEditingTitle(false); } if(e.key==="Escape") setEditingTitle(false); }}
                  style={{fontSize:20,fontWeight:800,color:"#0f172a",border:"none",borderBottom:"2px solid #2563eb",outline:"none",background:"transparent",padding:0,lineHeight:1.2,width:"100%",maxWidth:600,fontFamily:"inherit"}}/>
              :<span
                  onClick={activeScenario?()=>{ setTitleInput(activeScenario.name); setEditingTitle(true); }:undefined}
                  title={activeScenario?"Click to rename scenario":undefined}
                  style={{fontSize:20,fontWeight:800,color:"#0f172a",cursor:activeScenario?"text":"default",display:"inline-flex",alignItems:"center",gap:6,lineHeight:1.2}}>
                  {activeScenario?activeScenario.name:"Program Timeline"}
                  {activeScenario&&<span style={{fontSize:12,color:"#94a3b8",fontWeight:400}}>✏</span>}
                </span>
            }
          </div>
          <div style={{minHeight:18,display:"flex",alignItems:"center"}}>
            {editingSubtitle
              ?<input autoFocus value={subtitleInput}
                  onChange={e=>setSubtitleInput(e.target.value)}
                  onBlur={()=>{ if(subtitleInput.trim()) setSubtitle(subtitleInput.trim()); setEditingSubtitle(false); }}
                  onKeyDown={e=>{ if(e.key==="Enter"){ if(subtitleInput.trim()) setSubtitle(subtitleInput.trim()); setEditingSubtitle(false); } if(e.key==="Escape") setEditingSubtitle(false); }}
                  style={{fontSize:12,color:"#64748b",border:"none",borderBottom:"1px solid #94a3b8",outline:"none",background:"transparent",padding:0,lineHeight:1.4,width:"100%",maxWidth:600,fontFamily:"inherit"}}/>
              :<span onClick={()=>{ setSubtitleInput(subtitle); setEditingSubtitle(true); }}
                  title="Click to edit"
                  style={{fontSize:12,color:"#64748b",cursor:"text",display:"inline-flex",alignItems:"center",gap:5,lineHeight:1.4}}>
                  {subtitle}<span style={{fontSize:10,color:"#cbd5e1"}}>✏</span>
                </span>
            }
          </div>
        </div>

        {/* Toolbar */}
        <div style={{display:"flex",gap:10,marginBottom:12,alignItems:"center",flexWrap:"wrap"}}>
          <button onClick={()=>setEditing(e=>!e)} style={{padding:"7px 18px",borderRadius:7,border:"none",cursor:"pointer",fontSize:12,fontWeight:700,background:editing?"#0f172a":"#2563eb",color:"#fff",boxShadow:"0 1px 3px rgba(0,0,0,0.15)"}}>
            {editing?"✓ Done Editing":"✏ Edit Timeline"}
          </button>
          {editing&&<>
            <button onClick={()=>setShowDeps(true)} style={{padding:"7px 14px",borderRadius:7,border:"1px solid #e2e8f0",cursor:"pointer",fontSize:12,fontWeight:600,background:"#fff",color:"#475569",boxShadow:"0 1px 2px rgba(0,0,0,0.06)"}}>
              🔗 Dependencies{Object.values(deps).flat().length>0?` (${Object.values(deps).flat().length})`:""}
            </button>
            <span style={{fontSize:11,color:"#92400e",background:"#fef9c3",padding:"5px 12px",borderRadius:6,border:"1px solid #fcd34d",fontWeight:600}}>Drag bars · edges to resize · click segment to reassign · click underlined dates/durations to edit</span>
          </>}
          <button onClick={()=>setShowScenarios(true)} style={{padding:"7px 14px",borderRadius:7,border:activeScenario?"1px solid #2563eb":"1px solid #e2e8f0",cursor:"pointer",fontSize:12,fontWeight:600,background:activeScenario?"#eff6ff":"#fff",color:activeScenario?"#2563eb":"#475569",boxShadow:"0 1px 2px rgba(0,0,0,0.06)",marginLeft:editing?"0":"auto",maxWidth:220,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
            💾 {activeScenario?activeScenario.name:"Scenarios"}
          </button>
          <div style={{display:"flex",gap:2,background:"#e2e8f0",borderRadius:7,padding:3}}>
            {tbtn(viewMode==="weekly",()=>setViewMode("weekly"),"Weekly")}
            {tbtn(viewMode==="monthly",()=>setViewMode("monthly"),"Monthly")}
          </div>
        </div>

        {/* Workstream Gantt */}
        <div style={{background:"#fff",borderRadius:12,border:"1px solid #e2e8f0",boxShadow:"0 1px 4px rgba(0,0,0,0.06)",overflow:"hidden",marginBottom:16}}>
          <div style={{padding:"10px 16px 6px",borderBottom:"1px solid #f1f5f9",fontSize:11,fontWeight:700,color:"#64748b",textTransform:"uppercase",letterSpacing:0.6}}>Project Timeline by Workstream</div>
          <div style={{overflowX:"auto"}} ref={wsRef} onScroll={()=>syncScroll(wsRef.current)}>
            <div style={{minWidth:FIXED_W+totalPx}}>
              <GanttHeader cw={CW} viewMode={viewMode} monthSpans={monthSpans} weekShade={weekShade} dynWeeks={dynWeeks} dynMonths={dynMonths} cols={wsHdrCols}/>
              <div style={{position:"relative"}}>
                <GridBg cw={CW} viewMode={viewMode} weekShade={weekShade} dynWeeks={dynWeeks} dynMonths={dynMonths}/>
                <TodayLine todayX={todayX}/>
                <DependencyArrows deps={deps} wsList={wsList} CW={CW} viewMode={viewMode} wsColors={wsColors}/>
                {wsList.map((ws,i)=>(
                  <WsBar key={ws.key} ws={ws} editing={editing} cw={CW} viewMode={viewMode}
                    wsColors={wsColors} wsNames={wsNames} wsTypes={wsTypes} resList={resList}
                    onCommit={commitWs} onReorder={reorderWs} onRemove={removeWs}
                    onRename={(key,name)=>setWsNames(p=>({...p,[key]:name}))}
                    onTypeChange={(key,type)=>setWsTypes(p=>({...p,[key]:type}))}
                    isFirst={i===0} isLast={i===wsList.length-1}/>
                ))}
                {editing&&(
                  <div style={{display:"flex",alignItems:"center",height:36,borderTop:"1px dashed #e2e8f0"}}>
                    <button onClick={addWs} style={{margin:"0 12px",padding:"5px 14px",borderRadius:6,border:"1px dashed #2563eb",background:"#eff6ff",color:"#2563eb",fontSize:11,fontWeight:600,cursor:"pointer"}}>+ Add Workstream</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Resource Gantt */}
        <div style={{background:"#fff",borderRadius:12,border:"1px solid #e2e8f0",boxShadow:"0 1px 4px rgba(0,0,0,0.06)",overflow:"hidden",marginBottom:16}}>
          <div style={{padding:"10px 16px 6px",borderBottom:"1px solid #f1f5f9",display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8}}>
            <span style={{fontSize:11,fontWeight:700,color:"#64748b",textTransform:"uppercase",letterSpacing:0.6}}>Resource Staffing Plan</span>
            <div style={{display:"flex",gap:2,background:"#e2e8f0",borderRadius:6,padding:3}}>
              {tbtn(resView==="role",()=>setResView("role"),"By Role")}
              {tbtn(resView==="team",()=>setResView("team"),"By Team")}
              {tbtn(resView==="workstream",()=>setResView("workstream"),"By Workstream")}
            </div>
          </div>
          <div style={{overflowX:"auto"}} ref={resRef} onScroll={()=>syncScroll(resRef.current)}>
            <div style={{minWidth:FIXED_W+totalPx}}>
              <GanttHeader cw={CW} viewMode={viewMode} monthSpans={monthSpans} weekShade={weekShade} dynWeeks={dynWeeks} dynMonths={dynMonths} cols={resHdrCols}/>
              <div style={{position:"relative"}}>
                <GridBg cw={CW} viewMode={viewMode} weekShade={weekShade} dynWeeks={dynWeeks} dynMonths={dynMonths}/>
                <TodayLine todayX={todayX}/>
                {resGroups.map((g,gi)=>{
                  const gWks=g.items.reduce((s,r)=>s+rSegWeeks(r),0);
                  return (
                    <div key={gi}>
                      <div style={{display:"flex",alignItems:"center",height:30,background:"#f8fafc",borderTop:gi>0?"2px solid #e2e8f0":"none",borderBottom:"1px solid #e2e8f0",position:"relative",zIndex:1}}>
                        <div style={{width:LW,flexShrink:0,padding:"0 12px",display:"flex",alignItems:"center",gap:6}}>
                          {g.color&&<div style={{width:10,height:10,borderRadius:2,background:g.color}}/>}
                          <span style={{fontSize:12,fontWeight:700,color:"#0f172a"}}>{g.label}</span>
                          <span style={{fontSize:11,color:"#94a3b8"}}>({g.items.length})</span>
                        </div>
                        <div style={{width:C1,flexShrink:0}}/><div style={{width:C2,flexShrink:0}}/>
                        {resView==="role"
                          ?<><div style={{width:C3,flexShrink:0,textAlign:"center",fontSize:11,fontWeight:700,color:"#0f172a"}}>{gWks}</div><div style={{width:C4,flexShrink:0,textAlign:"center",fontSize:11,fontWeight:700,color:"#0f172a",borderRight:"2px solid #cbd5e1"}}>{gWks*5}</div></>
                          :<div style={{width:C3+C4,flexShrink:0,borderRight:"2px solid #cbd5e1"}}/>}
                        <div style={{flex:1}}/>
                      </div>
                      {g.wsRow&&(()=>{
                        const ws=g.wsRow,col=wsColors[ws.key]||"#94a3b8",type=wsTypes[ws.key]||"Type B",ts2=TYPE_STYLE[type]||TYPE_STYLE["Type B"];
                        const lx=tsToPx(ws.startTs,CW,viewMode),wx=durationPx(ws.startTs,ws.endTs,CW,viewMode);
                        return (
                          <div style={{display:"flex",alignItems:"center",height:34,background:"#fafafa",borderBottom:"1px solid #e8edf2",position:"relative",zIndex:1}}>
                            <div style={{width:LW,flexShrink:0,padding:"0 12px",display:"flex",alignItems:"center",gap:6,borderRight:"1px solid #e2e8f0"}}>
                              <div style={{width:8,height:8,borderRadius:2,background:col,flexShrink:0}}/>
                              <span style={{fontSize:11,fontWeight:700,color:"#475569"}}>{wsNames[ws.key]||ws.key}</span>
                              <span style={{fontSize:9,padding:"1px 5px",borderRadius:4,background:ts2.bg,color:ts2.color,border:`1px solid ${ts2.border}`,marginLeft:"auto",flexShrink:0}}>{type}</span>
                            </div>
                            <div style={{width:C1,flexShrink:0,textAlign:"center",fontSize:10,color:"#64748b",borderRight:"1px solid #f0f2f5"}}>{fmtFull(ws.startTs)}</div>
                            <div style={{width:C2,flexShrink:0,textAlign:"center",fontSize:10,color:"#64748b",borderRight:"1px solid #f0f2f5"}}>{fmtFull(ws.endTs)}</div>
                            <div style={{width:C3,flexShrink:0,textAlign:"center",fontSize:10,fontWeight:600,color:"#475569",borderRight:"1px solid #f0f2f5"}}>{ws.numWeeks}w</div>
                            <div style={{width:C4,flexShrink:0,borderRight:"2px solid #cbd5e1"}}/>
                            <div style={{flex:1,position:"relative",height:"100%",overflow:"visible"}}>
                              <div style={{position:"absolute",left:lx,width:wx,top:6,height:22,borderRadius:4,background:col,opacity:0.35}}/>
                            </div>
                          </div>
                        );
                      })()}
                      {g.items.map(r=>(
                        <ResourceBar key={r.id} res={r} editing={editing} cw={CW} viewMode={viewMode}
                          wsColors={wsColors} wsNames={wsNames} wsKeys={wsKeys} wsList={wsList}
                          onUpdate={updateRes} onRemove={removeRes} onUpdateField={updateResField}
                          onLive={(id,sw)=>setLiveWks(p=>({...p,[id]:sw}))}
                          onLiveClear={id=>setLiveWks(p=>{const n={...p};delete n[id];return n;})}/>
                      ))}
                      {editing&&(
                        <div style={{display:"flex",alignItems:"center",height:30,background:"#fafbfc",borderBottom:"1px dashed #e2e8f0"}}>
                          <button onClick={()=>addRes(g.label)} style={{margin:"0 12px",padding:"3px 12px",borderRadius:5,border:"1px dashed #16a34a",background:"#f0fdf4",color:"#16a34a",fontSize:11,fontWeight:600,cursor:"pointer"}}>+ Add Resource to {g.label}</button>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div style={{display:"flex",borderTop:"2px solid #334155",background:"#f1f5f9",height:34,alignItems:"center",position:"relative",zIndex:1}}>
                  <div style={{width:LW,flexShrink:0,padding:"0 12px",fontWeight:700,fontSize:12,color:"#0f172a"}}>Totals</div>
                  <div style={{width:C1,flexShrink:0}}/><div style={{width:C2,flexShrink:0}}/>
                  <div style={{width:C3,flexShrink:0,textAlign:"center",fontWeight:700,fontSize:12,color:"#0f172a"}}>{totalSegWks}</div>
                  <div style={{width:C4,flexShrink:0,textAlign:"center",fontWeight:700,fontSize:12,color:"#0f172a",borderRight:"2px solid #cbd5e1"}}>{totalSegWks*5}</div>
                  <div style={{flex:1}}/>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Budget Reconciliation */}
        <div style={{background:"#fff",borderRadius:12,border:"1px solid #e2e8f0",boxShadow:"0 1px 4px rgba(0,0,0,0.06)",padding:16,marginBottom:16}}>
          <div style={{fontSize:11,fontWeight:700,color:"#64748b",marginBottom:10,textTransform:"uppercase",letterSpacing:0.6,display:"flex",alignItems:"center",gap:8}}>
            Budget Reconciliation
            {editing&&<span style={{fontSize:10,color:"#2563eb",fontWeight:600,background:"#eff6ff",padding:"2px 8px",borderRadius:4,border:"1px solid #bfdbfe"}}>Live · click budgeted days to edit · gaps excluded from scheduled days</span>}
          </div>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead><tr style={{borderBottom:"2px solid #e2e8f0"}}>
              {["Role","HC","Budgeted Days","Scheduled Days","Margin","Utilization"].map((h,i)=>
                <th key={h} style={{padding:"6px 8px",textAlign:i<2?(i===1?"center":"left"):"right",color:"#64748b",fontWeight:600}}>{h}</th>)}
            </tr></thead>
            <tbody>
              {ROLES.map((rg,i)=>{
                const a=scheduledDays(rg);
                const b=budgets[rg],margin=b-a,u=((a/b)*100).toFixed(0);
                return (
                  <tr key={rg} style={{borderBottom:"1px solid #f1f5f9",background:i%2===0?"#fff":"#fafbfc"}}>
                    <td style={{padding:"8px",fontWeight:600,color:"#0f172a"}}>{rg}</td>
                    <td style={{padding:"8px",textAlign:"center",fontWeight:700}}>{resList.filter(r=>r.role===rg).length}</td>
                    <td style={{padding:"8px",textAlign:"right"}}>
                      <NumCell value={b.toFixed(1)} onSave={n=>setBudgets(prev=>({...prev,[rg]:n}))} style={{fontSize:12,color:"#475569"}}/>
                    </td>
                    <td style={{padding:"8px",textAlign:"right",color:"#475569"}}>{a}</td>
                    <td style={{padding:"8px",textAlign:"right",fontWeight:600,color:margin>=0?"#16a34a":"#dc2626"}}>{margin>=0?"+":""}{margin.toFixed(1)}</td>
                    <td style={{padding:"8px",textAlign:"right"}}><span style={{padding:"2px 8px",borderRadius:10,fontSize:11,fontWeight:600,background:+u>100?"#fee2e2":+u>90?"#fef9c3":"#dcfce7",color:+u>100?"#dc2626":+u>90?"#a16207":"#16a34a"}}>{u}%</span></td>
                  </tr>
                );
              })}
              {(()=>{
                const tb=Object.values(budgets).reduce((a,b)=>a+b,0);
                const ta=ROLES.reduce((s,rg)=>s+scheduledDays(rg),0);
                return (
                  <tr style={{borderTop:"2px solid #e2e8f0",background:"#f8fafc"}}>
                    <td style={{padding:"8px",fontWeight:700}}>Total</td>
                    <td style={{padding:"8px",textAlign:"center",fontWeight:700}}>{resList.length}</td>
                    <td style={{padding:"8px",textAlign:"right",fontWeight:700}}>{tb.toFixed(1)}</td>
                    <td style={{padding:"8px",textAlign:"right",fontWeight:700}}>{ta}</td>
                    <td style={{padding:"8px",textAlign:"right",fontWeight:700,color:tb-ta>=0?"#16a34a":"#dc2626"}}>{tb-ta>=0?"+":""}{(tb-ta).toFixed(1)}</td>
                    <td/>
                  </tr>
                );
              })()}
            </tbody>
          </table>
        </div>

        {/* Legend + Indicators */}
        <div style={{display:"grid",gridTemplateColumns:"1fr auto",gap:12,marginBottom:8}}>
          <div style={{background:"#fff",borderRadius:12,border:"1px solid #e2e8f0",padding:14}}>
            <div style={{fontSize:11,fontWeight:700,color:"#64748b",marginBottom:8,textTransform:"uppercase",letterSpacing:0.6}}>Workstream Legend</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:12}}>
              {wsKeys.map(k=>(
                <div key={k} style={{display:"flex",alignItems:"center",gap:6}}>
                  <div style={{width:12,height:12,borderRadius:3,background:wsColors[k]||"#94a3b8"}}/>
                  <span style={{fontSize:11,color:"#475569",fontWeight:500}}>{wsNames[k]||k}</span>
                  {wsTypes[k]&&<span style={{fontSize:9,padding:"1px 5px",borderRadius:4,background:TYPE_STYLE[wsTypes[k]]?.bg,color:TYPE_STYLE[wsTypes[k]]?.color,border:`1px solid ${TYPE_STYLE[wsTypes[k]]?.border}`}}>{wsTypes[k]}</span>}
                </div>
              ))}
            </div>
          </div>
          <div style={{background:"#fff",borderRadius:12,border:"1px solid #e2e8f0",padding:14,minWidth:280}}>
            <div style={{fontSize:11,fontWeight:700,color:"#64748b",marginBottom:8,textTransform:"uppercase",letterSpacing:0.6}}>Indicator Key</div>
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:48,height:18,borderRadius:4,background:"#16a34a",overflow:"hidden",flexShrink:0,position:"relative"}}>
                  <div style={{position:"absolute",inset:0,background:"repeating-linear-gradient(45deg,rgba(0,0,0,0) 0px,rgba(0,0,0,0) 4px,rgba(255,255,255,0.55) 4px,rgba(255,255,255,0.55) 7px)"}}/>
                </div>
                <span style={{fontSize:11,color:"#475569"}}>Workstream week with no resource assigned</span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:48,height:18,borderRadius:4,background:"repeating-linear-gradient(45deg,#fef3c7,#fef3c7 4px,#fde68a 4px,#fde68a 8px)",border:"1px solid #f59e0b",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <span style={{fontSize:8,fontWeight:700,color:"#92400e"}}>GAP</span>
                </div>
                <span style={{fontSize:11,color:"#475569"}}>Unassigned bench time between workstreams — not counted in budget</span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:48,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <span style={{fontSize:16,color:"#f59e0b"}}>⚠</span>
                </div>
                <span style={{fontSize:11,color:"#475569"}}>Resource has bench time gap (&gt;1 week unassigned)</span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:48,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <div style={{width:3,height:18,background:"#ef4444",borderRadius:2}}/>
                </div>
                <span style={{fontSize:11,color:"#475569"}}>Today's date</span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:48,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <span style={{fontSize:11,color:"#475569",textDecoration:"underline dotted",textUnderlineOffset:2}}>date</span>
                </div>
                <span style={{fontSize:11,color:"#475569"}}>Click to edit date or duration inline</span>
              </div>
            </div>
          </div>
        </div>
        <p style={{fontSize:10,color:"#94a3b8",marginTop:4}}>Draft — Scheduled days exclude bench time gaps. Budgeted days editable in Budget table.</p>
      </div>
    </div>

    {showDeps&&(
      <DepsModal
        deps={deps}
        wsKeys={wsList.map(w=>w.key)}
        wsNames={wsNames}
        wsColors={wsColors}
        onAdd={(from,to)=>setDeps(prev=>{
          const existing=prev[from]||[];
          if(existing.includes(to)) return prev;
          return {...prev,[from]:[...existing,to]};
        })}
        onRemove={(key,pre)=>setDeps(prev=>{
          const updated=(prev[key]||[]).filter(p=>p!==pre);
          if(updated.length===0){ const {[key]:_,...rest}=prev; return rest; }
          return {...prev,[key]:updated};
        })}
        onClose={()=>setShowDeps(false)}
      />
    )}
    {showScenarios&&(
      <ScenarioModal
        currentState={currentState}
        onLoad={loadState}
        activeScenarioId={activeScenario?.id}
        onSetActive={setActiveScenario}
        onClose={()=>setShowScenarios(false)}
      />
    )}
    </>
  );
}
