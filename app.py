"""منصتي — نسخة مُصلَّحة (v2). Python 3.9+، مكتبة قياسية فقط."""
import threading
import assistant, backup, json, sqlite3, hashlib, hmac, secrets, os, re, time, base64, mimetypes
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from http.cookies import SimpleCookie
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get('DB', os.path.join(HERE, 'data.db'))
FILES = os.environ.get('FILES', os.path.join(HERE, 'files'))
SESSION_DAYS = 30
MAX_BODY = {'/api/pay': 3_000_000, '/api/pdf': 8_000_000, '/api/logo': 500_000, '/api/hero_photo': 900_000, '/api/ask': 3_000_000,
            '/api/submit': 12_000_000, '/api/chat': 6_000_000}
DEFAULT_MAX = 20_000

def db():
    c = sqlite3.connect(DB_PATH, timeout=15, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute('pragma journal_mode=wal')
    c.execute('pragma synchronous=normal')
    c.execute('pragma busy_timeout=15000')
    c.execute('pragma foreign_keys=on')
    return c

SCHEMA = '''
create table if not exists users(id integer primary key,role text,name text,phone text unique,parent text,gov text,grade int,pw text,nid_hash text unique,nid_last text,created_at int);
create table if not exists sessions(token text primary key,user int not null,created int,last_seen int,ua text,ip text,revoked int default 0);
create index if not exists sessions_user on sessions(user);
create table if not exists lessons(id integer primary key,grade int,title text,video text,free int,days int default 30);
create table if not exists codes(code text primary key,lesson int,used_by int,used_at int);
create table if not exists secret(k text primary key,v text);
create table if not exists discounts(user int primary key,pct int);
create table if not exists booklets(id integer primary key,grade int,title text,price int);
create table if not exists orders(id integer primary key,user int,booklet int,address text,status text,created_at int);
create table if not exists pdfs(lesson int primary key,path text,size int,uploaded_at int);
create table if not exists hw(lesson int primary key,q text);
create table if not exists answers(id integer primary key,user int,lesson int,answer text,mark int,note text,unique(user,lesson));
create table if not exists plans(id integer primary key,grade int,title text,price int);
create table if not exists plan_lessons(plan int,lesson int,primary key(plan,lesson));
create table if not exists courses(id integer primary key,grade int,title text,kind text default 'course',price int default 0,days int default 30,free int default 0,legacy_plan int,legacy_lesson int,created_at int);
create table if not exists course_lessons(course int,lesson int,primary key(course,lesson));
create table if not exists contacts(id integer primary key,grp text,title text,dsc text,icon text,url text,sort int default 0,hidden int default 0);
create table if not exists questions(id integer primary key,user int,grade int,lesson int,body text,img_path text,answer text,answered_by int,answered_at int,created_at int);
create table if not exists attempt_answers(id integer primary key,attempt int,user int,lesson int,qindex int,chosen text,ok int,type text);
create table if not exists question_imgs(id integer primary key,question int,path text);
create table if not exists threads(id integer primary key,user int unique,created_at int,last_at int,student_seen int default 0,teacher_seen int default 0);
create table if not exists messages(id integer primary key,thread int,sender int,role text,body text,reply_to int,created_at int);
create table if not exists message_imgs(id integer primary key,message int,path text);
create table if not exists lesson_opens(user int, lesson int, n int default 0, last_at int, primary key(user,lesson));
create table if not exists lesson_items(id integer primary key,lesson int,kind text,title text,video text,minutes int default 0,q text,lock int default 0,sort int default 0,created_at int,tries int default 3);
create table if not exists item_hw(id integer primary key,item int,title text,video text,sort int default 0);
create table if not exists item_progress(id integer primary key,user int,item int,lesson int,done int default 0,score int,at int,tries int default 0,unique(user,item));
create table if not exists perms(user int primary key,p text);
create table if not exists exams(lesson int primary key,pass int,q text,src text,minutes int default 0,title text);
create table if not exists attempts(id integer primary key,user int,lesson int,pct int,created_at int,pending int default 0,mcq int default 0,essay_total int default 0,total_marks int default 0);
create table if not exists essays(id integer primary key,attempt int,user int,lesson int,qindex int,text text,mark int,note text,created_at int,graded_at int);
create table if not exists essay_imgs(id integer primary key,essay int,path text);
create table if not exists parent_reports(id integer primary key,student int,kind text,message text,sent_at int,sent_by int,created_at int);
create table if not exists prices(lesson int primary key,price int);
create table if not exists pays(id integer primary key,user int,lesson int,price int,method text,sender text,img_path text,status text,created_at int,reviewed_by int,reviewed_at int,unique(user,lesson,status) on conflict ignore);
create table if not exists settings(k text primary key,v text);
create table if not exists rate(key text primary key,n int,window_start int);
create table if not exists audit(id integer primary key,actor int,actor_role text,action text,target text,detail text,ip text,created_at int);
create index if not exists pays_status on pays(status);
create index if not exists attempts_user on attempts(user,lesson);
'''

CONTACT_SEED = [
    ('فيسبوك', 'الصفحة الرسمية', 'كل الأخبار والإعلانات على فيسبوك', '📘', 10),
    ('فيسبوك', 'جروب الطلاب', 'أسئلة ومناقشات مع زمايلك', '👥', 20),
    ('فيسبوك', 'جروب الاستراحة', 'كلام وترفيه بعيد عن الدراسة', '☕', 30),
    ('فيديو وسوشيال', 'يوتيوب', 'مراجعات وفيديوهات قصيرة', '🎬', 10),
    ('فيديو وسوشيال', 'تيك توك', 'نصايح سريعة وحل مسائل', '🎵', 20),
    ('فيديو وسوشيال', 'إنستجرام', 'صور وستوريز عن الحصص', '📸', 30),
    ('الدعم والتواصل', 'قناة واتساب', 'إشعارات الحصص والامتحانات', '💬', 10),
    ('الدعم والتواصل', 'دعم فني — تليجرام', 'أي مشكلة في المنصة أو الدفع', '🛠', 20),
    ('الدعم والتواصل', 'دعم نفسي — تليجرام', 'لو حاسس بضغط أو قلق من الامتحانات', '🧠', 30),
    ('الدعم والتواصل', 'استفسارات عامة', 'أي سؤال تاني يخص المنصة', '✉️', 40),
]

def seed_contacts(c):
    if c.execute('select 1 from contacts limit 1').fetchone():
        return
    for grp, title, dsc, icon, sort in CONTACT_SEED:
        c.execute('insert into contacts(grp,title,dsc,icon,url,sort,hidden) values(?,?,?,?,?,?,0)',
                  (grp, title, dsc, icon, '', sort))

def sync_courses(c):
    """يجمع الحصص والاشتراكات القديمة في جدول كورسات واحد (آمن ومتكرر)."""
    now = int(time.time())
    for r in c.execute("""select l.*, coalesce((select price from prices where lesson=l.id),0) price
        from lessons l where not exists(select 1 from courses where legacy_lesson=l.id)"""):
        cur = c.execute("insert into courses(grade,title,kind,price,days,free,legacy_lesson,created_at) values(?,?,?,?,?,?,?,?)",
                        (r['grade'], r['title'], 'lesson', r['price'] or 0, r['days'] or 30, 1 if r['free'] else 0, r['id'], now))
        c.execute("insert or ignore into course_lessons values(?,?)", (cur.lastrowid, r['id']))
    for p in c.execute("select * from plans where not exists(select 1 from courses where legacy_plan=plans.id)"):
        kind = 'month' if 'شهر' in (p['title'] or '') else 'course'
        cur = c.execute("insert into courses(grade,title,kind,price,days,free,legacy_plan,created_at) values(?,?,?,?,?,0,?,?)",
                        (p['grade'], p['title'], kind, p['price'] or 0, 30, p['id'], now))
        for x in c.execute('select lesson from plan_lessons where plan=?', (p['id'],)):
            c.execute("insert or ignore into course_lessons values(?,?)", (cur.lastrowid, x['lesson']))
    for cr in c.execute("select * from courses where legacy_plan is not null"):
        for r in c.execute('select lesson from plan_lessons where plan=?', (cr['legacy_plan'],)):
            c.execute("insert or ignore into course_lessons values(?,?)", (cr['id'], r[0]))
    for cr in c.execute("select * from courses where legacy_lesson is not null"):
        if not c.execute('select 1 from course_lessons where course=?', (cr['id'],)).fetchone():
            c.execute("insert or ignore into course_lessons values(?,?)", (cr['id'], cr['legacy_lesson']))

def eff_price(cr, now=None):
    """سعر الكورس الفعلي: سعر العرض لو العرض شغال، وإلا السعر الأصلي."""
    now = now or int(time.time())
    price = int(cr['price'] or 0)
    old = int((cr['old_price'] if 'old_price' in cr.keys() else 0) or 0)
    ends = int((cr['offer_ends'] if 'offer_ends' in cr.keys() else 0) or 0)
    if old > 0 and ends and ends > now and price < old:
        return price, old, ends
    if old > 0:
        return old, 0, 0
    return price, 0, 0

def unlocked_lessons(c, uid):
    s = set()
    now = int(time.time())
    for r in c.execute("""
      select cl.lesson from pays y
        join courses cr on (y.course=cr.id or (y.course is null and (y.lesson=cr.legacy_lesson or -y.lesson=cr.legacy_plan)))
        join course_lessons cl on cl.course=cr.id
        where y.user=? and y.status='approved'
          and coalesce(y.created_at,0) + coalesce(cr.days,30)*86400 > ?
      union
      select cl.lesson from codes k
        join courses cr on (k.course=cr.id or (k.course is null and (k.lesson=cr.legacy_lesson or -k.lesson=cr.legacy_plan)))
        join course_lessons cl on cl.course=cr.id where k.used_by=?
      union select y.lesson from pays y left join lessons l on l.id=y.lesson
        where y.user=? and y.status='approved' and y.course is null and y.lesson>0
          and coalesce(y.created_at,0) + coalesce(l.days,30)*86400 > ?
      union select lesson from codes where used_by=?""", (uid, now, uid, uid, now, uid)):
        s.add(r[0])
    return s

def init():
    os.makedirs(FILES, exist_ok=True)
    c = db()
    try:
        c.executescript(SCHEMA)
        # ترقية الجداول القديمة بدون فقدان بيانات
        cols = {r['name'] for r in c.execute('pragma table_info(attempts)')}
        for name, ddl in (('pending', 'integer default 0'), ('mcq', 'integer default 0'),
                          ('essay_total', 'integer default 0'), ('total_marks', 'integer default 0')):
            if name not in cols:
                c.execute('alter table attempts add column %s %s' % (name, ddl))
        ecols = {r['name'] for r in c.execute('pragma table_info(exams)')}
        if 'src' not in ecols:
            c.execute('alter table exams add column src text')
        if 'minutes' not in ecols:
            c.execute('alter table exams add column minutes integer default 0')
        if 'title' not in ecols:
            c.execute('alter table exams add column title text')
        lcols = {r['name'] for r in c.execute('pragma table_info(lessons)')}
        if 'days' not in lcols:
            c.execute('alter table lessons add column days integer default 30')
        ucols = {r['name'] for r in c.execute('pragma table_info(users)')}
        if 'created_at' not in ucols:
            c.execute('alter table users add column created_at integer')
        lcols = {r['name'] for r in c.execute('pragma table_info(lessons)')}
        if 'hidden' not in lcols:
            c.execute('alter table lessons add column hidden integer default 0')
        ccols = {r['name'] for r in c.execute('pragma table_info(courses)')}
        if 'old_price' not in ccols:
            c.execute('alter table courses add column old_price integer default 0')
        if 'offer_ends' not in ccols:
            c.execute('alter table courses add column offer_ends integer default 0')
        ucols2 = {r['name'] for r in c.execute('pragma table_info(users)')}
        if 'theme' not in ucols2:
            c.execute('alter table users add column theme text')
        pcols = {r['name'] for r in c.execute('pragma table_info(pays)')}
        if 'course' not in pcols:
            c.execute('alter table pays add column course integer')
        kcols = {r['name'] for r in c.execute('pragma table_info(codes)')}
        if 'course' not in kcols:
            c.execute('alter table codes add column course integer')
        icols = {r['name'] for r in c.execute('pragma table_info(lesson_items)')}
        if 'tries' not in icols:
            c.execute('alter table lesson_items add column tries integer default 3')
        pcols2 = {r['name'] for r in c.execute('pragma table_info(item_progress)')}
        if 'tries' not in pcols2:
            c.execute('alter table item_progress add column tries integer default 0')
        sync_courses(c)
        seed_contacts(c)
        if not c.execute('select 1 from secret where k=?', ('nid_key',)).fetchone():
            c.execute('insert into secret(k,v) values(?,?)', ('nid_key', secrets.token_hex(32)))
        if not c.execute("select 1 from users where role in ('teacher','admin')").fetchone():
            p = os.environ.get('TEACHER_PASSWORD') or secrets.token_urlsafe(9)
            c.execute("insert into users(role,name,phone,pw,created_at) values('admin','الأدمن','01000000000',?,?)", (pw(p), int(time.time())))
        if not c.execute("select 1 from users where role='admin'").fetchone():
            c.execute("update users set role='admin' where role='teacher'")
            print('Teacher login: 01000000000 /', p, flush=True)
    finally:
        c.close()

def pw(p, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + '$' + hashlib.pbkdf2_hmac('sha256', p.encode(), salt.encode(), 200000).hex()

def check_pw(p, stored):
    try:
        salt = stored.split('$')[0]
        return hmac.compare_digest(pw(p, salt), stored)
    except Exception:
        return False

class Err(Exception):
    def __init__(self, msg, code=400):
        super().__init__(msg); self.code = code

def need(x, msg, code=400):
    if not x: raise Err(msg, code)

# ---------- rate limiting (persisted, committed independently of the request) ----------
def rate(key, limit, window):
    c = db()
    try:
        now = int(time.time())
        c.execute('begin immediate')
        row = c.execute('select n,window_start from rate where key=?', (key,)).fetchone()
        if not row or now - row['window_start'] > window:
            c.execute('insert into rate(key,n,window_start) values(?,1,?) on conflict(key) do update set n=1,window_start=excluded.window_start', (key, now))
            return
        if row['n'] >= limit:
            raise Err('محاولات كثيرة، جرّب بعد شوية', 429)
        c.execute('update rate set n=n+1 where key=?', (key,))
        c.execute('commit')
    except Err:
        raise
    except Exception:
        try: c.execute('rollback')
        except Exception: pass
    finally:
        c.close()

# ---------- authorization ----------
PERM_ACTIONS = {
    'decide': 'payments',
    'kick': 'students', 'reset': 'students', 'setpass': 'students', 'grant': 'students', 'discount': 'students',
    'lesson': 'content', 'delete_lesson': 'content', 'price': 'content', 'exam': 'content', 'homework': 'content', 'days': 'content', 'settings': 'content',
    'mark': 'content', 'pdf': 'content', 'booklet': 'content', 'order': 'content', 'codes': 'content', 'plan': 'content',
    'plan_add': 'content', 'assistant': 'students', 'remove_assistant': 'students', 'numbers': 'content',
    'logo': 'content', 'course_save': 'content', 'hero_photo': 'content', 'contact_save': 'content', 'contact_del': 'content',
    'answer_question': 'content', 'delete_question': 'content',
    'essay_points': 'content', 'exam_save': 'content',
    'pay_methods': 'content',
    'lesson_hide': 'content', 'reopen_lesson': 'students',
    'ai_status': 'content', 'ai_budget': 'content', 'ai_plan': 'content',
}
TEACHER_ONLY = {'apikey', 'chat', 'approve'}
# أعمال الأدمن بس: شكل المنصة ونصوصها وأرقام الدفع والحسابات
ADMIN_ONLY = {'settings', 'numbers', 'logo', 'hero_photo', 'contact_save', 'contact_del', 'apikey',
              'assistant', 'remove_assistant', 'setpass', 'kick', 'discount', 'grant', 'reset', 'decide',
              'pay_methods', 'accent', 'reopen_lesson', 'open_limit', 'staff_add'}

def perms_of(c, u):
    if u['role'] == 'admin':
        return {'payments', 'students', 'content'}
    if u['role'] == 'teacher':
        return {'content'}
    row = c.execute('select p from perms where user=?', (u['id'],)).fetchone()
    return set(filter(None, (row['p'] or '').split(','))) if row else set()

def require(c, u, action):
    need(u, 'سجّل الدخول', 401)
    if u['role'] == 'admin':
        return
    need(u['role'] in ('teacher', 'assistant'), 'غير مسموح', 403)
    need(action not in ADMIN_ONLY, 'الأمر ده للأدمن بس', 403)
    if u['role'] == 'assistant':
        need(action not in TEACHER_ONLY, 'غير مسموح', 403)
    p = PERM_ACTIONS.get(action)
    need(p and p in perms_of(c, u), 'غير مسموح', 403)

def audit(c, u, action, target='', detail='', ip=''):
    c.execute('insert into audit(actor,actor_role,action,target,detail,ip,created_at) values(?,?,?,?,?,?,?)',
              (u['id'] if u else None, u['role'] if u else None, action, str(target)[:80], str(detail)[:500], ip, int(time.time())))

PHONE_RE = re.compile(r'01[0125][0-9]{8}')


def parse_exam(text):
    """سطر للسؤال + اختيارات، الصح بنجمة، سطر فاضي بين الأسئلة. سؤال بسطر واحد = مقالي (4 درجات)."""
    qs = []
    for block in re.split(r'\n\s*\n', text.replace('\r', '')):
        lines = [x.strip() for x in block.strip().split('\n') if x.strip()]
        if not lines:
            continue
        if len(lines) == 1:
            need(len(lines[0]) >= 5, 'السؤال المقالي قصير')
            qs.append({'t': lines[0], 'type': 'essay', 'p': 4})
            continue
        exp = ' '.join(x.split(':', 1)[1].strip() for x in lines if x.startswith('شرح:'))
        lines = [x for x in lines if not x.startswith('شرح:')]
        need(lines, 'سؤال فاضي')
        if len(lines) == 1:
            need(len(lines[0]) >= 5, 'السؤال المقالي قصير')
            qs.append({'t': lines[0], 'type': 'essay', 'p': 4})
            continue
        t, *o = lines
        right = [i for i, x in enumerate(o) if x.startswith('*')]
        need(len(o) >= 2 and len(right) == 1, 'كل سؤال محتاج اختيارين على الأقل وإجابة واحدة بنجمة')
        need(len(o) <= 6, 'أقصى 6 اختيارات')
        qs.append({'t': t, 'type': 'mcq', 'o': [x.lstrip('*').strip() for x in o], 'c': right[0], 'p': 1, 'e': exp[:2000]})
    need(0 < len(qs) <= 50, 'الامتحان فاضي أو طويل')
    return qs

def total_marks(qs):
    return int(round(sum(float(q.get('p', 1) or 1) for q in qs)))

GOVS = ('القاهرة', 'الجيزة', 'الإسكندرية', 'الدقهلية', 'الشرقية', 'المنوفية', 'القليوبية', 'البحيرة',
        'الغربية', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء',
        'البحر الأحمر', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
        'الوادي الجديد', 'مطروح')

DEMO_NUMBERS = ('01012345678', 'instapay@01012345678')
NUM_JUNK = re.compile(r'فودافون|فودا|فون|كاش|إنستاباي|انستاباي|انستا|نسخ|باي|فوري|رقم|حساب|instapay', re.I)
NUM_TOKEN = re.compile(r'[A-Za-z0-9][A-Za-z0-9@._-]{3,}')


def collecting_open(c):
    r = c.execute("select v from settings where k='numbers'").fetchone()
    raw = (r['v'] if r else '') or ''
    for d in DEMO_NUMBERS:
        raw = raw.replace(d, ' ')
    return bool(NUM_TOKEN.search(NUM_JUNK.sub(' ', raw)))


def lessons_for(c, u):
    rows = c.execute("""
      select l.*, coalesce(p.price,0) as price,
        (select 1 from pays y where y.user=:uid and y.lesson=l.id and y.status='pending') as pending
      from lessons l left join prices p on p.lesson=l.id where l.grade=:g and coalesce(l.hidden,0)=0 order by l.id""",
      {'uid': u['id'], 'g': u['grade']}).fetchall()
    out, blocked = [], {}
    unlocked = unlocked_lessons(c, u['id'])
    for r in rows:
        l = dict(r)
        l['by_code'] = l['id'] in unlocked
        l['by_pay'] = l['id'] in unlocked
        l['plan'] = c.execute('select plan from plan_lessons where lesson=? limit 1', (l['id'],)).fetchone()
        l['plan'] = l['plan']['plan'] if l['plan'] else None
        l['open'] = bool(l['free'] or l['by_code'] or l['by_pay'])
        l['wait'] = bool(l['open'] and l['plan'] and blocked.get(l['plan']))
        if l['wait']: l['open'] = False
        l['pending'] = bool(l['pending'])
        ex = c.execute('select * from exams where lesson=?', (l['id'],)).fetchone()
        if ex:
            n, best = c.execute('select count(*),max(pct) from attempts where user=? and lesson=? and pending=0', (u['id'], l['id'])).fetchone()
            waiting = c.execute('select count(*) from attempts where user=? and lesson=? and pending=1', (u['id'], l['id'])).fetchone()[0]
            passed = best is not None and best >= ex['pass']
            l['exam'] = {'best': best, 'passed': passed, 'left': max(0, 3 - n - waiting), 'waiting': waiting, 'q': [], 'minutes': ex['minutes'] or 0, 'title': ex['title'] or ''}
            if l['open'] and not passed and n + waiting < 3:
                l['exam']['q'] = [{'t': q['t'], 'type': q.get('type', 'mcq'), 'o': q.get('o', []), 'p': q.get('p', 1)} for q in json.loads(ex['q'])]
            if (l['open'] or l['wait']) and not passed and l['plan']: blocked[l['plan']] = True
        h = c.execute('select q from hw where lesson=?', (l['id'],)).fetchone()
        if h and l['open']:
            a = c.execute('select answer,mark,note from answers where user=? and lesson=?', (u['id'], l['id'])).fetchone()
            l['hw'] = {'q': h['q'], 'done': dict(a) if a else None}
        rr = c.execute('select n from lesson_opens where user=? and lesson=?', (u['id'], l['id'])).fetchone()
        l['opens_used'] = int(rr['n'] if rr else 0)
        l['pdf'] = bool(l['open'] and c.execute('select 1 from pdfs where lesson=?', (l['id'],)).fetchone())
        if not l['open']: l['video'] = None
        out.append(l)
    return out

def exam_text(src, qjson):
    """نص المحرر: النص الأصلي لو موجود، وإلا نعيد بناءه من الأسئلة المحفوظة."""
    if src:
        return src
    try:
        items = json.loads(qjson or '[]')
    except Exception:
        return ''
    out = []
    for it in items:
        opts = it.get('o') or []
        if not opts:
            out.append(it.get('t', ''))
        else:
            lines = [it.get('t', '')]
            ai = it.get('c', it.get('a', 0))
            for i, o in enumerate(opts):
                lines.append(('*' if i == ai else '') + o)
            out.append('\n'.join(lines))
    return '\n\n'.join(out)

def board(c, grade):
    return [dict(r) for r in c.execute("""
      select u.id,u.name,u.gov,sum(b) as points from
        (select user,lesson,max(pct) b from attempts group by user,lesson) a
        join users u on u.id=a.user where u.grade=? group by u.id order by points desc""", (grade,))]

def board_all(c):
    return [dict(r) for r in c.execute("""
      select u.id,u.name,u.grade,u.gov,sum(b) as points from
        (select user,lesson,max(pct) b from attempts group by user,lesson) a
        join users u on u.id=a.user group by u.id order by points desc""")]

def discounted(c, uid, price):
    r = c.execute('select pct from discounts where user=?', (uid,)).fetchone()
    return round(price * (100 - r['pct']) / 100) if price and r else price

def public_user(u):
    return {'id': u['id'], 'name': u['name'], 'role': u['role'], 'grade': u['grade']}

def api(c, path, d, u, ip=''):
    s = lambda k: str(d.get(k, '')).strip()
    def num(k, lo=None, hi=None):
        v = s(k)
        need(re.fullmatch(r'-?\d{1,9}', v), 'قيمة غير صحيحة')
        v = int(v)
        if lo is not None: need(v >= lo, 'قيمة صغيرة')
        if hi is not None: need(v <= hi, 'قيمة كبيرة')
        return v

    if path == 'register':
        rate('reg:' + ip, 10, 3600)
        phone, parent, grade = s('phone'), s('parent'), num('grade')
        need(len(s('name').split()) >= 3, 'اكتب الاسم ثلاثي على الأقل')
        need(PHONE_RE.fullmatch(phone) and PHONE_RE.fullmatch(parent), 'رقم الموبايل غير صحيح')
        need(phone != parent, 'رقم ولي الأمر لازم يكون مختلف')
        need(grade in (1, 2, 3), 'اختار الصف')
        need(len(s('password')) >= 8, 'كلمة المرور 8 حروف على الأقل')
        need(s('gov') in GOVS, 'اختار المحافظة من القايمة')
        h = last = None
        if grade == 3:
            need(re.fullmatch(r'[23][0-9]{13}', s('nid')), 'الرقم القومي 14 رقم')
            key = c.execute("select v from secret where k='nid_key'").fetchone()['v']
            h = hmac.new(key.encode(), s('nid').encode(), 'sha256').hexdigest()
            last = s('nid')[-4:]
        try:
            c.execute("insert into users(role,name,phone,parent,gov,grade,pw,nid_hash,nid_last,created_at) values('student',?,?,?,?,?,?,?,?,?)",
                      (s('name'), phone, parent, s('gov'), grade, pw(s('password')), h, last, int(time.time())))
        except sqlite3.IntegrityError:
            raise Err('الحساب مسجل قبل كده')
        return {}

    if path == 'login':
        phone = s('phone')
        rate('login:' + phone, 5, 600)
        rate('loginip:' + ip, 30, 600)
        r = c.execute('select * from users where phone=?', (phone,)).fetchone()
        if not r or not check_pw(s('password'), r['pw']):
            raise Err('الرقم أو كلمة المرور غلط')
        tok = secrets.token_urlsafe(32)
        now = int(time.time())
        c.execute('delete from rate where key=?', ('login:' + phone,))
        if r['role'] == 'student':
            busy = c.execute('select 1 from sessions where user=? and revoked=0', (r['id'],)).fetchone()
            need(not busy, 'الحساب مفتوح على جهاز تاني. كلّم المدرس يفكّ الارتباط')
        c.execute('insert into sessions(token,user,created,last_seen,ua,ip) values(?,?,?,?,?,?)',
                  (tok, r['id'], now, now, s('ua')[:200], ip))
        if r['role'] != 'student':
            c.execute('update sessions set revoked=1 where user=? and token<>?', (r['id'], tok))
        return {'_token': tok}

    if path == 'pub':
        st = {x['k']: x['v'] for x in c.execute('select k,v from settings')}
        try:
            why = json.loads(st.get('why_cards') or '[]')
        except Exception:
            why = []
        pk = []
        for r in c.execute('''select cr.id,cr.grade,cr.title,cr.kind,cr.price,cr.days,cr.old_price,cr.offer_ends,cr.free,
                                (select count(*) from course_lessons where course=cr.id) count
                                from courses cr where cr.kind<>'lesson' order by cr.grade, cr.id'''):
            x = dict(r)
            nowp, oldp, ends = eff_price(x)
            x['price'] = nowp
            x['was'] = oldp
            x['offer_ends'] = ends
            x['lessons'] = [q[0] for q in c.execute('select lesson from course_lessons where course=?', (x['id'],))]
            pk.append(x)
        return {'packages': pk, 'numbers': st.get('numbers') or '',
                'vf_cash': st.get('vf_cash') or '', 'instapay': st.get('instapay') or '',
                'name': st.get('site_name') or 'منصتي', 'logo': st.get('logo') or '',
                'photo': st.get('hero_photo') or '', 'teacher': st.get('teacher_name') or 'المدرس',
                'subject': st.get('subject') or 'الفيزياء',
                'tagline': st.get('hero_tagline') or 'رحلتك بتبدأ هنا — خُد أول خطوة وأنت واثق',
                'sub': st.get('hero_sub') or 'حصص مسجلة، ملازم، امتحانات بعد كل حصة، ومتابعة ولي الأمر.',
                'about': st.get('about_text') or '', 'why': why if isinstance(why, list) else [],
                'video': st.get('video_url') or '', 'video_on': st.get('video_on') == '1',
                'accent': st.get('accent') or 'teal', 'pay_methods': st.get('pay_methods') or '',
                'contacts': [dict(r) for r in c.execute("select id,grp,title,dsc,icon,url from contacts where hidden=0 and coalesce(url,'')<>'' order by grp,sort,id")]}

    need(u, 'سجّل الدخول', 401)

    if path == 'theme':
        c.execute('update users set theme=? where id=?', ('dark' if d.get('dark') else 'light', u['id']))
        return {}

    if path == 'logout':
        c.execute('update sessions set revoked=1 where token=?', (u['_token'],))
        return {'_token': ''}

    staff = u['role'] != 'student'

    if path == 'setgov' and not staff:
        g = s('gov').strip()
        need(g in GOVS, 'اختار المحافظة من القايمة')
        c.execute("update users set gov=? where id=? and role='student'", (g, u['id']))
        audit(c, u, 'student.setgov', detail=g)
        return {'gov': g}

    if path == 'passwd':
        old_pw = s('old_password')
        new_pw = s('new_password')
        need(len(new_pw) >= 10, 'كلمة المرور الجديدة 10 حروف على الأقل')
        row = c.execute('select pw from users where id=?', (u['id'],)).fetchone()
        need(row and check_pw(old_pw, row['pw']), 'كلمة المرور الحالية غير صحيحة')
        c.execute('update users set pw=? where id=?', (pw(new_pw), u['id']))
        c.execute('update sessions set revoked=1 where user=? and token<>?', (u['id'], u['_token']))
        audit(c, u, 'staff.passwd')
        return {}

    if path == 'home':
        out = {'name': u['name'], 'role': u['role'], 'theme': u['theme'] or '', 'perms': sorted(perms_of(c, u)) if staff else []}
        r = c.execute("select v from settings where k='numbers'").fetchone()
        out['numbers'] = r['v'] if r else ''
        out['settings'] = {x['k']: x['v'] for x in c.execute("select k,v from settings where k in ('site_name','teacher_name','subject','vf_cash','instapay','logo','hero_photo','hero_tagline','hero_sub','about_text','why_cards','video_url','video_on','accent','pay_methods')")}
        out['logo'] = out['settings'].get('logo', '')
        if u['role'] in ('admin', 'teacher'):
            out['ai'] = ai_status(c, u['role'])
        if staff:
            out['lessons'] = [dict(r) for r in c.execute('select l.id,l.grade,l.title,l.free,l.days,coalesce(p.price,0) price from lessons l left join prices p on p.lesson=l.id order by l.grade,l.id')]
            out['plans'] = [dict(r) for r in c.execute('select * from plans')]
            out['courses'] = [dict(r) for r in c.execute("select cr.*,(select count(*) from course_lessons where course=cr.id) count from courses cr order by cr.grade desc, cr.kind, cr.id")]
            out['contacts'] = [dict(r) for r in c.execute('select * from contacts order by grp,sort,id')]
            out['threads'] = []
            for t in c.execute('''select t.id,t.user,t.last_at,u.name,u.phone,u.grade,
                (select count(*) from messages m where m.thread=t.id and m.role='student' and m.id>coalesce(t.teacher_seen,0)) unread,
                (select body from messages m where m.thread=t.id order by m.id desc limit 1) last_body,
                (select role from messages m where m.thread=t.id order by m.id desc limit 1) last_role
                from threads t join users u on u.id=t.user order by t.last_at desc'''):
                out['threads'].append(dict(t))
            out['chat_unread'] = sum(x['unread'] for x in out['threads'])
            out['lesson_items'] = [dict(r) for r in c.execute('select id,lesson,kind,title,video,minutes,lock,sort,q,tries from lesson_items order by lesson,sort,id')]
            for it in out['lesson_items']:
                it['hw'] = [dict(r) for r in c.execute('select id,title,video from item_hw where item=? order by sort,id', (it['id'],))]
            out['questions'] = [dict(r) for r in c.execute('''select q.*,u.name,u.phone,u.grade,coalesce(l.title,'') lesson
                from questions q join users u on u.id=q.user left join lessons l on l.id=q.lesson
                order by (q.answer is null) desc, q.id desc limit 200''')]
            for q in out['questions']:
                q['imgs'] = ([{'id': q['id']}] if q['img_path'] else []) + \
                    [{'id': r[0]} for r in c.execute('select id from question_imgs where question=?', (q['id'],))]
            for x in out['courses']:
                x['lessons'] = [r[0] for r in c.execute('select lesson from course_lessons where course=?', (x['id'],))]
            out['pays'] = [dict(r) for r in c.execute("select p.id,p.price,p.method,p.sender,p.img_path,u.name,u.phone,coalesce(l.title,cr.title,n.title) title from pays p join users u on u.id=p.user left join lessons l on l.id=p.lesson left join courses cr on (p.course is not null and cr.id=p.course) or (p.course is null and cr.legacy_plan=-p.lesson) left join plans n on n.id=-p.lesson where p.status='pending' order by p.id")]
            out['answers'] = [dict(r) for r in c.execute('select a.id,a.answer,u.name,l.title,h.q from answers a join users u on u.id=a.user join lessons l on l.id=a.lesson join hw h on h.lesson=a.lesson where a.mark is null')]
            out['orders'] = [dict(r) for r in c.execute("select o.id,o.address,o.status,u.name,u.phone,b.title,b.price from orders o join users u on u.id=o.user join booklets b on b.id=o.booklet where o.status!='delivered'")]
            out['essays'] = [dict(r) for r in c.execute("select e.id,e.text,e.qindex,e.created_at,e.attempt,e.user,u.name student,l.title lesson,a.pct,a.total_marks,a.mcq,(select q from exams x where x.lesson=e.lesson) examq from essays e join users u on u.id=e.user join lessons l on l.id=e.lesson join attempts a on a.id=e.attempt where e.mark is null order by e.attempt, e.qindex, e.id")]
            for e in out['essays']:
                try:
                    qs = json.loads(e.get('examq') or '[]')
                    q = qs[e['qindex']] if e['qindex'] < len(qs) else {}
                except Exception:
                    q = {}
                e['points'] = int(q.get('p', 4) or 4)
                e['qtext'] = q.get('t', '')
                e['imgs'] = [r[0] for r in c.execute('select id from essay_imgs where essay=?', (e['id'],))]
                done = c.execute('select coalesce(sum(mark),0) v, count(*) n from essays where attempt=? and mark is not null', (e['attempt'],)).fetchone()
                e['essay_done_pct'] = round((done['v'] or 0) / max(1, done['n']))
                e['essay_graded'] = done['n'] or 0
                try:
                    e['essay_max'] = round(sum(float(x.get('p', 4) or 4) for x in qs if x.get('type') == 'essay'), 2)
                except Exception:
                    e['essay_max'] = 0
                raw = 0
                for row2 in c.execute('select qindex,mark from essays where attempt=? and mark is not null', (e['attempt'],)).fetchall():
                    try:
                        p2 = float(qs[row2['qindex']].get('p', 4) or 4)
                    except Exception:
                        p2 = 4
                    raw += (row2['mark'] or 0) / 100 * p2
                e['essay_raw'] = round(raw, 2)
                e['pending_left'] = c.execute('select count(*) n from essays where attempt=? and mark is null', (e['attempt'],)).fetchone()['n']
            out['stats'] = {'students': c.execute("select count(*) n from users where role='student'").fetchone()['n'],
                            'pending': c.execute("select count(*) n from pays where status='pending'").fetchone()['n'],
                            'ungraded': c.execute("select count(*) n from essays where mark is null").fetchone()['n'],
                            'revenue': c.execute("select coalesce(sum(price),0) v from pays where status='approved'").fetchone()['v'],
                            'by_grade': {str(r['grade']): r['n'] for r in c.execute("select grade,count(*) n from users where role='student' group by grade")}}
            out['reports'] = [dict(r) for r in c.execute("select student,max(sent_at) sent_at from parent_reports group by student")]
            if u['role'] in ('admin', 'teacher'):
                out['assistants'] = [dict(r) for r in c.execute("select u.id,u.name,u.phone,p.p from users u left join perms p on p.user=u.id where u.role='assistant'")]
            # students + reports, batched (no N+1)
            out['students'] = [dict(r) for r in c.execute("select id,name,phone,parent,grade,nid_last,(select 1 from sessions s where s.user=users.id and s.revoked=0) online from users where role='student' order by grade,name")]
            scores = {}
            for r in c.execute('select a.user,a.lesson,max(a.pct) best,count(*) tries,l.title,e.pass from attempts a join lessons l on l.id=a.lesson left join exams e on e.lesson=l.id group by a.user,a.lesson'):
                scores.setdefault(r['user'], []).append(dict(r))
            marks = {}
            for r in c.execute('select a.user,l.title,a.mark from answers a join lessons l on l.id=a.lesson'):
                marks.setdefault(r['user'], []).append(dict(r))
            wk_from = int(time.time()) - 7 * 86400
            week = {}
            for r in c.execute('''select a.user,count(*) n,round(avg(a.pct)) avg,max(a.pct) best,min(a.pct) worst
                from attempts a where a.created_at>=? and a.pending=0 group by a.user''', (wk_from,)):
                week[r['user']] = dict(r)
            wbest = {}
            for r in c.execute('''select a.user,l.title,a.pct from attempts a join lessons l on l.id=a.lesson
                where a.created_at>=? and a.pending=0 order by a.pct desc''', (wk_from,)):
                wbest.setdefault(r['user'], []).append(dict(r))
            whw = {r['user']: r['n'] for r in c.execute('select user,count(*) n from answers where rowid in (select max(id) from answers group by user,lesson) group by user')}
            wpay = {r['user']: r['v'] for r in c.execute("select user,coalesce(sum(price),0) v from pays where status='approved' and created_at>=? group by user", (wk_from,))}
            wpend = {r['user']: r['n'] for r in c.execute('select user,count(*) n from essays where mark is null group by user')}
            for st in out['students']:
                sc = scores.get(st['id'], [])
                lines = ['تقرير الطالب ' + st['name']] + ['امتحان %s: %s%%' % (x['title'], x['best']) for x in sc]
                lines += ['واجب %s: %s' % (x['title'], 'مستني التصحيح' if x['mark'] is None else '%s من 100' % x['mark']) for x in marks.get(st['id'], [])]
                st['report'] = '\n'.join(lines if len(lines) > 1 else lines + ['لسه ماحلش أي امتحان أو واجب'])
                st['stuck'] = [{'id': x['lesson'], 'title': x['title']} for x in sc if x['pass'] and x['tries'] >= 3 and (x['best'] or 0) < x['pass']]
                w = week.get(st['id'])
                ranked = wbest.get(st['id'], [])
                avg_all = round(sum(x['best'] for x in sc) / len(sc)) if sc else 0
                rk = next((n for n, b in enumerate(board(c, st['grade']), 1) if b['id'] == st['id']), None)
                lines = ['تقرير الأسبوع — %s' % st['name'], 'الصف %s' % ({3: 'الثالث', 2: 'الثاني', 1: 'الأول'}[st['grade']] or ''), '']
                if w:
                    lines.append('امتحانات الأسبوع: %d — المتوسط %s%%' % (w['n'], w['avg']))
                    if ranked:
                        lines.append('أعلى حصة: %s (%s%%)' % (ranked[0]['title'], ranked[0]['pct']))
                        if len(ranked) > 1:
                            lines.append('أقل حصة: %s (%s%%)' % (ranked[-1]['title'], ranked[-1]['pct']))
                else:
                    lines.append('امتحانات الأسبوع: مفيش امتحانات اتعملت الأسبوع ده')
                lines.append('واجبات: %d — %d مستني التصحيح' % (whw.get(st['id'], 0), wpend.get(st['id'], 0)))
                if wpay.get(st['id']):
                    lines.append('مدفوعات الأسبوع: %s ج.م' % wpay[st['id']])
                lines.append('المتوسط العام: %s%% — ترتيبه في الصف: %s' % (avg_all, ('#' + str(rk)) if rk else '—'))
                if st['stuck']:
                    lines.append('محتاج مراجعة: ' + '، '.join(x['title'] for x in st['stuck'][:3]))
                lines.append('')
                lines.append('تقرير أسبوعي من منصة منصتي')
                st['week'] = '\n'.join(lines)
            out['board'] = {g: [{'name': r['name'], 'points': r['points'], 'gov': r['gov']} for r in board(c, g)[:10]] for g in (1, 2, 3)}
            out['board_all'] = [{'name': r['name'], 'points': r['points'], 'gov': r['gov'], 'grade': r['grade']} for r in board_all(c)[:20]]
            out['exam_info'] = {}
            for r in c.execute('select lesson,pass,q,src,minutes,title from exams'):
                try:
                    qlist = json.loads(r['q'] or '[]')
                except Exception:
                    qlist = []
                out['exam_info'][r['lesson']] = {'pass': r['pass'], 'q': len(qlist), 'list': qlist,
                                                 'text': exam_text(r['src'], r['q'])[:4000],
                                                 'minutes': r['minutes'] or 0, 'title': r['title'] or ''}
            out['codes'] = [dict(r) for r in c.execute("""
                select cd.code, cd.lesson, cd.used_at, coalesce(l.title,n.title) title, u.name used_name, u.phone used_phone
                from codes cd left join lessons l on l.id=cd.lesson left join plans n on n.id=-cd.lesson
                left join users u on u.id=cd.used_by order by cd.rowid desc limit 300""")]
            out['discounts'] = {r['user']: r['pct'] for r in c.execute('select user,pct from discounts')}
            out['items'] = [{'v': 'l%d' % l['id'], 't': '%s (صف %s)' % (l['title'], l['grade'])} for l in c.execute('select id,title,grade from lessons order by grade,id')]
            if u['role'] == 'assistant':
                mine = perms_of(c, u)
                if 'payments' not in mine: out['pays'] = []
                if 'students' not in mine:
                    out['students'] = []
                    out['assistants'] = []
                if 'content' not in mine:
                    out['answers'] = []
                    out['orders'] = []
        else:
            out['phone'] = u['phone']
            out['grade'] = u['grade']
            out['gov'] = u['gov']
            out['lessons'] = lessons_for(c, u)
            b = board(c, u['grade'])
            out['top'] = [{'name': r['name'], 'points': r['points'], 'gov': r['gov']} for r in b[:10]]
            out['top_all'] = [{'name': r['name'], 'points': r['points'], 'gov': r['gov'], 'grade': r['grade']} for r in board_all(c)[:10]]
            out['rank'] = next((n for n, r in enumerate(b, 1) if r['id'] == u['id']), None)
            out['booklets'] = [dict(r) for r in c.execute('select * from booklets where grade=?', (u['grade'],))]
            out['courses'] = []
            for r in c.execute('''select cr.id,cr.grade,cr.title,cr.kind,cr.price,cr.days,cr.free,cr.old_price,cr.offer_ends,
                  (select count(*) from course_lessons x where x.course=cr.id) count
                  from courses cr where cr.grade=? and coalesce(cr.free,0)=0 order by cr.kind,cr.id''', (u['grade'],)):
                row = dict(r)
                row['lessons'] = [x[0] for x in c.execute('select lesson from course_lessons where course=? order by lesson', (row['id'],))]
                try:
                    row['price'] = eff_price(row)[0]
                except Exception:
                    pass
                out['courses'].append(row)
            out['contacts'] = [dict(r) for r in c.execute("select id,grp,title,dsc,icon,url from contacts where hidden=0 and coalesce(url,'')<>'' order by grp,sort,id")]
            items = [dict(r) for r in c.execute('select id,lesson,kind,title,video,minutes,lock,sort,tries from lesson_items where lesson in (select id from lessons where grade=?) order by lesson,sort,id', (u['grade'],))]
            prog = {r['item']: dict(r) for r in c.execute('select item,done,score,at,tries from item_progress where user=?', (u['id'],))}
            hws = {}
            for r in c.execute('select h.id,h.item,h.title,h.video from item_hw h join lesson_items i on i.id=h.item where i.lesson in (select id from lessons where grade=?) order by h.sort,h.id', (u['grade'],)):
                hws.setdefault(r['item'], []).append(dict(r))
            for it in items:
                p = prog.get(it['id']) or {}
                it['done'] = bool(p.get('done'))
                it['score'] = p.get('score')
                if it['kind'] in ('homework', 'solution'):
                    it['hw'] = hws.get(it['id'], [])
            out['lesson_items'] = items
            th = c.execute('select * from threads where user=?', (u['id'],)).fetchone()
            if th:
                out['unread'] = c.execute("select count(*) n from messages where thread=? and role='teacher' and id>?",
                                          (th['id'], th['student_seen'] or 0)).fetchone()['n']
            else:
                out['unread'] = 0
            out['questions'] = [dict(r) for r in c.execute('''select q.id,q.body,q.answer,q.created_at,q.answered_at,q.img_path,
                coalesce(l.title,'') lesson from questions q left join lessons l on l.id=q.lesson
                where q.user=? order by q.id desc limit 30''', (u['id'],))]
            for q in out['questions']:
                q['imgs'] = ([{'id': q['id'], 'q': q['id']}] if q['img_path'] else []) + \
                    [{'id': r[0], 'q': q['id']} for r in c.execute('select id from question_imgs where question=?', (q['id'],))]
            out['my_pays'] = [dict(r) for r in c.execute("""
                select p.id,p.price,p.method,p.status,p.created_at,
                       coalesce(l.title,cr.title,n.title) title,
                       (select count(*) from course_lessons x where x.course=coalesce(p.course,cr.id)) lessons
                from pays p left join lessons l on l.id=p.lesson left join courses cr on (p.course is not null and cr.id=p.course) or (p.course is null and cr.legacy_plan=-p.lesson) left join plans n on n.id=-p.lesson
                where p.user=? order by p.id desc limit 20""", (u['id'],))]
            out['orders'] = [dict(r) for r in c.execute('select b.title,o.status from orders o join booklets b on b.id=o.booklet where o.user=?', (u['id'],))]
            out['plans'] = [dict(r) for r in c.execute("""select n.*,(select count(*) from plan_lessons where plan=n.id) count,
                coalesce((select 'approved' from codes where used_by=:u and lesson=-n.id),(select status from pays where user=:u and lesson=-n.id and status!='rejected')) state
                from plans n where grade=:g""", {'u': u['id'], 'g': u['grade']})]
            out['courses'] = [dict(r) for r in c.execute('''
                select cr.*, (select count(*) from course_lessons where course=cr.id) count,
                  coalesce((select 'approved' from codes k where k.used_by=:u and (k.course=cr.id or (k.course is null and (k.lesson=cr.legacy_lesson or -k.lesson=cr.legacy_plan)))),
                           (select status from pays y where y.user=:u and (y.course=cr.id or (y.course is null and (y.lesson=cr.legacy_lesson or -y.lesson=cr.legacy_plan))) and y.status!='rejected')) state
                from courses cr where grade=:g order by kind desc, id''', {'u': u['id'], 'g': u['grade']})]
            for x in out['courses']:
                x['lessons'] = [r[0] for r in c.execute('select lesson from course_lessons where course=?', (x['id'],))]
                nowp, oldp, ends = eff_price(x)
                x['offer_active'] = bool(oldp and ends)
                x['old_price'] = oldp
                x['offer_ends'] = ends
                x['price'] = discounted(c, u['id'], nowp)
            for x in out['lessons'] + out['plans']:
                x['price'] = discounted(c, u['id'], x['price'])
        return out

    # ---------- student actions ----------
    if path == 'results' and not staff:
        rows = [dict(r) for r in c.execute('''select a.id,a.lesson,a.pct,a.pending,a.created_at,a.mcq,a.essay_total,a.total_marks,l.title,
            (select count(*) from attempts x where x.user=a.user and x.lesson=a.lesson) tries
            from attempts a join lessons l on l.id=a.lesson where a.user=? order by a.id desc''', (u['id'],))]
        graded = [r for r in rows if not r['pending']]
        avg = round(sum(r['pct'] for r in graded) / len(graded)) if graded else 0
        b = board(c, u['grade'])
        rank = next((n for n, r in enumerate(b, 1) if r['id'] == u['id']), None)
        return {'attempts': rows, 'average': avg, 'rank': rank,
                'points': next((r['points'] for r in b if r['id'] == u['id']), 0)}

    if path == 'redeem' and not staff:
        rate('redeem:%d' % u['id'], 10, 600)
        code = s('code').upper()
        need(re.fullmatch(r'MN-[0-9A-F]{10}', code), 'الكود غير صحيح')
        cur = c.execute("""update codes set used_by=?,used_at=? where code=? and used_by is null
            and (lesson in (select id from lessons where grade=?) or -lesson in (select id from plans where grade=?))
            and lesson not in (select lesson from codes where used_by=?)""",
            (u['id'], int(time.time()), code, u['grade'], u['grade'], u['id']))
        need(cur.rowcount, 'الكود غير صالح لصفك أو مستخدم')
        audit(c, u, 'redeem', code)
        return {}

    if path == 'open_lesson' and not staff:
        lid = num('lesson')
        l = c.execute('select * from lessons where id=? and grade=?', (lid, u['grade'])).fetchone()
        need(l, 'الحصة غير موجودة')
        need(bool(l['free']) or lid in unlocked_lessons(c, u['id']), 'الحصة مقفولة', 403)
        r0 = c.execute("select v from settings where k='open_limit'").fetchone()
        try:
            limit = int((r0['v'] if r0 else '') or 3)
        except Exception:
            limit = 3
        limit = max(1, min(limit, 99))
        row = c.execute('select n from lesson_opens where user=? and lesson=?', (u['id'], lid)).fetchone()
        used = int(row['n'] if row else 0)
        if used >= limit:
            return {'ok': False, 'used': used, 'limit': limit}
        ts = int(time.time())
        if row:
            c.execute('update lesson_opens set n=n+1, last_at=? where user=? and lesson=?', (ts, u['id'], lid))
        else:
            c.execute('insert into lesson_opens(user,lesson,n,last_at) values(?,?,1,?)', (u['id'], lid, ts))
        return {'ok': True, 'used': used + 1, 'limit': limit}

    if path == 'getpdf' and not staff:
        row = c.execute('select pdfs.path,pdfs.size from pdfs where lesson=?', (num('lesson'),)).fetchone()
        need(row, 'مفيش ملف')
        l = next((x for x in lessons_for(c, u) if x['id'] == num('lesson')), None)
        need(l and l.get('pdf'), 'الملف غير متاح')
        return {'file': row['path'], 'name': 'lesson-%d.pdf' % num('lesson'), 'ctype': 'application/pdf'}

    if path == 'buy' and not staff:
        rate('buy:%d' % u['id'], 10, 3600)
        b = c.execute('select id from booklets where id=? and grade=?', (num('booklet'), u['grade'])).fetchone()
        need(b and 10 <= len(s('address')) <= 300, 'اكتب العنوان بالتفصيل')
        need(not c.execute("select 1 from orders where user=? and booklet=? and status!='delivered'", (u['id'], b['id'])).fetchone(), 'طلبتها قبل كده')
        c.execute("insert into orders(user,booklet,address,status,created_at) values(?,?,?,'new',?)", (u['id'], b['id'], s('address'), int(time.time())))
        return {}

    if path == 'answer' and not staff:
        l = next((x for x in lessons_for(c, u) if x['id'] == num('lesson')), None)
        need(l and l.get('hw') and not l['hw']['done'] and 0 < len(s('answer')) <= 3000, 'اكتب إجابتك (مرة واحدة)')
        c.execute('insert into answers(user,lesson,answer) values(?,?,?)', (u['id'], l['id'], s('answer')))
        return {}

    if path == 'submit' and not staff:
        rate('submit:%d' % u['id'], 30, 600)
        l = next((x for x in lessons_for(c, u) if x['id'] == num('lesson')), None)
        need(l and l.get('exam') and l['exam']['q'], 'الامتحان غير متاح')
        q = json.loads(c.execute('select q from exams where lesson=?', (l['id'],)).fetchone()['q'])
        need(len(q) > 0, 'الامتحان غير متاح')
        mcq = 0
        essays = []
        for i, x in enumerate(q):
            if x.get('type') == 'essay':
                essays.append((i, s('q%d' % i)[:3000]))
            elif s('q%d' % i) == str(x['c']):
                mcq += float(x.get('p', 1) or 1)
        mcq = round(mcq, 2)
        tm = total_marks(q)
        pct = round(100 * mcq / tm) if tm else 0
        cur = c.execute('insert into attempts(user,lesson,pct,created_at,pending,mcq,essay_total,total_marks) values(?,?,?,?,?,?,?,?)',
                        (u['id'], l['id'], pct, int(time.time()), 1 if essays else 0, mcq, 0, tm))
        try:
            for i, x in enumerate(q):
                if x.get('type') == 'essay':
                    c.execute('insert into attempt_answers(attempt,user,lesson,qindex,chosen,ok,type) values(?,?,?,?,?,?,?)',
                              (cur.lastrowid, u['id'], l['id'], i, s('q%d' % i)[:500], None, 'essay'))
                else:
                    pick = s('q%d' % i)
                    c.execute('insert into attempt_answers(attempt,user,lesson,qindex,chosen,ok,type) values(?,?,?,?,?,?,?)',
                              (cur.lastrowid, u['id'], l['id'], i, pick[:200], 1 if pick == str(x.get('c')) else 0, 'mcq'))
        except Exception:
            pass
        for i, txt in essays:
            ecur = c.execute('insert into essays(attempt,user,lesson,qindex,text,created_at) values(?,?,?,?,?,?)',
                             (cur.lastrowid, u['id'], l['id'], i, txt, int(time.time())))
            img = str(d.get('img%d' % i) or '')
            if img:
                m = re.fullmatch(r'data:image/(png|jpeg);base64,([A-Za-z0-9+/=]+)', img)
                if m and len(img) < 3_200_000:
                    try:
                        raw = base64.b64decode(m.group(2) + '=' * (-len(m.group(2)) % 4), validate=False)
                    except Exception:
                        raw = b''
                    if raw and len(raw) < 2_500_000:
                        rel = os.path.join('essays', '%s.%s' % (secrets.token_hex(16), 'png' if m.group(1) == 'png' else 'jpg'))
                        full = os.path.join(FILES, rel)
                        os.makedirs(os.path.dirname(full), exist_ok=True)
                        open(full, 'wb').write(raw)
                        c.execute('insert into essay_imgs(essay,path) values(?,?)', (ecur.lastrowid, rel))
        return {'pct': pct, 'waiting_manual': bool(essays)}

    if path == 'pay' and not staff:
        rate('pay:%d' % u['id'], 10, 3600)
        need(collecting_open(c), 'التحصيل مش متاح دلوقتي، تواصل مع المدرس')
        if d.get('course'):
            cr = c.execute('select * from courses where id=? and grade=?', (num('course'), u['grade'])).fetchone()
            need(cr, 'الاشتراك غير متاح')
            cr = dict(cr)
            cr['price'] = eff_price(cr)[0]
            need((cr['price'] or 0) > 0 and not cr['free'], 'السعر مش محدد للكورس ده — تواصل مع المدرس')
            need(not c.execute("select 1 from pays where user=? and course=? and status!='rejected'", (u['id'], cr['id'])).fetchone(), 'الاشتراك غير متاح')
            item = {'id': -cr['id'], 'course': cr['id'], 'price': cr['price']}
        elif d.get('plan'):
            p = c.execute('select * from plans where id=? and grade=?', (num('plan'), u['grade'])).fetchone()
            need(p and not c.execute("select 1 from pays where user=? and lesson=? and status!='rejected'", (u['id'], -p['id'])).fetchone(), 'الاشتراك غير متاح')
            item = {'id': -p['id'], 'price': p['price'], 'open': False, 'wait': False, 'pending': False}
        else:
            item = next((x for x in lessons_for(c, u) if x['id'] == num('lesson')), None)
            need(item and item['price'] and not item['open'] and not item['wait'] and not item['pending'], 'الحصة غير متاحة للدفع')
        need(s('method') in ('InstaPay', 'Vodafone Cash', 'Fawry'), 'اختار وسيلة دفع')
        need(5 <= len(s('sender')) <= 50, 'اكتب الرقم أو الحساب المحول منه')
        m = re.fullmatch(r'data:image/(png|jpeg);base64,([A-Za-z0-9+/=]+)', s('img'))
        need(m and len(s('img')) < 2_800_000, 'ارفع صورة PNG أو JPG أقل من 2 ميجا')
        need(m.group(2)[:5] in ('iVBOR', '/9j/2', '/9j/4'), 'الملف مش صورة صحيحة')
        raw = base64.b64decode(m.group(2), validate=False)
        need(len(raw) < 2_000_000, 'الصورة كبيرة')
        rel = os.path.join('receipts', '%s.%s' % (secrets.token_hex(16), 'png' if m.group(1) == 'png' else 'jpg'))
        full = os.path.join(FILES, rel)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        open(full, 'wb').write(raw)
        price = discounted(c, u['id'], item['price'])
        c.execute("insert into pays(user,lesson,price,method,sender,img_path,status,created_at,course) values(?,?,?,?,?,?,'pending',?,?)",
                  (u['id'], item['id'], price, s('method'), s('sender'), rel, int(time.time()), item.get('course')))
        audit(c, u, 'pay.request', item['id'], '%s %s' % (price, s('method')))
        return {}

    if path == 'item_get' and not staff:
        iid = num('item')
        it = c.execute('select * from lesson_items where id=?', (iid,)).fetchone()
        need(it, 'العنصر غير موجود')
        need(c.execute('select 1 from lessons where id=? and grade=?', (it['lesson'], u['grade'])).fetchone(), 'العنصر غير متاح')
        qs = json.loads(it['q'] or '[]')
        p = c.execute('select done,score,tries from item_progress where user=? and item=?', (u['id'], iid)).fetchone()
        used = int((p['tries'] if p and p['tries'] else 0))
        lim = int(it['tries'] or 3)
        reveal = used >= lim
        blocked_by = ''
        for r in c.execute("select id,title from lesson_items where lesson=? and sort<? and kind in ('quiz','cumulative','final') and lock=1 order by sort", (it['lesson'], it['sort'])):
            pr = c.execute('select done from item_progress where user=? and item=?', (u['id'], r['id'])).fetchone()
            if not (pr and pr['done']):
                blocked_by = r['title'] or 'السؤال اللي قبلها'
                break
        hw = [dict(r) for r in c.execute('select id,title,video from item_hw where item=? order by sort,id', (iid,))]
        qout = []
        for x in qs:
            y = {'t': x.get('t'), 'o': x.get('o') or []}
            if reveal:
                y['c'] = x.get('c', 0)
                y['e'] = x.get('e', '')
            qout.append(y)
        return {'id': it['id'], 'kind': it['kind'], 'title': it['title'], 'video': it['video'], 'minutes': it['minutes'],
                'lock': bool(it['lock']), 'questions': qout, 'blocked_by': blocked_by,
                'tries': lim, 'used': used, 'left': max(0, lim - used), 'reveal': reveal,
                'hw': hw, 'done': bool(p['done']) if p else False, 'score': p['score'] if p else None}

    if path == 'item_done' and not staff:
        iid = num('item')
        it = c.execute('select * from lesson_items where id=?', (iid,)).fetchone()
        need(it, 'العنصر غير موجود')
        need(c.execute('select 1 from lessons where id=? and grade=?', (it['lesson'], u['grade'])).fetchone(), 'العنصر غير متاح')
        c.execute('insert into item_progress(user,item,lesson,done,at) values(?,?,?,1,?) on conflict(user,item) do update set done=1,at=excluded.at',
                  (u['id'], iid, it['lesson'], int(time.time())))
        if it['kind'] == 'video':
            for r in c.execute("select id from lesson_items where lesson=? and sort>? and kind in ('quiz','cumulative','final')", (it['lesson'], it['sort'])):
                c.execute('update item_progress set tries=0 where user=? and item=? and done=0', (u['id'], r['id']))
        return {}

    if path == 'item_submit' and not staff:
        iid = num('item')
        it = c.execute('select * from lesson_items where id=?', (iid,)).fetchone()
        need(it, 'العنصر غير موجود')
        need(c.execute('select 1 from lessons where id=? and grade=?', (it['lesson'], u['grade'])).fetchone(), 'العنصر غير متاح')
        qs = json.loads(it['q'] or '[]')
        need(qs, 'العنصر مالوش أسئلة')
        ans = d.get('answers') or []
        need(isinstance(ans, list) and len(ans) == len(qs), 'الإجابات ناقصة')
        prog = c.execute('select done,score,tries from item_progress where user=? and item=?', (u['id'], iid)).fetchone()
        used = int((prog['tries'] if prog and prog['tries'] else 0))
        lim = int(it['tries'] or 3)
        need(used < lim, 'خلصت محاولاتك — شوف جزء الشرح تاني وبعدين جاوب')
        score = 0
        total = sum(int(x.get('p', 1)) for x in qs)
        details = []
        for i, x in enumerate(qs):
            ok = str(ans[i]) == str(x.get('c'))
            if ok:
                score += int(x.get('p', 1))
            details.append({'q': x.get('t'), 'right': '', 'ok': ok, 'pick': (x.get('o') or [''])[int(ans[i])] if str(ans[i]).isdigit() and int(ans[i]) < len(x.get('o') or []) else ''})
        pct = round(100 * score / total) if total else 0
        used += 1
        reveal = used >= lim
        passed = pct >= 100
        done = 1 if (passed or not it['lock']) else 0
        if reveal:
            for i, x in enumerate(qs):
                details[i]['e'] = x.get('e', '')
                details[i]['right'] = (x.get('o') or [''])[x.get('c', 0)] if x.get('o') else ''
        c.execute('insert into item_progress(user,item,lesson,done,score,at,tries) values(?,?,?,?,?,?,?) on conflict(user,item) do update set done=excluded.done,score=excluded.score,at=excluded.at,tries=excluded.tries',
                  (u['id'], iid, it['lesson'], done, pct, int(time.time()), used))
        return {'pct': pct, 'details': details, 'lock': bool(it['lock']), 'passed': passed,
                'reveal': reveal, 'left': max(0, lim - used), 'used': used, 'tries': lim}

    if path == 'chat_get' and not staff:
        th = c.execute('select * from threads where user=?', (u['id'],)).fetchone()
        if not th:
            return {'thread': None, 'messages': [], 'unread': 0}
        msgs = [dict(r) for r in c.execute('select * from messages where thread=? order by id', (th['id'],))]
        for m in msgs:
            m['imgs'] = [r[0] for r in c.execute('select id from message_imgs where message=?', (m['id'],))]
        last = c.execute('select max(id) v from messages where thread=?', (th['id'],)).fetchone()['v'] or 0
        c.execute('update threads set student_seen=? where id=?', (last, th['id']))
        return {'thread': th['id'], 'messages': msgs, 'unread': 0}

    if path == 'chat_send' and not staff:
        rate('chat:%d' % u['id'], 30, 600)
        body = s('body')
        imgs = d.get('imgs') or []
        need(1 <= len(body) <= 2000 or (isinstance(imgs, list) and imgs), 'اكتب رسالتك')
        need(isinstance(imgs, list) and len(imgs) <= 5, 'أقصى ٥ صور في الرسالة')
        now = int(time.time())
        th = c.execute('select * from threads where user=?', (u['id'],)).fetchone()
        if not th:
            cur = c.execute('insert into threads(user,created_at,last_at) values(?,?,?)', (u['id'], now, now))
            tid = cur.lastrowid
        else:
            tid = th['id']
        reply_to = 0
        try:
            reply_to = int(str(d.get('reply_to') or 0))
        except Exception:
            reply_to = 0
        cur = c.execute('insert into messages(thread,sender,role,body,reply_to,created_at) values(?,?,?,?,?,?)',
                        (tid, u['id'], 'student', body[:2000], reply_to, now))
        mid = cur.lastrowid
        saved = 0
        for img in imgs:
            img = str(img)
            m = re.fullmatch(r'data:image/(png|jpeg);base64,([A-Za-z0-9+/=]+)', img)
            need(m and len(img) < 2_800_000, 'ارفع صور PNG أو JPG أقل من 2 ميجا للصورة')
            raw = base64.b64decode(m.group(2) + '=' * (-len(m.group(2)) % 4), validate=False)
            need(len(raw) < 2_000_000, 'الصورة كبيرة')
            rel = os.path.join('questions', '%s.%s' % (secrets.token_hex(16), 'png' if m.group(1) == 'png' else 'jpg'))
            full = os.path.join(FILES, rel)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            open(full, 'wb').write(raw)
            c.execute('insert into message_imgs(message,path) values(?,?)', (mid, rel))
            saved += 1
        c.execute('update threads set last_at=?,student_seen=? where id=?', (now, mid, tid))
        audit(c, u, 'chat.send', mid, '%d صور' % saved)
        return {'id': mid, 'thread': tid}

    if path == 'mistakes' and not staff:
        rows = []
        exams = {}
        for r in c.execute('''select aa.*, l.title, a.created_at, a.pct, e.mark emark, e.note enote from attempt_answers aa
            join attempts a on a.id=aa.attempt join lessons l on l.id=aa.lesson
            left join essays e on e.attempt=aa.attempt and e.qindex=aa.qindex
            where aa.user=? order by aa.attempt desc, aa.qindex''', (u['id'],)):
            d = dict(r)
            if d['lesson'] not in exams:
                ex = c.execute('select q from exams where lesson=?', (d['lesson'],)).fetchone()
                try:
                    exams[d['lesson']] = json.loads(ex['q']) if ex and ex['q'] else []
                except Exception:
                    exams[d['lesson']] = []
            qs = exams.get(d['lesson']) or []
            q = qs[d['qindex']] if d['qindex'] < len(qs) else None
            if not q:
                continue
            d['question'] = q.get('t', '')
            d['type'] = q.get('type', 'mcq')
            d['explain'] = q.get('e', '')
            if d['type'] == 'mcq':
                opts = q.get('o') or []
                d['right'] = opts[q.get('c', 0)] if 0 <= q.get('c', 0) < len(opts) else ''
                ch = str(d.get('chosen') or '')
                d['mine'] = opts[int(ch)] if ch.isdigit() and int(ch) < len(opts) else ch
                if d.get('ok'):
                    continue
            else:
                # المقالي بيدخل الأخطاء بس لو الدرجة ناقصة وبعد التصحيح
                if d.get('emark') is None or (d.get('emark') or 0) >= 100:
                    continue
                d['note'] = d.get('enote') or ''
                try:
                    d['got'] = round((d.get('emark') or 0) / 100 * float(q.get('p', 4) or 4), 2)
                except Exception:
                    d['got'] = None
            rows.append(d)
        return {'mistakes': rows[:200]}

    if path == 'attempt_review' and not staff:
        a = c.execute('select * from attempts where id=? and user=?', (num('attempt'), u['id'])).fetchone()
        need(a, 'الامتحان مش موجود')
        ex = c.execute('select q,title from exams where lesson=?', (a['lesson'],)).fetchone()
        try:
            qs = json.loads(ex['q']) if ex and ex['q'] else []
        except Exception:
            qs = []
        ans = {r['qindex']: dict(r) for r in c.execute('select * from attempt_answers where attempt=?', (a['id'],))}
        es = {r['qindex']: dict(r) for r in c.execute('select * from essays where attempt=?', (a['id'],))}
        out = []
        for i, q in enumerate(qs):
            typ = q.get('type', 'mcq')
            p = float(q.get('p', 1) or 1)
            item = {'i': i, 'type': typ, 't': q.get('t', ''), 'p': p}
            if typ == 'essay':
                e = es.get(i) or {}
                item['text'] = e.get('text', '')
                item['mark'] = e.get('mark')
                item['note'] = e.get('note', '')
                item['got'] = round((e.get('mark') or 0) / 100 * p, 2) if e.get('mark') is not None else None
                item['imgs'] = [r[0] for r in c.execute('select id from essay_imgs where essay=?', (e.get('id'),))] if e.get('id') else []
            else:
                opts = q.get('o') or []
                ci = int(q.get('c', 0) or 0)
                ch = str((ans.get(i) or {}).get('chosen') or '')
                item['options'] = opts
                item['correct'] = opts[ci] if 0 <= ci < len(opts) else ''
                item['correct_index'] = ci
                item['mine'] = opts[int(ch)] if ch.isdigit() and int(ch) < len(opts) else ch
                item['mine_index'] = int(ch) if ch.isdigit() else -1
                item['ok'] = bool((ans.get(i) or {}).get('ok'))
                item['explain'] = q.get('e', '')
            out.append(item)
        return {'attempt': {'id': a['id'], 'pct': a['pct'], 'pending': a['pending'], 'mcq': a['mcq'],
                            'essay_total': a['essay_total'], 'total_marks': a['total_marks'],
                            'created_at': a['created_at'], 'title': (ex['title'] if ex else '') or ''},
                'questions': out}

    if path == 'ask' and not staff:
        rate('ask:%d' % u['id'], 10, 3600)
        body = s('body')
        need(5 <= len(body) <= 2000, 'اكتب سؤالك (٥ حروف على الأقل)')
        lid = 0
        try:
            lid = int(str(d.get('lesson') or 0))
        except Exception:
            lid = 0
        if lid:
            need(c.execute('select 1 from lessons where id=? and grade=?', (lid, u['grade'])).fetchone(), 'الدرس غير متاح')
        imgs = d.get('imgs') or []
        if s('img'):
            imgs = [s('img')]
        need(isinstance(imgs, list) and len(imgs) <= 5, 'أقصى ٥ صور للسؤال')
        saved = []
        for img in imgs:
            img = str(img)
            m = re.fullmatch(r'data:image/(png|jpeg);base64,([A-Za-z0-9+/=]+)', img)
            need(m and len(img) < 2_800_000, 'ارفع صور PNG أو JPG أقل من 2 ميجا للصورة')
            raw = base64.b64decode(m.group(2) + '=' * (-len(m.group(2)) % 4), validate=False)
            need(len(raw) < 2_000_000, 'الصورة كبيرة')
            rel = os.path.join('questions', '%s.%s' % (secrets.token_hex(16), 'png' if m.group(1) == 'png' else 'jpg'))
            full = os.path.join(FILES, rel)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            open(full, 'wb').write(raw)
            saved.append(rel)
        cur = c.execute('insert into questions(user,grade,lesson,body,img_path,created_at) values(?,?,?,?,?,?)',
                        (u['id'], u['grade'], lid, body[:2000], saved[0] if saved else '', int(time.time())))
        for rel in saved[1:]:
            c.execute('insert into question_imgs(question,path) values(?,?)', (cur.lastrowid, rel))
        audit(c, u, 'question.ask', cur.lastrowid, '%d صور' % len(saved))
        return {'id': cur.lastrowid}

    # ---------- staff actions ----------
    require(c, u, path)

    if path == 'chat_thread':
        tid = num('thread')
        th = c.execute('select * from threads where id=?', (tid,)).fetchone()
        need(th, 'المحادثة غير موجودة')
        msgs = [dict(r) for r in c.execute('select * from messages where thread=? order by id', (tid,))]
        for m in msgs:
            m['imgs'] = [r[0] for r in c.execute('select id from message_imgs where message=?', (m['id'],))]
        last = c.execute('select max(id) v from messages where thread=?', (tid,)).fetchone()['v'] or 0
        c.execute('update threads set teacher_seen=? where id=?', (last, tid))
        return {'messages': msgs, 'user': th['user']}

    if path == 'chat_reply':
        tid = num('thread')
        th = c.execute('select * from threads where id=?', (tid,)).fetchone()
        need(th, 'المحادثة غير موجودة')
        need(1 <= len(s('body')) <= 2000, 'اكتب الرد')
        reply_to = 0
        try:
            reply_to = int(str(d.get('reply_to') or 0))
        except Exception:
            reply_to = 0
        now = int(time.time())
        cur = c.execute('insert into messages(thread,sender,role,body,reply_to,created_at) values(?,?,?,?,?,?)',
                        (tid, u['id'], 'teacher', s('body')[:2000], reply_to, now))
        c.execute('update threads set last_at=?,teacher_seen=? where id=?', (now, cur.lastrowid, tid))
        audit(c, u, 'chat.reply', tid)
        return {'id': cur.lastrowid}

    if path == 'answer_question':
        need(3 <= len(s('answer')) <= 2000, 'اكتب الرد (٣ حروف على الأقل)')
        cur = c.execute('update questions set answer=?,answered_by=?,answered_at=? where id=?',
                        (s('answer')[:2000], u['id'], int(time.time()), num('id')))
        need(cur.rowcount, 'السؤال غير موجود')
        audit(c, u, 'question.answer', num('id'))
        return {}

    if path == 'delete_question':
        cur = c.execute('delete from questions where id=?', (num('id'),))
        need(cur.rowcount, 'السؤال غير موجود')
        audit(c, u, 'question.delete', num('id'))
        return {}

    if path == 'decide':
        need(s('status') in ('approved', 'rejected'), 'حالة غير صحيحة')
        pid = num('id')
        cur = c.execute("update pays set status=?,reviewed_by=?,reviewed_at=? where id=? and status='pending'",
                        (s('status'), u['id'], int(time.time()), pid))
        need(cur.rowcount, 'الطلب اتقرر قبل كده')
        audit(c, u, 'pay.decide', pid, s('status'))
        return {}

    if path == 'lesson':
        need(s('title') and s('video').startswith('https://') and num('grade') in (1, 2, 3), 'اكتب العنوان ورابط https')
        need(len(s('title')) <= 120, 'العنوان طويل')
        cur = c.execute('insert into lessons(grade,title,video,free,days) values(?,?,?,?,?)', (num('grade'), s('title'), s('video'), int(bool(d.get('free'))), max(1, min(365, num('days') if d.get('days') else 30))))
        sync_courses(c)
        audit(c, u, 'lesson.add', cur.lastrowid, s('title'))
        return {'id': cur.lastrowid}

    if path == 'delete_lesson':
        i = num('lesson')
        need(not c.execute('select 1 from codes where lesson=? and used_by is not null union select 1 from pays where lesson=? and status!=?', (i, i, 'rejected')).fetchone(), 'فيه طلاب دافعين أو مستنيين على الحصة دي')
        need(not c.execute("select 1 from pays p join plan_lessons x on x.plan=-p.lesson where x.lesson=? and p.status!='rejected'", (i,)).fetchone(), 'الحصة ضمن اشتراك فيه طلاب')
        c.execute('delete from plan_lessons where lesson=?', (i,))
        for t in ('hw', 'answers', 'exams', 'attempts', 'essays', 'prices', 'codes', 'pays'):
            c.execute('delete from %s where lesson=?' % t, (i,))
        row = c.execute('select path from pdfs where lesson=?', (i,)).fetchone()
        if row: _remove_file(row['path'])
        c.execute('delete from pdfs where lesson=?', (i,))
        c.execute('delete from lessons where id=?', (i,))
        c.execute('delete from course_lessons where lesson=?', (i,))
        c.execute('delete from courses where legacy_lesson=?', (i,))
        audit(c, u, 'lesson.delete', i)
        return {}

    if path == 'days':
        need(c.execute('select 1 from lessons where id=?', (num('lesson'),)).fetchone() and 1 <= num('days') <= 365, 'مدة الإتاحة من 1 لـ365 يوم')
        c.execute('update lessons set days=? where id=?', (num('days'), num('lesson')))
        audit(c, u, 'lesson.days', num('lesson'), num('days'))
        return {}

    if path == 'price':
        need(c.execute('select 1 from lessons where id=?', (num('lesson'),)).fetchone() and 0 < num('price') < 100000, 'سعر غير صحيح')
        c.execute('insert or replace into prices values(?,?)', (num('lesson'), num('price')))
        audit(c, u, 'price.set', num('lesson'), num('price'))
        return {}

    if path == 'exam':
        need(c.execute('select 1 from lessons where id=?', (num('lesson'),)).fetchone() and 1 <= num('pass') <= 100, 'درجة النجاح من 1 إلى 100')
        q = parse_exam(s('text'))
        prev = c.execute('select q from exams where lesson=?', (num('lesson'),)).fetchone()
        if prev:
            try:
                keep = {x.get('t'): x.get('p') for x in json.loads(prev['q'] or '[]') if x.get('p')}
            except Exception:
                keep = {}
            for x in q:
                if x.get('t') in keep:
                    x['p'] = keep[x['t']]
        c.execute('insert or replace into exams(lesson,pass,q,src,minutes,title) values(?,?,?,?,?,?)', (num('lesson'), num('pass'), json.dumps(q, ensure_ascii=False), s('text')[:8000], max(0, min(240, num('minutes') if d.get('minutes') else 0)), s('title')[:120]))
        audit(c, u, 'exam.set', num('lesson'), '%d سؤال' % len(q))
        return {}

    if path == 'exam_save':
        lesson = num('lesson')
        need(c.execute('select 1 from lessons where id=?', (lesson,)).fetchone(), 'الحصة مش موجودة')
        need(1 <= num('pass') <= 100, 'درجة النجاح من 1 إلى 100')
        pend = c.execute('select count(*) n from essays where lesson=? and mark is null', (lesson,)).fetchone()['n']
        need(not pend, 'فيه %d إجابة مقالية بانتظار التصحيح على الامتحان ده — صحّحها الأول وبعدين عدّل الأسئلة' % pend)
        src = d.get('questions')
        need(isinstance(src, list) and 0 < len(src) <= 50, 'الامتحان فاضي أو طويل')
        out_q = []
        for x in src:
            t = str(x.get('t') or '').strip()
            need(len(t) >= 3, 'فيه سؤال من غير نص')
            try:
                p = float(x.get('p'))
            except Exception:
                p = -1
            need(0 < p <= 1000000, 'درجة السؤال غير صحيحة')
            p = int(p) if p.is_integer() else round(p, 2)
            if str(x.get('type')) == 'essay':
                out_q.append({'t': t, 'type': 'essay', 'p': p})
            else:
                opts = [str(y).strip() for y in (x.get('o') or []) if str(y).strip()]
                need(2 <= len(opts) <= 6, 'كل سؤال اختياري محتاج من اختيارين لـ 6')
                try:
                    ci = int(x.get('c'))
                except Exception:
                    ci = -1
                need(0 <= ci < len(opts), 'اختار الإجابة الصح لكل سؤال اختياري')
                out_q.append({'t': t, 'type': 'mcq', 'o': opts, 'c': ci, 'p': p, 'e': str(x.get('e') or '').strip()[:2000]})
        need(sum(1 for x in out_q if x['type'] == 'essay') <= 20, 'أقصى 20 سؤال مقالي')
        mins = max(0, min(240, num('minutes') if d.get('minutes') else 0))
        c.execute('insert or replace into exams(lesson,pass,q,src,minutes,title) values(?,?,?,?,?,?)',
                  (lesson, num('pass'), json.dumps(out_q, ensure_ascii=False), '', mins, s('title')[:120]))
        audit(c, u, 'exam.saved', lesson, '%d سؤال' % len(out_q))
        return {'ok': True, 'count': len(out_q), 'total': total_marks(out_q)}

    if path == 'homework':
        need(c.execute('select 1 from lessons where id=?', (num('lesson'),)).fetchone() and 0 < len(s('text')) <= 3000, 'اكتب أسئلة الواجب')
        c.execute('insert or replace into hw values(?,?)', (num('lesson'), s('text')))
        return {}

    if path == 'essay_mark':
        need(s('mark').isdigit() and 0 <= int(s('mark')) <= 100, 'الدرجة غير صحيحة')
        row = c.execute('select e.*,a.id attempt_id,a.mcq,a.total_marks from essays e join attempts a on a.id=e.attempt where e.id=?', (num('id'),)).fetchone()
        need(row, 'الإجابة غير موجودة')
        c.execute('update essays set mark=?,note=?,graded_at=? where id=?', (num('mark'), s('note')[:300], int(time.time()), num('id')))
        left = c.execute('select count(*) n from essays where attempt=? and mark is null', (row['attempt_id'],)).fetchone()['n']
        if left == 0:
            # درجة المقالي نسبة من 100، بنحوّلها لدرجات السؤال
            exam = c.execute('select q from exams where lesson=?', (row['lesson'],)).fetchone()
            qs = json.loads(exam['q']) if exam else []
            got = 0
            for e in c.execute('select qindex,mark from essays where attempt=?', (row['attempt_id'],)).fetchall():
                p = float(qs[e['qindex']].get('p', 4) or 4) if e['qindex'] < len(qs) else 4
                got += (e['mark'] or 0) / 100 * p
            got = round(got, 2)
            tm = row['total_marks'] or 1
            pct = round(100 * (row['mcq'] + got) / tm)
            c.execute('update attempts set pct=?,pending=0,essay_total=? where id=?', (pct, got, row['attempt_id']))
            c.execute('update essays set mark=mark where attempt=?', (row['attempt_id'],))
        audit(c, u, 'essay.mark', num('id'), num('mark'))
        return {'ok': True, 'waiting': left}

    if path == 'essay_points':
        try:
            pts = float(d.get('points'))
        except Exception:
            pts = -1
        need(0 < pts <= 1000000, 'الدرجة غير صحيحة')
        row = c.execute('select id,lesson,qindex from essays where id=?', (num('id'),)).fetchone()
        need(row, 'الإجابة غير موجودة')
        ex = c.execute('select q from exams where lesson=?', (row['lesson'],)).fetchone()
        need(ex, 'الامتحان مش موجود')
        qs = json.loads(ex['q'] or '[]')
        need(row['qindex'] < len(qs), 'السؤال مش موجود')
        qs[row['qindex']]['p'] = int(pts) if float(pts).is_integer() else round(pts, 2)
        c.execute('update exams set q=? where lesson=?', (json.dumps(qs, ensure_ascii=False), row['lesson']))
        # مجموع درجات الحصة بيتغير مع درجة السؤال، فبنعيد حسابه لكل محاولاتها
        tm2 = total_marks(qs)
        c.execute('update attempts set total_marks=? where lesson=?', (tm2, row['lesson']))
        for a in c.execute('select id,mcq from attempts where lesson=? and pending=0', (row['lesson'],)).fetchall():
            got2 = 0
            for e in c.execute('select qindex,mark from essays where attempt=? and mark is not null', (a['id'],)).fetchall():
                p2 = float(qs[e['qindex']].get('p', 4) or 4) if e['qindex'] < len(qs) else 4
                got2 += (e['mark'] or 0) / 100 * p2
            got2 = round(got2, 2)
            c.execute('update attempts set pct=?,essay_total=? where id=?', (round(100 * (a['mcq'] + got2) / max(1, tm2)), got2, a['id']))
        audit(c, u, 'essay.points', num('id'), qs[row['qindex']]['p'])
        return {'ok': True, 'points': qs[row['qindex']]['p'], 'total': tm2}

    if path == 'parent_sent':
        need(c.execute("select 1 from users where id=? and role='student'", (num('student'),)).fetchone(), 'الطالب غير موجود')
        c.execute('insert into parent_reports(student,kind,message,sent_at,sent_by,created_at) values(?,?,?,?,?,?)',
                  (num('student'), s('kind') or 'exam', s('message')[:1000], int(time.time()), u['id'], int(time.time())))
        return {}

    if path == 'mark':
        need(0 <= num('mark') <= 100, 'الدرجة من 0 إلى 100')
        cur = c.execute('update answers set mark=?,note=? where id=?', (num('mark'), s('note')[:500], num('id')))
        need(cur.rowcount, 'الإجابة غير موجودة')
        audit(c, u, 'answer.mark', num('id'), num('mark'))
        return {}

    if path == 'setpass':
        need(len(s('password')) >= 8, 'كلمة المرور 8 حروف على الأقل')
        cur = c.execute("update users set pw=? where id=? and role='student'", (pw(s('password')), num('id')))
        need(cur.rowcount, 'الطالب غير موجود')
        c.execute('update sessions set revoked=1 where user=?', (num('id'),))
        audit(c, u, 'student.setpass', num('id'))
        return {}

    if path == 'staff_add':
        need(s('name') and len(s('name')) <= 60, 'اكتب الاسم')
        need(PHONE_RE.fullmatch(s('phone')), 'رقم الموبايل غير صحيح')
        need(len(s('password')) >= 8, 'كلمة المرور 8 حروف على الأقل')
        role = 'teacher' if s('role') == 'teacher' else 'assistant'
        need(not c.execute('select 1 from users where phone=?', (s('phone'),)).fetchone(), 'الرقم مستخدم قبل كده')
        cur = c.execute("insert into users(role,name,phone,pw,created_at) values(?,?,?,?,?)",
                        (role, s('name')[:60], s('phone'), pw(s('password')), int(time.time())))
        audit(c, u, 'staff.add', cur.lastrowid, role + ' ' + s('name')[:30])
        return {'id': cur.lastrowid, 'role': role}

    if path == 'kick':
        c.execute("update sessions set revoked=1 where user=(select id from users where id=? and role='student')", (num('id'),))
        audit(c, u, 'student.kick', num('id'))
        return {}

    if path == 'reset':
        c.execute('delete from attempts where user=? and lesson=?', (num('id'), num('lesson')))
        audit(c, u, 'student.reset', num('id'), num('lesson'))
        return {}

    if path == 'grant':
        item = s('item')
        plan = item.startswith('p')
        course = item.startswith('c')
        i = int(re.sub(r'^[a-z]+', '', item) or 0)
        need(c.execute("select 1 from users where id=? and role='student'", (num('id'),)).fetchone() and c.execute('select 1 from %s where id=?' % ('courses' if course else ('plans' if plan else 'lessons')), (i,)).fetchone(), 'اختار طالب وحصة')
        if course:
            c.execute("insert into pays(user,lesson,price,method,status,created_at,course) values(?,?,0,'exempt','approved',?,?)", (num('id'), -i, int(time.time()), i))
        else:
            c.execute("insert into pays(user,lesson,price,method,status,created_at) values(?,?,0,'exempt','approved',?)", (num('id'), -i if plan else i, int(time.time())))
        audit(c, u, 'student.grant', num('id'), s('item'))
        return {}

    if path == 'discount':
        need(c.execute("select 1 from users where id=? and role='student'", (num('id'),)).fetchone() and 0 <= num('pct') <= 90, 'الخصم من 0 إلى 90. للمجاني استخدم الإعفاء')
        c.execute('insert or replace into discounts values(?,?)', (num('id'), num('pct')))
        return {}

    if path == 'pdf':
        need(c.execute('select 1 from lessons where id=?', (num('lesson'),)).fetchone(), 'اختار الحصة')
        need(s('file').startswith('data:application/pdf;base64,JVBER'), 'ارفع ملف PDF أقل من 5 ميجا')
        raw = base64.b64decode(s('file').split(',', 1)[1], validate=False)
        need(len(raw) < 5_000_000, 'الملف أكبر من 5 ميجا')
        rel = os.path.join('pdfs', '%s.pdf' % secrets.token_hex(16))
        full = os.path.join(FILES, rel)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        open(full, 'wb').write(raw)
        old = c.execute('select path from pdfs where lesson=?', (num('lesson'),)).fetchone()
        c.execute('insert or replace into pdfs(lesson,path,size,uploaded_at) values(?,?,?,?)', (num('lesson'), rel, len(raw), int(time.time())))
        if old: _remove_file(old['path'])
        audit(c, u, 'pdf.upload', num('lesson'), len(raw))
        return {}

    if path == 'booklet':
        need(s('title') and num('grade') in (1, 2, 3) and 0 < num('price') < 100000, 'اكتب الاسم والسعر')
        c.execute('insert into booklets(grade,title,price) values(?,?,?)', (num('grade'), s('title')[:120], num('price')))
        return {}

    if path == 'order':
        need(s('status') in ('shipped', 'delivered'), 'حالة غير صحيحة')
        cur = c.execute('update orders set status=? where id=?', (s('status'), num('id')))
        need(cur.rowcount, 'الطلب غير موجود')
        return {}

    if path == 'contact_save':
        need(s('title'), 'اكتب اسم الكارت')
        grp = s('grp')[:40] or 'الدعم والتواصل'
        url = s('url')[:300]
        need(not url or url.startswith('https://') or url.startswith('http://'), 'اللينك لازم يبدأ بـ https://')
        cid = 0
        try:
            cid = int(str(d.get('id') or 0))
        except Exception:
            cid = 0
        if cid:
            need(c.execute('select 1 from contacts where id=?', (cid,)).fetchone(), 'الكارت غير موجود')
            c.execute('update contacts set grp=?,title=?,dsc=?,icon=?,url=?,sort=?,hidden=? where id=?',
                      (grp, s('title')[:60], s('dsc')[:160], s('icon')[:8], url, int(str(d.get('sort') or 0) or 0) if str(d.get('sort') or '0').lstrip('-').isdigit() else 0,
                       1 if d.get('hidden') else 0, cid))
        else:
            cur = c.execute('insert into contacts(grp,title,dsc,icon,url,sort,hidden) values(?,?,?,?,?,?,?)',
                            (grp, s('title')[:60], s('dsc')[:160], s('icon')[:8], url,
                             int(str(d.get('sort') or 0) or 0) if str(d.get('sort') or '0').lstrip('-').isdigit() else 0,
                             1 if d.get('hidden') else 0))
            cid = cur.lastrowid
        audit(c, u, 'contact.save', cid, s('title')[:40])
        return {'id': cid}

    if path == 'contact_del':
        cur = c.execute('delete from contacts where id=?', (num('id'),))
        need(cur.rowcount, 'الكارت غير موجود')
        audit(c, u, 'contact.del', num('id'))
        return {}

    if path == 'item_save':
        lid = num('lesson')
        need(c.execute('select 1 from lessons where id=?', (lid,)).fetchone(), 'الحصة غير موجودة')
        kind = s('kind') if s('kind') in ('video', 'quiz', 'homework', 'solution', 'cumulative', 'final') else 'video'
        need(s('title') and len(s('title')) <= 120, 'اكتب عنوان العنصر')
        minutes = 0
        try:
            minutes = max(0, min(600, int(str(d.get('minutes') or 0))))
        except Exception:
            minutes = 0
        tries = 3
        try:
            tries = max(1, min(10, int(str(d.get('tries') or 3))))
        except Exception:
            tries = 3
        q = s('q')
        if kind in ('quiz', 'cumulative', 'final') and q:
            qs = parse_exam(q)
            need(qs, 'الأسئلة غير صحيحة')
            q = json.dumps(qs, ensure_ascii=False)
        iid = 0
        try:
            iid = int(str(d.get('id') or 0))
        except Exception:
            iid = 0
        if iid:
            row = c.execute('select * from lesson_items where id=?', (iid,)).fetchone()
            need(row, 'العنصر غير موجود')
            c.execute('update lesson_items set kind=?,title=?,video=?,minutes=?,q=?,lock=?,tries=? where id=?',
                      (kind, s('title')[:120], s('video')[:400], minutes, q[:8000], 1 if d.get('lock') else 0, tries, iid))
        else:
            nxt = c.execute('select coalesce(max(sort),0)+10 v from lesson_items where lesson=?', (lid,)).fetchone()['v']
            cur = c.execute('insert into lesson_items(lesson,kind,title,video,minutes,q,lock,sort,created_at,tries) values(?,?,?,?,?,?,?,?,?,?)',
                            (lid, kind, s('title')[:120], s('video')[:400], minutes, q[:8000], 1 if d.get('lock') else 0, nxt, int(time.time()), tries))
            iid = cur.lastrowid
        audit(c, u, 'item.save', iid, '%s %s' % (kind, s('title')[:40]))
        return {'id': iid}

    if path == 'item_del':
        iid = num('id')
        need(c.execute('select 1 from lesson_items where id=?', (iid,)).fetchone(), 'العنصر غير موجود')
        c.execute('delete from item_hw where item=?', (iid,))
        c.execute('delete from item_progress where item=?', (iid,))
        c.execute('delete from lesson_items where id=?', (iid,))
        audit(c, u, 'item.del', iid)
        return {}

    if path == 'item_move':
        iid = num('id')
        row = c.execute('select * from lesson_items where id=?', (iid,)).fetchone()
        need(row, 'العنصر غير موجود')
        step = -15 if s('dir') == 'up' else 15
        c.execute('update lesson_items set sort=sort+? where id=?', (step, iid))
        return {}

    if path == 'hw_save':
        iid = num('item')
        need(c.execute('select 1 from lesson_items where id=?', (iid,)).fetchone(), 'العنصر غير موجود')
        need(s('title'), 'اكتب اسم السؤال')
        hid = 0
        try:
            hid = int(str(d.get('id') or 0))
        except Exception:
            hid = 0
        if hid:
            c.execute('update item_hw set title=?,video=? where id=?', (s('title')[:160], s('video')[:400], hid))
        else:
            nxt = c.execute('select coalesce(max(sort),0)+10 v from item_hw where item=?', (iid,)).fetchone()['v']
            cur = c.execute('insert into item_hw(item,title,video,sort) values(?,?,?,?)', (iid, s('title')[:160], s('video')[:400], nxt))
            hid = cur.lastrowid
        return {'id': hid}

    if path == 'hw_del':
        cur = c.execute('delete from item_hw where id=?', (num('id'),))
        need(cur.rowcount, 'السؤال غير موجود')
        return {}

    if path == 'course_save':
        need(s('title') and num('grade') in (1, 2, 3), 'اكتب العنوان واختار الصف')
        need(len(s('title')) <= 120, 'العنوان طويل')
        kind = s('kind') if s('kind') in ('lesson', 'month', 'course') else 'course'
        def cv(k, default=0):
            v = str(d.get(k) if d.get(k) not in (None, '') else default)
            return int(v) if re.fullmatch(r'-?\d{1,9}', v) else default
        price = max(0, min(99999, cv('price')))
        old_price = max(0, min(99999, cv('old_price')))
        try:
            offer_ends = max(0, min(4102444800, int(str(d.get('offer_ends') or 0))))
        except Exception:
            offer_ends = 0
        days = max(1, min(365, cv('days', 30) or 30))
        free = 1 if d.get('free') else 0
        cid = cv('id')
        ls = []
        if kind != 'lesson':
            for x in (d.get('lessons') or []):
                if str(x).isdigit() and int(x) not in ls: ls.append(int(x))
            for lid in ls[:200]:
                need(c.execute('select 1 from lessons where id=? and grade=?', (lid, num('grade'))).fetchone(), 'الحصة لازم تكون من نفس الصف')
        if cid:
            cr = c.execute('select * from courses where id=?', (cid,)).fetchone()
            need(cr, 'الكورس غير موجود')
            c.execute('update courses set grade=?,title=?,kind=?,price=?,days=?,free=?,old_price=?,offer_ends=? where id=?',
                      (num('grade'), s('title')[:120], kind, price, days, free, old_price, offer_ends, cid))
            if cr['legacy_lesson']:
                c.execute('update lessons set title=?,grade=?,free=?,days=? where id=?',
                          (s('title')[:120], num('grade'), free, days, cr['legacy_lesson']))
                if price: c.execute('insert or replace into prices values(?,?)', (cr['legacy_lesson'], price))
                else: c.execute('delete from prices where lesson=?', (cr['legacy_lesson'],))
            if cr['legacy_plan']:
                c.execute('update plans set title=?,grade=?,price=? where id=?',
                          (s('title')[:120], num('grade'), price, cr['legacy_plan']))
        else:
            legacy_lesson = legacy_plan = None
            if kind == 'lesson':
                cur = c.execute('insert into lessons(grade,title,video,free,days) values(?,?,?,?,?)',
                                (num('grade'), s('title')[:120], '', free, days))
                legacy_lesson = cur.lastrowid
                if price: c.execute('insert or replace into prices values(?,?)', (legacy_lesson, price))
            else:
                cur = c.execute('insert into plans(grade,title,price) values(?,?,?)', (num('grade'), s('title')[:120], price))
                legacy_plan = cur.lastrowid
            cur = c.execute('insert into courses(grade,title,kind,price,days,free,legacy_lesson,legacy_plan,created_at,old_price,offer_ends) values(?,?,?,?,?,?,?,?,?,?,?)',
                            (num('grade'), s('title')[:120], kind, price, days, free, legacy_lesson, legacy_plan, int(time.time()), old_price, offer_ends))
            cid = cur.lastrowid
        row = c.execute('select legacy_lesson,legacy_plan from courses where id=?', (cid,)).fetchone()
        c.execute('delete from course_lessons where course=?', (cid,))
        if kind == 'lesson':
            if row['legacy_lesson']:
                c.execute('insert or ignore into course_lessons values(?,?)', (cid, row['legacy_lesson']))
        else:
            for lid in ls[:200]:
                c.execute('insert or ignore into course_lessons values(?,?)', (cid, lid))
        if row['legacy_plan']:
            c.execute('delete from plan_lessons where plan=?', (row['legacy_plan'],))
            for r in c.execute('select lesson from course_lessons where course=?', (cid,)):
                c.execute('insert or ignore into plan_lessons values(?,?)', (row['legacy_plan'], r[0]))
        audit(c, u, 'course.save', cid, '%s %s' % (kind, s('title')[:60]))
        return {'id': cid}

    if path == 'plan':
        need(s('title') and num('grade') in (1, 2, 3) and 0 < num('price') < 100000, 'اكتب الاسم والسعر')
        c.execute('insert into plans(grade,title,price) values(?,?,?)', (num('grade'), s('title')[:120], num('price')))
        sync_courses(c)
        return {}

    if path == 'plan_add':
        need(c.execute('select 1 from plans n join lessons l on l.grade=n.grade where n.id=? and l.id=?', (num('plan'), num('lesson'))).fetchone(), 'الحصة لازم تكون من نفس الصف')
        c.execute('insert or ignore into plan_lessons values(?,?)', (num('plan'), num('lesson')))
        sync_courses(c)
        return {}

    if path == 'numbers':
        c.execute("insert or replace into settings values('numbers',?)", (s('numbers')[:200],))
        return {}

    if path == 'lesson_hide':
        lid = num('lesson')
        c.execute('update lessons set hidden=? where id=?', (1 if s('hidden') in ('1', 'true') else 0, lid))
        audit(c, u, 'lesson.hide', lid, s('hidden'))
        return {}

    if path == 'reopen_lesson':
        c.execute('delete from lesson_opens where user=? and lesson=?', (num('user'), num('lesson')))
        audit(c, u, 'lesson.reopen', '%s/%s' % (s('user'), s('lesson')))
        return {}

    if path == 'open_limit':
        c.execute("insert or replace into settings values('open_limit',?)", (str(max(1, min(int(s('open_limit') or 3), 99))),))
        audit(c, u, 'settings.open_limit', s('open_limit'))
        return {}

    if path == 'pay_methods':
        c.execute("insert or replace into settings values('pay_methods',?)", (s('pay_methods')[:2000],))
        audit(c, u, 'settings.pay_methods')
        return {}

    if path == 'hero_photo':
        data = str(d.get('data') or '')
        if not data:
            c.execute("delete from settings where k='hero_photo'")
            audit(c, u, 'settings.hero.clear')
            return {'photo': ''}
        m = re.fullmatch(r'data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)', data)
        need(m, 'الصورة لازم تكون PNG أو JPG أو WebP')
        raw = base64.b64decode(m.group(2) + '=' * (-len(m.group(2)) % 4))
        need(len(raw) <= 400 * 1024, 'حجم الصورة أكبر من 400 كيلوبايت')
        kind = 'png' if raw[:8] == b'\x89PNG\r\n\x1a\n' else ('jpeg' if raw[:3] == b'\xff\xd8\xff' else ('webp' if raw[:4] == b'RIFF' and raw[8:12] == b'WEBP' else ''))
        need(kind and kind == m.group(1).replace('jpg', 'jpeg'), 'الملف مش صورة صحيحة من النوع المدعوم')
        c.execute("insert or replace into settings values('hero_photo',?)", (data,))
        audit(c, u, 'settings.hero')
        return {'photo': data}

    if path == 'logo':
        data = str(d.get('data') or '')
        if not data:
            c.execute("delete from settings where k='logo'")
            audit(c, u, 'settings.logo.clear')
            return {'logo': ''}
        m = re.fullmatch(r'data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)', data)
        need(m, 'الشعار لازم يكون صورة PNG أو JPG أو WebP')
        try:
            raw = base64.b64decode(m.group(2) + '=' * (-len(m.group(2)) % 4))
        except Exception:
            raise Err('الصورة مش مقروءة، جرّب صورة تانية')
        need(len(raw) <= 200 * 1024, 'حجم الشعار أكبر من 200 كيلوبايت')
        kind = 'png' if raw[:8] == b'\x89PNG\r\n\x1a\n' else ('jpeg' if raw[:3] == b'\xff\xd8\xff' else ('webp' if raw[:4] == b'RIFF' and raw[8:12] == b'WEBP' else ''))
        need(kind and kind == m.group(1).replace('jpg', 'jpeg'), 'الملف مش صورة صحيحة من النوع المدعوم')
        c.execute("insert or replace into settings values('logo',?)", (data,))
        audit(c, u, 'settings.logo')
        return {'logo': data}

    if path == 'settings':
        allow = ('site_name', 'teacher_name', 'subject', 'vf_cash', 'instapay', 'numbers',
                 'hero_tagline', 'hero_sub', 'about_text', 'video_url', 'video_on', 'accent', 'pay_methods')
        for k in allow:
            if k in d:
                c.execute('insert or replace into settings values(?,?)', (k, str(d.get(k) or '')[:400]))
        if 'why_cards' in d:
            cards = d.get('why_cards')
            if isinstance(cards, list):
                cards = [{'t': str(x.get('t') or '')[:80], 'x': str(x.get('x') or '')[:300]} for x in cards[:8] if str(x.get('t') or '').strip()]
                c.execute('insert or replace into settings values(?,?)', ('why_cards', json.dumps(cards, ensure_ascii=False)[:4000]))
        audit(c, u, 'settings.save')
        return {}

    if path == 'codes':
        plan = s('lesson').startswith('p')
        i = int(s('lesson').lstrip('p') or 0)
        need(c.execute('select 1 from %s where id=?' % ('plans' if plan else 'lessons'), (i,)).fetchone() and 0 < num('count') <= 200, 'عدد من 1 إلى 200')
        new = []
        for _ in range(num('count')):
            new.append('MN-' + secrets.token_hex(5).upper())
        c.executemany('insert or ignore into codes(code,lesson) values(?,?)', [(x, -i if plan else i) for x in new])
        audit(c, u, 'codes.generate', s('lesson'), len(new))
        return {'codes': new}

    if path == 'assistant':
        need(s('name') and PHONE_RE.fullmatch(s('phone')) and len(s('password')) >= 8, 'اكتب الاسم ورقم صحيح وباسورد 8 حروف')
        p = ','.join(k for k in ('payments', 'students', 'content') if d.get(k))
        try:
            cur = c.execute("insert into users(role,name,phone,pw,created_at) values('assistant',?,?,?,?)", (s('name')[:80], s('phone'), pw(s('password')), int(time.time())))
        except sqlite3.IntegrityError:
            raise Err('الرقم مسجل قبل كده')
        c.execute('insert or replace into perms values(?,?)', (cur.lastrowid, p))
        audit(c, u, 'assistant.add', cur.lastrowid, p)
        return {}

    if path == 'remove_assistant':
        c.execute("delete from sessions where user=(select id from users where id=? and role='assistant')", (num('id'),))
        if c.execute("delete from users where id=? and role='assistant'", (num('id'),)).rowcount:
            c.execute('delete from perms where user=?', (num('id'),))
        audit(c, u, 'assistant.remove', num('id'))
        return {}

    raise Err('غير موجود', 404)

def _remove_file(rel):
    try: os.remove(os.path.join(FILES, rel))
    except OSError: pass

def _setting(c, k, dflt=''):
    r = c.execute('select v from settings where k=?', (k,)).fetchone()
    return (r['v'] if r and r['v'] is not None else dflt)


# باقات مبدئية للتوكن — الأدمن يغيّرها أو يكتب رقمه بنفسه (custom)
AI_PLANS = {'free': 100000, 'pro': 1000000}


def ai_status(c, role):
    # أولوية الأرقام: اللي Claude نفسه بيرجّعه مع كل استدعاء (rate-limit headers)
    rl = {}
    raw = _setting(c, 'ai_rl_' + role, '')
    if raw:
        try:
            rl = json.loads(raw) or {}
        except Exception:
            rl = {}
    try:
        rl_at = int(_setting(c, 'ai_rl_at_' + role, '0') or 0)
    except Exception:
        rl_at = 0

    def rlnum(k):
        v = rl.get(k)
        try:
            return int(float(v))
        except Exception:
            return None

    limit = rlnum('anthropic-ratelimit-tokens-limit')
    remaining = rlnum('anthropic-ratelimit-tokens-remaining')
    reset = rl.get('anthropic-ratelimit-tokens-reset') or ''
    if limit and remaining is not None:
        budget, used, source = limit, max(0, limit - remaining), 'api'
    else:
        used = int(_setting(c, 'ai_tokens_' + role, '0') or 0)
        plan = (_setting(c, 'ai_plan_' + role, 'free') or 'free').strip()
        if plan in AI_PLANS:
            budget = AI_PLANS[plan]
        else:
            plan = 'custom'
            try:
                budget = int(_setting(c, 'ai_budget_' + role, '200000') or 200000)
            except Exception:
                budget = 200000
        source = 'manual'
    budget = max(budget, 1000)
    pct = min(100, round(used * 100 / budget))
    return {'role': role, 'has_key': bool(_setting(c, 'apikey_' + role, '')),
            'used': used, 'budget': budget, 'pct': pct, 'warn': pct >= 80,
            'plan': (_setting(c, 'ai_plan_' + role, 'free') or 'free'), 'plans': AI_PLANS,
            'source': source, 'rl_at': rl_at, 'rl_reset': reset,
            'no_remaining': bool(rl) and remaining is None}


def staff_extra(c, path, d, u, ip):
    s = lambda k: str(d.get(k, '')).strip()
    def num(k):
        v = s(k)
        need(re.fullmatch(r'\d{1,9}', v), 'قيمة غير صحيحة'); return int(v)
    if path == 'apikey':
        need(s('key').startswith('sk-ant-') and len(s('key')) < 300, 'المفتاح غير صحيح')
        c.execute("insert or replace into settings values(?,?)", ('apikey_' + u['role'], s('key')))
        audit(c, u, 'ai.key.set', u['role'], detail='key updated', ip=ip)
        return ai_status(c, u['role'])
    if path == 'ai_status':
        return ai_status(c, u['role'])
    if path == 'ai_budget':
        need(re.fullmatch(r'\d{3,9}', s('budget')), 'قيمة غير صحيحة')
        c.execute("insert or replace into settings values(?,?)", ('ai_budget_' + u['role'], s('budget')))
        c.execute("insert or replace into settings values(?,?)", ('ai_plan_' + u['role'], 'custom'))
        audit(c, u, 'ai.budget.set', u['role'], detail=s('budget'), ip=ip)
        return ai_status(c, u['role'])
    if path == 'ai_plan':
        plan = s('plan')
        need(plan in AI_PLANS or plan == 'custom', 'باقة غير معروفة')
        c.execute("insert or replace into settings values(?,?)", ('ai_plan_' + u['role'], plan))
        if plan == 'custom':
            need(re.fullmatch(r'\d{3,9}', s('budget')), 'اكتب عدد التوكن')
            c.execute("insert or replace into settings values(?,?)", ('ai_budget_' + u['role'], s('budget')))
        audit(c, u, 'ai.plan.set', u['role'], detail=plan, ip=ip)
        return ai_status(c, u['role'])
    if path == 'chat':
        key = _setting(c, 'apikey_' + u['role'], '')
        need(key, 'حط مفتاح Claude API الأول')
        need(0 < len(s('text')) < 2000, 'اكتب رسالة')
        rate('chat:%d' % u['id'], 20, 600)
        try:
            out = assistant.run(c, key, s('text'), lambda name, a: api(c, name, a, u, ip), bool(d.get('auto')), u['id'])
        except assistant.ProviderError as e:
            raise Err('Claude API رفض الطلب: %s' % e)
        except OSError:
            raise Err('مش قادر أوصل لـ Claude API')
        rl = out.pop('rl', {}) or {}
        if rl:
            c.execute("insert or replace into settings values(?,?)", ('ai_rl_' + u['role'], json.dumps(rl)))
            c.execute("insert or replace into settings values(?,?)", ('ai_rl_at_' + u['role'], str(int(time.time()))))
        tok = int(out.pop('tokens', 0) or 0)
        if tok:
            tot = int(_setting(c, 'ai_tokens_' + u['role'], '0') or 0) + tok
            c.execute("insert or replace into settings values(?,?)", ('ai_tokens_' + u['role'], str(tot)))
        out['usage'] = ai_status(c, u['role'])
        return out
    if path == 'approve':
        item = assistant.take_pending(u['id'], s('id'))
        need(item, 'الطلب انتهى أو مش بتاعك')
        name, a = item
        out = api(c, name, a, u, ip)
        audit(c, u, 'ai.execute', name, json.dumps(a, ensure_ascii=False)[:400], ip)
        assistant.note_done(u['id'], 'المدرس وافق ونفذ: ' + name)
        return {}
    if path == 'stats':
        return {'students': c.execute("select count(*) n from users where role='student'").fetchone()['n'],
                'pending': c.execute("select count(*) n from pays where status='pending'").fetchone()['n'],
                'ungraded': c.execute("select count(*) n from answers where mark is null").fetchone()['n'],
                'revenue': c.execute("select coalesce(sum(price),0) v from pays where status='approved'").fetchone()['v']}
    raise Err('غير موجود', 404)

class H(BaseHTTPRequestHandler):
    server_version = 'mansati'
    protocol_version = 'HTTP/1.1'

    def log_message(self, fmt, *args):
        pass  # no request bodies or tokens in logs

    def _common(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'strict-origin-when-cross-origin')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Cache-Control', 'no-store')

    def send(self, code, body, ctype, cookie=None):
        self.send_response(code)
        self.send_header('Content-Type', ctype + '; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self._common()
        if cookie is not None:
            parts = 'sid=%s; HttpOnly; SameSite=Strict; Path=/; Max-Age=%d' % (cookie, SESSION_DAYS * 86400 if cookie else 0)
            if os.environ.get('HTTPS'): parts += '; Secure'
            self.send_header('Set-Cookie', parts)
        self.end_headers()
        self.wfile.write(body)

    STATIC = {'/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js',
              '/app.css': 'app.css', '/favicon.ico': None}
    TYPES = {'.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css'}

    def do_GET(self):
        path = urlparse(self.path).path
        if path.startswith('/file/'):
            return self.serve_file(path[6:])
        if path.startswith('/qfile/'):
            return self.serve_qfile(path[7:])
        name = self.STATIC.get(path)
        if path == '/favicon.ico':
            return self.send(204, b'', 'image/x-icon')
        if name:
            full = os.path.join(HERE, name)
            if os.path.exists(full):
                ctype = self.TYPES.get(os.path.splitext(name)[1], 'text/plain')
                with open(full, 'rb') as f:
                    return self.send(200, f.read(), ctype)
        self.send(404, b'not found', 'text/plain')

    def serve_qfile(self, token):
        c = db()
        try:
            u = self.current_user(c)
            need(u, 'سجّل الدخول', 401)
            row = c.execute('select * from questions where id=? and coalesce(img_path,\'\')<>\'\'', (token,)).fetchone()
            path = row['img_path'] if row else None
            if not row:
                ex2 = c.execute('select ei.path,e.user from essay_imgs ei join essays e on e.id=ei.essay where ei.id=?', (token,)).fetchone()
                if ex2 and (u['role'] != 'student' or ex2['user'] == u['id']):
                    row = {'user': ex2['user']}
                    path = ex2['path']
            if not row:
                ex = c.execute('select qi.path,q.user from question_imgs qi where qi.id=?', (token,)).fetchone()
                if ex:
                    row = {'user': ex['user']}
                    path = ex['path']
            if not row:
                ex = c.execute('select mi.path,t.user from message_imgs mi join messages m on m.id=mi.message join threads t on t.id=m.thread where mi.id=?', (token,)).fetchone()
                if ex:
                    row = {'user': ex['user']}
                    path = ex['path']
            need(row and path, 'الملف غير موجود', 404)
            staff = u['role'] != 'student'
            need(staff or row['user'] == u['id'], 'غير مسموح', 403)
            full = os.path.join(FILES, path)
            need(os.path.exists(full), 'الملف غير موجود', 404)
            ctype = mimetypes.guess_type(full)[0] or 'image/jpeg'
            return self.send(200, open(full, 'rb').read(), ctype)
        finally:
            c.close()

    def serve_file(self, token):
        c = db()
        try:
            u = self.current_user(c)
            need(u, 'سجّل الدخول', 401)
            row = c.execute('select * from pays where id=? and img_path is not null', (token,)).fetchone()
            if row:
                staff = u['role'] != 'student'
                need(staff or row['user'] == u['id'], 'غير مسموح', 403)
                if staff: require(c, u, 'decide')
                full = os.path.join(FILES, row['img_path'])
            else:
                full = None
            need(full and os.path.exists(full), 'الملف غير موجود', 404)
            ctype = mimetypes.guess_type(full)[0] or 'application/octet-stream'
            with open(full, 'rb') as f: body = f.read()
            self.send_response(200)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Cache-Control', 'private, no-store')
            self.send_header('Content-Disposition', 'inline; filename="receipt"')
            self.end_headers()
            self.wfile.write(body)
        except Err as e:
            self.send(e.code, json.dumps({'error': str(e)}).encode(), 'application/json')
        finally:
            c.close()

    def current_user(self, c):
        m = SimpleCookie(self.headers.get('Cookie', '')).get('sid')
        if not m or not m.value: return None
        row = c.execute('select s.token,s.last_seen,s.revoked,u.* from sessions s join users u on u.id=s.user where s.token=?', (m.value,)).fetchone()
        if not row or row['revoked']: return None
        now = int(time.time())
        if now - row['last_seen'] > SESSION_DAYS * 86400:
            c.execute('update sessions set revoked=1 where token=?', (m.value,))
            return None
        c.execute('update sessions set last_seen=? where token=?', (now, m.value))
        u = dict(row); u['_token'] = m.value
        return u

    def do_POST(self):
        c = None
        try:
            need(self.headers.get('Content-Type', '').split(';')[0].strip() == 'application/json', 'طلب غير صحيح', 415)
            n = int(self.headers.get('Content-Length', 0) or 0)
            limit = MAX_BODY.get(self.path, DEFAULT_MAX)
            need(0 <= n <= limit, 'الطلب كبير', 413)
            d = json.loads(self.rfile.read(n) or b'{}')
            need(isinstance(d, dict), 'طلب غير صحيح')
            c = db()
            ip = (self.headers.get('X-Forwarded-For', '').split(',')[0].strip() or self.client_address[0])[:45]
            u = self.current_user(c)
            path = urlparse(self.path).path.removeprefix('/api/')
            if path in ('apikey', 'chat', 'approve', 'stats', 'ai_status', 'ai_budget', 'ai_plan'):
                need(u, 'سجّل الدخول', 401)
                need(u['role'] in ('admin', 'teacher') or (path == 'stats' and 'students' in perms_of(c, u)), 'غير مسموح', 403)
                out = staff_extra(c, path, d, u, ip)
            else:
                out = api(c, path, d, u, ip)
            tok = out.pop('_token', None) if isinstance(out, dict) else None
            if isinstance(out, dict) and out.get('file'):
                rel, name = out['file'], out.get('name', 'file.pdf')
                full = os.path.join(FILES, rel)
                need(os.path.exists(full), 'الملف غير موجود', 404)
                with open(full, 'rb') as f: body = f.read()
                self.send_response(200)
                self.send_header('Content-Type', 'application/pdf')
                self.send_header('Content-Length', str(len(body)))
                self.send_header('Content-Disposition', 'attachment; filename="%s"' % name)
                self.send_header('X-Content-Type-Options', 'nosniff')
                self.end_headers()
                self.wfile.write(body)
                return
            self.send(200, json.dumps(out, ensure_ascii=False).encode(), 'application/json', tok)
            if path not in ('home', 'results', 'stats'):
                backup.snapshot_now(DB_PATH)
        except Err as e:
            self.send(e.code, json.dumps({'error': str(e)}, ensure_ascii=False).encode(), 'application/json')
        except (ValueError, KeyError, TypeError):
            self.send(400, json.dumps({'error': 'طلب غير صحيح'}, ensure_ascii=False).encode(), 'application/json')
        except sqlite3.OperationalError as e:
            busy = 'locked' in str(e).lower()
            self.send(503 if busy else 500, json.dumps({'error': 'السيرفر مشغول، جرّب تاني' if busy else 'خطأ في قاعدة البيانات'}, ensure_ascii=False).encode(), 'application/json')
        except Exception:
            self.send(500, json.dumps({'error': 'خطأ غير متوقع'}, ensure_ascii=False).encode(), 'application/json')
        finally:
            if c:
                try: c.close()
                except Exception: pass

if __name__ == '__main__':
    # نفتح البورت الأول عشان فحص البورت في الاستضافة ينجح بسرعة، وبعدين نجهّز الداتابيز
    port = int(os.environ.get('PORT', 8000))
    srv = ThreadingHTTPServer(('0.0.0.0', port), H)
    srv.daemon_threads = True
    print('http://localhost:%d' % port, flush=True)
    try:
        backup.start(DB_PATH)
        init()
    except Exception as e:
        print('startup warning:', e, flush=True)
    threading.Thread(target=lambda: backup.snapshot_now(DB_PATH), daemon=True).start()
    backup.on_shutdown(DB_PATH)
    srv.serve_forever()
