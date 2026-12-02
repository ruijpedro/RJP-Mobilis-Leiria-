export function summarizeNetworkCoverage(expectedLines,diagnostic,vehicles){
 const lines=new Set([...expectedLines.map(String),...Object.keys(diagnostic||{}),...(vehicles||[]).map(v=>String(v.line))]);
 return [...lines].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(line=>{
  const d=diagnostic?.[line]||{},scheduled=d.scheduled||0,mapped=d.mapped||0;
  const counts={official:0,passenger:0,scheduled:0};
  for(const v of vehicles||[])if(String(v.line)===line&&Object.hasOwn(counts,v.positionSource))counts[v.positionSource]++;
  return {line,scheduled,mapped,unmapped:Math.max(0,scheduled-mapped),official:counts.official,community:counts.passenger,estimated:counts.scheduled,coverage:scheduled?Math.round(100*mapped/scheduled):null};
 });
}
