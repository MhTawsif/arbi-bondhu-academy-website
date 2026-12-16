'use strict';

const { layout, msgHtml } = require('./views');
const { esc, toBn, prettyDateBn, dhakaYmdOf } = require('./util');

const ENROLL_STATUS_BN = { active: 'চালু আছে', pending: 'অপেক্ষমাণ' };
const { COURSES, courseById } = require('./courses');

function adminNav(active) {
  const items = [
    ['/admin', 'পেমেন্ট যাচাই'],
    ['/admin/families', 'পরিবার ও শিক্ষার্থী'],
    ['/admin/points', 'মধু পয়েন্ট'],
    ['/admin/content', 'পাঠ ও মডিউল'],
    ['/admin/announcements', 'ঘোষণা'],
    ['/admin/settings', 'সেটিংস'],
  ];
  return `<div class="admin-nav">${items
    .map(
      ([href, label]) =>
        `<a class="btn small ${href === active ? 'gold' : 'light-btn'}" href="${href}">${label}</a>`
    )
    .join('')}</div>`;
}

function wrap(title, active, inner, msg) {
  const body = `<div class="admin-wrap">
    <h2>অ্যাডমিন প্যানেল</h2>
    ${adminNav(active)}
    ${msgHtml(msg)}
    ${inner}
    <p style="margin-top:24px"><a href="/dashboard">ড্যাশবোর্ড</a> | <a href="/logout">লগআউট</a></p>
  </div>`;
  return layout({ title, user: null, isAdmin: true, body, supportWhatsapp: '' });
}

function paymentsPage({ payments, msg }) {
  const rows = payments.length
    ? payments
        .map((p) => {
          const actions =
            p.status === 'pending'
              ? `<form class="inline-form" method="post" action="/admin/payments/${p.id}/approve"><button class="btn small" type="submit">অনুমোদন</button></form>
                 <form class="inline-form" method="post" action="/admin/payments/${p.id}/reject"><button class="btn small danger" type="submit">বাতিল</button></form>`
              : esc(p.status === 'approved' ? 'অনুমোদিত' : 'বাতিল হয়েছে');
          return `<tr>
            <td>${esc(prettyDateBn(dhakaYmdOf(p.created_at)))}</td>
            <td>${esc(p.student_name)}<br><span class="small-note">${esc(p.guardian_email || '')}</span></td>
            <td>${esc(courseById(p.course) ? courseById(p.course).title : p.course)}</td>
            <td>${esc(p.method)}</td>
            <td>${esc(p.sender_number)}</td>
            <td>${esc(p.trx_id)}</td>
            <td>${toBn(p.amount)} টাকা</td>
            <td>${actions}</td>
          </tr>`;
        })
        .join('')
    : '<tr><td colspan="8">কোনো পেমেন্ট নেই।</td></tr>';
  const inner = `<h3>পেমেন্ট যাচাই</h3>
  <p class="small-note">অনুমোদন দিলে শিক্ষার্থীর ভর্তি এক মাসের জন্য চালু বা বাড়ানো হবে।</p>
  <div style="overflow-x:auto"><table class="admin-table">
    <tr><th>তারিখ</th><th>শিক্ষার্থী</th><th>কোর্স</th><th>মাধ্যম</th><th>প্রেরকের নম্বর</th><th>TrxID</th><th>পরিমাণ</th><th>পদক্ষেপ</th></tr>
    ${rows}
  </table></div>`;
  return wrap('অ্যাডমিন : পেমেন্ট', '/admin', inner, msg);
}

function familiesPage({ families, msg }) {
  const blocks = families
    .map((g) => {
      const kids = g.children
        .map((s) => {
          const enr = s.enrollments
            .map(
              (e) =>
                `${esc(courseById(e.course) ? courseById(e.course).title : e.course)} : ${esc(ENROLL_STATUS_BN[e.status] || e.status)}${e.ends_on ? ' (' + esc(prettyDateBn(e.ends_on)) + ' পর্যন্ত)' : ''}`
            )
            .join('<br>');
          return `<tr>
            <td><strong>${esc(s.name)}</strong><br><span class="small-note">শিক্ষার্থী আইডি : ${esc(s.student_code)}${s.age ? ' | বয়স ' + toBn(s.age) : ''}</span></td>
            <td>${enr || 'কোনো ভর্তি নেই'}</td>
            <td>${toBn(s.points_total)} পয়েন্ট</td>
            <td>
              <form class="inline-form" method="post" action="/admin/enroll">
                <input type="hidden" name="student_id" value="${s.id}">
                <select name="course">${COURSES.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select>
                <input type="number" name="months" value="1" min="1" max="24" style="width:60px">
                <button class="btn small" type="submit">ভর্তি করুন</button>
              </form>
              <form class="inline-form" method="post" action="/admin/delete-child" onsubmit="return confirm('এই শিক্ষার্থীর সব তথ্য মুছে যাবে। নিশ্চিত তো?')">
                <input type="hidden" name="student_id" value="${s.id}">
                <button class="btn small danger" type="submit">মুছুন</button>
              </form>
            </td>
          </tr>`;
        })
        .join('');
      return `<h3>${esc(g.name || '')} <span class="small-note">(${esc(g.email)}${g.mobile ? ' | ' + esc(g.mobile) : ''} | অ্যাকাউন্ট আইডি : ${esc(g.account_code)})</span></h3>
      <div style="overflow-x:auto"><table class="admin-table">
        <tr><th>শিক্ষার্থী</th><th>ভর্তি</th><th>মোট পয়েন্ট</th><th>পদক্ষেপ</th></tr>
        ${kids || '<tr><td colspan="4">কোনো সন্তান যোগ হয়নি।</td></tr>'}
      </table></div>
      <form method="post" action="/admin/delete-guardian" onsubmit="return confirm('এই অভিভাবকের অ্যাকাউন্ট ও সব তথ্য মুছে যাবে। নিশ্চিত তো?')" style="margin:6px 0 20px">
        <input type="hidden" name="guardian_id" value="${g.id}">
        <button class="btn small danger" type="submit">এই অভিভাবকের অ্যাকাউন্ট মুছুন</button>
      </form>`;
    })
    .join('');
  return wrap('অ্যাডমিন : পরিবার', '/admin/families', blocks || '<p>কোনো পরিবার নেই।</p>', msg);
}

function pointsPage({ students, today, msg, recentEntries }) {
  const studentOptions = students
    .map((s) => `<option value="${s.id}">${esc(s.name)} (${esc(s.student_code)})</option>`)
    .join('');
  const dailyRows = COURSES.map((c) => {
    const inCourse = students.filter((s) => s.active_courses.includes(c.id));
    if (!inCourse.length) return '';
    const rows = inCourse
      .map(
        (s) => `<tr>
          <td>${esc(s.name)} <span class="small-note">(${esc(s.student_code)})</span></td>
          <td><input type="number" name="points_${s.id}" min="0" max="10" value="10" style="width:70px"></td>
          <td><label><input type="checkbox" name="absent_${s.id}" value="1"> অনুপস্থিত</label></td>
          <td><input type="text" name="feedback_${s.id}" placeholder="মতামত" style="width:100%"></td>
        </tr>`
      )
      .join('');
    return `<h3>${esc(c.title)} : দৈনিক পয়েন্ট</h3>
    <form method="post" action="/admin/points/daily">
      <input type="hidden" name="course" value="${c.id}">
      <label>তারিখ : <input type="date" name="entry_date" value="${today}"></label>
      <label>ক্লাস নম্বর : <input type="number" name="class_no" min="1" style="width:80px" placeholder="যেমন ১১"></label>
      <p class="small-note">একই তারিখে একই কোর্সের দৈনিক পয়েন্ট দুইবার সংরক্ষণ হবে না। ভুল হলে নিচের সাম্প্রতিক তালিকা থেকে সংশোধন করুন।</p>
      <div style="overflow-x:auto"><table class="admin-table">
        <tr><th>শিক্ষার্থী</th><th>পয়েন্ট (০ থেকে ১০)</th><th>অনুপস্থিত</th><th>মতামত</th></tr>
        ${rows}
      </table></div>
      <p><button class="btn" type="submit">এই কোর্সের পয়েন্ট সংরক্ষণ করুন</button></p>
    </form>`;
  }).join('');
  const inner = `
  <h3>একক পয়েন্ট দিন</h3>
  <form class="site-form" style="margin:0" method="post" action="/admin/points/award">
    <label>শিক্ষার্থী</label>
    <select name="student_id" required>${studentOptions}</select>
    <label>তারিখ</label>
    <input type="date" name="entry_date" value="${today}" required>
    <label>পয়েন্ট (দৈনিক সর্বোচ্চ ১০; মাসিক পরীক্ষার নম্বর আলাদা ধারায়)</label>
    <input type="number" name="points" required>
    <label>ধারা</label>
    <select name="kind">
      <option value="daily">দৈনিক পড়া</option>
      <option value="test">মাসিক পরীক্ষা</option>
      <option value="exam">পরীক্ষা</option>
      <option value="adab">আদব ও আখলাক</option>
      <option value="bonus">বোনাস</option>
      <option value="absence">অনুপস্থিতি (০)</option>
    </select>
    <label>কোর্স</label>
    <select name="course">
      <option value="">কোর্স বেছে নিন (ঐচ্ছিক)</option>
      ${COURSES.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}
    </select>
    <label>ক্লাস নম্বর (ঐচ্ছিক)</label>
    <input type="number" name="class_no" min="1">
    <label>সর্বোচ্চ নম্বর (দৈনিক ১০, পরীক্ষায় পূর্ণ নম্বর; আদব ও বোনাসে খালি রাখুন)</label>
    <input type="number" name="max_points" min="0">
    <label>কারণ বা মতামত</label>
    <input type="text" name="reason">
    <button class="btn" type="submit">পয়েন্ট দিন</button>
  </form>
  <h3 style="margin-top:28px">শিক্ষকের নোট বা মতামত দিন</h3>
  <form class="site-form" style="margin:0" method="post" action="/admin/notes">
    <label>শিক্ষার্থী</label>
    <select name="student_id" required>${studentOptions}</select>
    <label>ধরন</label>
    <select name="kind">
      <option value="note">ক্লাসের নোট</option>
      <option value="feedback">মতামত বা অগ্রগতি প্রতিবেদন</option>
    </select>
    <label>লেখা</label>
    <textarea name="body" rows="3" required></textarea>
    <button class="btn" type="submit">নোট পাঠান</button>
  </form>
  <div style="margin-top:28px">${dailyRows || '<p>সক্রিয় ভর্তি আছে এমন কোনো শিক্ষার্থী নেই।</p>'}</div>
  <h3 style="margin-top:28px">সাম্প্রতিক পয়েন্টের হিসাব ও সংশোধন</h3>
  <p class="small-note">ভুল পয়েন্ট বসলে এখান থেকে সংশোধন বা মুছে ফেলা যাবে। সংশোধনের কারণ লিখে রাখা হবে এবং অভিভাবককে বার্তা যাবে।</p>
  <div style="overflow-x:auto"><table class="admin-table">
    <tr><th>তারিখ</th><th>শিক্ষার্থী</th><th>ক্লাস</th><th>ধারা</th><th>পয়েন্ট</th><th>সর্বোচ্চ</th><th>কারণ</th><th>সংশোধন</th></tr>
    ${(recentEntries || []).length ? recentEntries.map((e) => `<tr>
      <td>${esc(prettyDateBn(e.entry_date))}</td>
      <td>${esc(e.student_name)}</td>
      <td>${e.class_no ? toBn(e.class_no) : ''}${e.course ? '<br><span class="small-note">' + esc(courseById(e.course) ? courseById(e.course).title : '') + '</span>' : ''}</td>
      <td>${esc(e.kind)}</td>
      <td>${toBn(e.points)}</td>
      <td>${e.max_points !== null && e.max_points !== undefined ? toBn(e.max_points) : ''}</td>
      <td>${esc(e.reason || '')}${e.corrected_note ? '<br><span class="small-note">সংশোধন : ' + esc(e.corrected_note) + '</span>' : ''}</td>
      <td>
        <form class="inline-form" method="post" action="/admin/points/${e.id}/correct">
          <input type="number" name="points" value="${e.points}" style="width:64px" required>
          <input type="text" name="reason" value="${esc(e.reason || '')}" placeholder="কারণ" style="width:130px">
          <input type="text" name="corrected_note" placeholder="সংশোধনের কারণ" style="width:130px" required>
          <button class="btn small" type="submit">সংশোধন করুন</button>
        </form>
        <form class="inline-form" method="post" action="/admin/points/${e.id}/delete" onsubmit="return confirm('এই পয়েন্টের হিসাব মুছে যাবে। নিশ্চিত তো?')">
          <button class="btn small danger" type="submit">মুছুন</button>
        </form>
      </td>
    </tr>`).join('') : '<tr><td colspan="8">এখনো কোনো পয়েন্টের হিসাব নেই।</td></tr>'}
  </table></div>`;
  return wrap('অ্যাডমিন : মধু পয়েন্ট', '/admin/points', inner, msg);
}

function contentPage({ modules, msg }) {
  const courseBlocks = COURSES.map((c) => {
    const mods = modules.filter((m) => m.course === c.id);
    const modHtml = mods
      .map((m) => {
        const lessons = m.lessons
          .map(
            (l) => `<tr>
              <td>${esc(l.title)}<br><span class="small-note">${l.lesson_type === 'live' ? 'লাইভ' : 'ভিডিও'}${l.class_date ? ' | ' + esc(prettyDateBn(l.class_date)) : ''}</span></td>
              <td style="word-break:break-all">${esc(l.youtube_url || '')}</td>
              <td style="word-break:break-all">${esc(l.meet_link || '')}</td>
              <td style="word-break:break-all">${esc(l.pdf_url || '')}</td>
              <td>
                <form class="inline-form" method="post" action="/admin/lessons/delete" onsubmit="return confirm('পাঠটি মুছে যাবে। নিশ্চিত তো?')">
                  <input type="hidden" name="lesson_id" value="${l.id}">
                  <button class="btn small danger" type="submit">মুছুন</button>
                </form>
              </td>
            </tr>`
          )
          .join('');
        return `<h4>${esc(m.title)}
          <form class="inline-form" method="post" action="/admin/modules/delete" onsubmit="return confirm('মডিউল ও এর সব পাঠ মুছে যাবে। নিশ্চিত তো?')">
            <input type="hidden" name="module_id" value="${m.id}">
            <button class="btn small danger" type="submit">মডিউল মুছুন</button>
          </form></h4>
        <div style="overflow-x:auto"><table class="admin-table">
          <tr><th>পাঠ</th><th>YouTube লিংক</th><th>লাইভ Join লিংক</th><th>PDF লিংক</th><th></th></tr>
          ${lessons || '<tr><td colspan="5">কোনো পাঠ নেই।</td></tr>'}
        </table></div>
        <form class="site-form" style="margin:10px 0 24px" method="post" action="/admin/lessons">
          <input type="hidden" name="module_id" value="${m.id}">
          <label>পাঠের শিরোনাম</label>
          <input type="text" name="title" required>
          <label>ধরন</label>
          <select name="lesson_type"><option value="video">ভিডিও (রেকর্ডিং)</option><option value="live">লাইভ ক্লাস</option></select>
          <label>YouTube Unlisted লিংক</label>
          <input type="text" name="youtube_url">
          <label>লাইভ ক্লাসের Join লিংক (Google Meet)</label>
          <input type="text" name="meet_link">
          <label>PDF নোটের লিংক</label>
          <input type="text" name="pdf_url">
          <label>ক্লাসের তারিখ</label>
          <input type="date" name="class_date">
          <button class="btn" type="submit">পাঠ যোগ করুন</button>
        </form>`;
      })
      .join('');
    return `<h3>${esc(c.title)}</h3>
    <form class="inline-form" method="post" action="/admin/modules" style="display:block;margin-bottom:10px">
      <input type="hidden" name="course" value="${c.id}">
      <input type="text" name="title" placeholder="নতুন মডিউলের নাম" required>
      <button class="btn small" type="submit">মডিউল যোগ করুন</button>
    </form>
    ${modHtml || '<p class="small-note">এখনো কোনো মডিউল নেই।</p>'}`;
  }).join('');
  return wrap('অ্যাডমিন : পাঠ ও মডিউল', '/admin/content', courseBlocks, msg);
}

function announcementsPage({ announcements, today, msg }) {
  const statusOf = (a) => {
    if (!a.is_active) return 'বন্ধ আছে';
    const start = String(a.start_date).slice(0, 10);
    const end = a.end_date ? String(a.end_date).slice(0, 10) : start;
    if (today < start) return 'আসন্ন';
    if (today > end) return 'মেয়াদ শেষ';
    return 'চলমান';
  };
  const rows = announcements.length
    ? announcements
        .map(
          (a) => `<tr>
            <td><strong>${esc(a.title)}</strong><br>${esc(a.body)}</td>
            <td>${esc(prettyDateBn(a.start_date))}</td>
            <td>${a.end_date ? esc(prettyDateBn(a.end_date)) : 'শুধু ওই এক দিন'}</td>
            <td>${esc(statusOf(a))}</td>
            <td>
              <form class="inline-form" method="post" action="/admin/announcements/toggle">
                <input type="hidden" name="id" value="${a.id}">
                <button class="btn small light-btn" type="submit">${a.is_active ? 'বন্ধ করুন' : 'চালু করুন'}</button>
              </form>
              <form class="inline-form" method="post" action="/admin/announcements/delete" onsubmit="return confirm('ঘোষণাটি মুছে যাবে। নিশ্চিত তো?')">
                <input type="hidden" name="id" value="${a.id}">
                <button class="btn small danger" type="submit">মুছুন</button>
              </form>
            </td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="5">কোনো ঘোষণা নেই।</td></tr>';
  const inner = `<h3>নতুন ঘোষণা</h3>
  <form class="site-form" style="margin:0" method="post" action="/admin/announcements">
    <label>শিরোনাম</label>
    <input type="text" name="title" required>
    <label>বিস্তারিত</label>
    <textarea name="body" rows="3"></textarea>
    <label>শুরুর তারিখ</label>
    <input type="date" name="start_date" value="${today}" required>
    <label>শেষ তারিখ (খালি রাখলে শুধু শুরুর দিনই দেখাবে)</label>
    <input type="date" name="end_date">
    <button class="btn" type="submit">ঘোষণা প্রকাশ করুন</button>
  </form>
  <h3 style="margin-top:26px">সব ঘোষণা</h3>
  <div style="overflow-x:auto"><table class="admin-table">
    <tr><th>ঘোষণা</th><th>শুরু</th><th>শেষ</th><th>অবস্থা</th><th>পদক্ষেপ</th></tr>
    ${rows}
  </table></div>`;
  return wrap('অ্যাডমিন : ঘোষণা', '/admin/announcements', inner, msg);
}

function settingsPage({ settings, msg }) {
  const inner = `<h3>সেটিংস</h3>
  <form class="site-form" style="margin:0" method="post" action="/admin/settings">
    <label>কোর্স ১ এর WhatsApp গ্রুপ লিংক</label>
    <input type="text" name="group_link_1" value="${esc(settings.group_link_1 || '')}">
    <label>কোর্স ২ এর WhatsApp গ্রুপ লিংক</label>
    <input type="text" name="group_link_2" value="${esc(settings.group_link_2 || '')}">
    <label>কোর্স ৩ এর WhatsApp গ্রুপ লিংক</label>
    <input type="text" name="group_link_3" value="${esc(settings.group_link_3 || '')}">
    <label>ফি সংক্রান্ত লেখা (পেমেন্ট পেজে দেখাবে)</label>
    <textarea name="fee_note" rows="3">${esc(settings.fee_note || '')}</textarea>
    <label>সাপোর্ট WhatsApp নম্বর</label>
    <input type="text" name="support_whatsapp" value="${esc(settings.support_whatsapp || '')}">
    <button class="btn" type="submit">সংরক্ষণ করুন</button>
  </form>`;
  return wrap('অ্যাডমিন : সেটিংস', '/admin/settings', inner, msg);
}

module.exports = {
  paymentsPage,
  familiesPage,
  pointsPage,
  contentPage,
  announcementsPage,
  settingsPage,
};
