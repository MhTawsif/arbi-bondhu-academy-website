'use strict';

const { layout, pager, msgHtml } = require('./views');
const { esc, toBn, prettyDateBn, dhakaYmdOf, nextClass, WEEKDAY_BN } = require('./util');

// One plain line telling the guardian when this course meets next,
// so the dashboard answers it without a WhatsApp message.
function nextClassLine(course) {
  const n = nextClass(course.id);
  if (!n) return '';
  const when =
    n.state === 'running'
      ? 'আজকের ক্লাস এখন চলছে'
      : n.state === 'today'
        ? 'আজকের ক্লাস'
        : `পরের ক্লাস ${WEEKDAY_BN[n.weekday]}, ${prettyDateBn(n.ymd)}`;
  return `<p><strong>${esc(when)}</strong><br><span class="small-note">সময় : ${esc(course.classTimeShort)} (রবিবার থেকে বৃহস্পতিবার)</span></p>`;
}
const { COURSES, courseById } = require('./courses');

function pointsHistoryHtml(entries) {
  if (!entries || !entries.length) return '<p class="small-note">এখনো কোনো পয়েন্ট দেওয়া হয়নি।</p>';
  return entries
    .map(
      (e) =>
        `<div class="notif"><strong>${toBn(e.points)} পয়েন্ট</strong> | ${esc(prettyDateBn(e.entry_date))}<br>${esc(e.reason || '')}</div>`
    )
    .join('');
}

// This month at a glance: attendance and where the points came from,
// so a guardian sees the monthly picture without opening the full ledger.
function monthSummaryHtml(child) {
  const m = child.monthSummary;
  if (!m) return '';
  const attendance = m.classDays
    ? `<p>ক্লাসে উপস্থিতি : <strong>${toBn(m.presentDays)} / ${toBn(m.classDays)} দিন</strong></p>
       <div class="progress-outer"><div class="progress-inner" style="width:${Math.round((m.presentDays / m.classDays) * 100)}%"></div></div>`
    : '<p class="small-note">এই মাসে এখনো কোনো ক্লাসের হিসাব যোগ হয়নি।</p>';
  const lines = [
    ['প্রতিদিনের ক্লাসের পয়েন্ট', m.dailyPoints],
    ['পরীক্ষার পয়েন্ট', m.examPoints],
    ['আদব ও বোনাস পয়েন্ট', m.adabPoints],
  ]
    .filter(([, v]) => v)
    .map(([label, v]) => `<p>${label} : ${toBn(v)} পয়েন্ট</p>`)
    .join('');
  const lost = m.lostPoints ? `<p class="small-note">অনুপস্থিতিতে হারানো পয়েন্ট : ${toBn(m.lostPoints)}</p>` : '';
  return `<div class="card"><h3>এই মাসের সারসংক্ষেপ</h3><p class="small-note">${esc(m.label)}</p>${attendance}${lines}${lost}</div>`;
}

function childCard(child, groupLinks) {
  const s = child.student;
  const enrolHtml = COURSES.map((c) => {
    const enr = child.enrollments.find((e) => e.course === c.id);
    if (!enr) {
      return `<div class="card"><h3>${esc(c.title)}</h3><p>এই কোর্সে ভর্তি হয়নি।</p><p><a class="btn small" href="/admission/${s.id}/${c.id}">ভর্তির ফর্ম পূরণ করুন</a></p></div>`;
    }
    if (enr.status === 'pending') {
      return `<div class="card"><h3>${esc(c.title)}</h3><p><span class="badge gold">ভর্তি অপেক্ষমাণ</span></p><p>ফি জমা দিলে যাচাই শেষে ভর্তি চালু হবে।</p><p><a class="btn small" href="/payment/${s.id}/${c.id}">ফি জমা দিন</a></p></div>`;
    }
    if (enr.status === 'active') {
      const ends = enr.ends_on ? prettyDateBn(enr.ends_on) : '';
      return `<div class="card"><h3>${esc(c.title)}</h3><p><span class="badge">ভর্তি চালু আছে</span></p>
        <p>অগ্রগতি : ${toBn(enr.progressPct)}%</p>
        <div class="progress-outer"><div class="progress-inner" style="width:${enr.progressPct}%"></div></div>
        ${ends ? `<p class="small-note">মেয়াদ : ${esc(ends)} পর্যন্ত</p>` : ''}
        ${nextClassLine(c)}
        <p><a class="btn small" href="/classroom/${s.id}?course=${c.id}">ক্লাসরুমে যান</a>
        ${enr.continueLessonId ? `<a class="btn small light-btn" href="/lesson/${s.id}/${enr.continueLessonId}">পড়া চালিয়ে যান</a>` : ''}</p>
        <p>
        <a class="btn small gold" href="${esc(groupLinks[c.id] || '#')}" target="_blank" rel="noopener">WhatsApp গ্রুপে যোগ দিন</a></p>
        <p><a href="/payment/${s.id}/${c.id}">পরের মাসের ফি জমা দিন</a></p></div>`;
    }
    return `<div class="card"><h3>${esc(c.title)}</h3><p><span class="badge grey">ভর্তির অবস্থা : ${esc(enr.status)}</span></p><p><a class="btn small" href="/admission/${s.id}/${c.id}">আবার আবেদন করুন</a></p></div>`;
  }).join('');

  const notifHtml = child.notifications.length
    ? child.notifications
        .map(
          (n) =>
            `<div class="notif ${n.is_read ? 'read' : ''}">${esc(n.body)}<br><span class="small-note">${esc(prettyDateBn(dhakaYmdOf(n.created_at)))}</span></div>`
        )
        .join('')
    : '<p class="small-note">কোনো নতুন বার্তা নেই।</p>';

  const notesHtml = child.notes.length
    ? child.notes
        .map(
          (n) =>
            `<div class="notif"><strong>${n.kind === 'feedback' ? 'শিক্ষকের মতামত' : 'শিক্ষকের নোট'}</strong><br>${esc(n.body)}<br><span class="small-note">${esc(prettyDateBn(dhakaYmdOf(n.created_at)))}</span></div>`
        )
        .join('')
    : '<p class="small-note">এখনো কোনো নোট দেওয়া হয়নি।</p>';

  return `<section class="section" style="border-top:3px solid var(--gold);padding-top:18px">
    <h2>${esc(s.name)}</h2>
    <p>শিক্ষার্থী আইডি : <strong>${esc(s.student_code)}</strong>${s.age ? ` | বয়স : ${toBn(s.age)} বছর` : ''}${s.school_class ? ` | শ্রেণি : ${esc(s.school_class)}` : ''}</p>
    <div class="grid">
      <div class="card"><h3>মধু পয়েন্ট</h3><p class="fee">মোট : ${toBn(child.pointsTotal)} পয়েন্ট</p><p>এই মাসে : ${toBn(child.pointsMonth)} পয়েন্ট</p><p><a class="btn small" href="/dashboard/points/${s.id}">পূর্ণ হিসাব দেখুন</a></p></div>
      ${monthSummaryHtml(child)}
      <div class="card"><h3>সাম্প্রতিক পয়েন্ট</h3>${pointsHistoryHtml(child.recentPoints)}</div>
    </div>
    <h3 style="color:var(--deep)">কোর্স ও ভর্তি</h3>
    <div class="grid">${enrolHtml}</div>
    <h3 style="color:var(--deep)">বার্তা</h3>
    ${notifHtml}
    ${
      child.notifications.some((n) => !n.is_read)
        ? `<form method="post" action="/dashboard/notifications/read" style="margin:8px auto"><input type="hidden" name="student_id" value="${s.id}"><button class="btn small light-btn" type="submit">সব বার্তা পড়া হয়েছে হিসেবে রাখুন</button></form>`
        : ''
    }
    <h3 style="color:var(--deep)">শিক্ষকের নোট ও মতামত</h3>
    ${notesHtml}
  </section>`;
}

function dashboardPage({ guardian, children, msg, groupLinks, user, isAdmin, supportWhatsapp }) {
  const incomplete = !guardian.mobile || !guardian.email;
  const banner = incomplete
    ? `<div class="banner"><strong>আপনার প্রোফাইল অসম্পূর্ণ আছে।</strong><br>মোবাইল নম্বর ও ইমেইল দুটিই থাকলে আমরা সহজে যোগাযোগ করতে পারি। নিচের ফর্মে মোবাইল নম্বর যোগ করুন।</div>`
    : '';
  const body = `
  ${pager('/', 'পেছনে', '/points-board', 'মধু পয়েন্ট বোর্ড')}
  <h2 style="color:var(--deep)">ড্যাশবোর্ড</h2>
  ${msgHtml(msg)}
  <p>স্বাগতম, <strong>${esc(guardian.name || '')}</strong></p>
  <p>অ্যাকাউন্ট আইডি : <strong>${esc(guardian.account_code)}</strong> | ইমেইল : ${esc(guardian.email)}${guardian.mobile ? ` | মোবাইল : ${esc(toBn(guardian.mobile))}` : ''}</p>
  ${banner}
  <form class="site-form" method="post" action="/profile">
    <h3 style="margin-top:0;color:var(--deep)">প্রোফাইল আপডেট</h3>
    <label for="pname">নাম</label>
    <input id="pname" name="name" type="text" value="${esc(guardian.name || '')}">
    <label for="pmobile">মোবাইল নম্বর</label>
    <input id="pmobile" name="mobile" type="tel" value="${esc(guardian.mobile || '')}" placeholder="01XXXXXXXXX">
    <button class="btn" type="submit">সংরক্ষণ করুন</button>
  </form>
  <section class="section">
    <h2>সন্তান যোগ করুন</h2>
    <form class="site-form" method="post" action="/children">
      <label for="cname">সন্তানের নাম</label>
      <input id="cname" name="name" type="text" required>
      <label for="cage">বয়স (বছর)</label>
      <input id="cage" name="age" type="number" min="3" max="18">
      <label for="cclass">স্কুল বা মাদরাসার শ্রেণি</label>
      <input id="cclass" name="school_class" type="text">
      <button class="btn" type="submit">সন্তান যোগ করুন</button>
    </form>
  </section>
  ${children.length ? '' : '<div class="banner">এখনো কোনো সন্তান যোগ করা হয়নি। উপরের ফর্মে সন্তান যোগ করলেই তার জন্য কোর্স বেছে ভর্তির আবেদন করা যাবে।</div>'}
  ${children.map((ch) => childCard(ch, groupLinks)).join('')}
  <p style="margin-top:20px"><a class="btn light-btn" href="/logout">লগআউট</a></p>`;
  return layout({ title: 'ড্যাশবোর্ড', user, isAdmin, body, supportWhatsapp });
}

function admissionPage({ student, course, guardian, msg, user, isAdmin, supportWhatsapp }) {
  const body = `
  ${pager('/dashboard', 'পেছনে', '', '')}
  <h2 style="color:var(--deep)">ভর্তির ফর্ম</h2>
  <p>শিক্ষার্থী : <strong>${esc(student.name)}</strong> | কোর্স : <strong>${esc(course.title)}</strong></p>
  <p class="small-note">সময় : ${esc(course.classTime)} | মেয়াদ : ${esc(course.durationLabel)} | মাসিক ফি ১,০০০ টাকা (ফ্রি কোর্সের শিক্ষার্থীদের প্রথম ৩ মাস ৮০০ টাকা)</p>
  ${msgHtml(msg)}
  <form class="site-form" method="post" action="/admission/${student.id}/${course.id}">
    <label for="gname">অভিভাবকের নাম</label>
    <input id="gname" name="guardian_name" type="text" value="${esc(guardian.name || '')}" required>
    <label for="wa">WhatsApp নম্বর</label>
    <input id="wa" name="whatsapp" type="tel" value="${esc(guardian.mobile || '')}" required>
    <label for="district">জেলা ও এলাকা</label>
    <input id="district" name="district_area" type="text" required>
    <label for="addr">বাসার ঠিকানা</label>
    <textarea id="addr" name="full_address" rows="2"></textarea>
    <label for="sclass">শিশুর স্কুল বা মাদরাসার শ্রেণি</label>
    <input id="sclass" name="school_class" type="text" value="${esc(student.school_class || '')}">
    <label for="prior">আগে কায়দা বা কুরআন পড়েছে কি?</label>
    <input id="prior" name="prior_qaida" type="text">
    <label for="level">বর্তমানে পড়ার অবস্থা</label>
    <input id="level" name="reading_level" type="text">
    <label for="comment">মন্তব্য (ঐচ্ছিক)</label>
    <textarea id="comment" name="comment" rows="2"></textarea>
    <button class="btn" type="submit">ভর্তির আবেদন জমা দিন</button>
  </form>`;
  return layout({ title: 'ভর্তির ফর্ম', user, isAdmin, body, supportWhatsapp });
}

function paymentPage({ student, course, msg, user, isAdmin, supportWhatsapp, feeNote }) {
  const body = `
  ${pager('/dashboard', 'পেছনে', '', '')}
  <h2 style="color:var(--deep)">ফি জমা দিন</h2>
  <p>শিক্ষার্থী : <strong>${esc(student.name)}</strong> | কোর্স : <strong>${esc(course.title)}</strong></p>
  <div class="banner">${esc(feeNote || 'মাসিক ফি ১,০০০ টাকা। ফ্রি কোর্সের শিক্ষার্থীদের জন্য প্রথম ৩ মাস মাসে ৮০০ টাকা। কোনো ভর্তি ফি নেই।')}<br>টাকা পাঠান এই নম্বরে : <strong>01736580123</strong> (বিকাশ / নগদ / রকেট)</div>
  ${msgHtml(msg)}
  <form class="site-form" method="post" action="/payment/${student.id}/${course.id}">
    <label for="method">পেমেন্টের মাধ্যম</label>
    <select id="method" name="method" required>
      <option value="বিকাশ">বিকাশ</option>
      <option value="নগদ">নগদ</option>
      <option value="রকেট">রকেট</option>
    </select>
    <label for="amount">টাকার পরিমাণ</label>
    <input id="amount" name="amount" type="number" min="1" required placeholder="৮০০ বা ১০০০">
    <label for="sender">যে নম্বর থেকে পাঠিয়েছেন</label>
    <input id="sender" name="sender_number" type="tel" required placeholder="01XXXXXXXXX">
    <label for="trx">TrxID</label>
    <input id="trx" name="trx_id" type="text" required>
    <button class="btn" type="submit">পেমেন্ট জমা দিন</button>
    <p class="small-note">একটি TrxID একবারই ব্যবহার করা যাবে। যাচাই শেষে ভর্তি চালু হবে এবং ড্যাশবোর্ডে কোর্সের WhatsApp গ্রুপের লিংক দেখা যাবে।</p>
  </form>`;
  return layout({ title: 'ফি জমা দিন', user, isAdmin, body, supportWhatsapp });
}

function classroomPage({ student, course, modules, user, isAdmin, supportWhatsapp }) {
  const mods = modules.length
    ? modules
        .map((m) => {
          const lessons = m.lessons
            .map((l) => {
              const done = l.completed ? '<span class="badge">সম্পন্ন</span>' : '';
              const started = !l.completed && l.position_seconds > 0 ? '<span class="badge gold">চলমান</span>' : '';
              return `<div class="card" style="text-align:left"><strong>${esc(l.title)}</strong> ${done} ${started}<br>
                <span class="small-note">${l.lesson_type === 'live' ? 'লাইভ ক্লাস' : 'ভিডিও পাঠ'}${l.class_date ? ' | ' + esc(prettyDateBn(l.class_date)) : ''}</span><br>
                <a class="btn small" href="/lesson/${student.id}/${l.id}" style="margin-top:8px">পাঠটি খুলুন</a></div>`;
            })
            .join('');
          return `<h3 style="color:var(--deep)">${esc(m.title)}</h3><div class="grid">${lessons || '<p class="small-note">এই অংশে এখনো পাঠ যোগ হয়নি।</p>'}</div>`;
        })
        .join('')
    : '<p class="small-note">এই কোর্সে এখনো কোনো পাঠ যোগ হয়নি।</p>';
  const body = `
  ${pager('/dashboard', 'পেছনে', '', '')}
  <h2 style="color:var(--deep)">ক্লাসরুম : ${esc(course.title)}</h2>
  <p>শিক্ষার্থী : <strong>${esc(student.name)}</strong></p>
  ${mods}`;
  return layout({ title: 'ক্লাসরুম', user, isAdmin, body, supportWhatsapp });
}

function lessonPage({ student, course, lesson, videoId, user, isAdmin, supportWhatsapp }) {
  const joinBtn = lesson.meet_link
    ? `<p><a class="btn gold" href="${esc(lesson.meet_link)}" target="_blank" rel="noopener">লাইভ ক্লাসে যোগ দিন</a></p>`
    : '';
  const pdfBtn = lesson.pdf_url
    ? `<p><a class="btn light-btn" href="${esc(lesson.pdf_url)}" target="_blank" rel="noopener">PDF নোট দেখুন</a></p>`
    : '';
  const videoBlock = videoId
    ? `<div class="video-wrap"><div id="player"></div></div>
       <p class="small-note">ভিডিও যেখানে থামাবেন, পরে ঠিক সেখান থেকেই শুরু হবে। এই একই পাঠে লাইভ ক্লাসের রেকর্ডিংও পাওয়া যায়।</p>
       <p><button class="btn" id="completeBtn" type="button">${lesson.completed ? 'পাঠ সম্পন্ন হয়েছে' : 'পাঠ সম্পন্ন হিসেবে রাখুন'}</button></p>`
    : '<p class="small-note">এই পাঠে এখনো ভিডিও যোগ হয়নি।</p>';
  const script = videoId
    ? `<script>
var tag=document.createElement('script');tag.src='https://www.youtube.com/iframe_api';document.head.appendChild(tag);
var player=null,saveTimer=null;
function onYouTubeIframeAPIReady(){
  player=new YT.Player('player',{videoId:'${videoId}',playerVars:{rel:0,start:${Number(lesson.position_seconds) || 0}},events:{onStateChange:onState}});
}
function savePos(done){
  if(!player||typeof player.getCurrentTime!=='function')return;
  var t=Math.floor(player.getCurrentTime());
  fetch('/api/progress',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({student_id:${student.id},lesson_id:${lesson.id},position_seconds:t,completed:!!done})}).catch(function(){});
}
function onState(e){
  if(e.data===YT.PlayerState.PLAYING){saveTimer=setInterval(function(){savePos(false)},10000);}
  else{clearInterval(saveTimer);if(e.data===YT.PlayerState.PAUSED)savePos(false);if(e.data===YT.PlayerState.ENDED)savePos(true);}
}
var cb=document.getElementById('completeBtn');
if(cb){cb.addEventListener('click',function(){savePos(true);cb.textContent='পাঠ সম্পন্ন হয়েছে';});}
window.addEventListener('beforeunload',function(){savePos(false);});
</script>`
    : '';
  const body = `
  ${pager(`/classroom/${student.id}`, 'পেছনে', '', '')}
  <h2 style="color:var(--deep)">${esc(lesson.title)}</h2>
  <p class="small-note">${esc(course.title)} | শিক্ষার্থী : ${esc(student.name)}${lesson.class_date ? ' | তারিখ : ' + esc(prettyDateBn(lesson.class_date)) : ''}</p>
  ${joinBtn}
  ${videoBlock}
  ${pdfBtn}
  ${script}`;
  return layout({ title: lesson.title, user, isAdmin, body, supportWhatsapp });
}

// Arabi Bondhu crown with the academy bee badge, drawn as inline SVG so
// no extra image file is needed. The bee itself comes from the logo and
// has no eyes or face, per the academy logo rule.
function crownHtml() {
  return `<div class="crown-wrap" aria-hidden="true">
    <svg viewBox="0 0 120 72" role="img" aria-label="আরবি বন্ধুর মুকুট">
      <path d="M8 62 L4 22 L34 42 L60 8 L86 42 L116 22 L112 62 Z" fill="#D9A441" stroke="#A87A24" stroke-width="3" stroke-linejoin="round"/>
      <rect x="8" y="60" width="104" height="9" rx="4" fill="#C2912F" stroke="#A87A24" stroke-width="2"/>
      <circle cx="4" cy="18" r="6" fill="#F3DFAE" stroke="#A87A24" stroke-width="2"/>
      <circle cx="60" cy="8" r="7" fill="#0E7C7B" stroke="#A87A24" stroke-width="2"/>
      <circle cx="116" cy="18" r="6" fill="#F3DFAE" stroke="#A87A24" stroke-width="2"/>
    </svg>
    <span class="crown-badge"><img src="/logo.png" alt=""></span>
  </div>`;
}

const RANK_BN = { 1: 'প্রথম স্থান', 2: 'দ্বিতীয় স্থান', 3: 'তৃতীয় স্থান' };

function podiumCard(row, ownIds) {
  const courseLine = row.course_title ? `<div class="pcourse">${esc(row.course_title)}</div>` : '';
  const own = ownIds.includes(row.student_id) ? '<div class="pcourse">আপনার সন্তান</div>' : '';
  if (row.rank === 1) {
    return `<div class="podium-card podium-1">
      ${crownHtml()}
      <div><span class="rank-badge">${toBn(1)}</span></div>
      <div class="pname">${esc(row.name)}</div>
      ${courseLine}${own}
      <div class="ppoints">${toBn(row.points)} পয়েন্ট</div>
      <div><span class="badge gold">${RANK_BN[1]}</span></div>
    </div>`;
  }
  const cls = row.rank === 2 ? 'podium-2' : 'podium-3';
  return `<div class="podium-card ${cls}">
    <div><span class="rank-badge">${toBn(row.rank)}</span></div>
    <div class="pname">${esc(row.name)}</div>
    ${courseLine}${own}
    <div class="ppoints">${toBn(row.points)} পয়েন্ট</div>
    <div><span class="badge">${RANK_BN[row.rank]}</span></div>
  </div>`;
}

function pointsBoardPage({ data, filter, user, isAdmin, supportWhatsapp }) {
  const filters = [
    ['all', 'ওভারঅল'],
    ['1', 'কোর্স ১ : প্রথম পাঠ'],
    ['2', 'কোর্স ২ : সাবলীল পাঠ'],
    ['3', 'কোর্স ৩ : খতম পাঠ'],
  ];
  const filterHtml = filters
    .map(
      ([key, label]) =>
        `<a class="filter-btn ${filter === key ? 'active' : ''}" href="/points-board?filter=${key}">${label}</a>`
    )
    .join('');
  const podiumRows = data.rows.filter((r) => r.rank <= 3);
  const restRows = data.rows.filter((r) => r.rank > 3);
  // Podium order on wide screens: 2nd, 1st, 3rd. Joint ranks keep every
  // student at their tier, nobody is dropped for a tie.
  const ordered = [
    ...podiumRows.filter((r) => r.rank === 2),
    ...podiumRows.filter((r) => r.rank === 1),
    ...podiumRows.filter((r) => r.rank === 3),
  ];
  const podiumHtml = ordered.length
    ? `<div class="podium">${ordered.map((r) => podiumCard(r, data.ownIds)).join('')}</div>`
    : '<p class="small-note">এই মাসে এখনো কোনো পয়েন্ট দেওয়া হয়নি।</p>';
  const restHtml = restRows.length
    ? `<div class="board-list">${restRows
        .map(
          (r) => `<div class="board-row ${data.ownIds.includes(r.student_id) ? 'own' : ''}">
            <span class="brank">${toBn(r.rank)}</span>
            <span class="bname">${esc(r.name)}${r.course_title ? `<br><span class="small-note">${esc(r.course_title)}</span>` : ''}${data.ownIds.includes(r.student_id) ? '<br><span class="small-note">আপনার সন্তান</span>' : ''}</span>
            <span class="bpoints">${toBn(r.points)} পয়েন্ট</span>
          </div>`
        )
        .join('')}</div>`
    : '';
  const own = data.ownRanks.length
    ? data.ownRanks
        .map(
          (r) =>
            `<p><strong>${esc(r.studentName)}</strong> : ${esc(courseById(r.course) ? courseById(r.course).title : '')} এ ${toBn(r.rank)} নম্বর স্থান, এই মাসে ${toBn(r.points)} পয়েন্ট</p>`
        )
        .join('')
    : '<p class="small-note">আপনার সন্তানদের এই মাসের স্থান এখানে দেখা যাবে।</p>';
  const filterTitle =
    filter === 'all'
      ? 'ওভারঅল মধু পয়েন্ট বোর্ড'
      : `${courseById(Number(filter)) ? courseById(Number(filter)).title : ''} এর মধু পয়েন্ট বোর্ড`;
  const body = `
  ${pager('/dashboard', 'পেছনে', '/', 'হোম')}
  <section class="board-hero">
    <img src="/logo.png" alt="আরবি বন্ধু একাডেমি">
    <h2>মধু পয়েন্ট বোর্ড</h2>
    <p>${esc(filterTitle)}</p>
    <p>${esc(data.monthLabel)} মাসের মধু পয়েন্টের হিসাব</p>
  </section>
  <div class="filter-row">${filterHtml}</div>
  ${podiumHtml}
  ${restHtml}
  <section class="section"><h2>আপনার সন্তানদের অবস্থান</h2>${own}</section>`;
  return layout({ title: 'মধু পয়েন্ট বোর্ড', user, isAdmin, body, supportWhatsapp });
}

const KIND_BN = {
  daily: 'দৈনিক পড়া',
  absence: 'অনুপস্থিত',
  test: 'মাসিক পরীক্ষা',
  exam: 'পরীক্ষা',
  adab: 'আদব ও আখলাক',
  bonus: 'বোনাস',
};

function guardianPointsPage({ student, data, user, isAdmin, supportWhatsapp }) {
  const b = data.breakdown;
  const maxBar = Math.max(10, ...data.entries.map((e) => Number(e.points) || 0));
  const chart = data.entries.length
    ? `<div class="bar-chart">${[...data.entries]
        .reverse()
        .map((e) => {
          const pts = Number(e.points) || 0;
          const h = Math.max(4, Math.round((pts / maxBar) * 96));
          const cls = e.kind === 'absence' ? 'bar absent' : e.kind === 'test' || e.kind === 'exam' ? 'bar exam' : 'bar';
          const label = e.class_no ? `ক্লাস ${toBn(e.class_no)}` : esc(prettyDateBn(e.entry_date));
          return `<div class="bar-col"><div class="${cls}" style="height:${h}px"></div><div class="bar-label">${toBn(pts)}<br>${label}</div></div>`;
        })
        .join('')}</div>
      <p class="small-note">টিল বার দৈনিক পড়া, সোনালি বার পরীক্ষা, লালচে বার অনুপস্থিত দিন।</p>`
    : '<p class="small-note">এই মাসে এখনো কোনো পয়েন্টের হিসাব নেই।</p>';
  const history = data.entries.length
    ? `<div class="history-list">${data.entries
        .map((e) => {
          const cls = e.kind === 'absence' ? 'history-row absent' : e.kind === 'test' || e.kind === 'exam' ? 'history-row exam' : 'history-row';
          const maxLine =
            e.max_points !== null && e.max_points !== undefined
              ? ` | সর্বোচ্চ ছিল ${toBn(e.max_points)}${Number(e.lost_points) > 0 ? `, হারিয়েছে ${toBn(e.lost_points)}` : ''}`
              : '';
          return `<div class="${cls}">
            <span class="hpoints">${toBn(e.points)} পয়েন্ট</span>
            <strong>${esc(prettyDateBn(e.entry_date))}</strong>${e.class_no ? ` | ক্লাস ${toBn(e.class_no)}` : ''}${e.course ? ` | ${esc(courseById(e.course) ? courseById(e.course).title : '')}` : ''}<br>
            ${esc(KIND_BN[e.kind] || e.kind || '')}${maxLine}${e.reason ? `<br>${esc(e.reason)}` : ''}
          </div>`;
        })
        .join('')}</div>`
    : '';
  const prevLink = data.prevMonth
    ? `<a class="btn small light-btn" href="/dashboard/points/${student.id}?month=${data.prevMonth}">&larr; আগের মাস</a>`
    : '';
  const nextLink = data.nextMonth
    ? `<a class="btn small light-btn" href="/dashboard/points/${student.id}?month=${data.nextMonth}">পরের মাস &rarr;</a>`
    : '';
  const body = `
  ${pager('/dashboard', 'পেছনে', '/points-board', 'মধু পয়েন্ট বোর্ড')}
  <section class="board-hero">
    <img src="/logo.png" alt="আরবি বন্ধু একাডেমি">
    <h2>মধু পয়েন্টের হিসাব</h2>
    <p><strong>${esc(student.name)}</strong>${data.courseTitle ? ` | ${esc(data.courseTitle)}` : ''}</p>
    <p>সর্বমোট : <strong>${toBn(data.total)} পয়েন্ট</strong>${data.rank ? ` | এই মাসে কোর্সে ${toBn(data.rank)} নম্বর স্থান` : ''}</p>
  </section>
  <div class="month-nav">${prevLink}<strong>${esc(data.monthLabel)}</strong>${nextLink}</div>
  <div class="points-summary">
    <div class="card"><h3>এই মাসের মোট</h3><p class="big">${toBn(b.total)}</p><p>পয়েন্ট</p></div>
    <div class="card"><h3>উপস্থিতি ও পড়া থেকে</h3><p class="big">${toBn(b.daily)}</p><p>পয়েন্ট</p></div>
    <div class="card"><h3>অনুপস্থিতিতে হারিয়েছে</h3><p class="big">${toBn(b.lost)}</p><p>পয়েন্ট</p></div>
    <div class="card"><h3>পরীক্ষা থেকে</h3><p class="big">${toBn(b.exam)}</p><p>পয়েন্ট</p></div>
    <div class="card"><h3>আদব ও বোনাস থেকে</h3><p class="big">${toBn(b.adab)}</p><p>পয়েন্ট</p></div>
  </div>
  <section class="section"><h2>মাসের ছবি</h2>${chart}</section>
  <section class="section"><h2>প্রতিটি ক্লাসের হিসাব</h2>${history || '<p class="small-note">এই মাসে কোনো হিসাব নেই।</p>'}</section>`;
  return layout({ title: 'মধু পয়েন্টের হিসাব', user, isAdmin, body, supportWhatsapp });
}

module.exports = {
  dashboardPage,
  admissionPage,
  paymentPage,
  classroomPage,
  lessonPage,
  pointsBoardPage,
  guardianPointsPage,
};
