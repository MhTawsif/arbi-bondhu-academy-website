'use strict';

const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');

const db = require('./lib/db');
const { pool } = db;
const util = require('./lib/util');
const { dhakaToday, isClassDay, currentMonthKey, monthKeyOf, youtubeId, MONTH_BN, toBn } = util;
const { courseById } = require('./lib/courses');
const views = require('./lib/views');
const viewsUser = require('./lib/views-user');
const viewsAdmin = require('./lib/views-admin');

const app = express();
// Behind Netlify's proxy the real client IP arrives in X-Forwarded-For;
// trusting it keeps the login rate limiter keyed to the actual visitor.
app.set('trust proxy', true);
app.disable('x-powered-by');
// Baseline security headers on every response (pages, static files, errors).
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
// Static assets are only logos, favicons and robots.txt; a week of browser
// caching keeps repeat visits fast without hiding content updates.
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

// ---------- session helpers ----------
function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

async function attachSession(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const token = cookies.aba_session;
    req.sessionToken = token || null;
    req.session = token ? await db.getSession(token) : null;
    req.guardian = null;
    if (req.session && req.session.guardian_id) {
      const r = await pool.query('SELECT * FROM guardians WHERE id = $1', [req.session.guardian_id]);
      req.guardian = r.rows[0] || null;
    }
    next();
  } catch (err) {
    next(err);
  }
}
app.use(attachSession);

function setSessionCookie(res, token) {
  const req = res.req;
  const isHttps =
    (req && req.headers && req.headers['x-forwarded-proto'] === 'https') ||
    (req && req.protocol === 'https');
  res.setHeader(
    'Set-Cookie',
    `aba_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 3600}${isHttps ? '; Secure' : ''}`
  );
}

function requireLogin(req, res, next) {
  if (req.session && req.session.is_admin) return next();
  if (!req.guardian) return res.redirect('/login');
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session || !req.session.is_admin) return res.redirect('/login');
  next();
}

async function supportWhatsapp() {
  return db.getSetting('support_whatsapp');
}

function flash(req) {
  const m = req.query.msg;
  if (!m) return null;
  return { type: req.query.t === 'ok' ? 'ok' : 'err', text: m };
}

function redirectMsg(res, base, text, ok) {
  const sep = base.includes('?') ? '&' : '?';
  res.redirect(`${base}${sep}msg=${encodeURIComponent(text)}&t=${ok ? 'ok' : 'err'}`);
}

// Branded error page (site design) instead of bare plain text.
async function sendBrandedError(req, res, status, heading, text) {
  let wa = '';
  try {
    wa = await supportWhatsapp();
  } catch (e) {
    wa = '';
  }
  res
    .status(status)
    .send(
      views.layout({
        title: heading,
        user: req.guardian || null,
        isAdmin: !!(req.session && req.session.is_admin),
        body: `<h2 style="color:var(--deep)">${heading}</h2><p>${text}</p><p><a class="btn" href="/">হোমে যান</a></p>`,
        supportWhatsapp: wa,
      })
    );
}

function send404(req, res) {
  return sendBrandedError(req, res, 404, 'পেজটি পাওয়া যায়নি', 'আপনি যে পেজটি খুঁজছেন তা নেই বা সরানো হয়েছে।');
}

// ---------- login rate limiting ----------
const loginAttempts = new Map();
function loginRateLimited(key) {
  const now = Date.now();
  const rec = loginAttempts.get(key);
  if (!rec) return false;
  if (now > rec.resetAt) {
    loginAttempts.delete(key);
    return false;
  }
  return rec.count >= 10;
}
function recordLoginFailure(key) {
  const now = Date.now();
  const rec = loginAttempts.get(key) || { count: 0, resetAt: now + 15 * 60 * 1000 };
  rec.count += 1;
  loginAttempts.set(key, rec);
}

// ---------- public pages ----------
app.get('/', async (req, res, next) => {
  try {
    const t = dhakaToday();
    const today = { ...t, isClass: isClassDay(t.weekday) };
    const ann = await pool.query(
      `SELECT * FROM announcements
       WHERE is_active = true
         AND start_date <= $1::date
         AND ((end_date IS NULL AND start_date = $1::date) OR (end_date IS NOT NULL AND end_date >= $1::date))
       ORDER BY start_date DESC, id DESC`,
      [t.ymd]
    );
    res.send(
      views.homePage({
        today,
        announcements: ann.rows,
        user: req.guardian,
        isAdmin: !!(req.session && req.session.is_admin),
        supportWhatsapp: await supportWhatsapp(),
      })
    );
  } catch (err) {
    next(err);
  }
});

app.get('/course/:id', async (req, res, next) => {
  try {
    const course = courseById(req.params.id);
    if (!course) return send404(req, res);
    res.send(
      views.coursePage({
        course,
        user: req.guardian,
        isAdmin: !!(req.session && req.session.is_admin),
        supportWhatsapp: await supportWhatsapp(),
      })
    );
  } catch (err) {
    next(err);
  }
});

// ---------- auth ----------
app.get('/register', (req, res) => {
  if (req.guardian) return res.redirect('/dashboard');
  res.send(views.registerPage({ msg: flash(req), user: null, isAdmin: false }));
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

app.post('/register', async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const mobile = (req.body.mobile || '').trim() || null;
    const password = req.body.password || '';
    const password2 = req.body.password2 || '';
    const values = { name, email, mobile: mobile || '' };
    const fail = (text) =>
      res.send(
        views.registerPage({
          msg: { type: 'err', text },
          user: null,
          isAdmin: false,
          values,
        })
      );
    if (!name || !email || password.length < 6) {
      return fail('সব তথ্য ঠিকভাবে দিন। পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
    }
    if (!EMAIL_RE.test(email)) {
      return fail('সঠিক ইমেইল ঠিকানা দিন। ইমেইলে @ ও ডোমেইন থাকতে হবে, যেমন name@example.com।');
    }
    if (password !== password2) {
      return fail('দুটি পাসওয়ার্ড মেলেনি। দুইবার একই পাসওয়ার্ড লিখুন।');
    }
    const existing = await pool.query('SELECT id FROM guardians WHERE email = $1', [email]);
    if (existing.rows.length) {
      return fail('এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে। লগইন করুন।');
    }
    const accountCode = await db.nextPublicId('guardian');
    const hash = await bcrypt.hash(password, 10);
    const ins = await pool.query(
      'INSERT INTO guardians (account_code, name, email, mobile, password_hash) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [accountCode, name, email, mobile, hash]
    );
    const token = await db.createSession(ins.rows[0].id, false);
    setSessionCookie(res, token);
    res.redirect('/dashboard');
  } catch (err) {
    next(err);
  }
});

app.get('/login', (req, res) => {
  if (req.guardian) return res.redirect('/dashboard');
  if (req.session && req.session.is_admin) return res.redirect('/admin');
  res.send(views.loginPage({ msg: flash(req), user: null, isAdmin: false }));
});

app.post('/login', async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const key = `${req.ip}:${email}`;
    if (loginRateLimited(key)) {
      return res.send(
        views.loginPage({
          msg: { type: 'err', text: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।' },
          user: null,
          isAdmin: false,
          email,
        })
      );
    }
    // Admin login is seeded from environment variables.
    if (ADMIN_EMAIL && email === ADMIN_EMAIL && ADMIN_PASSWORD && password === ADMIN_PASSWORD) {
      const token = await db.createSession(null, true);
      setSessionCookie(res, token);
      return res.redirect('/admin');
    }
    const r = await pool.query('SELECT * FROM guardians WHERE email = $1', [email]);
    const g = r.rows[0];
    if (!g || !(await bcrypt.compare(password, g.password_hash))) {
      recordLoginFailure(key);
      return res.send(
        views.loginPage({
          msg: { type: 'err', text: 'ইমেইল বা পাসওয়ার্ড ঠিক হয়নি। আবার চেষ্টা করুন।' },
          user: null,
          isAdmin: false,
          email,
        })
      );
    }
    const token = await db.createSession(g.id, false);
    setSessionCookie(res, token);
    res.redirect('/dashboard');
  } catch (err) {
    next(err);
  }
});

app.get('/logout', async (req, res) => {
  await db.destroySession(req.sessionToken);
  res.setHeader('Set-Cookie', 'aba_session=; Path=/; HttpOnly; Max-Age=0');
  res.redirect('/');
});

// ---------- guardian helpers ----------
async function ownStudent(req, studentId) {
  if (req.session && req.session.is_admin) {
    const r = await pool.query('SELECT * FROM students WHERE id = $1', [studentId]);
    return r.rows[0] || null;
  }
  if (!req.guardian) return null;
  const r = await pool.query('SELECT * FROM students WHERE id = $1 AND guardian_id = $2', [
    studentId,
    req.guardian.id,
  ]);
  return r.rows[0] || null;
}

async function childDashboardData(student) {
  const sid = student.id;
  const month = currentMonthKey();
  const total = await pool.query(
    'SELECT COALESCE(SUM(points),0) AS s FROM points_ledger WHERE student_id = $1',
    [sid]
  );
  const monthSum = await pool.query(
    "SELECT COALESCE(SUM(points),0) AS s FROM points_ledger WHERE student_id = $1 AND to_char(entry_date, 'YYYY-MM') = $2",
    [sid, month]
  );
  // This month at a glance for the guardian dashboard summary card:
  // attendance from daily/absence entries, points split by kind.
  const monthAgg = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE kind IN ('daily', 'absence')) AS class_days,
       COUNT(*) FILTER (WHERE kind = 'daily') AS present_days,
       COALESCE(SUM(points) FILTER (WHERE kind = 'daily'), 0) AS daily_points,
       COALESCE(SUM(points) FILTER (WHERE kind IN ('test', 'exam')), 0) AS exam_points,
       COALESCE(SUM(points) FILTER (WHERE kind IN ('adab', 'bonus')), 0) AS adab_points,
       COALESCE(SUM(lost_points), 0) AS lost_points
     FROM points_ledger
     WHERE student_id = $1 AND to_char(entry_date, 'YYYY-MM') = $2`,
    [sid, month]
  );
  const agg = monthAgg.rows[0] || {};
  const recent = await pool.query(
    'SELECT * FROM points_ledger WHERE student_id = $1 ORDER BY entry_date DESC, id DESC LIMIT 5',
    [sid]
  );
  const notifs = await pool.query(
    'SELECT * FROM notifications WHERE student_id = $1 ORDER BY id DESC LIMIT 10',
    [sid]
  );
  const notes = await pool.query(
    'SELECT * FROM notes WHERE student_id = $1 ORDER BY id DESC LIMIT 10',
    [sid]
  );
  const enrRes = await pool.query('SELECT * FROM enrollments WHERE student_id = $1', [sid]);
  const enrollments = [];
  for (const e of enrRes.rows) {
    let progressPct = 0;
    let continueLessonId = null;
    if (e.status === 'active') {
      const tot = await pool.query(
        `SELECT COUNT(*) AS c FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course = $1`,
        [e.course]
      );
      const done = await pool.query(
        `SELECT COUNT(*) AS c FROM progress p JOIN lessons l ON l.id = p.lesson_id
         JOIN modules m ON m.id = l.module_id
         WHERE p.student_id = $1 AND m.course = $2 AND p.completed = true`,
        [sid, e.course]
      );
      const totalLessons = Number(tot.rows[0].c);
      progressPct = totalLessons ? Math.round((Number(done.rows[0].c) / totalLessons) * 100) : 0;
      const cont = await pool.query(
        `SELECT l.id FROM lessons l JOIN modules m ON m.id = l.module_id
         LEFT JOIN progress p ON p.lesson_id = l.id AND p.student_id = $1
         WHERE m.course = $2 AND COALESCE(p.completed, false) = false
         ORDER BY m.sort, m.id, l.sort, l.id LIMIT 1`,
        [sid, e.course]
      );
      continueLessonId = cont.rows[0] ? cont.rows[0].id : null;
    }
    enrollments.push({ ...e, progressPct, continueLessonId });
  }
  return {
    student,
    pointsTotal: Number(total.rows[0].s),
    pointsMonth: Number(monthSum.rows[0].s),
    monthSummary: {
      label: monthLabelOf(month),
      classDays: Number(agg.class_days) || 0,
      presentDays: Number(agg.present_days) || 0,
      dailyPoints: Number(agg.daily_points) || 0,
      examPoints: Number(agg.exam_points) || 0,
      adabPoints: Number(agg.adab_points) || 0,
      lostPoints: Number(agg.lost_points) || 0,
    },
    recentPoints: recent.rows,
    notifications: notifs.rows,
    notes: notes.rows,
    enrollments,
  };
}

// ---------- dashboard ----------
app.get('/dashboard', requireLogin, async (req, res, next) => {
  try {
    if (req.session.is_admin && !req.guardian) return res.redirect('/admin');
    const kids = await pool.query('SELECT * FROM students WHERE guardian_id = $1 ORDER BY id', [
      req.guardian.id,
    ]);
    const children = [];
    for (const s of kids.rows) children.push(await childDashboardData(s));
    const groupLinks = {
      1: await db.getSetting('group_link_1'),
      2: await db.getSetting('group_link_2'),
      3: await db.getSetting('group_link_3'),
    };
    res.send(
      viewsUser.dashboardPage({
        guardian: req.guardian,
        children,
        msg: flash(req),
        groupLinks,
        user: req.guardian,
        isAdmin: false,
        supportWhatsapp: await supportWhatsapp(),
      })
    );
  } catch (err) {
    next(err);
  }
});

app.post('/profile', requireLogin, async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    const mobile = (req.body.mobile || '').trim() || null;
    await pool.query('UPDATE guardians SET name = $1, mobile = $2 WHERE id = $3', [
      name || req.guardian.name,
      mobile,
      req.guardian.id,
    ]);
    redirectMsg(res, '/dashboard', 'প্রোফাইল সংরক্ষণ করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/children', requireLogin, async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    const ageNum = Number(req.body.age);
    const age = req.body.age && Number.isFinite(ageNum) ? ageNum : null;
    const schoolClass = (req.body.school_class || '').trim();
    if (!name) return redirectMsg(res, '/dashboard', 'সন্তানের নাম দিন।', false);
    const code = await db.nextPublicId('student');
    await pool.query(
      'INSERT INTO students (student_code, guardian_id, name, age, school_class) VALUES ($1, $2, $3, $4, $5)',
      [code, req.guardian.id, name, age, schoolClass]
    );
    redirectMsg(res, '/dashboard', 'সন্তান যোগ করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/dashboard/notifications/read', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.body.student_id));
    if (!student) return sendBrandedError(req, res, 403, 'অনুমতি নেই', 'এই কাজটি করার অনুমতি আপনার নেই।');
    await pool.query('UPDATE notifications SET is_read = true WHERE student_id = $1', [student.id]);
    res.redirect('/dashboard');
  } catch (err) {
    next(err);
  }
});

// ---------- admission and payment ----------
app.get('/admission/:studentId/:courseId', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.params.studentId));
    const course = courseById(req.params.courseId);
    if (!student || !course) return send404(req, res);
    res.send(
      viewsUser.admissionPage({
        student,
        course,
        guardian: req.guardian,
        msg: flash(req),
        user: req.guardian,
        isAdmin: false,
        supportWhatsapp: await supportWhatsapp(),
      })
    );
  } catch (err) {
    next(err);
  }
});

app.post('/admission/:studentId/:courseId', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.params.studentId));
    const course = courseById(req.params.courseId);
    if (!student || !course) return send404(req, res);
    if (!(req.body.guardian_name || '').trim() || !(req.body.whatsapp || '').trim()) {
      return redirectMsg(
        res,
        `/admission/${student.id}/${course.id}`,
        'অভিভাবকের নাম ও WhatsApp নম্বর অবশ্যই দিন।',
        false
      );
    }
    await pool.query(
      `INSERT INTO admission_forms (student_id, course, guardian_name, whatsapp, district_area, full_address, school_class, prior_qaida, reading_level, comment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        student.id,
        course.id,
        (req.body.guardian_name || '').trim(),
        (req.body.whatsapp || '').trim(),
        (req.body.district_area || '').trim(),
        (req.body.full_address || '').trim(),
        (req.body.school_class || '').trim(),
        (req.body.prior_qaida || '').trim(),
        (req.body.reading_level || '').trim(),
        (req.body.comment || '').trim(),
      ]
    );
    await pool.query(
      `INSERT INTO enrollments (student_id, course, status) VALUES ($1, $2, 'pending')
       ON CONFLICT (student_id, course) DO UPDATE SET status = CASE WHEN enrollments.status = 'active' THEN 'active' ELSE 'pending' END`,
      [student.id, course.id]
    );
    redirectMsg(
      res,
      `/payment/${student.id}/${course.id}`,
      'ভর্তির আবেদন জমা হয়েছে। এবার ফি জমা দিন।',
      true
    );
  } catch (err) {
    next(err);
  }
});

app.get('/payment/:studentId/:courseId', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.params.studentId));
    const course = courseById(req.params.courseId);
    if (!student || !course) return send404(req, res);
    res.send(
      viewsUser.paymentPage({
        student,
        course,
        msg: flash(req),
        user: req.guardian,
        isAdmin: false,
        supportWhatsapp: await supportWhatsapp(),
        feeNote: await db.getSetting('fee_note'),
      })
    );
  } catch (err) {
    next(err);
  }
});

app.post('/payment/:studentId/:courseId', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.params.studentId));
    const course = courseById(req.params.courseId);
    if (!student || !course) return send404(req, res);
    const method = (req.body.method || '').trim();
    const sender = (req.body.sender_number || '').trim();
    const trx = (req.body.trx_id || '').trim();
    const amount = Number(req.body.amount) || 0;
    if (!method || !sender || !trx || amount <= 0) {
      return redirectMsg(
        res,
        `/payment/${student.id}/${course.id}`,
        'সব তথ্য ঠিকভাবে দিন।',
        false
      );
    }
    const dup = await pool.query('SELECT id FROM payments WHERE trx_id = $1', [trx]);
    if (dup.rows.length) {
      return redirectMsg(
        res,
        `/payment/${student.id}/${course.id}`,
        'এই TrxID আগেই ব্যবহার করা হয়েছে। সঠিক TrxID দিন।',
        false
      );
    }
    await pool.query(
      `INSERT INTO enrollments (student_id, course, status) VALUES ($1, $2, 'pending')
       ON CONFLICT (student_id, course) DO UPDATE SET status = CASE WHEN enrollments.status = 'active' THEN 'active' ELSE 'pending' END`,
      [student.id, course.id]
    );
    await pool.query(
      'INSERT INTO payments (student_id, course, method, sender_number, trx_id, amount) VALUES ($1,$2,$3,$4,$5,$6)',
      [student.id, course.id, method, sender, trx, amount]
    );
    redirectMsg(
      res,
      '/dashboard',
      'পেমেন্ট জমা হয়েছে। যাচাই শেষে ভর্তি চালু হবে।',
      true
    );
  } catch (err) {
    if (err.code === '23505') {
      return redirectMsg(
        res,
        `/payment/${req.params.studentId}/${req.params.courseId}`,
        'এই TrxID আগেই ব্যবহার করা হয়েছে। সঠিক TrxID দিন।',
        false
      );
    }
    next(err);
  }
});

// ---------- classroom ----------
async function activeEnrollment(studentId) {
  const r = await pool.query(
    "SELECT * FROM enrollments WHERE student_id = $1 AND status = 'active' ORDER BY course",
    [studentId]
  );
  return r.rows;
}

app.get('/classroom/:studentId', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.params.studentId));
    if (!student) return send404(req, res);
    const actives = await activeEnrollment(student.id);
    if (!actives.length) {
      return redirectMsg(res, '/dashboard', 'এই শিক্ষার্থীর কোনো সক্রিয় ভর্তি নেই।', false);
    }
    let course = courseById(req.query.course);
    if (!course || !actives.some((a) => a.course === course.id)) course = courseById(actives[0].course);
    const mods = await pool.query('SELECT * FROM modules WHERE course = $1 ORDER BY sort, id', [
      course.id,
    ]);
    const modules = [];
    for (const m of mods.rows) {
      const lessons = await pool.query(
        `SELECT l.*, COALESCE(p.position_seconds, 0) AS position_seconds, COALESCE(p.completed, false) AS completed
         FROM lessons l LEFT JOIN progress p ON p.lesson_id = l.id AND p.student_id = $1
         WHERE l.module_id = $2 ORDER BY l.sort, l.id`,
        [student.id, m.id]
      );
      modules.push({ ...m, lessons: lessons.rows });
    }
    res.send(
      viewsUser.classroomPage({
        student,
        course,
        modules,
        user: req.guardian,
        isAdmin: false,
        supportWhatsapp: await supportWhatsapp(),
      })
    );
  } catch (err) {
    next(err);
  }
});

app.get('/lesson/:studentId/:lessonId', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.params.studentId));
    if (!student) return send404(req, res);
    const r = await pool.query(
      `SELECT l.*, m.course FROM lessons l JOIN modules m ON m.id = l.module_id WHERE l.id = $1`,
      [Number(req.params.lessonId)]
    );
    const lesson = r.rows[0];
    if (!lesson) return send404(req, res);
    const actives = await activeEnrollment(student.id);
    if (!actives.some((a) => a.course === lesson.course)) {
      return redirectMsg(res, '/dashboard', 'এই পাঠের জন্য সক্রিয় ভর্তি দরকার।', false);
    }
    const prog = await pool.query(
      'SELECT * FROM progress WHERE student_id = $1 AND lesson_id = $2',
      [student.id, lesson.id]
    );
    const p = prog.rows[0] || { position_seconds: 0, completed: false };
    res.send(
      viewsUser.lessonPage({
        student,
        course: courseById(lesson.course),
        lesson: { ...lesson, position_seconds: p.position_seconds, completed: p.completed },
        videoId: youtubeId(lesson.youtube_url),
        user: req.guardian,
        isAdmin: false,
        supportWhatsapp: await supportWhatsapp(),
      })
    );
  } catch (err) {
    next(err);
  }
});

app.post('/api/progress', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.body.student_id));
    if (!student) return res.status(403).json({ ok: false });
    const lessonId = Number(req.body.lesson_id);
    const pos = Math.max(0, Number(req.body.position_seconds) || 0);
    const completed = !!req.body.completed;
    await pool.query(
      `INSERT INTO progress (student_id, lesson_id, position_seconds, completed, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (student_id, lesson_id) DO UPDATE
       SET position_seconds = EXCLUDED.position_seconds,
           completed = progress.completed OR EXCLUDED.completed,
           updated_at = now()`,
      [student.id, lessonId, pos, completed]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Madhu Points Board ----------
// Board name and shape set by স্যার on 2026-12-16: মধু পয়েন্ট বোর্ড, top 3
// full names on a podium with the Arabi Bondhu crown for first place,
// four filters (overall, Course 1, 2, 3), the rest in serial below.
function monthLabelOf(month) {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_BN[m - 1]} ${toBn(y)}`;
}

function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function pointsBoardData(guardianId, filter) {
  const month = currentMonthKey();
  const courseFilter = ['1', '2', '3'].includes(filter) ? Number(filter) : null;
  // Course view: only students enrolled in that course, points counted
  // from that course's entries; old entries without a course still count
  // so history is never lost. Overall: every student with points, with
  // their active course shown.
  const rowsRes = courseFilter
    ? await pool.query(
        `SELECT s.id AS student_id, s.name, COALESCE(SUM(p.points),0) AS points,
                COUNT(p.id) AS entry_count
         FROM students s
         JOIN enrollments e ON e.student_id = s.id AND e.course = $2 AND e.status = 'active'
         LEFT JOIN points_ledger p ON p.student_id = s.id
           AND to_char(p.entry_date, 'YYYY-MM') = $1
           AND (p.course = $2 OR p.course IS NULL)
         GROUP BY s.id, s.name
         ORDER BY points DESC, s.name`,
        [month, courseFilter]
      )
    : await pool.query(
        `SELECT s.id AS student_id, s.name, COALESCE(SUM(p.points),0) AS points,
                MIN(e.course) AS course, COUNT(p.id) AS entry_count
         FROM students s
         JOIN points_ledger p ON p.student_id = s.id
           AND to_char(p.entry_date, 'YYYY-MM') = $1
         LEFT JOIN enrollments e ON e.student_id = s.id AND e.status = 'active'
         GROUP BY s.id, s.name
         ORDER BY points DESC, s.name`,
        [month]
      );
  const rows = [];
  let lastPoints = null;
  let lastRank = 0;
  rowsRes.rows.filter((r) => Number(r.entry_count) > 0).forEach((r, i) => {
    const points = Number(r.points);
    const rank = points === lastPoints ? lastRank : i + 1;
    lastPoints = points;
    lastRank = rank;
    const course = courseFilter || r.course;
    rows.push({
      student_id: r.student_id,
      name: r.name,
      points,
      rank,
      course_title: course && courseById(course) ? courseById(course).title : '',
    });
  });
  const ownIds = [];
  const ownRanks = [];
  if (guardianId) {
    const kids = await pool.query('SELECT * FROM students WHERE guardian_id = $1', [guardianId]);
    for (const kid of kids.rows) {
      ownIds.push(kid.id);
      const enr = await pool.query(
        "SELECT course FROM enrollments WHERE student_id = $1 AND status = 'active'",
        [kid.id]
      );
      for (const e of enr.rows) {
        const mine = await pool.query(
          `SELECT COALESCE(SUM(points),0) AS s FROM points_ledger
           WHERE student_id = $1 AND to_char(entry_date, 'YYYY-MM') = $2
             AND (course = $3 OR course IS NULL)`,
          [kid.id, month, e.course]
        );
        const myPoints = Number(mine.rows[0].s);
        const above = await pool.query(
          `SELECT COUNT(*) AS c FROM (
             SELECT s.id, COALESCE(SUM(p.points),0) AS pts
             FROM students s
             JOIN enrollments en ON en.student_id = s.id AND en.course = $2 AND en.status = 'active'
             LEFT JOIN points_ledger p ON p.student_id = s.id
               AND to_char(p.entry_date, 'YYYY-MM') = $1
               AND (p.course = $2 OR p.course IS NULL)
             GROUP BY s.id
           ) t WHERE t.pts > $3`,
          [month, e.course, myPoints]
        );
        ownRanks.push({
          studentName: kid.name,
          course: e.course,
          rank: Number(above.rows[0].c) + 1,
          points: myPoints,
        });
      }
    }
  }
  return { monthLabel: monthLabelOf(month), rows, ownIds, ownRanks };
}

app.get('/points-board', requireLogin, async (req, res, next) => {
  try {
    const filter = ['1', '2', '3'].includes(req.query.filter) ? req.query.filter : 'all';
    const data = await pointsBoardData(req.guardian ? req.guardian.id : null, filter);
    res.send(
      viewsUser.pointsBoardPage({
        data,
        filter,
        user: req.guardian,
        isAdmin: !!(req.session && req.session.is_admin),
        supportWhatsapp: await supportWhatsapp(),
      })
    );
  } catch (err) {
    next(err);
  }
});

// Old address keeps working, the board has its project name now.
app.get('/leaderboard', (req, res) => res.redirect(301, '/points-board'));

// Guardian points page: full history and monthly breakdown for own child.
app.get('/dashboard/points/:studentId', requireLogin, async (req, res, next) => {
  try {
    const student = await ownStudent(req, Number(req.params.studentId));
    if (!student) return sendBrandedError(req, res, 403, 'অনুমতি নেই', 'এই শিক্ষার্থীর হিসাব দেখার অনুমতি আপনার নেই।');
    const current = currentMonthKey();
    let month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : current;
    if (month > current) month = current;
    const entriesRes = await pool.query(
      `SELECT * FROM points_ledger
       WHERE student_id = $1 AND to_char(entry_date, 'YYYY-MM') = $2
       ORDER BY entry_date DESC, id DESC`,
      [student.id, month]
    );
    const entries = entriesRes.rows;
    const breakdown = { total: 0, daily: 0, lost: 0, exam: 0, adab: 0 };
    for (const e of entries) {
      const pts = Number(e.points) || 0;
      breakdown.total += pts;
      if (e.kind === 'daily') breakdown.daily += pts;
      else if (e.kind === 'test' || e.kind === 'exam') breakdown.exam += pts;
      else if (e.kind === 'adab' || e.kind === 'bonus') breakdown.adab += pts;
      breakdown.lost += Number(e.lost_points) || 0;
    }
    const totalRes = await pool.query(
      'SELECT COALESCE(SUM(points),0) AS s FROM points_ledger WHERE student_id = $1',
      [student.id]
    );
    const enr = await pool.query(
      "SELECT course FROM enrollments WHERE student_id = $1 AND status = 'active' ORDER BY course LIMIT 1",
      [student.id]
    );
    const course = enr.rows[0] ? enr.rows[0].course : null;
    let rank = null;
    if (course && month === current) {
      const board = await pointsBoardData(null, String(course));
      const mine = board.rows.find((r) => r.student_id === student.id);
      rank = mine ? mine.rank : null;
    }
    res.send(
      viewsUser.guardianPointsPage({
        student,
        data: {
          entries,
          breakdown,
          total: Number(totalRes.rows[0].s),
          monthLabel: monthLabelOf(month),
          prevMonth: shiftMonth(month, -1),
          nextMonth: month < current ? shiftMonth(month, 1) : null,
          courseTitle: course && courseById(course) ? courseById(course).title : '',
          rank,
        },
        user: req.guardian,
        isAdmin: !!(req.session && req.session.is_admin),
        supportWhatsapp: await supportWhatsapp(),
      })
    );
  } catch (err) {
    next(err);
  }
});

// ---------- admin ----------
app.get('/admin', requireAdmin, async (req, res, next) => {
  try {
    const payments = await pool.query(
      `SELECT p.*, s.name AS student_name, g.email AS guardian_email
       FROM payments p
       JOIN students s ON s.id = p.student_id
       JOIN guardians g ON g.id = s.guardian_id
       ORDER BY (p.status = 'pending') DESC, p.id DESC LIMIT 100`
    );
    res.send(viewsAdmin.paymentsPage({ payments: payments.rows, msg: flash(req) }));
  } catch (err) {
    next(err);
  }
});

async function activateEnrollment(studentId, course, months, client) {
  const q = client || pool;
  const today = dhakaToday().ymd;
  const existing = await q.query(
    'SELECT * FROM enrollments WHERE student_id = $1 AND course = $2',
    [studentId, course]
  );
  const e = existing.rows[0];
  if (e && e.status === 'active' && e.ends_on && String(e.ends_on).slice(0, 10) >= today) {
    await q.query(
      `UPDATE enrollments SET months = months + $2,
         ends_on = (ends_on + make_interval(months => $2))::date
       WHERE id = $1`,
      [e.id, months]
    );
  } else if (e) {
    await q.query(
      `UPDATE enrollments SET status = 'active', months = $2, starts_on = $3::date,
         ends_on = ($3::date + make_interval(months => $2))::date WHERE id = $1`,
      [e.id, months, today]
    );
  } else {
    await q.query(
      `INSERT INTO enrollments (student_id, course, status, months, starts_on, ends_on)
       VALUES ($1, $2, 'active', $3, $4::date, ($4::date + make_interval(months => $3))::date)`,
      [studentId, course, months, today]
    );
  }
}

app.post('/admin/payments/:id/approve', requireAdmin, async (req, res, next) => {
  try {
    const p = await pool.query('SELECT * FROM payments WHERE id = $1', [Number(req.params.id)]);
    const payment = p.rows[0];
    if (!payment || payment.status !== 'pending') {
      return redirectMsg(res, '/admin', 'এই পেমেন্টটি আগেই যাচাই করা হয়েছে।', false);
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        "UPDATE payments SET status = 'approved', reviewed_at = now() WHERE id = $1",
        [payment.id]
      );
      await activateEnrollment(payment.student_id, payment.course, 1, client);
      await client.query('INSERT INTO notifications (student_id, body) VALUES ($1, $2)', [
        payment.student_id,
        'আপনার ফি যাচাই সম্পন্ন হয়েছে, ভর্তি চালু হয়েছে।',
      ]);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    redirectMsg(res, '/admin', 'পেমেন্ট অনুমোদিত হয়েছে, ভর্তি চালু হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/payments/:id/reject', requireAdmin, async (req, res, next) => {
  try {
    const p = await pool.query('SELECT * FROM payments WHERE id = $1', [Number(req.params.id)]);
    const payment = p.rows[0];
    if (!payment || payment.status !== 'pending') {
      return redirectMsg(res, '/admin', 'এই পেমেন্টটি আগেই যাচাই করা হয়েছে।', false);
    }
    await pool.query(
      "UPDATE payments SET status = 'rejected', reviewed_at = now() WHERE id = $1",
      [payment.id]
    );
    await db.notify(payment.student_id, 'আপনার জমা দেওয়া ফি যাচাইয়ে মেলেনি। অনুগ্রহ করে সঠিক তথ্য দিয়ে আবার জমা দিন।');
    redirectMsg(res, '/admin', 'পেমেন্ট বাতিল করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.get('/admin/families', requireAdmin, async (req, res, next) => {
  try {
    const gs = await pool.query('SELECT * FROM guardians ORDER BY id');
    const families = [];
    for (const g of gs.rows) {
      const kids = await pool.query('SELECT * FROM students WHERE guardian_id = $1 ORDER BY id', [g.id]);
      const children = [];
      for (const s of kids.rows) {
        const enr = await pool.query('SELECT * FROM enrollments WHERE student_id = $1', [s.id]);
        const pts = await pool.query(
          'SELECT COALESCE(SUM(points),0) AS s FROM points_ledger WHERE student_id = $1',
          [s.id]
        );
        children.push({ ...s, enrollments: enr.rows, points_total: Number(pts.rows[0].s) });
      }
      families.push({ ...g, children });
    }
    res.send(viewsAdmin.familiesPage({ families, msg: flash(req) }));
  } catch (err) {
    next(err);
  }
});

app.post('/admin/enroll', requireAdmin, async (req, res, next) => {
  try {
    const studentId = Number(req.body.student_id);
    const course = Number(req.body.course);
    const months = Math.max(1, Number(req.body.months) || 1);
    await activateEnrollment(studentId, course, months);
    await db.notify(studentId, 'আপনার ভর্তি চালু করা হয়েছে।');
    redirectMsg(res, '/admin/families', 'ভর্তি চালু করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/delete-child', requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM students WHERE id = $1', [Number(req.body.student_id)]);
    redirectMsg(res, '/admin/families', 'শিক্ষার্থী মুছে ফেলা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/delete-guardian', requireAdmin, async (req, res, next) => {
  try {
    const gid = Number(req.body.guardian_id);
    const g = await pool.query('SELECT * FROM guardians WHERE id = $1', [gid]);
    if (g.rows[0] && ADMIN_EMAIL && g.rows[0].email.toLowerCase() === ADMIN_EMAIL) {
      return redirectMsg(res, '/admin/families', 'অ্যাডমিন অ্যাকাউন্ট মোছা যাবে না।', false);
    }
    await pool.query('DELETE FROM guardians WHERE id = $1', [gid]);
    redirectMsg(res, '/admin/families', 'অভিভাবকের অ্যাকাউন্ট মুছে ফেলা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.get('/admin/points', requireAdmin, async (req, res, next) => {
  try {
    const all = await pool.query('SELECT * FROM students ORDER BY id');
    const students = [];
    for (const s of all.rows) {
      const enr = await pool.query(
        "SELECT course FROM enrollments WHERE student_id = $1 AND status = 'active'",
        [s.id]
      );
      students.push({ ...s, active_courses: enr.rows.map((r) => r.course) });
    }
    const recent = await pool.query(
      `SELECT p.*, s.name AS student_name FROM points_ledger p
       JOIN students s ON s.id = p.student_id
       ORDER BY p.entry_date DESC, p.id DESC LIMIT 30`
    );
    res.send(
      viewsAdmin.pointsPage({
        students,
        today: dhakaToday().ymd,
        msg: flash(req),
        recentEntries: recent.rows,
      })
    );
  } catch (err) {
    next(err);
  }
});

// One daily or absence entry per student, date and course. Returns false
// when that day is already recorded, so a double save never doubles points.
async function insertPointEntry({ studentId, date, points, reason, kind, course, classNo, maxPoints }) {
  const max = maxPoints === null || maxPoints === undefined ? null : Number(maxPoints);
  const lost = max === null ? 0 : Math.max(0, max - points);
  if (kind === 'daily' || kind === 'absence') {
    const dup = await pool.query(
      `SELECT id FROM points_ledger
       WHERE student_id = $1 AND entry_date = $2::date
         AND COALESCE(course, 0) = COALESCE($3::int, 0)
         AND kind IN ('daily', 'absence')`,
      [studentId, date, course || null]
    );
    if (dup.rows.length) return false;
  }
  try {
    await pool.query(
      `INSERT INTO points_ledger
         (student_id, entry_date, points, reason, kind, course, class_no, max_points, lost_points, source)
       VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, 'admin')`,
      [studentId, date, points, reason, kind, course || null, classNo || null, max, lost]
    );
  } catch (e) {
    if (e.code === '23505') return false; // database double-save guard
    throw e;
  }
  return true;
}

app.post('/admin/points/award', requireAdmin, async (req, res, next) => {
  try {
    const studentId = Number(req.body.student_id);
    const date = req.body.entry_date || dhakaToday().ymd;
    const kind = req.body.kind || 'daily';
    let points = Number(req.body.points) || 0;
    if (kind === 'daily') points = Math.max(0, Math.min(10, points));
    if (kind === 'absence') points = 0;
    const reason = (req.body.reason || '').trim();
    const course = Number(req.body.course) || null;
    const classNo = Number(req.body.class_no) || null;
    let maxPoints = req.body.max_points === '' || req.body.max_points === undefined
      ? null
      : Number(req.body.max_points);
    if (maxPoints === null && (kind === 'daily' || kind === 'absence')) maxPoints = 10;
    const saved = await insertPointEntry({
      studentId, date, points, reason, kind, course, classNo, maxPoints,
    });
    if (!saved) {
      return redirectMsg(
        res, '/admin/points',
        'ওই তারিখে এই শিক্ষার্থীর দৈনিক পয়েন্ট আগেই দেওয়া আছে, দ্বিতীয়বার যোগ হয়নি। ভুল থাকলে নিচের তালিকা থেকে সংশোধন করুন।',
        false
      );
    }
    await db.notify(
      studentId,
      `আপনি ${toBn(points)} মধু পয়েন্ট পেয়েছেন।${reason ? ' শিক্ষকের মতামত : ' + reason : ''}`
    );
    redirectMsg(res, '/admin/points', 'পয়েন্ট দেওয়া হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/points/daily', requireAdmin, async (req, res, next) => {
  try {
    const course = Number(req.body.course);
    const date = req.body.entry_date || dhakaToday().ymd;
    const classNo = Number(req.body.class_no) || null;
    const enrolled = await pool.query(
      "SELECT s.* FROM students s JOIN enrollments e ON e.student_id = s.id WHERE e.course = $1 AND e.status = 'active'",
      [course]
    );
    const skipped = [];
    let savedCount = 0;
    for (const s of enrolled.rows) {
      const absent = req.body[`absent_${s.id}`] === '1';
      let points = Number(req.body[`points_${s.id}`]) || 0;
      points = absent ? 0 : Math.max(0, Math.min(10, points));
      const feedback = (req.body[`feedback_${s.id}`] || '').trim();
      const reason = absent
        ? 'অনুপস্থিত'
        : feedback || 'দৈনিক পড়া (আগের দিনের পড়া ও আজকের পড়া)';
      const saved = await insertPointEntry({
        studentId: s.id,
        date,
        points,
        reason,
        kind: absent ? 'absence' : 'daily',
        course,
        classNo,
        maxPoints: 10,
      });
      if (!saved) {
        skipped.push(s.name);
        continue;
      }
      savedCount += 1;
      await db.notify(
        s.id,
        absent
          ? 'আজ আপনি ক্লাসে অনুপস্থিত ছিলেন, তাই কোনো পয়েন্ট পাননি।'
          : `আজ আপনি ${toBn(points)} মধু পয়েন্ট পেয়েছেন।${feedback ? ' শিক্ষকের মতামত : ' + feedback : ''}`
      );
    }
    if (skipped.length) {
      return redirectMsg(
        res, '/admin/points',
        `${toBn(savedCount)} জনের পয়েন্ট সংরক্ষণ হয়েছে। ${skipped.join(', ')} এর ওই তারিখের পয়েন্ট আগেই ছিল, দ্বিতীয়বার যোগ হয়নি।`,
        savedCount > 0
      );
    }
    redirectMsg(res, '/admin/points', 'দৈনিক পয়েন্ট সংরক্ষণ করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

// Correction path: fix points or reason, keep the correction note, tell
// the guardian. Lost points are recalculated from the stored maximum.
app.post('/admin/points/:id/correct', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const found = await pool.query('SELECT * FROM points_ledger WHERE id = $1', [id]);
    const entry = found.rows[0];
    if (!entry) return redirectMsg(res, '/admin/points', 'এই হিসাবটি পাওয়া যায়নি।', false);
    let points = Number(req.body.points);
    if (Number.isNaN(points)) points = entry.points;
    if (entry.kind === 'daily') points = Math.max(0, Math.min(10, points));
    if (entry.kind === 'absence') points = 0;
    const reason = (req.body.reason || '').trim() || entry.reason;
    const note = (req.body.corrected_note || '').trim();
    if (!note) return redirectMsg(res, '/admin/points', 'সংশোধনের কারণ লিখুন।', false);
    const lost =
      entry.max_points === null || entry.max_points === undefined
        ? 0
        : Math.max(0, Number(entry.max_points) - points);
    await pool.query(
      'UPDATE points_ledger SET points = $1, reason = $2, lost_points = $3, corrected_note = $4 WHERE id = $5',
      [points, reason, lost, note, id]
    );
    await db.notify(
      entry.student_id,
      `আপনার মধু পয়েন্টের একটি হিসাব সংশোধন করা হয়েছে। এখন ওই ক্লাসের পয়েন্ট ${toBn(points)}।`
    );
    redirectMsg(res, '/admin/points', 'পয়েন্ট সংশোধন করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/points/:id/delete', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const found = await pool.query('SELECT * FROM points_ledger WHERE id = $1', [id]);
    const entry = found.rows[0];
    if (!entry) return redirectMsg(res, '/admin/points', 'এই হিসাবটি পাওয়া যায়নি।', false);
    await pool.query('DELETE FROM points_ledger WHERE id = $1', [id]);
    await db.notify(
      entry.student_id,
      'আপনার মধু পয়েন্টের একটি ভুল হিসাব মুছে ফেলা হয়েছে।'
    );
    redirectMsg(res, '/admin/points', 'পয়েন্টের হিসাব মুছে ফেলা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/notes', requireAdmin, async (req, res, next) => {
  try {
    const studentId = Number(req.body.student_id);
    const kind = req.body.kind === 'feedback' ? 'feedback' : 'note';
    const body = (req.body.body || '').trim();
    if (!body) return redirectMsg(res, '/admin/points', 'নোটের লেখা দিন।', false);
    await pool.query('INSERT INTO notes (student_id, kind, body) VALUES ($1, $2, $3)', [
      studentId,
      kind,
      body,
    ]);
    await db.notify(studentId, 'শিক্ষক আপনার জন্য একটি নোট দিয়েছেন। ড্যাশবোর্ডে দেখুন।');
    redirectMsg(res, '/admin/points', 'নোট পাঠানো হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.get('/admin/content', requireAdmin, async (req, res, next) => {
  try {
    const mods = await pool.query('SELECT * FROM modules ORDER BY course, sort, id');
    const modules = [];
    for (const m of mods.rows) {
      const lessons = await pool.query(
        'SELECT * FROM lessons WHERE module_id = $1 ORDER BY sort, id',
        [m.id]
      );
      modules.push({ ...m, lessons: lessons.rows });
    }
    res.send(viewsAdmin.contentPage({ modules, msg: flash(req) }));
  } catch (err) {
    next(err);
  }
});

app.post('/admin/modules', requireAdmin, async (req, res, next) => {
  try {
    const title = (req.body.title || '').trim();
    const course = Number(req.body.course);
    if (title) {
      await pool.query('INSERT INTO modules (course, title) VALUES ($1, $2)', [course, title]);
    }
    redirectMsg(res, '/admin/content', 'মডিউল যোগ করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/modules/delete', requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM modules WHERE id = $1', [Number(req.body.module_id)]);
    redirectMsg(res, '/admin/content', 'মডিউল মুছে ফেলা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/lessons', requireAdmin, async (req, res, next) => {
  try {
    const title = (req.body.title || '').trim();
    if (!title) return redirectMsg(res, '/admin/content', 'পাঠের শিরোনাম দিন।', false);
    const existing = await pool.query(
      'SELECT id FROM lessons WHERE module_id = $1 AND title = $2',
      [Number(req.body.module_id), title]
    );
    const fields = [
      title,
      req.body.lesson_type === 'live' ? 'live' : 'video',
      (req.body.youtube_url || '').trim(),
      (req.body.meet_link || '').trim(),
      (req.body.pdf_url || '').trim(),
      req.body.class_date || null,
    ];
    if (existing.rows.length) {
      await pool.query(
        'UPDATE lessons SET lesson_type = $2, youtube_url = $3, meet_link = $4, pdf_url = $5, class_date = $6 WHERE id = $1',
        [existing.rows[0].id, ...fields.slice(1)]
      );
    } else {
      await pool.query(
        'INSERT INTO lessons (module_id, title, lesson_type, youtube_url, meet_link, pdf_url, class_date) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [Number(req.body.module_id), ...fields]
      );
    }
    redirectMsg(res, '/admin/content', 'পাঠ সংরক্ষণ করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/lessons/delete', requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM lessons WHERE id = $1', [Number(req.body.lesson_id)]);
    redirectMsg(res, '/admin/content', 'পাঠ মুছে ফেলা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.get('/admin/announcements', requireAdmin, async (req, res, next) => {
  try {
    const ann = await pool.query('SELECT * FROM announcements ORDER BY start_date DESC, id DESC');
    res.send(
      viewsAdmin.announcementsPage({
        announcements: ann.rows,
        today: dhakaToday().ymd,
        msg: flash(req),
      })
    );
  } catch (err) {
    next(err);
  }
});

app.post('/admin/announcements', requireAdmin, async (req, res, next) => {
  try {
    const title = (req.body.title || '').trim();
    if (!title) return redirectMsg(res, '/admin/announcements', 'শিরোনাম দিন।', false);
    await pool.query(
      'INSERT INTO announcements (title, body, start_date, end_date) VALUES ($1, $2, $3::date, $4::date)',
      [title, (req.body.body || '').trim(), req.body.start_date, req.body.end_date || null]
    );
    redirectMsg(res, '/admin/announcements', 'ঘোষণা প্রকাশ করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/announcements/toggle', requireAdmin, async (req, res, next) => {
  try {
    await pool.query('UPDATE announcements SET is_active = NOT is_active WHERE id = $1', [
      Number(req.body.id),
    ]);
    redirectMsg(res, '/admin/announcements', 'ঘোষণার অবস্থা বদলানো হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/announcements/delete', requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM announcements WHERE id = $1', [Number(req.body.id)]);
    redirectMsg(res, '/admin/announcements', 'ঘোষণা মুছে ফেলা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

app.get('/admin/settings', requireAdmin, async (req, res, next) => {
  try {
    const settings = {
      group_link_1: await db.getSetting('group_link_1'),
      group_link_2: await db.getSetting('group_link_2'),
      group_link_3: await db.getSetting('group_link_3'),
      fee_note: await db.getSetting('fee_note'),
      support_whatsapp: await db.getSetting('support_whatsapp'),
    };
    res.send(viewsAdmin.settingsPage({ settings, msg: flash(req) }));
  } catch (err) {
    next(err);
  }
});

app.post('/admin/settings', requireAdmin, async (req, res, next) => {
  try {
    for (const key of ['group_link_1', 'group_link_2', 'group_link_3', 'fee_note', 'support_whatsapp']) {
      if (req.body[key] !== undefined) await db.setSetting(key, String(req.body[key]).trim());
    }
    redirectMsg(res, '/admin/settings', 'সেটিংস সংরক্ষণ করা হয়েছে।', true);
  } catch (err) {
    next(err);
  }
});

// Convenience redirect: course list lives on the homepage.
app.get('/courses', (req, res) => res.redirect('/#courses'));

// Sitemap of the public pages only, so search engines find every course.
app.get('/sitemap.xml', (req, res) => {
  const urls = ['/', '/course/1', '/course/2', '/course/3', '/register', '/login'];
  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>https://arbibondhu.com${u}</loc></url>`).join('\n') +
    '\n</urlset>\n';
  res.type('application/xml').send(body);
});

// ---------- errors and boot ----------
app.use(async (req, res) => {
  res
    .status(404)
    .send(
      views.layout({
        title: 'পেজ পাওয়া যায়নি',
        user: req.guardian || null,
        isAdmin: !!(req.session && req.session.is_admin),
        body: '<h2 style="color:var(--deep)">পেজটি পাওয়া যায়নি</h2><p>আপনি যে পেজটি খুঁজছেন তা নেই বা সরানো হয়েছে।</p><p><a class="btn" href="/">হোমে যান</a></p>',
        supportWhatsapp: await supportWhatsapp().catch(() => ''),
      })
    );
});

app.use(async (err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  try {
    await sendBrandedError(
      req,
      res,
      500,
      'সার্ভারে সমস্যা হয়েছে',
      'দুঃখিত, একটি সমস্যা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন। সমস্যা থাকলে WhatsApp সাপোর্টে যোগাযোগ করুন।'
    );
  } catch (e) {
    res.status(500).send('সার্ভারে সমস্যা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।');
  }
});

const PORT = process.env.PORT || 3000;

const ready = db.migrate();

if (require.main === module) {
  ready
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Arabi Bondhu Academy website listening on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Database migration failed:', err);
      process.exit(1);
    });
}

module.exports = { app, ready };
