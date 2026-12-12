/* ================= 经期页 + 项目页（js/period.js · 基线 986–1106 行区段迁移） =================
   经期日历（三色标记/翻月/点按一天记一天·toggle）/ 统计五项 / 按月缺失提醒 / 经期录入表单（基线 1255–1277 区段
   移入：表单提交 + >7 天实时红框警示，归属「经期录入」）。
   项目页管理（renderItemsManage / openEditItem，基线 1089–1126 区段）随本文件一起：两者同属
   「项目」页签的渲染与管理，配对迁移保持内聚。
   依赖：store.js（cur/save/uid/pad/today/esc/$）与 app.js（toast/openModal/closeModal/dayDiff/addDays）。 */
'use strict';
/* ---- 经期页 ---- */
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
function renderCalendar(periods, predicted) {
  const now = new Date();
  const curY = now.getFullYear(), curM = now.getMonth();
  const firstDow = (new Date(calYear, calMonth, 1).getDay() + 6) % 7; // 周一开头
  const daysIn = new Date(calYear, calMonth + 1, 0).getDate();
  const pad2 = (n) => String(n).padStart(2, '0');
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push('<div class="cal-cell empty"></div>');
  for (let d = 1; d <= daysIn; d++) {
    const ds = `${calYear}-${pad2(calMonth + 1)}-${pad2(d)}`;
    const p = periods.find((x) => ds >= x.start && ds <= x.end);
    const isStart = p && ds === p.start;
    const isToday = ds === today();
    const isPred = ds === predicted;
    let cls = 'cal-cell';
    if (isStart) cls += ' period-start';
    else if (p) cls += ' in-period';
    if (isToday) cls += ' today';
    if (isPred) cls += ' predicted';
    // 预计日 title 随该天是否已在记录内切换：已记→点按是取消，未记→点按是记录
    const predTitle = p ? ' title="这天已在记录内，点一下取消"' : ' title="预计经期开始，点一下直接记录这天"';
    cells.push(`<div class="${cls}" data-day="${ds}"${isPred ? predTitle : ''}>${isPred ? `<div>${d}</div><div class="pd-tag">预计</div>` : d}</div>`);
  }
  const todayBtn = (calYear === curY && calMonth === curM) ? '' : '<button class="nav" id="calTodayBtn">回到今天</button>';
  return `<div class="cal-head">
      <button class="nav" id="calPrevBtn">◀</button>
      <span class="cal-title">${calYear} 年 ${calMonth + 1} 月</span>
      <button class="nav" id="calNextBtn">▶</button>
      ${todayBtn}
    </div>
    <div class="cal-dow-row">${['一', '二', '三', '四', '五', '六', '日'].map((w) => `<div class="cal-dow">${w}</div>`).join('')}</div>
    <div class="cal">${cells.join('')}</div>`;
}
function bindCalNav() {
  const pv = $('#calPrevBtn'), nx = $('#calNextBtn'), td = $('#calTodayBtn');
  if (pv) pv.onclick = () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderPeriods(); };
  if (nx) nx.onclick = () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderPeriods(); };
  if (td) td.onclick = () => { const n = new Date(); calYear = n.getFullYear(); calMonth = n.getMonth(); renderPeriods(); };
  // 点按日历某天 → 直接记录/取消这一天（相邻天自动并段）
  document.querySelectorAll('#calBox .cal-cell[data-day]').forEach((el) => {
    el.onclick = () => togglePeriodDay(el.dataset.day);
  });
}
/* 点按一天记录一天（toggle）：未记的天记入——相邻则扩展端点、两侧接上则合并两条；
   已记的天移除——端点收缩、中间拆两段、唯一天删整条。表单（R8 一次填整段）保留不变。 */
function togglePeriodDay(ds) {
  const c = cur();
  const inP = c.periods.find((p) => ds >= p.start && ds <= p.end);
  if (inP) {
    if (inP.start === inP.end) c.periods = c.periods.filter((p) => p !== inP);
    else if (ds === inP.start) inP.start = addDays(inP.start, 1);
    else if (ds === inP.end) inP.end = addDays(inP.end, -1);
    else {
      const right = { id: uid(), start: addDays(ds, 1), end: inP.end };
      inP.end = addDays(ds, -1);
      c.periods.push(right);
    }
    save(); renderPeriods(); toast('已取消 ' + ds + ' 的记录');
    return;
  }
  const prev = c.periods.find((p) => p.end === addDays(ds, -1));
  const next = c.periods.find((p) => p.start === addDays(ds, 1));
  if (prev && next) { prev.end = next.end; c.periods = c.periods.filter((p) => p !== next); }
  else if (prev) prev.end = ds;
  else if (next) next.start = ds;
  else c.periods.push({ id: uid(), start: ds, end: ds });
  save(); renderPeriods();
  const p = c.periods.find((x) => ds >= x.start && ds <= x.end);
  const span = p ? dayDiff(p.start, p.end) + 1 : 0;
  toast(span > 7 ? '已记录 ' + ds + ' ⚠️ 该段已超 7 天，请注意身体' : '已记录 ' + ds + ' ✅');
}
function periodStats(periods) {
  const starts = periods.map((p) => p.start).sort();
  const last = starts.length ? starts[starts.length - 1] : null;
  const intervals = [];
  for (let i = 1; i < starts.length; i++) intervals.push(dayDiff(starts[i - 1], starts[i]));
  const avg = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : null;
  const minC = intervals.length ? Math.min(...intervals) : null;
  const maxC = intervals.length ? Math.max(...intervals) : null;
  return { last, intervals, avg, minC, maxC, next: last && avg ? addDays(last, Math.round(avg)) : null };
}
function renderPeriods() {
  const c = cur();
  const st = periodStats(c.periods);
  $('#periodStats').innerHTML = `
    <div class="stat"><div class="n">${st.intervals.length ? st.intervals[st.intervals.length - 1] + ' 天' : '—'}</div><div class="l">最近周期</div></div>
    <div class="stat"><div class="n">${st.avg ? st.avg.toFixed(1) + ' 天' : '—'}</div><div class="l">平均周期</div></div>
    <div class="stat"><div class="n">${st.minC ? st.minC + ' 天' : '—'}</div><div class="l">最短周期</div></div>
    <div class="stat"><div class="n">${st.maxC ? st.maxC + ' 天' : '—'}</div><div class="l">最长周期</div></div>
    <div class="stat"><div class="n">${st.next || '—'}</div><div class="l">预计下次</div></div>`;
  $('#calBox').innerHTML = renderCalendar(c.periods, st.next);
  bindCalNav();
  // 提醒：日历查看的月份在"首次记录～最近记录"之间且无记录时提示；超过最近记录的月份不提醒
  const viewYm = `${calYear}-${pad(calMonth + 1)}`;
  const ymList = c.periods.length ? [...c.periods].map((p) => String(p.start || '').slice(0, 7)).sort() : [];
  const firstRecYm = ymList[0] || null;
  const lastRecYm = ymList[ymList.length - 1] || null;
  const hasRec = c.periods.some((p) => String(p.start || '').slice(0, 7) === viewYm);
  const showWarn = firstRecYm !== null && !hasRec && viewYm >= firstRecYm && viewYm <= lastRecYm;
  const ow = $('#periodOverdueWarn');
  if (ow) {
    ow.classList.toggle('hidden', !showWarn);
    if (showWarn) $('#overdueWarnText').textContent = `${calYear} 年 ${calMonth + 1} 月没有经期记录，注意身体`;
  }
  const sorted = [...c.periods].sort((a, b) => (a.start > b.start ? 1 : -1));
  $('#periodList').innerHTML = sorted.length ? sorted.map((p, i) => {
    const prev = sorted[i - 1];
    const gap = prev ? dayDiff(prev.start, p.start) : null;
    const days = dayDiff(p.start, p.end) + 1;
    const warn = days > 7;
    return `<div class="rec${warn ? ' rec-warn' : ''}">
      <span><span class="${warn ? 'date-warn' : ''}">${p.start}${p.end && p.end !== p.start ? ' ~ ' + p.end : ''}</span> <span class="tag${warn ? ' tag-warn' : ''}">${days} 天</span>${warn ? ' <span class="tag tag-warn">⚠️ 注意身体</span>' : ''}${i === sorted.length - 1 ? ' <span class="tag">最近</span>' : ''}</span>
      <span class="muted">${gap ? '距上次 ' + gap + ' 天' : '第一次记录'}</span>
      <button class="ghost danger" data-pdel="${p.id}">删</button></div>`;
  }).join('') : '<p class="muted">还没有经期记录，从下次开始日期记起</p>';
  $('#periodList').querySelectorAll('[data-pdel]').forEach((b) => b.onclick = () => {
    if (!confirm('删除这条经期记录？')) return;
    cur().periods = cur().periods.filter((p) => p.id !== b.dataset.pdel);
    save(); renderPeriods(); toast('已删除');
  });
  // 两字段皆空才填默认今天——点按/翻月/删除触发的重渲染保留用户已填的表单输入（含只填开始、结束留空的单天态，留空默认交给提交处的 `value || start`）
  if (!$('#periodStart').value && !$('#periodEnd').value) {
    $('#periodStart').value = today();
    $('#periodEnd').value = today();
  }
}

/* ---- 经期录入（R8：>7 天实时红框警示；基线事件绑定区段移入） ---- */
function refreshPeriodWarn() {
  const start = $('#periodStart').value;
  const end = $('#periodEnd').value || start;
  const days = start && end >= start ? dayDiff(start, end) + 1 : 0;
  const warn = days > 7;
  $('#periodWarn').classList.toggle('hidden', !warn);
  $('#periodStart').classList.toggle('warn-input', warn);
  $('#periodEnd').classList.toggle('warn-input', warn);
}
function bindPeriodForm() {
  $('#periodForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const start = $('#periodStart').value;
    const end = $('#periodEnd').value || start;
    if (!start) return;
    if (end < start) { toast('结束日期不能早于开始日期'); return; }
    const days = dayDiff(start, end) + 1;
    cur().periods.push({ id: uid(), start, end });
    save(); renderPeriods();
    $('#periodStart').value = today();   // 提交成功后才复位表单
    $('#periodEnd').value = today();
    refreshPeriodWarn();
    toast(days > 7 ? '已记录 ⚠️ 超过 7 天，请注意身体' : '已记录 ✅');
  });
  $('#periodStart').addEventListener('change', refreshPeriodWarn);
  $('#periodEnd').addEventListener('change', refreshPeriodWarn);
}
bindPeriodForm();

/* ---- 项目管理页（「项目」页签） ---- */
function renderItemsManage() {
  const c = cur();
  $('#itemsManage').innerHTML = c.items.map((it) => `
    <div class="rec" style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid #f0f5f1;">
      <span>${esc(it.name)}${it.unit ? ' <span class="muted">(' + esc(it.unit) + ')</span>' : ''} <span class="tag">${it.type === 'num' ? '数值' : '文字'}</span></span>
      <span><button class="ghost" data-edit="${it.id}">改</button><button class="ghost danger" data-delitem="${it.id}">删</button></span>
    </div>`).join('') || '<p class="muted">暂无项目</p>';
  $('#itemsManage').querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => openEditItem(b.dataset.edit));
  $('#itemsManage').querySelectorAll('[data-delitem]').forEach((b) => b.onclick = () => {
    const it = cur().items.find((x) => x.id === b.dataset.delitem);
    if (!confirm(`删除项目「${it.name}」及其全部记录？`)) return;
    const c = cur();
    c.items = c.items.filter((x) => x.id !== it.id);
    c.records = c.records.filter((r) => r.itemId !== it.id);
    save(); renderItemsManage(); toast('已删除');
  });
}
function openEditItem(id) {
  const it = cur().items.find((x) => x.id === id);
  if (!it) return;
  openModal(`
    <h3>编辑项目</h3>
    <div class="row"><input type="text" id="eiName" value="${esc(it.name)}"></div>
    <div class="row"><select id="eiType">
      <option value="num"${it.type === 'num' ? ' selected' : ''}>数值型</option>
      <option value="text"${it.type === 'text' ? ' selected' : ''}>文字型</option>
    </select></div>
    <div class="row"><input type="text" id="eiUnit" value="${esc(it.unit || '')}" placeholder="单位（可选）"></div>
    <div class="modal-actions"><button id="eCancel">取消</button><button class="primary" id="eSave">保存</button></div>`);
  $('#eCancel').onclick = closeModal;
  $('#eSave').onclick = () => {
    const name = $('#eiName').value.trim();
    if (!name) { toast('项目名不能为空'); return; }
    it.name = name; it.type = $('#eiType').value; it.unit = $('#eiUnit').value.trim();
    save(); closeModal(); renderItemsManage(); toast('已保存');
  };
}
