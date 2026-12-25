/**
 * LẤY ĐƠN ZALO – hộp chọn ngày giờ trong Google Sheet của khách.
 *
 * CÀI (mỗi sheet khách làm 1 lần):
 *   1. Tiện ích mở rộng → Apps Script → dấu + → Tập lệnh → đặt tên LayDonZalo → dán hết file này → Lưu.
 *   2. Chọn hàm caiDatLayDonZalo → Chạy → cho phép.
 *   3. Tải lại sheet: có menu "📥 Lấy đơn Zalo".
 * Không đụng tới onOpen hay script có sẵn trong sheet.
 */
var ZALO_BOT = 'kickscrew-sheets-sync@data-crawler-512906.iam.gserviceaccount.com';
var ZALO_JOB = '_ZALO_JOB', ZALO_DATA = '_ZALO_DATA', ZALO_LOG = '_ZALO_LOG';
var ZALO_YELLOW = '#fff2a8';
var ZALO_KEYS = ['job_id', 'status', 'from_ms', 'to_ms', 'created_ms', 'range_text', 'message', 'updated_ms', 'count', 'machine', 'rate', 'texts', 'force', 'result', 'source'];
var ZALO_COLS = {
  date: ['ngay', 'date'], name: ['ten sp', 'inf'], link: ['link'], variant: ['mau/loai'],
  image: ['hinh anh', 'image'], qty: ['so luong can dat', 'requested amount'], fin: ['sl chot', 'end amount'],
  price: ['gia', 'price'], cny: ['tong te', 'cny price'], rate: ['ty gia', 'exchange rate'],
  vnd: ['tong tien vnd', 'total vnd'], note: ['note']
};

// ───────── CÀI ĐẶT ─────────
function caiDatLayDonZalo() {
  var ss = SpreadsheetApp.getActive(), me = Session.getEffectiveUser().getEmail();
  PropertiesService.getScriptProperties().setProperty('ZALO_OWNER', me);
  zaloTab_(ss, ZALO_JOB, 40, 3); zaloTab_(ss, ZALO_DATA, 60, 10); zaloTab_(ss, ZALO_LOG, 50, 3);
  ss.getSheetByName(ZALO_JOB).getRange(1, 1, ZALO_KEYS.length, 1).setValues(ZALO_KEYS.map(function (k) { return [k]; }));
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'menuLayDonZalo'; });
  if (!has) ScriptApp.newTrigger('menuLayDonZalo').forSpreadsheet(ss).onOpen().create();
  // Lệnh từ bot: sheet tự ghi kể cả khi không ai mở hộp
  var auto = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'tuGhiDonZalo'; });
  if (!auto) ScriptApp.newTrigger('tuGhiDonZalo').timeBased().everyMinutes(5).create();
  try { menuLayDonZalo(); } catch (e) {}
}

/** Chạy 5 phút/lần. Không có việc thì thoát ngay; bot đang đọc Zalo thì chờ thêm để ghi liền. */
function tuGhiDonZalo() {
  var sh = SpreadsheetApp.getActive().getSheetByName(ZALO_JOB); if (!sh) return;
  var end = Date.now() + 240000;
  while (true) {
    var v = sh.getRange('B1:B15').getDisplayValues().map(function (r) { return r[0]; });
    if (v[1] === 'XONG_DOC') { zaloGhiVaoSheet(v[0]); return; }
    var running = (v[1] === 'CHO' || v[1] === 'DANG_CHAY') && v[14] === 'bot' && Date.now() - Number(v[7]) < 180000;
    if (!running || Date.now() > end) return;
    Utilities.sleep(10000); SpreadsheetApp.flush();
  }
}

function zaloTab_(ss, name, rows, cols) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    var back = ss.getActiveSheet();
    sh = ss.insertSheet(name, ss.getSheets().length);
    if (sh.getMaxRows() > rows) sh.deleteRows(rows + 1, sh.getMaxRows() - rows);
    if (sh.getMaxColumns() > cols) sh.deleteColumns(cols + 1, sh.getMaxColumns() - cols);
    sh.getRange(1, 1, rows, cols).setNumberFormat('@');
    ss.setActiveSheet(back);
    sh.hideSheet();
  }
  if (!sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) {
    var p = sh.protect().setDescription('Tool lấy đơn Zalo');
    p.removeEditors(p.getEditors());               // khách có quyền sửa sheet cũng không đụng được
    try { p.addEditor(ZALO_BOT); } catch (e) { throw new Error('Chia sẻ sheet cho ' + ZALO_BOT + ' quyền Người chỉnh sửa trước, rồi chạy lại caiDatLayDonZalo.'); }
  }
  return sh;
}

function menuLayDonZalo() {
  SpreadsheetApp.getUi().createMenu('📥 Lấy đơn Zalo').addItem('Mở hộp lấy đơn', 'moHopLayDonZalo').addToUi();
}

function zaloChuSheet_() {
  var owner = PropertiesService.getScriptProperties().getProperty('ZALO_OWNER');
  if (!owner || Session.getEffectiveUser().getEmail() !== owner) throw new Error('Chức năng này chỉ dành cho chủ sheet.');
}

function moHopLayDonZalo() {
  zaloChuSheet_();
  var html = HtmlService.createHtmlOutput(zaloHtml_()).setWidth(430).setHeight(590);
  SpreadsheetApp.getUi().showModelessDialog(html, 'Lấy đơn Zalo');
}

// ───────── GỌI TỪ HỘP ─────────
function zaloJob_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(ZALO_JOB);
  if (!sh) throw new Error('Chưa cài. Chạy hàm caiDatLayDonZalo trước.');
  var v = sh.getRange(1, 1, 29, 3).getDisplayValues(), job = {}, machines = [], now = Date.now();
  ZALO_KEYS.forEach(function (k, i) { job[k] = v[i][1]; });
  for (var r = 19; r < 29; r++) if (v[r][0] && now - Number(v[r][1]) < 120000)
    machines.push({ name: v[r][0], state: v[r][2], age: Math.round((now - Number(v[r][1])) / 1000) });
  return { sh: sh, job: job, machines: machines };
}

function zaloTrangThai() {
  zaloChuSheet_();
  var j = zaloJob_(), order = zaloOrderSheet_();
  return { job: j.job, machines: j.machines, rate: order ? zaloRate_(order) : '', title: SpreadsheetApp.getActive().getName() };
}

function zaloGuiYeuCau(q) {
  zaloChuSheet_();
  var lock = LockService.getDocumentLock(); lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone();
    var a = Utilities.parseDate(q.d1 + ' ' + q.t1, tz, 'yyyy-MM-dd HH:mm').getTime();
    var b = Utilities.parseDate(q.d2 + ' ' + q.t2, tz, 'yyyy-MM-dd HH:mm').getTime() + 59999;   // tính hết phút cuối
    b = Math.min(b, Date.now());                    // không vượt quá lúc bấm, để lượt sau nối tiếp không sót tin
    if (!(a < b)) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
    var j = zaloJob_();
    var age = Date.now() - Number(j.job.updated_ms);
    var busy = (['CHO', 'DANG_CHAY'].indexOf(j.job.status) >= 0 && age < 300000) || (j.job.status === 'XONG_DOC' && age < 1200000);
    if (busy) throw new Error('Đang có một lượt chạy dở, chờ xong đã.');
    var ready = j.machines.filter(function (m) { return m.state === 'SẴN SÀNG'; }).sort(function (x, y) { return x.age - y.age; });
    var pick = ready.filter(function (m) { return m.name === q.machine; })[0] || ready[0];
    if (!pick) throw new Error('Chưa có máy nào sẵn sàng. Mở CHAY.bat trên máy và đăng nhập Zalo.');
    var id = Utilities.getUuid(), now = String(Date.now());
    var vals = [id, 'CHO', String(a), String(b), now, q.d1 + ' ' + q.t1 + ' → ' + q.d2 + ' ' + q.t2, 'Đã gửi yêu cầu, chờ máy ' + pick.name + '…', now, '', pick.name, String(q.rate || ''), '', q.force ? '1' : '', '', 'box'];
    j.sh.getRange(1, 2, vals.length, 1).setNumberFormat('@').setValues(vals.map(function (x) { return [x]; }));
    SpreadsheetApp.flush();
    return id;
  } finally { lock.releaseLock(); }
}

// ───────── GHI VÀO ORDER LIST ─────────
function zaloNorm_(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function zaloHeader_(sh) {
  var h = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(zaloNorm_), c = { last: h.length };
  Object.keys(ZALO_COLS).forEach(function (k) {
    for (var i = 0; i < h.length; i++) if (ZALO_COLS[k].indexOf(h[i]) >= 0) { c[k] = i + 1; break; }
  });
  for (var i = 0; i < h.length; i++) if (h[i] === 'tong' || h[i] === 'total cost') { c.last = i; break; }  // chỉ đụng phần bên trái cột TỔNG
  return c;
}

function zaloOrderSheet_() {
  var ss = SpreadsheetApp.getActive();
  var list = [ss.getActiveSheet()].concat(ss.getSheets());
  for (var i = 0; i < list.length; i++) {
    if (list[i].getName().charAt(0) === '_' || !list[i].getLastColumn()) continue;
    var c = zaloHeader_(list[i]);
    if (c.date && c.link && c.variant && c.price && c.qty) return list[i];
  }
  return null;
}

/** Dòng trống đầu tiên sau đơn cuối (kể cả sau khối TỔNG / PAID) và dòng đơn gần nhất. */
function zaloFind_(sh, c) {
  var v = sh.getRange(1, 1, sh.getMaxRows(), sh.getLastColumn()).getDisplayValues(), last = 1, ref = 0;
  var skip = [c.cny, c.rate, c.vnd];
  for (var r = 1; r < v.length; r++) {
    for (var k = 0; k < v[r].length; k++) if (skip.indexOf(k + 1) < 0 && v[r][k] !== '') { last = r + 1; break; }
    if (v[r][c.link - 1]) ref = r + 1;
  }
  return { start: last + 1, ref: ref, values: v };
}

function zaloRate_(sh) {
  var c = zaloHeader_(sh); if (!c.rate) return '';
  var f = zaloFind_(sh, c), x = '';
  if (f.start <= sh.getMaxRows()) x = sh.getRange(f.start, c.rate).getValue();   // tỷ giá điền sẵn ở dòng trống
  if (!x && f.ref) x = sh.getRange(f.ref, c.rate).getValue();                     // không có thì theo đơn gần nhất
  return x || '';
}

function zaloA1_(n) { var s = ''; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }

function zaloGhiVaoSheet(jobId) {
  try { return zaloGhi_(jobId); } catch (e) {
    var sh = SpreadsheetApp.getActive().getSheetByName(ZALO_JOB);      // báo lỗi để hộp / bot biết, không kẹt lại
    if (sh && String(sh.getRange('B1').getValue()) === jobId && sh.getRange('B2').getValue() === 'XONG_DOC') {
      sh.getRange('B7').setValue('Ghi vào sheet bị lỗi: ' + (e.message || e)); sh.getRange('B2').setValue('LOI');
    }
    throw e;
  }
}

function zaloGhi_(jobId) {
  zaloChuSheet_();
  var lock = LockService.getDocumentLock(); lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone(), j = zaloJob_();
    if (j.job.job_id !== jobId || j.job.status !== 'XONG_DOC') return { skip: true };      // chống ghi 2 lần
    var sh = zaloOrderSheet_(); if (!sh) throw new Error('Không thấy tab order list (cần các cột Ngày, Link, Mẫu/Loại, Giá, Số lượng).');
    var c = zaloHeader_(sh), f = zaloFind_(sh, c), log = ss.getSheetByName(ZALO_LOG);
    var done = {}; log.getDataRange().getDisplayValues().forEach(function (r) { if (r[0]) done[r[0]] = 1; });
    var oldLink = {}; f.values.forEach(function (r, i) { if (i && r[c.link - 1]) oldLink[r[c.link - 1].trim()] = i + 1; });

    var raw = ss.getSheetByName(ZALO_DATA).getDataRange().getValues(), items = [], skipped = [];
    raw.forEach(function (r) {
      if (r[0] !== jobId) return;
      var it = JSON.parse(r[2]), n = Number(r[3]); it.b64 = '';
      for (var k = 0; k < n; k++) it.b64 += r[4 + k];
      if (j.job.force !== '1') {
        if (done[it.msg]) { skipped.push('Đã lấy trước đó: ' + (it.name || it.link)); return; }
        if (it.link && oldLink[it.link]) { skipped.push('Link đã có ở dòng ' + oldLink[it.link] + ': ' + (it.name || it.link)); return; }
      }
      items.push(it);
    });
    if (items.length + skipped.length !== Number(j.job.count)) throw new Error('Dữ liệu chưa đủ, chạy lại giúp nhé.');
    var rate = c.rate ? zaloSo_(j.job.rate) || Number(zaloRate_(sh)) || '' : '';                // lấy trước khi thêm dòng
    var res = { rows: 0, skipped: skipped, checks: [], texts: j.job.texts };
    if (items.length) {
      var n = items.length, start = f.start, KEEP = 4;                                       // luôn chừa 4 dòng trống
      var need = start + n - 1 + KEEP - sh.getMaxRows();
      if (need > 0) {
        if (start < sh.getMaxRows()) sh.insertRowsAfter(start, need);                        // chèn vào giữa để bộ lọc tự nới
        else sh.insertRowsAfter(sh.getMaxRows(), need);
      }
      var tail = Math.max(0, Math.min(need, KEEP));
      if (f.ref) {
        var src = sh.getRange(f.ref, 1, 1, c.last), dst = sh.getRange(start, 1, n, c.last);
        src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
        src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
        if (tail) {
          var t = sh.getRange(start + n, 1, sh.getMaxRows() - start - n + 1, c.last);
          src.copyTo(t, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
          src.copyTo(t, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
        }
        if (src.getBackgrounds()[0].indexOf(ZALO_YELLOW) >= 0) dst.setBackground(null);
      }
      sh.setRowHeights(start, n, f.ref ? Math.min(256, Math.max(120, sh.getRowHeight(f.ref))) : 256);

      var col = function (key, fn) { if (c[key]) sh.getRange(start, c[key], n, 1).setValues(items.map(function (it) { var x = fn(it); return [x == null ? '' : x]; })); };
      col('date', function (it) { return Utilities.parseDate(Utilities.formatDate(new Date(it.ts), tz, 'yyyy-MM-dd'), tz, 'yyyy-MM-dd'); });
      col('name', function (it) { return it.name; });
      col('link', function (it) { return it.link; });
      col('variant', function (it) { return it.variant; });
      col('qty', function (it) { return it.qty; });
      col('fin', function (it) { return it.qty; });
      col('price', function (it) { return it.price; });
      col('note', function (it) { return it.note; });
      if (c.rate) sh.getRange(start, c.rate, n, 1).setValue(rate);

      // Công thức: cột nào dùng ARRAYFORMULA ở dòng 2 (kiểu sheet Vladi) thì KHÔNG đụng vào
      var fx = function (key, make) {
        if (!c[key] || /ARRAYFORMULA/i.test(sh.getRange(2, c[key]).getFormula())) return;
        var out = []; for (var r = start; r < start + n + (tail ? sh.getMaxRows() - start - n + 1 : 0); r++) out.push([make(r)]);
        sh.getRange(start, c[key], out.length, 1).setFormulas(out);
      };
      fx('cny', function (r) { return '=' + zaloA1_(c.price) + r + '*' + zaloA1_(c.fin || c.qty) + r; });
      fx('vnd', function (r) { return '=' + zaloA1_(c.cny) + r + '*' + zaloA1_(c.rate) + r; });

      items.forEach(function (it, i) {
        var r = start + i;
        if (it.b64 && c.image) {
          try {
            sh.getRange(r, c.image).setValue(SpreadsheetApp.newCellImage().setSourceUrl('data:image/jpeg;base64,' + it.b64).setAltTextTitle('Ảnh khách gửi').build());
          } catch (e) { it.check.push('Không chèn được ảnh'); }
        }
        if (it.check.length) {
          res.checks.push('Dòng ' + r + ': ' + it.check.join(', '));
          [c.name, c.variant, c.qty, c.price].forEach(function (k) { if (k) sh.getRange(r, k).setBackground(ZALO_YELLOW); });
        }
      });
      var stamp = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
      log.getRange(log.getLastRow() + 1, 1, n, 3).setNumberFormat('@').setValues(items.map(function (it, i) { return [it.msg, stamp, String(start + i)]; }));
      SpreadsheetApp.flush();
      res.rows = n; res.from = start; res.to = start + n - 1; res.rate = rate;
      res.cny = items.reduce(function (s, it) { return s + (it.price || 0) * (it.qty || 0); }, 0);
      try { sh.activate(); sh.getRange(start, 1).activate(); } catch (e) {}                 // chạy ngầm thì không có màn hình
    }
    res.text = zaloTomTat_(res);
    j.sh.getRange('B14').setValue(res.text);
    j.sh.getRange('B2').setValue('HOAN_TAT');
    var d = ss.getSheetByName(ZALO_DATA); if (d.getLastRow()) d.getRange(1, 1, d.getLastRow(), d.getLastColumn()).clearContent();   // không giữ ảnh lại
    return res;
  } finally { lock.releaseLock(); }
}

function zaloFmt_(x, d) {
  var p = Number(x).toFixed(d || 0).split('.');
  return p[0].replace(/\B(?=(\d{3})+$)/g, '.') + (p[1] ? ',' + p[1] : '');
}

function zaloTomTat_(r) {
  var L = [];
  if (r.rows) {
    L.push('✅ Đã ghi ' + r.rows + ' dòng (dòng ' + r.from + '–' + r.to + ')');
    L.push('Tổng ¥' + zaloFmt_(r.cny, 2) + (r.rate ? ' × ' + zaloFmt_(r.rate) + ' = ' + zaloFmt_(r.cny * r.rate) + ' đ' : ''));
  } else L.push('Không có đơn mới.');
  if (r.checks.length) L.push('', '🟡 Xem lại (ô tô vàng):', r.checks.join('\n'));
  if (r.skipped.length) L.push('', 'Bỏ qua:', r.skipped.join('\n'));
  if (r.texts) L.push('', '💬 Khách nhắn thêm:', r.texts);
  return L.join('\n').slice(0, 20000);
}

/** "4.030" / "4,030" / "4030" → 4030 */
function zaloSo_(s) {
  s = String(s || '').replace(/[^\d.,]/g, ''); if (!s) return 0;
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, ''); else s = s.replace(',', '.');
  return Number(s) || 0;
}

// ───────── GIAO DIỆN HỘP ─────────
function zaloHtml_() {
  return `<!DOCTYPE html><html><head><base target="_top"><meta charset="utf-8"><style>
*{box-sizing:border-box}body{font:14px/1.45 Arial,sans-serif;color:#1f2933;margin:0;padding:4px 6px 12px}
label{display:block;font-size:12px;color:#5b6670;margin:0 0 3px}
input,select{width:100%;padding:8px;border:1px solid #c5ccd3;border-radius:6px;font:inherit;background:#fff;color:inherit}
input:focus-visible,select:focus-visible,button:focus-visible{outline:2px solid #1a66d6;outline-offset:1px}
.r{display:grid;grid-template-columns:1.35fr 1fr;gap:8px;margin-bottom:10px}
.q{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.q button{padding:5px 10px;font-size:12px}
button{border:1px solid #c5ccd3;background:#fff;border-radius:6px;padding:9px 14px;font:inherit;cursor:pointer;color:inherit}
button.go{background:#1a66d6;border-color:#1a66d6;color:#fff;font-weight:bold;width:100%}
button:disabled{opacity:.5;cursor:default}
.m{padding:8px 10px;border-radius:6px;background:#f1f4f7;margin-bottom:12px;font-size:13px}
#s{margin-top:12px;padding:10px;border-radius:6px;background:#f1f4f7;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}
#s.ok{background:#e4f5e9}#s.er{background:#fdeaea}
.c{display:flex;gap:7px;align-items:center;font-size:13px;color:inherit;margin:2px 0 12px}.c input{width:auto}
</style></head><body>
<div class="m" id="m">Đang kiểm tra máy…</div>
<div class="q"><button data-q="new">Từ lần trước đến giờ</button><button data-q="today">Hôm nay</button><button data-q="yest">Hôm qua</button><button data-q="2h">2 giờ gần đây</button></div>
<div class="r"><div><label for="d1">Từ ngày</label><input type="date" id="d1"></div><div><label for="t1">Lúc</label><input type="time" id="t1"></div></div>
<div class="r"><div><label for="d2">Đến ngày</label><input type="date" id="d2"></div><div><label for="t2">Lúc</label><input type="time" id="t2"></div></div>
<div class="r"><div><label for="k">Máy chạy</label><select id="k"></select></div><div><label for="g">Tỷ giá</label><input id="g" inputmode="numeric"></div></div>
<label class="c"><input type="checkbox" id="f"> Lấy cả link đã có trong sheet</label>
<button class="go" id="go" disabled>Lấy đơn</button>
<div id="s" hidden></div>
<script>
var $=function(i){return document.getElementById(i)},busy=false,writing=false,seenRate=false,lastTo=0,mine=null,want=null;
function p(n){return(n<10?'0':'')+n}function D(x){return x.getFullYear()+'-'+p(x.getMonth()+1)+'-'+p(x.getDate())}function T(x){return p(x.getHours())+':'+p(x.getMinutes())}
function setR(a,b){$('d1').value=D(a);$('t1').value=T(a);$('d2').value=D(b);$('t2').value=T(b)}
function day(o){var x=new Date();x.setHours(0,0,0,0);x.setDate(x.getDate()+o);return x}
function quick(q){var n=new Date();if(q==='today')setR(day(0),n);if(q==='2h')setR(new Date(n-72e5),n);if(q==='yest'){var e=day(0);setR(day(-1),new Date(e-6e4))}
 if(q==='new')setR(lastTo?new Date(lastTo+1):day(0),n)}
document.querySelectorAll('[data-q]').forEach(function(b){b.onclick=function(){quick(b.dataset.q)}});quick('today');
function say(t,c){$('s').hidden=false;$('s').className=c||'';$('s').textContent=t}
function result(r){writing=false;busy=false;if(!r||r.skip)return;want=null;say(r.text,'ok')}
function fail(e){writing=false;busy=false;say('❌ '+(e.message||e),'er')}
function tick(){google.script.run.withSuccessHandler(function(x){
 var j=x.job,rd=x.machines.filter(function(m){return m.state==='SẴN SÀNG'});
 $('m').textContent=x.machines.length?x.machines.map(function(m){return(m.state==='SẴN SÀNG'?'🟢 ':m.state==='ĐANG BẬN'?'🔵 ':'🟠 ')+m.name+' – '+m.state.toLowerCase()}).join('\\n'):'🔴 Chưa có máy nào bật tool. Mở file CHAY.bat trên máy bạn đang dùng.';$('m').style.whiteSpace='pre-line';
 var cur=$('k').value,names=rd.map(function(m){return m.name});if([].map.call($('k').options,function(o){return o.value}).join()!==names.join()){$('k').innerHTML='';names.forEach(function(n){var o=document.createElement('option');o.value=o.textContent=n;$('k').appendChild(o)});if(names.indexOf(cur)>=0)$('k').value=cur}
 if(!seenRate){$('g').value=x.rate;seenRate=true}
 if(j.status==='HOAN_TAT'||j.status==='TRONG')lastTo=Number(j.to_ms)||0;
 var fresh=Date.now()-Number(j.updated_ms)<300000,run=(j.status==='CHO'||j.status==='DANG_CHAY')&&fresh;
 if(run||j.status==='XONG_DOC')want=j.job_id;
 if(want===j.job_id&&j.status==='HOAN_TAT'&&!writing){want=null;say(j.result,'ok')}
 if(run){busy=true;say('⏳ '+j.message)}
 else if(j.status==='XONG_DOC'&&!writing){busy=true;writing=true;say('⏳ Đang ghi vào sheet…');google.script.run.withSuccessHandler(result).withFailureHandler(fail).zaloGhiVaoSheet(j.job_id)}
 else if(!writing){if(mine===j.job_id&&j.status==='LOI'){say('❌ '+j.message,'er');mine=null}else if(mine===j.job_id&&j.status==='TRONG'){say(j.message+(j.texts?'\\n\\n'+j.texts:''));mine=null}else if((j.status==='CHO'||j.status==='DANG_CHAY')&&mine===j.job_id){say('❌ Máy không phản hồi 5 phút rồi. Kiểm tra cửa sổ tool rồi chạy lại.','er');mine=null}busy=false}
 $('go').disabled=busy||!rd.length;setTimeout(tick,busy?3000:6000)
}).withFailureHandler(function(e){$('m').textContent='❌ '+(e.message||e);setTimeout(tick,10000)}).zaloTrangThai()}
$('go').onclick=function(){busy=true;$('go').disabled=true;say('⏳ Đang gửi yêu cầu…');google.script.run.withSuccessHandler(function(id){mine=id}).withFailureHandler(fail).zaloGuiYeuCau({d1:$('d1').value,t1:$('t1').value,d2:$('d2').value,t2:$('t2').value,machine:$('k').value,rate:$('g').value,force:$('f').checked})};
tick();
</script></body></html>`;
}
