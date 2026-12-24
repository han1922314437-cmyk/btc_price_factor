// Compare against the first other visible strategy, without re-ranking the pool.
export function comparison(a, b, scoped, target, sort) {
  if (!b) return "当前筛选下没有其他可对照策略。";
  function gap(label, x, y, scale = 100, unit = " 个百分点") {
    if (![x,y].every(Number.isFinite)) return label + "暂无可比数据";
    const delta = (x-y)*scale;
    const value = Math.abs(delta).toFixed(2);
    return label + (+value === 0 ? "持平" : (delta > 0 ? "高 " : "低 ") + value + unit);
  }
  function days(x,y) {
    if (![x,y].every(Number.isFinite)) return "缺少可比的达标用时";
    return x === y ? "达标用时相同" : "达标用时" + (x < y ? "少 " : "多 ") + Math.abs(x-y) + " 天";
  }
  let facts;
  if (scoped) {
    const x = a.interval, y = b.interval;
    const gain = gap("累计收益率",x.end,y.end);
    if (sort === 3) facts = [gap("夏普比率",x.sharpe,y.sharpe,1,""),gain];
    else if (target && sort === 0) facts = [x.hit && y.hit ? days(x.b-x.a,y.b-y.a)
      : x.hit ? "仅旗舰策略达标" : y.hit ? "仅对方达标" : "两者均未达标",gain];
    else facts = [!target && sort === 1 ? gap("年化收益率",x.growth,y.growth) : gain];
  } else if (target) {
    facts = [gap("目标达成率",a.rate,b.rate)];
    if (sort === 1) facts.unshift("成功窗口中位数对比中，"+days(a.typical,b.typical));
  } else {
    facts = [gap("年化收益中位数",a.growth,b.growth)];
    if (!sort) facts.unshift(gap("综合评分",a.score,b.score,1," 分"));
  }
  const risk = gap("最大回撤幅度",a.dd,b.dd);
  if (sort === 2) facts.unshift(risk);
  else facts.push(risk);
  return "与「" + b.name + "」相比，旗舰策略" + facts.join("，") + "。";
}
