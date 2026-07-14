// ─── Supabase config ──────────────────────────────────────────────────────────
// Replace these with your actual Supabase project URL and anon key
// Get them at: https://supabase.com/dashboard → your project → Settings → API
const SUPABASE_URL = 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';

const headers = {
  'Content-Type': 'application/json',
  'apikey': SUPABASE_ANON_KEY,
  'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
};

async function supabase(path, method = 'GET', body = null, params = '') {
  const url = `${SUPABASE_URL}/rest/v1/${path}${params}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Supabase error ${res.status}: ${err}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

// ─── Public read: look up a number in the hivemind ───────────────────────────
export async function lookupNumber(phoneNumber) {
  const clean = phoneNumber.replace(/\D/g, '');
  try {
    const rows = await supabase(
      'hive_numbers',
      'GET',
      null,
      `?phone_clean=eq.${clean}&select=*,hive_intel(*)`
    );
    if (!rows || rows.length === 0) return null;
    return rows[0];
  } catch (e) {
    console.warn('Hivemind lookup failed:', e.message);
    return null;
  }
}

// ─── Submit a report to the hivemind ─────────────────────────────────────────
export async function submitReport({ phoneNumber, callType, description, reporterHash }) {
  const clean = phoneNumber.replace(/\D/g, '');
  try {
    // Upsert the number record (increment report count)
    await supabase('hive_numbers', 'POST', {
      phone_clean: clean,
      phone_display: phoneNumber,
      report_count: 1,
      last_seen: new Date().toISOString(),
      call_types: [callType].filter(Boolean)
    }, '?on_conflict=phone_clean');

    // Fetch current record to get id
    const rows = await supabase('hive_numbers', 'GET', null, `?phone_clean=eq.${clean}&select=id,report_count`);
    if (!rows || rows.length === 0) throw new Error('Failed to fetch hive record');
    const hiveId = rows[0].id;

    // Upsert: increment report_count
    await supabase(
      `hive_numbers?id=eq.${hiveId}`,
      'PATCH',
      { report_count: (rows[0].report_count || 0) + 1, last_seen: new Date().toISOString() }
    );

    // Add individual report
    await supabase('hive_reports', 'POST', {
      hive_number_id: hiveId,
      call_type: callType || 'unknown',
      description: description || null,
      reporter_hash: reporterHash || null,
      reported_at: new Date().toISOString()
    });

    return { success: true, hiveId };
  } catch (e) {
    console.warn('Hivemind submit failed:', e.message);
    return { success: false, error: e.message };
  }
}

// ─── Submit caller intelligence (email, company, domain, etc.) ───────────────
export async function submitIntel({ phoneNumber, intelType, value, source, reporterHash }) {
  const clean = phoneNumber.replace(/\D/g, '');
  try {
    const rows = await supabase('hive_numbers', 'GET', null, `?phone_clean=eq.${clean}&select=id`);
    if (!rows || rows.length === 0) throw new Error('Number not in hivemind yet — submit a report first');

    await supabase('hive_intel', 'POST', {
      hive_number_id: rows[0].id,
      intel_type: intelType,  // 'email' | 'company' | 'domain' | 'address' | 'other'
      value,
      source: source || 'community',
      verified: false,
      upvotes: 0,
      reporter_hash: reporterHash || null,
      submitted_at: new Date().toISOString()
    });

    return { success: true };
  } catch (e) {
    console.warn('Intel submit failed:', e.message);
    return { success: false, error: e.message };
  }
}

// ─── Upvote a piece of intel ──────────────────────────────────────────────────
export async function upvoteIntel(intelId) {
  try {
    const rows = await supabase('hive_intel', 'GET', null, `?id=eq.${intelId}&select=upvotes`);
    if (!rows || rows.length === 0) return;
    await supabase(`hive_intel?id=eq.${intelId}`, 'PATCH', { upvotes: (rows[0].upvotes || 0) + 1 });
    return { success: true };
  } catch (e) {
    return { success: false };
  }
}

// ─── Get top reported numbers (leaderboard) ───────────────────────────────────
export async function getTopNumbers(limit = 20) {
  try {
    return await supabase(
      'hive_numbers',
      'GET',
      null,
      `?select=*,hive_intel(intel_type,value,upvotes,verified)&order=report_count.desc&limit=${limit}`
    );
  } catch (e) {
    return [];
  }
}

// ─── AI: build caller profile from all hivemind intel ─────────────────────────
export async function buildCallerProfile(hiveRecord) {
  if (!hiveRecord) return null;
  const intel = hiveRecord.hive_intel || [];
  if (intel.length === 0) return null;

  const intelSummary = intel.map(i => `${i.intel_type}: ${i.value} (${i.upvotes || 0} upvotes${i.verified ? ', verified' : ''})`).join('\n');

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 800,
      system: `You are a spam call investigator. Given community-sourced intelligence about a phone number, 
build a concise caller profile. Identify the likely company, their industry, how they operate, 
and how a victim could use this information to file a complaint or lawsuit.
Return JSON only:
{
  "companyName": "string or null",
  "industry": "string or null", 
  "confidence": "high|medium|low",
  "summary": "2-3 sentence plain-language description",
  "actionableInfo": ["tip 1", "tip 2"],
  "redFlags": ["flag 1"]
}`,
      messages: [{
        role: 'user',
        content: `Phone: ${hiveRecord.phone_display}\nReports: ${hiveRecord.report_count}\nIntelligence:\n${intelSummary}`
      }]
    })
  });

  const data = await res.json();
  const text = data.content?.map(b => b.text || '').join('') || '';
  try { return JSON.parse(text.trim()); } catch { return null; }
}

// ─── Anonymous reporter hash (no PII stored) ──────────────────────────────────
export function getReporterHash() {
  let hash = localStorage.getItem('sf_reporter_hash');
  if (!hash) {
    hash = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('sf_reporter_hash', hash);
  }
  return hash;
}

export function isConfigured() {
  return SUPABASE_URL !== 'YOUR_SUPABASE_URL' && SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';
}
