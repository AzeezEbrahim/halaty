/**
 * Create a demo account with made-up health data, for trying Halaty locally.
 *
 *   pnpm demo
 *
 * Only runs against a local Supabase, unless DEMO_ALLOW_REMOTE=true, which
 * `pnpm demo:cloud` sets. Does nothing if the account already exists.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

// Variables that are already set win over the file.
const envFile = join(dirname(fileURLToPath(import.meta.url)), '../../../apps/web/.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const allowRemote = process.env.DEMO_ALLOW_REMOTE === 'true';

const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_APP_URL } = process.env;
const email = process.env.DEMO_USER_EMAIL;
const password = process.env.DEMO_USER_PASSWORD;

if (!NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !email || !password) {
  throw new Error('Set the Supabase keys, DEMO_USER_EMAIL and DEMO_USER_PASSWORD in apps/web/.env.local');
}
if (!allowRemote && !['127.0.0.1', 'localhost'].includes(new URL(NEXT_PUBLIC_SUPABASE_URL).hostname)) {
  throw new Error(`Refusing to add demo data: ${NEXT_PUBLIC_SUPABASE_URL} is not a local Supabase`);
}

const db = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

/** Unwrap a Supabase response, or stop with its error. */
async function ok(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

const dateMonthsAgo = (months) => {
  const date = new Date();
  date.setDate(15);
  date.setMonth(date.getMonth() - months);
  return date.toISOString().slice(0, 10);
};

/** A minimal one-page PDF, so the demo documents open in the viewer. */
function pdf(lines) {
  const escape = (text) => text.replace(/[\\()]/g, '\\$&');
  const text = lines
    .map((line, i) => `BT /F1 ${i === 0 ? 20 : 12} Tf 60 ${770 - i * 26} Td (${escape(line)}) Tj ET`)
    .join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, 'latin1');
}

// name, LOINC code, category, unit, normal min, normal max, one value per report (oldest first)
const LABS = [
  ['Hemoglobin', '718-7', 'hematology', 'g/dL', 12, 15.5, [11.4, 11.9, 12.6, 13.2]],
  ['Glucose (fasting)', '1558-6', 'chemistry', 'mg/dL', 70, 99, [118, 112, 104, 96]],
  ['Hemoglobin A1c', '4548-4', 'chemistry', '%', 4, 5.6, [6.3, 6.1, 5.8, 5.5]],
  ['Total Cholesterol', '2093-3', 'lipids', 'mg/dL', 0, 200, [238, 221, 204, 189]],
  ['LDL Cholesterol', '13457-7', 'lipids', 'mg/dL', 0, 130, [158, 144, 128, 112]],
  ['HDL Cholesterol', '2085-9', 'lipids', 'mg/dL', 40, 100, [44, 47, 51, 54]],
  ['Vitamin D', '62292-8', 'chemistry', 'ng/mL', 30, 100, [16, 22, 29, 38]],
  ['TSH', '3016-3', 'endocrinology', 'mIU/L', 0.4, 4, [2.6, 2.4, 2.5, 2.3]],
  ['Creatinine', '2160-0', 'chemistry', 'mg/dL', 0.5, 1.1, [0.8, 0.79, 0.82, 0.8]],
];

const REPORTS = [
  { title: 'Annual Checkup Blood Test', monthsAgo: 10, hospital: 'City Medical Center', doctor: 'Dr. Omar Saleh', tags: ['blood test', 'checkup'] },
  { title: 'Follow-up Blood Test', monthsAgo: 7, hospital: 'City Medical Center', doctor: 'Dr. Omar Saleh', tags: ['blood test'] },
  { title: 'Mid-year Lab Report', monthsAgo: 4, hospital: 'Green Valley Clinic', doctor: 'Dr. Lina Haddad', tags: ['blood test'] },
  { title: 'Latest Blood Test Results', monthsAgo: 1, hospital: 'Green Valley Clinic', doctor: 'Dr. Lina Haddad', tags: ['blood test', 'follow-up'] },
];

const existing = await ok(db.from('users').select('id').eq('email', email).maybeSingle());
if (existing) {
  console.log(`Demo account ${email} already exists`);
  process.exit(0);
}

// The sign-up trigger creates the user, owner profile, subscription and credits.
const { user: authUser } = await ok(
  db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { first_name: 'Layla', last_name: 'Hassan' },
  }),
);
const user = await ok(
  db.from('users').select('id, active_profile_id').eq('external_auth_id', authUser.id).single(),
);
const profileId = user.active_profile_id;

// The top plan, so that no feature is locked.
const subscription = await ok(db.from('subscriptions').select('id').eq('user_id', user.id).single());
await ok(db.rpc('admin_upgrade_subscription_tier', { p_subscription_id: subscription.id, p_new_tier: 'family' }));
const credits = await ok(db.from('ai_credits').select('credits_monthly_allocation').eq('user_id', user.id).single());
await ok(db.from('ai_credits').update({ credits_remaining: credits.credits_monthly_allocation }).eq('user_id', user.id));

// Skip the first-visit tour.
await ok(db.from('users').update({ onboarding_completed_at: new Date().toISOString() }).eq('id', user.id));
await ok(
  db.from('profiles').update({
    date_of_birth: '1988-04-12',
    gender: 'female',
    height_cm: 165,
    weight_kg: 66,
    blood_type: 'O+',
    allergies: ['Penicillin'],
    chronic_conditions: ['Prediabetes'],
  }).eq('id', profileId),
);
await ok(
  db.from('profiles').insert([
    { user_id: user.id, profile_type: 'family_member', relationship: 'spouse', first_name: 'Yousef', last_name: 'Hassan', gender: 'male', date_of_birth: '1985-09-03', blood_type: 'A+', display_order: 2 },
    { user_id: user.id, profile_type: 'family_member', relationship: 'child', first_name: 'Maya', last_name: 'Hassan', gender: 'female', date_of_birth: '2017-02-20', blood_type: 'O+', display_order: 3 },
  ]),
);

const documentIds = [];
for (const [index, report] of REPORTS.entries()) {
  const id = randomUUID();
  const date = dateMonthsAgo(report.monthsAgo);
  const path = `${authUser.id}/${profileId}/${id}.pdf`;
  const abnormal = ([, , , , min, max, values]) => values[index] < min || values[index] > max;
  const flagged = LABS.filter(abnormal).map(([name]) => name);
  const summary = flagged.length
    ? `${LABS.length} tests found. Outside the normal range: ${flagged.join(', ')}.`
    : `${LABS.length} tests found. All results are within the normal range.`;
  const file = pdf([
    report.title,
    'DEMO DATA - not a real medical record',
    `Patient: Layla Hassan    Date: ${date}`,
    `${report.hospital} - ${report.doctor}`,
    '',
    ...LABS.map(([name, , , unit, min, max, values]) => `${name}: ${values[index]} ${unit}   (normal ${min} - ${max})`),
  ]);

  await ok(db.storage.from('documents').upload(path, file, { contentType: 'application/pdf' }));
  await ok(
    db.from('documents').insert({
      id,
      profile_id: profileId,
      title: report.title,
      file_path: path,
      file_name: `${report.title}.pdf`,
      file_size_bytes: file.length,
      file_format: 'pdf',
      document_date: date,
      hospital_name: report.hospital,
      doctor_name: report.doctor,
      tags: report.tags,
      processing_status: 'completed',
      ai_summary: summary,
    }),
  );
  await ok(
    db.from('lab_results').insert(
      LABS.map((lab, order) => {
        const [name, code, category, unit, min, max, values] = lab;
        return {
          document_id: id,
          profile_id: profileId,
          test_name: name,
          test_code: code,
          canonical_name: name,
          category,
          value: values[index],
          normalized_value: values[index],
          raw_value_text: String(values[index]),
          unit,
          canonical_unit: unit,
          reference_min: min,
          reference_max: max,
          original_reference_min: min,
          original_reference_max: max,
          is_abnormal: abnormal(lab),
          test_date: date,
          extraction_confidence: 0.97,
          mapping_method: 'alias',
          sort_order: order,
        };
      }),
    ),
  );
  documentIds.push(id);
}

await ok(
  db.from('diagnoses').insert([
    { document_id: documentIds[0], profile_id: profileId, name: 'Prediabetes', diagnosis_code: 'R73.03', diagnosis_date: dateMonthsAgo(10) },
    { document_id: documentIds[0], profile_id: profileId, name: 'Vitamin D deficiency', diagnosis_code: 'E55.9', diagnosis_date: dateMonthsAgo(10) },
  ]),
);

// months ago, systolic, diastolic, heart rate, weight (kg)
const VITALS = [
  [10, 134, 87, 82, 73],
  [8, 131, 85, 80, 71.5],
  [6, 127, 83, 77, 69.8],
  [4, 124, 81, 75, 68.4],
  [2, 120, 79, 72, 67.1],
  [0, 117, 76, 70, 66],
];
await ok(
  db.from('vital_signs').insert(
    VITALS.flatMap(([monthsAgo, systolic, diastolic, heartRate, weight]) => {
      const base = { profile_id: profileId, measurement_date: dateMonthsAgo(monthsAgo) };
      return [
        { ...base, vital_type: 'blood_pressure', value_primary: systolic, value_secondary: diastolic, unit: 'mmHg' },
        { ...base, vital_type: 'heart_rate', value_primary: heartRate, value_secondary: null, unit: 'bpm' },
        { ...base, vital_type: 'weight', value_primary: weight, value_secondary: null, unit: 'kg' },
      ];
    }),
  ),
);

// The app reads frequency as "every N units", so twice a day is every 12 hours.
const medications = await ok(
  db.from('medications').insert([
    { profile_id: profileId, source_document_id: documentIds[0], ai_suggested: true, user_confirmed: true, name: 'Metformin', dosage_amount: 500, dosage_unit: 'mg', frequency_count: 12, frequency_unit: 'hour', instructions: 'Take with food', prescribed_by: 'Dr. Omar Saleh', prescribed_for: 'Prediabetes', start_date: dateMonthsAgo(10), end_date: null, is_active: true },
    { profile_id: profileId, source_document_id: documentIds[0], ai_suggested: true, user_confirmed: true, name: 'Vitamin D3', dosage_amount: 50000, dosage_unit: 'IU', frequency_count: 1, frequency_unit: 'week', instructions: 'Take after a meal', prescribed_by: 'Dr. Omar Saleh', prescribed_for: 'Vitamin D deficiency', start_date: dateMonthsAgo(10), end_date: null, is_active: true },
    { profile_id: profileId, source_document_id: null, ai_suggested: false, user_confirmed: false, name: 'Ibuprofen', dosage_amount: 400, dosage_unit: 'mg', frequency_count: 8, frequency_unit: 'hour', instructions: 'Five days only', prescribed_by: 'Dr. Lina Haddad', prescribed_for: 'Back pain', start_date: dateMonthsAgo(5), end_date: dateMonthsAgo(4), is_active: false },
  ]).select('id'),
);

const caseStudy = await ok(
  db.from('case_studies').insert({
    profile_id: profileId,
    created_by_user_id: user.id,
    title: 'Blood sugar follow-up',
    description: 'Lab results and medication from the last 10 months, for a second opinion.',
  }).select('id').single(),
);
await ok(
  db.from('case_study_items').insert(
    [
      { document_id: documentIds[0], medication_id: null },
      { document_id: documentIds.at(-1), medication_id: null },
      { document_id: null, medication_id: medications[0].id },
    ].map((item, i) => ({ ...item, case_study_id: caseStudy.id, display_order: i + 1 })),
  ),
);

const shareToken = randomBytes(24).toString('base64url');
await ok(
  db.from('shares').insert({
    case_study_id: caseStudy.id,
    share_token: shareToken,
    short_code: `layla-${randomBytes(5).toString('hex')}`,
    // A public demo keeps working for as long as it is online.
    expires_at: allowRemote ? null : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  }),
);

const conversation = await ok(
  db.from('conversations').insert({
    user_id: user.id,
    profile_id: profileId,
    title: 'Are any of my results abnormal?',
  }).select('id').single(),
);
await ok(
  db.from('chat_messages').insert([
    { conversation_id: conversation.id, role: 'user', content: 'Are any of my results abnormal?', created_at: new Date(Date.now() - 60_000).toISOString() },
    {
      conversation_id: conversation.id,
      role: 'assistant',
      content: `No. In your latest blood test (${dateMonthsAgo(1)}), all ${LABS.length} results are within the normal range.

Ten months ago, several were outside it. Three have changed the most:

- **Hemoglobin A1c:** 6.3% to 5.5%
- **LDL Cholesterol:** 158 to 112 mg/dL
- **Vitamin D:** 16 to 38 ng/mL

This is a summary of your records, not medical advice. Your doctor can tell you what it means for your treatment.`,
      created_at: new Date().toISOString(),
    },
  ]),
);

console.log(`Demo account ready: ${email}`);
console.log(`Shared case link:   ${NEXT_PUBLIC_APP_URL}/share/${shareToken}`);
