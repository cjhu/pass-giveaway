// =====================================================================
// Pass giveaway: backend for the claim page, backed by this Google Sheet.
// The page itself is on GitHub Pages. This script holds the address and the claim list.
// Edit CONFIG, then Deploy > New deployment > Web app (see README).
// =====================================================================

const CONFIG = {
  // Only shown to someone AFTER a successful claim. Never sent to the page before that.
  address: '123 Example St, Redwood City, CA 94061',
  pickupNote: 'Your envelope will be in the box by the front door with your name on it. ' +
              'Pickup anytime 9am to 8pm, through Sunday Dec 14. No need to knock.',

  passes: {
    guest: { label: 'Complimentary guest pass', total: 6 },
    fmv:   { label: 'FMV flight simulator pass', total: 8 },
  },
  maxPerPerson: 2,          // per pass type
  sheetName: 'Claims',
  pageTitle: 'Free passes: claim yours',
};

const HEADERS = ['Timestamp', 'Name', 'Phone', 'Guest', 'FMV', 'Envelope label', 'Device', 'Picked up?'];

// ---------- web app entry (JSON API for the GitHub Pages front end) ----------
// GET  .../exec?action=status            -> remaining counts
// POST .../exec  body: {"action":"claim"|"lookup", ...}  (sent as text/plain to skip CORS preflight)
function doGet(e) {
  return json_(getStatus());
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_(fail_('Bad request.'));
  }
  if (body.action === 'claim') return json_(claim(body));
  if (body.action === 'lookup') return json_(lookup(body));
  return json_(fail_('Unknown action.'));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ---------- called from the page ----------
function getStatus() {
  const claims = readClaims_(getSheet_());
  return {
    title: CONFIG.pageTitle,
    remaining: remaining_(claims),
    labels: { guest: CONFIG.passes.guest.label, fmv: CONFIG.passes.fmv.label },
    max: CONFIG.maxPerPerson,
  };
}

function claim(input) {
  input = input || {};
  const name = cleanName_(input.name);
  const phone = normPhone_(input.phone);
  const device = String(input.device || '').slice(0, 64);
  const want = { guest: clampQty_(input.guest), fmv: clampQty_(input.fmv) };

  if (name.length < 2) return fail_('Please enter your name. First + last is best, it goes on your envelope.');
  if (phone.length < 10 || phone.length > 15) return fail_('Please enter a valid phone number.');
  if (want.guest + want.fmv === 0) return fail_('Pick at least one pass.');

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    return fail_('Lots of people claiming at once. Try again in a few seconds.');
  }

  try {
    const sh = getSheet_();
    const claims = readClaims_(sh);

    if (claims.some(c => c.phone === phone)) {
      return fail_('This phone number already has a claim. Use "Already claimed?" below to see your pickup details.', 'duplicate');
    }
    if (device && claims.some(c => c.device === device)) {
      return fail_('Passes were already claimed from this device. One claim per person, please.', 'duplicate');
    }

    const rem = remaining_(claims);
    const got = { guest: Math.min(want.guest, rem.guest), fmv: Math.min(want.fmv, rem.fmv) };
    if (got.guest + got.fmv === 0) return fail_('Sorry, those are all gone now.', 'soldout');

    const label = envelopeLabel_(name, got);
    // Leading apostrophe keeps the phone stored as text (no lost digits / sci notation).
    sh.appendRow([new Date(), name, "'" + phone, got.guest, got.fmv, label, device, '']);
    SpreadsheetApp.flush();

    const result = success_({ name: name, guest: got.guest, fmv: got.fmv });
    result.partial = got.guest < want.guest || got.fmv < want.fmv;
    return result;
  } finally {
    lock.releaseLock();
  }
}

// Lets someone re-open their pickup details. Needs phone + first name to match.
function lookup(input) {
  input = input || {};
  const phone = normPhone_(input.phone);
  const first = firstWord_(input.name);
  if (!phone || !first) return fail_('Enter the name and phone you claimed with.');
  const c = readClaims_(getSheet_()).find(x => x.phone === phone && firstWord_(x.name) === first);
  if (!c) return fail_("Couldn't find a claim with that name + phone.");
  return success_(c);
}

// ---------- helpers ----------
function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CONFIG.sheetName);
  if (!sh) sh = ss.insertSheet(CONFIG.sheetName);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sh;
}

function readClaims_(sh) {
  const n = sh.getLastRow() - 1;
  if (n <= 0) return [];
  return sh.getRange(2, 1, n, 7).getValues()
    .filter(r => String(r[1]).trim() !== '')            // skip blank rows if you delete one
    .map(r => ({
      name: String(r[1]),
      phone: normPhone_(r[2]),
      guest: Number(r[3]) || 0,
      fmv: Number(r[4]) || 0,
      device: String(r[6] || ''),
    }));
}

function remaining_(claims) {
  const used = claims.reduce((a, c) => ({ guest: a.guest + c.guest, fmv: a.fmv + c.fmv }), { guest: 0, fmv: 0 });
  return {
    guest: Math.max(0, CONFIG.passes.guest.total - used.guest),
    fmv: Math.max(0, CONFIG.passes.fmv.total - used.fmv),
  };
}

function success_(c) {
  return {
    ok: true,
    name: c.name,
    guest: c.guest,
    fmv: c.fmv,
    labels: { guest: CONFIG.passes.guest.label, fmv: CONFIG.passes.fmv.label },
    address: CONFIG.address,
    pickupNote: CONFIG.pickupNote,
  };
}

function fail_(message, code) {
  return { ok: false, message: message, code: code || 'error' };
}

function normPhone_(p) {
  let d = String(p == null ? '' : p).replace(/\D/g, '');
  if (d.length === 11 && d.charAt(0) === '1') d = d.slice(1); // +1 US
  return d;
}

function cleanName_(n) {
  return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function firstWord_(n) {
  return cleanName_(n).split(' ')[0].toLowerCase();
}

function clampQty_(q) {
  const n = Math.floor(Number(q) || 0);
  return Math.max(0, Math.min(CONFIG.maxPerPerson, n));
}

function envelopeLabel_(name, got) {
  const parts = [];
  if (got.guest) parts.push(got.guest + ' guest');
  if (got.fmv) parts.push(got.fmv + ' FMV');
  return name + ': ' + parts.join(' + ');
}
