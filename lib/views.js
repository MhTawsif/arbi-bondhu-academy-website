'use strict';

const { esc, toBn, prettyDateBn, WEEKDAY_BN } = require('./util');
const { COURSES, WHY_US, FEEDBACKS, FAQS } = require('./courses');

const CSS = `
:root{
  --teal:#0E7C7B; --deep:#095E5C; --gold:#D9A441; --ink:#20302B; --light:#F7F3E9;
  --card:#FFFDF6; --line:#E4DCC6;
}
*{box-sizing:border-box}
body{margin:0;font-family:'Noto Serif Bengali',serif;background:var(--light);color:var(--ink);text-align:center}
a{color:var(--deep)}
img.logo{max-width:170px;height:auto}
header.topbar{position:sticky;top:0;z-index:50;background:var(--deep);padding:8px 10px;box-shadow:0 2px 8px rgba(0,0,0,.18)}
.topbar-row{display:flex;align-items:center;justify-content:space-between;max-width:1080px;margin:0 auto;gap:8px}
.btn{display:inline-block;background:var(--teal);color:#fff;border:none;border-radius:10px;padding:10px 18px;font-family:inherit;font-size:16px;cursor:pointer;text-decoration:none;line-height:1.35}
.btn:hover{background:var(--deep)}
.btn.gold{background:var(--gold);color:var(--ink)}
.btn.gold:hover{background:#c2912f}
.btn.light-btn{background:#fff;color:var(--deep);border:2px solid var(--gold)}
.btn.small{padding:6px 12px;font-size:14px;border-radius:8px}
.btn.danger{background:#B3402E}
.btn:disabled{opacity:.55;cursor:not-allowed}
.brand{color:#fff;font-weight:700;font-size:19px;text-decoration:none;display:flex;align-items:center;gap:8px}
.brand img{height:42px;width:auto;background:#fff;border-radius:50%;padding:2px}
.menu-panel{display:none;max-width:1080px;margin:8px auto 0;background:#fff;border-radius:12px;padding:10px}
.menu-panel.open{display:block}
.menu-panel a{display:block;padding:10px;border-bottom:1px solid var(--line);color:var(--ink);text-decoration:none;font-size:16px}
.menu-panel a:last-child{border-bottom:none}
main{max-width:1080px;margin:0 auto;padding:18px 14px 30px}
.hero{background:linear-gradient(160deg,var(--teal),var(--deep));color:#fff;border-radius:18px;padding:28px 16px 24px;margin-bottom:18px}
.hero h1{margin:8px 0 6px;font-size:30px}
.hero p{margin:4px auto;max-width:640px;line-height:1.7}
.today-bar{background:#fff;border:2px solid var(--gold);border-radius:12px;padding:10px 14px;margin:0 auto 18px;max-width:640px;font-size:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin:14px 0}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 14px;box-shadow:0 1px 4px rgba(32,48,43,.06)}
.card h3{margin:4px 0 8px;color:var(--deep)}
.card p{line-height:1.65;margin:6px 0}
.card ul{text-align:left;display:inline-block;margin:6px auto;line-height:1.8;padding-left:20px}
.section{margin:30px 0}
.section h2{color:var(--deep);margin-bottom:6px;font-size:24px}
.section .sub{color:#5A6B62;margin-top:0}
.announce{background:#FFF6DE;border:2px solid var(--gold);border-radius:14px;padding:14px 16px;margin:12px auto;max-width:760px}
.announce h3{margin:2px 0 6px;color:var(--deep)}
.announce p{margin:4px 0;line-height:1.65;white-space:pre-line}
.fee{font-size:19px;color:var(--deep);font-weight:700}
.stars{color:var(--gold);font-size:17px;letter-spacing:2px}
details.faq{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 16px;margin:10px auto;max-width:760px;text-align:left}
details.faq summary{cursor:pointer;font-weight:700;color:var(--deep);font-size:16px}
details.faq p{line-height:1.7;margin:8px 0 2px}
form.site-form{max-width:520px;margin:0 auto;text-align:left;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
form.site-form label{display:block;margin:12px 0 4px;font-weight:700;color:var(--deep)}
form.site-form input,form.site-form select,form.site-form textarea{width:100%;padding:10px;border:1px solid #C9BFA3;border-radius:8px;font-family:inherit;font-size:15px;background:#fff}
form.site-form .btn{width:100%;margin-top:16px}
.msg{max-width:640px;margin:12px auto;padding:12px 16px;border-radius:10px;line-height:1.6}
.msg.err{background:#FBE9E4;border:1px solid #D89A8A;color:#7C2A1A}
.msg.ok{background:#E6F3EC;border:1px solid #8FC3A6;color:#14532D}
.banner{background:#FFF6DE;border:2px solid var(--gold);border-radius:12px;padding:12px 16px;max-width:760px;margin:12px auto;line-height:1.65}
.pager{display:flex;justify-content:space-between;max-width:1080px;margin:0 auto 8px;gap:8px}
.pager .spacer{flex:1}
table.admin-table{width:100%;border-collapse:collapse;background:#fff;font-size:14px}
table.admin-table th,table.admin-table td{border:1px solid var(--line);padding:7px 8px;vertical-align:top}
table.admin-table th{background:var(--light);color:var(--deep)}
.align-start{text-align:left}
.admin-wrap{text-align:left;max-width:1080px;margin:0 auto}
.admin-wrap h2,.admin-wrap h3{color:var(--deep)}
.admin-nav{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-start;margin:10px 0 18px}
.inline-form{display:inline}
.inline-form input,.inline-form select{padding:6px;border:1px solid #C9BFA3;border-radius:6px;font-family:inherit;font-size:14px}
.progress-outer{background:#EDE6D2;border-radius:999px;height:14px;overflow:hidden;max-width:340px;margin:8px auto}
.progress-inner{background:var(--teal);height:100%}
.badge{display:inline-block;background:var(--teal);color:#fff;border-radius:999px;padding:2px 10px;font-size:13px;margin:2px}
.badge.gold{background:var(--gold);color:var(--ink)}
.badge.grey{background:#8A978F}
.notif{background:#fff;border:1px solid var(--line);border-left:5px solid var(--gold);border-radius:10px;padding:10px 14px;margin:8px auto;max-width:680px;text-align:left;line-height:1.6}
.notif.read{opacity:.65;border-left-color:#C9BFA3}
footer.site-footer{background:var(--deep);color:#EDEBE2;padding:26px 14px 30px;margin-top:34px}
footer.site-footer a{color:#F3DFAE}
footer.site-footer .links{margin:8px 0;line-height:2}
.video-wrap{position:relative;max-width:760px;margin:0 auto;aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden}
.video-wrap iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.small-note{font-size:14px;color:#5A6B62;line-height:1.6}
.skip-link{position:absolute;left:-9999px;top:0;background:#fff;color:var(--deep);padding:10px 16px;z-index:100;border-radius:0 0 10px 0}
.skip-link:focus{left:0}
:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.board-hero{background:linear-gradient(160deg,var(--teal),var(--deep));color:#fff;border:3px solid var(--gold);border-radius:18px;padding:22px 16px 18px;margin-bottom:16px}
.board-hero img{width:74px;height:74px;object-fit:contain;background:#fff;border-radius:50%;padding:5px}
.board-hero h2{margin:8px 0 4px;font-size:28px;color:#fff}
.board-hero p{margin:2px auto;line-height:1.65}
.filter-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:14px 0 20px}
.filter-btn{display:inline-block;background:#fff;color:var(--deep);border:2px solid var(--gold);border-radius:999px;padding:8px 16px;text-decoration:none;font-size:15px;font-weight:600}
.filter-btn.active{background:var(--gold);color:var(--ink)}
.podium{display:grid;grid-template-columns:1fr 1.25fr 1fr;gap:12px;align-items:end;max-width:860px;margin:8px auto 6px}
.podium-card{background:var(--card);border-radius:16px;padding:18px 10px 14px;box-shadow:0 2px 8px rgba(32,48,43,.10)}
.podium-card .rank-badge{display:inline-block;border-radius:50%;width:38px;height:38px;line-height:38px;font-weight:700;font-size:18px;color:#fff;background:var(--teal)}
.podium-card .pname{font-weight:700;line-height:1.5;margin:8px 2px 2px;overflow-wrap:anywhere}
.podium-card .ppoints{color:var(--deep);font-weight:700}
.podium-card .pcourse{font-size:13px;color:#5A6B62;line-height:1.5}
.podium-1{background:linear-gradient(170deg,var(--deep),var(--teal));color:#fff;border:3px solid var(--gold);box-shadow:0 0 0 3px #F3DFAE,0 8px 22px rgba(217,164,65,.45);padding-top:14px;padding-bottom:34px}
.podium-1 .pname{font-size:21px}
.podium-1 .ppoints{color:#F3DFAE;font-size:26px}
.podium-1 .pcourse{color:#EDEBE2}
.podium-1 .rank-badge{background:var(--gold);color:var(--ink);width:44px;height:44px;line-height:44px;font-size:20px}
.podium-2{border:2px solid #B9C2BC;padding-bottom:24px}
.podium-2 .pname{font-size:18px}
.podium-2 .ppoints{font-size:21px}
.podium-2 .rank-badge{background:#7E8C83}
.podium-3{border:2px solid #D8B48A;padding-bottom:16px}
.podium-3 .pname{font-size:17px}
.podium-3 .ppoints{font-size:19px}
.podium-3 .rank-badge{background:#B07B3F}
.crown-wrap{position:relative;width:104px;margin:0 auto 2px}
.crown-wrap svg{display:block;width:104px;height:auto}
.crown-badge{position:absolute;left:50%;bottom:2px;transform:translateX(-50%);width:40px;height:40px;background:#fff;border:2px solid var(--gold);border-radius:50%;padding:3px}
.crown-badge img{width:100%;height:100%;object-fit:contain;border-radius:50%}
.board-list{max-width:760px;margin:16px auto;text-align:left}
.board-row{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin:8px 0}
.board-row.own{border:2px solid var(--gold);background:#FFF6DE}
.board-row .brank{flex:0 0 40px;height:40px;line-height:40px;text-align:center;border-radius:50%;background:var(--light);color:var(--deep);font-weight:700}
.board-row .bname{flex:1;font-weight:700;line-height:1.5;overflow-wrap:anywhere}
.board-row .bname .small-note{font-weight:400}
.board-row .bpoints{font-weight:700;color:var(--deep);white-space:nowrap}
.points-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:14px 0}
.points-summary .card .big{font-size:26px;font-weight:700;color:var(--deep);margin:4px 0}
.month-nav{display:flex;justify-content:center;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0}
.bar-chart{display:flex;align-items:flex-end;gap:5px;justify-content:center;min-height:120px;padding:12px 6px 4px;overflow-x:auto}
.bar-col{flex:0 0 30px;text-align:center}
.bar{margin:0 auto;width:22px;background:var(--teal);border-radius:5px 5px 0 0;min-height:4px}
.bar.absent{background:#C96A52}
.bar.exam{background:var(--gold)}
.bar-label{font-size:12px;color:#5A6B62;margin-top:4px;line-height:1.35}
.history-list{max-width:760px;margin:12px auto;text-align:left}
.history-row{background:#fff;border:1px solid var(--line);border-left:5px solid var(--teal);border-radius:10px;padding:10px 14px;margin:8px 0;line-height:1.65}
.history-row.absent{border-left-color:#C96A52}
.history-row.exam{border-left-color:var(--gold)}
.history-row .hpoints{float:right;font-weight:700;color:var(--deep)}
@media (max-width:640px){
  .podium{grid-template-columns:1fr 1fr}
  .podium-1{grid-column:1 / -1;order:-1;padding-bottom:22px}
  .podium-2,.podium-3{padding-bottom:14px}
  .board-hero h2{font-size:24px}
}
@media (max-width:560px){.hero h1{font-size:24px}.brand span{display:none}}
`;

function layout({ title, user, isAdmin, body, supportWhatsapp, canonicalPath, extraHead }) {
  const wa = supportWhatsapp || '01410150384';
  const waLink = 'https://wa.me/880' + wa.replace(/^0/, '');
  const accountBtn = isAdmin
    ? '<a class="btn gold" href="/admin">অ্যাডমিন প্যানেল</a>'
    : user
      ? '<a class="btn gold" href="/dashboard">ড্যাশবোর্ড</a>'
      : '<a class="btn gold" href="/login">লগইন</a>';
  return `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | আরবি বন্ধু একাডেমি</title>
<meta name="description" content="আরবি বন্ধু একাডেমি : শিশুদের জন্য অনলাইনে লাইভ কুরআন ও আরবি শিক্ষা। কায়দা থেকে শুরু করে পুরো কুরআন খতম পর্যন্ত তিনটি কোর্স, মাসিক ফি ১,০০০ টাকা, কোনো ভর্তি ফি নেই।">
<meta name="theme-color" content="#095E5C">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="apple-touch-icon" href="/favicon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="আরবি বন্ধু">
<meta property="og:type" content="website">
<meta property="og:site_name" content="আরবি বন্ধু একাডেমি">
<meta property="og:title" content="${esc(title)} | আরবি বন্ধু একাডেমি">
<meta property="og:description" content="শিশুদের জন্য অনলাইনে লাইভ কুরআন ও আরবি শিক্ষা : কায়দা থেকে পুরো কুরআন খতম পর্যন্ত। মাসিক ফি ১,০০০ টাকা, কোনো ভর্তি ফি নেই।">
<meta property="og:url" content="https://arbibondhu.com${canonicalPath || '/'}">
<meta property="og:image" content="https://arbibondhu.com/logo.png">
${canonicalPath ? `<link rel="canonical" href="https://arbibondhu.com${canonicalPath}">` : ''}
${extraHead || ''}
<script type="application/ld+json">{"@context":"https://schema.org","@type":"EducationalOrganization","name":"আরবি বন্ধু একাডেমি","alternateName":"Arabi Bondhu Academy","url":"https://arbibondhu.com/","logo":"https://arbibondhu.com/logo.png","description":"শিশুদের জন্য অনলাইনে লাইভ কুরআন ও আরবি শিক্ষা : কায়দা থেকে শুরু করে পুরো কুরআন খতম পর্যন্ত তিনটি কোর্স।"}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+Bengali:wght@400;600;700&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body>
<a class="skip-link" href="#main">মূল অংশে যান</a>
<header class="topbar">
  <div class="topbar-row">
    <a class="btn light-btn" href="/">হোম</a>
    <a class="brand" href="/"><img src="/logo.png" alt="আরবি বন্ধু একাডেমি"><span>আরবি বন্ধু একাডেমি</span></a>
    <span style="display:flex;gap:8px;align-items:center">
      ${accountBtn}
      <button class="btn light-btn" type="button" id="menuBtn" aria-label="মেনু" aria-expanded="false" aria-controls="menuPanel">&#9776;</button>
    </span>
  </div>
  <nav class="menu-panel" id="menuPanel">
    <a href="/">হোম</a>
    <a href="/#courses">কোর্সসমূহ</a>
    <a href="/course/1">কোর্স ১ : প্রথম পাঠ (কায়দা)</a>
    <a href="/course/2">কোর্স ২ : সাবলীল পাঠ (রিডিং)</a>
    <a href="/course/3">কোর্স ৩ : খতম পাঠ (নাজেরা)</a>
    <a href="/#dashboard">অভিভাবক ড্যাশবোর্ড</a>
    <a href="/#steps">ভর্তির ধাপ</a>
    <a href="/#feedback">অভিভাবকদের মতামত</a>
    <a href="/#faq">সাধারণ জিজ্ঞাসা</a>
    <a href="/points-board">মধু পয়েন্ট বোর্ড</a>
    ${user || isAdmin ? '<a href="/dashboard">ড্যাশবোর্ড</a>' : '<a href="/register">রেজিস্ট্রেশন</a><a href="/login">লগইন</a>'}
    ${user || isAdmin ? '<a href="/logout">লগআউট</a>' : ''}
    <a href="${waLink}" target="_blank" rel="noopener">WhatsApp সাপোর্ট</a>
  </nav>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <img src="/logo-dark.png" alt="আরবি বন্ধু একাডেমি" style="max-width:130px;height:auto">
  <div style="font-weight:700;font-size:18px;margin-top:6px">আরবি বন্ধু একাডেমি</div>
  <div class="links">
    <a href="/course/1">কোর্স ১ প্রথম পাঠ (কায়দা)</a> |
    <a href="/course/2">কোর্স ২ সাবলীল পাঠ (রিডিং)</a> |
    <a href="/course/3">কোর্স ৩ খতম পাঠ (নাজেরা)</a>
  </div>
  <div>সাপোর্ট WhatsApp : <a href="${waLink}" target="_blank" rel="noopener">${esc(toBn(wa))}</a></div>
  <div style="margin-top:6px">মাসিক ফি ১,০০০ টাকা, কোনো ভর্তি ফি নেই।</div>
</footer>
<script>
var menuBtn=document.getElementById('menuBtn');
menuBtn.addEventListener('click',function(){
  var panel=document.getElementById('menuPanel');
  var open=panel.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded',open?'true':'false');
});
</script>
</body>
</html>`;
}

function pager(backHref, backLabel, nextHref, nextLabel) {
  const back = backHref
    ? `<a class="btn light-btn" href="${backHref}">&larr; ${esc(backLabel || 'পেছনে')}</a>`
    : '<span></span>';
  const next = nextHref
    ? `<a class="btn light-btn" href="${nextHref}">${esc(nextLabel || 'পরেরটি')} &rarr;</a>`
    : '<span></span>';
  return `<div class="pager">${back}<span class="spacer"></span>${next}</div>`;
}

function msgHtml(msg) {
  if (!msg) return '';
  const cls = msg.type === 'ok' ? 'ok' : 'err';
  return `<div class="msg ${cls}">${esc(msg.text)}</div>`;
}

function courseCard(c) {
  return `<div class="card">
    <h3>${esc(c.title)}</h3>
    <p><strong>${esc(c.tagline)}</strong></p>
    <p>সময় : ${esc(c.classTime)}</p>
    <p>মেয়াদ : ${esc(c.durationLabel)}</p>
    <p class="fee">মাসিক ফি ১,০০০ টাকা</p>
    <p class="small-note">ফ্রি কোর্সের শিক্ষার্থীদের জন্য প্রথম ৩ মাস ৮০০ টাকা</p>
    <p><a class="btn" href="/course/${c.id}">কোর্সের বিবরণ দেখুন</a></p>
  </div>`;
}

function homePage({ today, announcements, user, isAdmin, supportWhatsapp }) {
  const todayLine = `আজ ${prettyDateBn(today.ymd)}, ${WEEKDAY_BN[today.weekday]}`;
  const classLine = today.isClass
    ? 'আজ ক্লাস আছে (রবিবার থেকে বৃহস্পতিবার ক্লাস হয়)।'
    : 'আজ সাপ্তাহিক ছুটি, ক্লাস নেই (শুক্র ও শনি ছুটি)।';
  const announceHtml = (announcements || [])
    .map(
      (a) => `<div class="announce"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p></div>`
    )
    .join('');
  const body = `
  <section class="hero">
    <img class="logo" src="/logo.png" alt="আরবি বন্ধু একাডেমি" style="background:#fff;border-radius:50%;padding:6px">
    <h1>আরবি বন্ধু একাডেমি</h1>
    <p>শিশুদের জন্য অনলাইনে কুরআন ও আরবি শিক্ষা : কায়দা থেকে শুরু করে পুরো কুরআন খতম পর্যন্ত, ধাপে ধাপে যত্নে শেখানো হয়।</p>
    <p style="margin-top:14px">
      <a class="btn gold" href="/register">ভর্তির জন্য রেজিস্ট্রেশন করুন</a>
      <a class="btn light-btn" href="#courses">কোর্স দেখুন</a>
    </p>
  </section>
  <div class="today-bar"><strong>${esc(todayLine)}</strong><br>${esc(classLine)}</div>
  ${announceHtml}
  <section class="section" id="courses">
    <h2>আমাদের কোর্সসমূহ</h2>
    <p class="sub">প্রতিটি কোর্সে সপ্তাহে ৫ দিন ক্লাস, রবিবার থেকে বৃহস্পতিবার।</p>
    <div class="grid">${COURSES.map(courseCard).join('')}</div>
  </section>
  <section class="section" id="chooser">
    <h2>কোন কোর্সটি আপনার শিশুর জন্য</h2>
    <div class="grid">
      ${COURSES.map(
        (c) => `<div class="card"><h3>${esc(c.whoFor)}</h3><p>তার জন্য : <strong>${esc(c.title)}</strong></p><p>সময় : ${esc(c.classTimeShort)} | মেয়াদ : ${esc(c.durationLabel)}</p><p><a class="btn small" href="/course/${c.id}">বিস্তারিত</a></p></div>`
      ).join('')}
    </div>
  </section>
  <section class="section" id="why">
    <h2>কেন আরবি বন্ধু একাডেমি</h2>
    <div class="grid">
      ${WHY_US.map((w) => `<div class="card"><h3>${esc(w)}</h3></div>`).join('')}
    </div>
  </section>
  <section class="section" id="dashboard">
    <h2>অভিভাবক ড্যাশবোর্ডে যা যা দেখতে পাবেন</h2>
    <p class="sub">একটাই অ্যাকাউন্টে সন্তানের পড়ার সব খবর, যেকোনো সময় নিজে দেখে নিতে পারবেন।</p>
    <div class="grid">
      <div class="card"><h3>পড়ার অগ্রগতি</h3><p>কোন কোর্সে কতটুকু পড়া এগিয়েছে, শতাংশে দেখা যাবে।</p></div>
      <div class="card"><h3>মধু পয়েন্ট</h3><p>প্রতিদিনের ক্লাসের পয়েন্ট, এই মাসের ও মোট হিসাব একসাথে।</p></div>
      <div class="card"><h3>শিক্ষকের নোট</h3><p>ক্লাস শেষে শিক্ষকের নোট ও মতামত সরাসরি ড্যাশবোর্ডে পাবেন।</p></div>
      <div class="card"><h3>পরের ক্লাসের সময়</h3><p>আজকের বা পরের ক্লাস কবে, কখন, ড্যাশবোর্ডেই দেখা যাবে।</p></div>
      <div class="card"><h3>ক্লাসরুম ও নোট</h3><p>কোর্সের ক্লাসরুম, পাঠের PDF নোট আর রেকর্ডিং এক জায়গায়।</p></div>
      <div class="card"><h3>মাসের সারসংক্ষেপ</h3><p>এই মাসে কয়দিন ক্লাসে উপস্থিত ছিল, পয়েন্ট কোথা থেকে এলো, এক কার্ডেই দেখা যাবে।</p></div>
    </div>
  </section>
  <section class="section" id="steps">
    <h2>ভর্তির ধাপ</h2>
    <div class="grid">
      <div class="card"><h3>ধাপ ১</h3><p>ইমেইল ও পাসওয়ার্ড দিয়ে রেজিস্ট্রেশন করুন।</p></div>
      <div class="card"><h3>ধাপ ২</h3><p>ড্যাশবোর্ডে সন্তানের প্রোফাইল যোগ করে ভর্তির ফর্ম পূরণ করুন।</p></div>
      <div class="card"><h3>ধাপ ৩</h3><p>বিকাশ, নগদ বা রকেটে মাসিক ফি পাঠিয়ে প্রেরকের নম্বর ও TrxID জমা দিন।</p></div>
      <div class="card"><h3>ধাপ ৪</h3><p>যাচাই শেষে ভর্তি চালু হবে, ড্যাশবোর্ডে কোর্সের WhatsApp গ্রুপের লিংক পাবেন।</p></div>
    </div>
    <p class="small-note">মাসিক ফি ১,০০০ টাকা; ফ্রি কোর্সের শিক্ষার্থীদের জন্য প্রথম ৩ মাস ৮০০ টাকা করে। এটি ভর্তি ফি নয়, মাসের ফি। কোনো ভর্তি ফি নেই।</p>
  </section>
  <section class="section" id="feedback">
    <h2>অভিভাবকদের মতামত</h2>
    <p class="sub">যেসব অভিভাবকের সন্তান এখানে পড়ছে, তাদের নিজের অভিজ্ঞতার কথা।</p>
    <div class="grid">
      ${FEEDBACKS.map(
        (f) => `<div class="card"><div class="stars">${f.rating === '৫' ? '★★★★★' : '★★★★☆'}<span> ${esc(f.rating)} / ৫</span></div><p>${esc(f.text)}</p><p><strong>${esc(f.name)}</strong><br><span class="small-note">${esc(f.area)}</span></p></div>`
      ).join('')}
    </div>
  </section>
  <section class="section" id="faq">
    <h2>সাধারণ জিজ্ঞাসা</h2>
    ${FAQS.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}
  </section>`;
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  const extraHead = `<script type="application/ld+json">${JSON.stringify(faqLd).replace(/</g, '\\u003c')}</script>`;
  return layout({ title: 'হোম', user, isAdmin, body, supportWhatsapp, canonicalPath: '/', extraHead });
}

function coursePage({ course, user, isAdmin, supportWhatsapp }) {
  const prev = course.id > 1 ? `/course/${course.id - 1}` : '/';
  const next = course.id < 3 ? `/course/${course.id + 1}` : '/#steps';
  const body = `
  ${pager(prev, 'পেছনে', next, 'পরেরটি')}
  <section class="hero">
    <h1>${esc(course.title)}</h1>
    <p>${esc(course.tagline)}</p>
  </section>
  <div class="card" style="max-width:760px;margin:0 auto">
    <p style="line-height:1.8">${esc(course.description)}</p>
    <p>ক্লাসের সময় : <strong>${esc(course.classTime)}</strong></p>
    <p>মেয়াদ : <strong>${esc(course.durationLabel)}</strong></p>
    <p>ক্লাসের দিন : রবিবার থেকে বৃহস্পতিবার</p>
    <p class="fee">মাসিক ফি ১,০০০ টাকা</p>
    <p>ফ্রি কোর্সের শিক্ষার্থীদের জন্য প্রথম ৩ মাস মাসে ৮০০ টাকা; দ্বিতীয় সন্তানের জন্য ৮০০ টাকা। কোনো ভর্তি ফি নেই।</p>
    <h3>এই কোর্সে যা যা আছে</h3>
    <ul>${course.includes.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
    <p style="margin-top:14px"><a class="btn gold" href="/register">ভর্তির জন্য রেজিস্ট্রেশন করুন</a></p>
  </div>`;
  return layout({ title: course.title, user, isAdmin, body, supportWhatsapp, canonicalPath: `/course/${course.id}` });
}

function loginPage({ msg, user, isAdmin, supportWhatsapp, email }) {
  const wa = supportWhatsapp || '01410150384';
  const waLink = 'https://wa.me/880' + wa.replace(/^0/, '');
  const body = `
  ${pager('/', 'পেছনে', '/register', 'রেজিস্ট্রেশন')}
  <h2 style="color:var(--deep)">লগইন</h2>
  ${msgHtml(msg)}
  <form class="site-form" method="post" action="/login">
    <label for="email">ইমেইল</label>
    <input id="email" name="email" type="email" required autocomplete="email" value="${esc(email || '')}">
    <label for="password">পাসওয়ার্ড</label>
    <input id="password" name="password" type="password" required autocomplete="current-password">
    <button class="btn" type="submit">লগইন করুন</button>
    <p class="small-note" style="text-align:center;margin-top:12px">অ্যাকাউন্ট নেই? <a href="/register">রেজিস্ট্রেশন করুন</a></p>
    <p class="small-note" style="text-align:center">পাসওয়ার্ড ভুলে গেলে <a href="${waLink}" target="_blank" rel="noopener">WhatsApp সাপোর্টে</a> যোগাযোগ করুন, আমরা নতুন পাসওয়ার্ড সেট করে দেব।</p>
  </form>`;
  return layout({ title: 'লগইন', user, isAdmin, body, supportWhatsapp });
}

function registerPage({ msg, user, isAdmin, supportWhatsapp, values }) {
  const v = values || {};
  const body = `
  ${pager('/', 'পেছনে', '/login', 'লগইন')}
  <h2 style="color:var(--deep)">রেজিস্ট্রেশন</h2>
  <p class="small-note" style="max-width:520px;margin:0 auto">অভিভাবকের অ্যাকাউন্ট খুলুন। রেজিস্ট্রেশনের সঙ্গে সঙ্গে আপনার অ্যাকাউন্ট আইডি তৈরি হয়ে যাবে। মোবাইল নম্বর পরে ড্যাশবোর্ড থেকেও যোগ করা যাবে।</p>
  ${msgHtml(msg)}
  <form class="site-form" method="post" action="/register">
    <label for="name">অভিভাবকের নাম</label>
    <input id="name" name="name" type="text" required value="${esc(v.name || '')}">
    <label for="email">ইমেইল</label>
    <input id="email" name="email" type="email" required autocomplete="email" value="${esc(v.email || '')}">
    <label for="mobile">মোবাইল নম্বর (ঐচ্ছিক)</label>
    <input id="mobile" name="mobile" type="tel" placeholder="01XXXXXXXXX" value="${esc(v.mobile || '')}">
    <label for="password">পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</label>
    <input id="password" name="password" type="password" required minlength="6" autocomplete="new-password">
    <label for="password2">পাসওয়ার্ড আবার লিখুন</label>
    <input id="password2" name="password2" type="password" required minlength="6" autocomplete="new-password">
    <button class="btn" type="submit">অ্যাকাউন্ট খুলুন</button>
    <p class="small-note" style="text-align:center;margin-top:12px">আগে থেকেই অ্যাকাউন্ট আছে? <a href="/login">লগইন করুন</a></p>
  </form>`;
  return layout({ title: 'রেজিস্ট্রেশন', user, isAdmin, body, supportWhatsapp });
}

module.exports = { layout, pager, msgHtml, homePage, coursePage, loginPage, registerPage, CSS };
