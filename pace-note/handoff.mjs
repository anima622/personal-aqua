export function paceBaseline(chart,row,key,inputTarget) {
  const column=chart.columns.find(c=>c.key===key);
  const seconds=row.values?.[key];
  if(!column||column.kind==='metadata'||!Number.isFinite(column.distance)||column.distance<=0||!Number.isFinite(seconds)||seconds<=0)return null;
  return {seconds,distance:column.distance,stroke:chart.stroke,course:chart.course,
    key,columnLabel:column.label,timing:column.timing,chartId:chart.id,
    chartTitle:chart.title,sourceUrl:chart.sourceUrl,sourceLabel:chart.sourceLabel,
    rowTime:row.raceTime,inputTarget};
}
