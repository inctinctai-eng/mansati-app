"""نسخة احتياطية من data.db إلى Supabase Storage كل ساعة، واسترجاع عند الإقلاع."""
import os, sqlite3, tempfile, threading, time, json, urllib.request, urllib.error

SUPA_URL = os.environ.get('SUPA_URL', '').rstrip('/')
SUPA_KEY = os.environ.get('SUPA_KEY', '')
BUCKET = os.environ.get('SUPA_BUCKET', 'backups')
OBJECT = 'data.db'
INTERVAL = int(os.environ.get('BACKUP_SECONDS', '3600'))

def enabled():
    return bool(SUPA_URL and SUPA_KEY)

def _headers(extra=None):
    h = {'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + SUPA_KEY}
    if extra: h.update(extra)
    return h

def snapshot(db_path):
    """نسخة متسقة باستخدام واجهة sqlite backup."""
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.db')
    tmp.close()
    src = sqlite3.connect(db_path)
    dst = sqlite3.connect(tmp.name)
    try:
        src.backup(dst)
    finally:
        dst.close(); src.close()
    return tmp.name

def upload(db_path):
    path = snapshot(db_path)
    try:
        with open(path, 'rb') as f:
            data = f.read()
        req = urllib.request.Request(
            '%s/storage/v1/object/%s/%s' % (SUPA_URL, BUCKET, OBJECT), data,
            _headers({'Content-Type': 'application/octet-stream', 'x-upsert': 'true', 'Cache-Control': 'no-store'}),
            method='POST')
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status in (200, 201)
    except urllib.error.HTTPError as e:
        print('backup failed', e.code, e.read()[:200], flush=True)
        return False
    except Exception as e:
        print('backup failed', e, flush=True)
        return False
    finally:
        try: os.remove(path)
        except OSError: pass

def download(db_path):
    if os.path.exists(db_path) and os.path.getsize(db_path) > 4096:
        return False
    try:
        req = urllib.request.Request('%s/storage/v1/object/%s/%s' % (SUPA_URL, BUCKET, OBJECT), headers=_headers())
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        if len(data) < 4096:
            return False
        tmp = db_path + '.restore'
        with open(tmp, 'wb') as f:
            f.write(data)
        os.replace(tmp, db_path)
        print('restored db from snapshot (%d bytes)' % len(data), flush=True)
        return True
    except urllib.error.HTTPError as e:
        if e.code != 404:
            print('restore failed', e.code, flush=True)
        return False
    except Exception as e:
        print('restore failed', e, flush=True)
        return False

def start(db_path):
    if not enabled():
        print('backup disabled (no SUPA_URL/SUPA_KEY)', flush=True)
        return None
    download(db_path)
    def loop():
        while True:
            time.sleep(INTERVAL)
            ok = upload(db_path)
            print('snapshot', 'ok' if ok else 'failed', flush=True)
    t = threading.Thread(target=loop, daemon=True)
    t.start()
    return t

def status():
    return {'enabled': enabled(), 'bucket': BUCKET, 'interval': INTERVAL}


def snapshot_now(db_path):
    if enabled():
        return upload(db_path)
    return False

def on_shutdown(db_path):
    """نسخة أخيرة قبل إيقاف الخدمة (Render يبعت SIGTERM عند كل نشر)."""
    import signal
    def handler(signum, frame):
        print('shutting down, saving snapshot', flush=True)
        upload(db_path)
        raise SystemExit(0)
    try:
        signal.signal(signal.SIGTERM, handler)
        signal.signal(signal.SIGINT, handler)
    except Exception:
        pass


_last = 0.0
_sched_lock = threading.Lock()

def schedule(db_path, min_gap=10):
    """نسخة سريعة بعد أي تعديل، بحد أدنى 10 ثواني بين النسخ."""
    global _last
    if not enabled():
        return
    now = time.time()
    with _sched_lock:
        if now - _last < min_gap:
            return
        _last = now
    threading.Thread(target=upload, args=(db_path,), daemon=True).start()
