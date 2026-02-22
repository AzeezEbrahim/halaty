// ==================== State ====================
var SID = null;
var CURRENT_PAGE = 0;
var TOTAL_PAGES = 1;
var BASE = window.location.pathname.replace(/\/$/, '');
var ENTITY_COLORS = {
  lab_result: '#22c55e', medication: '#f59e0b', diagnosis: '#ef4444',
  vital_sign: '#3b82f6', patient_info: '#a855f7', allergy: '#ec4899',
  procedure: '#14b8a6', clinical_note: '#6b7280'
};

// ==================== Helpers ====================
function esc(s) {
  if (s == null) return '';
  var d = document.createElement('div');
  d.textContent = String(s);
  return d.innerHTML;
}

function setLayer(name, status, time, detail) {
  var el = document.getElementById('ls-' + name);
  if (el) { el.textContent = status; el.className = 'layer-badge ' + status; }
  var tl = document.getElementById('lt-' + name);
  if (tl) tl.textContent = time != null ? time + 's' : '';
  var dl = document.getElementById('ld-' + name);
  if (dl) dl.textContent = detail || '';
}

function showError(msg) {
  document.getElementById('globalError').innerHTML =
    '<div class="error-box">' + esc(msg) + '</div>';
}

function clearError() {
  document.getElementById('globalError').innerHTML = '';
}

async function api(method, path, body) {
  var opts = { method: method };
  if (body instanceof FormData) {
    opts.body = body;
  } else if (body) {
    opts.headers = { 'Content-Type': 'application/json' };
    opts.body = JSON.stringify(body);
  }
  var r = await fetch(BASE + path, opts);
  var data = await r.json();
  if (!r.ok && data.error) throw new Error(data.error);
  if (data.error && !data.status) throw new Error(data.error);
  return data;
}

// ==================== Tabs ====================
document.querySelectorAll('.tab-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    document.querySelectorAll('.tab-btn').forEach(function(b) { b.classList.remove('active'); });
    document.querySelectorAll('.tab-panel').forEach(function(p) { p.classList.remove('active'); });
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

function switchToTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach(function(b) { b.classList.remove('active'); });
  document.querySelectorAll('.tab-panel').forEach(function(p) { p.classList.remove('active'); });
  var btn = document.querySelector('[data-tab="' + tabId + '"]');
  if (btn) btn.classList.add('active');
  var panel = document.getElementById(tabId);
  if (panel) panel.classList.add('active');
}

// ==================== Upload ====================
var dropzone = document.getElementById('dropzone');
var fileInput = document.getElementById('fileInput');

dropzone.addEventListener('click', function() { fileInput.click(); });
dropzone.addEventListener('dragover', function(e) { e.preventDefault(); dropzone.classList.add('drag-over'); });
dropzone.addEventListener('dragleave', function() { dropzone.classList.remove('drag-over'); });
dropzone.addEventListener('drop', function(e) {
  e.preventDefault();
  dropzone.classList.remove('drag-over');
  if (e.dataTransfer.files.length) doUpload(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', function() {
  if (fileInput.files.length) doUpload(fileInput.files[0]);
});

async function doUpload(file) {
  clearError();
  var fd = new FormData();
  fd.append('file', file);
  try {
    var d = await api('POST', '/upload', fd);
    SID = d.session_id;
    CURRENT_PAGE = 0;
    document.getElementById('fileInfo').style.display = '';
    document.getElementById('fileName').textContent = d.filename;
    document.getElementById('fileSize').textContent = (d.size / 1024).toFixed(1) + ' KB';
    document.getElementById('fileMime').textContent = d.mime_type;
    // Enable buttons
    ['btnRunAll', 'btnInput', 'btnExtract', 'btnNormalize', 'btnEmbed'].forEach(function(id) {
      document.getElementById(id).disabled = false;
    });
    // Reset layers
    ['input', 'extract', 'normalize', 'confidence', 'embed'].forEach(function(n) {
      setLayer(n, 'pending', null, '');
    });
  } catch (e) {
    showError('Upload failed: ' + e.message);
  }
}

// ==================== Pipeline Steps ====================
document.getElementById('btnInput').addEventListener('click', doInput);
document.getElementById('btnExtract').addEventListener('click', doExtract);
document.getElementById('btnNormalize').addEventListener('click', doNormalize);
document.getElementById('btnEmbed').addEventListener('click', doEmbed);
document.getElementById('btnRunAll').addEventListener('click', doRunAll);

async function doInput() {
  if (!SID) return;
  clearError();
  setLayer('input', 'running', null, '');
  var prov = document.getElementById('ocrProvider').value;
  try {
    var d = await api('POST', '/' + SID + '/input?ocr_provider=' + prov);
    TOTAL_PAGES = d.num_pages || 1;
    setLayer('input', 'done', d.time, d.input_method + (d.ocr_provider ? ' (' + d.ocr_provider + ')' : ''));
    var h = '<div class="result-panel">';
    h += 'Method: ' + esc(d.input_method);
    if (d.ocr_provider) h += ' (OCR: ' + esc(d.ocr_provider) + ')';
    h += '\nPages: ' + d.num_pages + '  Chars: ' + d.chars;
    h += '\nHas Layout: ' + d.has_layout;
    h += '\n\n' + esc((d.text || '').substring(0, 10000));
    h += '</div>';
    document.getElementById('inputResult').innerHTML = h;
  } catch (e) {
    setLayer('input', 'error', null, e.message);
    document.getElementById('inputResult').innerHTML = '<div class="error-box">' + esc(e.message) + '</div>';
  }
}

async function doExtract() {
  if (!SID) return;
  clearError();
  setLayer('extract', 'running', null, '');
  var flow = document.getElementById('extractionFlow').value;
  try {
    var d = await api('POST', '/' + SID + '/extract?flow=' + flow);
    setLayer('extract', 'done', d.time, flow);
    renderExtraction(d);
    loadDocPage();
  } catch (e) {
    setLayer('extract', 'error', null, e.message);
    document.getElementById('extractResult').innerHTML = '<div class="error-box">' + esc(e.message) + '</div>';
  }
}

function renderExtraction(d) {
  var ec = d.entity_counts || {};
  var h = '<div style="margin-bottom:12px;display:flex;gap:4px;flex-wrap:wrap">';
  h += '<span class="tag tag-green">' + (ec.lab_results || 0) + ' labs</span>';
  h += '<span class="tag tag-blue">' + (ec.vital_signs || 0) + ' vitals</span>';
  h += '<span class="tag tag-orange">' + (ec.medications || 0) + ' meds</span>';
  h += '<span class="tag tag-red">' + (ec.diagnoses || 0) + ' diag</span>';
  h += '<span class="tag tag-purple">' + (ec.patient_info || 0) + ' patient</span>';
  h += '<span class="tag tag-pink">' + (ec.allergies || 0) + ' allergy</span>';
  h += '<span class="tag tag-teal">' + (ec.procedures || 0) + ' proc</span>';
  h += '</div>';

  if (d.summary) {
    h += '<div class="info-card"><h4>Summary</h4><div style="font-size:.85rem">' + esc(d.summary) + '</div></div>';
  }

  // Lab results table
  if (d.lab_results && d.lab_results.length) {
    h += '<h4 style="margin:12px 0 4px;font-size:.85rem">Lab Results</h4>';
    h += '<div style="max-height:300px;overflow:auto">';
    h += '<table class="data"><tr><th>Test</th><th>Value</th><th>Unit</th><th>Range</th><th>Status</th></tr>';
    d.lab_results.forEach(function(r) {
      var st = r.is_critical ? '<span class="tag tag-red">critical</span>'
             : r.is_abnormal ? '<span class="tag tag-orange">abnormal</span>'
             : '<span class="tag tag-green">normal</span>';
      var ref = (r.reference_min != null && r.reference_max != null) ? r.reference_min + '-' + r.reference_max : '-';
      h += '<tr><td>' + esc(r.test_name) + '</td><td>' + r.value + '</td><td>' + esc(r.unit) + '</td>';
      h += '<td>' + ref + '</td><td>' + st + '</td></tr>';
    });
    h += '</table></div>';
  }

  // Vital signs
  if (d.vital_signs && d.vital_signs.length) {
    h += '<h4 style="margin:12px 0 4px;font-size:.85rem">Vital Signs</h4>';
    d.vital_signs.forEach(function(v) {
      var val = v.value_secondary ? v.value_primary + '/' + v.value_secondary : v.value_primary;
      h += '<span class="tag tag-blue" style="margin:2px">' + esc(v.vital_type) + ': ' + val + ' ' + esc(v.unit) + '</span>';
    });
  }

  // Medications
  if (d.medications && d.medications.length) {
    h += '<h4 style="margin:12px 0 4px;font-size:.85rem">Medications</h4>';
    d.medications.forEach(function(m) {
      var txt = m.name;
      if (m.dosage_amount) txt += ' ' + m.dosage_amount + (m.dosage_unit || '');
      if (m.frequency) txt += ' ' + m.frequency;
      h += '<span class="tag tag-orange" style="margin:2px">' + esc(txt) + '</span>';
    });
  }

  // Diagnoses
  if (d.diagnoses && d.diagnoses.length) {
    h += '<h4 style="margin:12px 0 4px;font-size:.85rem">Diagnoses</h4>';
    d.diagnoses.forEach(function(di) {
      h += '<span class="tag tag-red" style="margin:2px">' + esc(di.name) + '</span>';
    });
  }

  // Comparison (both mode)
  if (d.comparison) {
    var lc = d.comparison.entity_counts || {};
    h += '<h4 style="margin:16px 0 4px;font-size:.85rem;color:var(--primary)">LLM Comparison</h4>';
    h += '<div style="display:flex;gap:4px;flex-wrap:wrap">';
    h += '<span class="tag tag-green">' + (lc.lab_results || 0) + ' labs</span>';
    h += '<span class="tag tag-blue">' + (lc.vital_signs || 0) + ' vitals</span>';
    h += '<span class="tag tag-orange">' + (lc.medications || 0) + ' meds</span>';
    h += '<span class="tag tag-red">' + (lc.diagnoses || 0) + ' diag</span>';
    h += '</div>';
  }

  document.getElementById('extractResult').innerHTML = h;
}

async function doNormalize() {
  if (!SID) return;
  clearError();
  setLayer('normalize', 'running', null, '');
  setLayer('confidence', 'running', null, '');
  try {
    var d = await api('POST', '/' + SID + '/normalize');
    setLayer('normalize', 'done', d.time_normalize, '');
    setLayer('confidence', 'done', d.time_confidence, '');
    renderNormalize(d);
    loadInsights();
  } catch (e) {
    setLayer('normalize', 'error', null, e.message);
    document.getElementById('normResult').innerHTML = '<div class="error-box">' + esc(e.message) + '</div>';
  }
}

function renderNormalize(d) {
  var h = '';
  if (d.lab_results && d.lab_results.length) {
    h += '<div style="max-height:400px;overflow:auto">';
    h += '<table class="data"><tr><th>Original</th><th>Canonical</th><th>Unit</th><th>Value</th><th>Method</th><th>Category</th><th>Conf</th></tr>';
    d.lab_results.forEach(function(r) {
      var mc = r.mapping_method === 'static_map' ? 'tag-green'
             : r.mapping_method === 'llm_verified' ? 'tag-blue' : 'tag-orange';
      var cc = r.confidence >= 0.85 ? 'tag-green'
             : r.confidence >= 0.6 ? 'tag-orange' : 'tag-red';
      h += '<tr>';
      h += '<td>' + esc(r.test_name) + '</td>';
      h += '<td><strong>' + esc(r.canonical_name || '-') + '</strong></td>';
      h += '<td>' + esc(r.canonical_unit || r.raw_unit) + '</td>';
      h += '<td>' + (r.normalized_value != null ? r.normalized_value : r.raw_value) + '</td>';
      h += '<td><span class="tag ' + mc + '">' + esc(r.mapping_method || '-') + '</span></td>';
      h += '<td>' + esc(r.category || '-') + '</td>';
      h += '<td><span class="tag ' + cc + '">' + (r.confidence * 100).toFixed(0) + '%</span></td>';
      h += '</tr>';
    });
    h += '</table></div>';
  }

  if (d.medications && d.medications.length) {
    h += '<h4 style="margin:12px 0 4px;font-size:.85rem">Medication Codes</h4>';
    d.medications.forEach(function(m) {
      var code = m.code ? m.code.code : '-';
      h += '<div style="font-size:.8rem">' + esc(m.name) + ': <span class="tag tag-blue">' + esc(code) + '</span></div>';
    });
  }

  if (d.diagnoses && d.diagnoses.length) {
    h += '<h4 style="margin:12px 0 4px;font-size:.85rem">Diagnosis Codes</h4>';
    d.diagnoses.forEach(function(di) {
      var code = di.code ? di.code.code : '-';
      h += '<div style="font-size:.8rem">' + esc(di.name) + ': <span class="tag tag-blue">' + esc(code) + '</span></div>';
    });
  }

  document.getElementById('normResult').innerHTML = h || '<div style="color:var(--muted)">No normalization data.</div>';
}

async function doEmbed() {
  if (!SID) return;
  clearError();
  setLayer('embed', 'running', null, '');
  try {
    var d = await api('POST', '/' + SID + '/embed');
    setLayer('embed', 'done', d.time, d.total_vectors + ' vectors');
    var h = '<div class="result-panel">';
    h += 'Raw chunks: ' + d.raw_chunks + '\n';
    h += 'Canonical facts: ' + d.canonical_facts + '\n';
    h += 'Total vectors: ' + d.total_vectors + '\n';
    h += 'Dimensions: ' + d.embedding_dimensions + '\n';
    h += '\nSample facts:\n';
    (d.sample_facts || []).forEach(function(f) { h += '  - ' + esc(f) + '\n'; });
    h += '</div>';
    document.getElementById('embedResult').innerHTML = h;
  } catch (e) {
    setLayer('embed', 'error', null, e.message);
    document.getElementById('embedResult').innerHTML = '<div class="error-box">' + esc(e.message) + '</div>';
  }
}

async function doRunAll() {
  if (!SID) return;
  clearError();
  ['input', 'extract', 'normalize', 'confidence', 'embed'].forEach(function(n) {
    setLayer(n, 'running', null, '');
  });
  var prov = document.getElementById('ocrProvider').value;
  var flow = document.getElementById('extractionFlow').value;
  try {
    var d = await api('POST', '/' + SID + '/run-all?ocr_provider=' + prov + '&flow=' + flow);
    var res = d.results || {};

    // Update layers from results
    if (res.input) {
      if (res.input.status === 'ok') {
        setLayer('input', 'done', res.input.time, (res.input.method || '') + (d.ocr_provider ? ' (' + d.ocr_provider + ')' : ''));
      } else {
        setLayer('input', 'error', null, res.input.error || '');
      }
    }
    if (res.extract) {
      if (res.extract.status === 'ok') {
        setLayer('extract', 'done', res.extract.time, res.extract.flow || flow);
      } else if (res.extract.status === 'error') {
        setLayer('extract', 'error', null, res.extract.error || '');
      }
    }
    if (res.normalize) {
      setLayer('normalize', res.normalize.status === 'ok' ? 'done' : 'error',
               res.normalize.time, res.normalize.error || '');
    }
    if (res.confidence) {
      setLayer('confidence', res.confidence.status === 'ok' ? 'done' : 'error',
               res.confidence.time, res.confidence.error || '');
    }
    if (res.embed) {
      if (res.embed.status === 'ok') {
        setLayer('embed', 'done', res.embed.time, (res.embed.chunks + res.embed.facts) + ' vectors');
      } else {
        setLayer('embed', 'error', null, res.embed.error || '');
      }
    }

    // Get total pages
    if (d.layers && d.layers.input && d.layers.input.pages) {
      TOTAL_PAGES = d.layers.input.pages;
    }

    // Load results into tabs
    loadInsights();
    loadDocPage();
    loadJsonTab();

    // Show errors if any
    var errors = [];
    for (var k in res) {
      if (res[k].status === 'error') errors.push(k + ': ' + res[k].error);
    }
    if (errors.length) showError(errors.join('\n'));

  } catch (e) {
    showError('Run All failed: ' + e.message);
    ['input', 'extract', 'normalize', 'confidence', 'embed'].forEach(function(n) {
      setLayer(n, 'error', null, '');
    });
  }
}

// ==================== Insights ====================
async function loadInsights() {
  if (!SID) return;
  try {
    var d = await api('GET', '/' + SID + '/insights');
    renderInsights(d);
  } catch (e) {
    // Silently ignore - insights not ready yet
  }
}

function renderInsights(d) {
  var h = '';

  // Patient Info
  if (d.patient_info) {
    var pi = d.patient_info;
    h += '<div class="info-card"><h4 style="color:var(--purple)">Patient Information</h4>';
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px">';
    if (pi.name) h += '<div><div style="color:var(--muted);font-size:.7rem">Name</div><div class="val" style="font-size:.9rem">' + esc(pi.name) + '</div></div>';
    if (pi.age) h += '<div><div style="color:var(--muted);font-size:.7rem">Age</div><div class="val" style="font-size:.9rem">' + pi.age + '</div></div>';
    if (pi.gender) h += '<div><div style="color:var(--muted);font-size:.7rem">Gender</div><div class="val" style="font-size:.9rem">' + esc(pi.gender) + '</div></div>';
    if (pi.date_of_birth) h += '<div><div style="color:var(--muted);font-size:.7rem">DOB</div><div class="val" style="font-size:.9rem">' + esc(pi.date_of_birth) + '</div></div>';
    if (pi.mrn) h += '<div><div style="color:var(--muted);font-size:.7rem">MRN</div><div class="val" style="font-size:.9rem">' + esc(pi.mrn) + '</div></div>';
    h += '</div></div>';
  }

  // Allergies
  if (d.allergies && d.allergies.length) {
    h += '<div class="info-card"><h4 style="color:var(--pink)">Allergies</h4>';
    d.allergies.forEach(function(a) {
      var sev = a.severity ? '<span class="severity-badge sev-' + a.severity + '">' + esc(a.severity) + '</span>' : '';
      h += '<div style="padding:3px 0;font-size:.85rem">' + esc(a.substance);
      if (a.reaction) h += ' &mdash; ' + esc(a.reaction);
      h += ' ' + sev + '</div>';
    });
    h += '</div>';
  }

  // Lab Results
  if (d.lab_chart && d.lab_chart.length) {
    h += '<h4 style="font-size:.85rem;margin:12px 0 6px">Lab Results</h4>';
    h += '<div style="max-height:300px;overflow:auto"><table class="data">';
    h += '<tr><th>Name</th><th>Value</th><th>Unit</th><th>Range</th><th>Status</th><th>Category</th></tr>';
    d.lab_chart.forEach(function(r) {
      var st = r.is_critical ? '<span class="tag tag-red">critical</span>'
             : r.is_abnormal ? '<span class="tag tag-orange">abnormal</span>'
             : '<span class="tag tag-green">normal</span>';
      var ref = (r.ref_min != null && r.ref_max != null) ? r.ref_min + '-' + r.ref_max : '-';
      h += '<tr><td><strong>' + esc(r.name) + '</strong></td><td>' + r.value + '</td>';
      h += '<td>' + esc(r.unit) + '</td><td>' + ref + '</td><td>' + st + '</td>';
      h += '<td>' + esc(r.category || '-') + '</td></tr>';
    });
    h += '</table></div>';
  }

  // Vitals
  if (d.vitals && d.vitals.length) {
    h += '<h4 style="font-size:.85rem;margin:12px 0 6px">Vital Signs</h4>';
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px">';
    d.vitals.forEach(function(v) {
      var val = v.secondary ? v.value + '/' + v.secondary : v.value;
      h += '<div class="info-card"><h4>' + esc(v.type) + '</h4><div class="val">' + val + '</div>';
      h += '<div style="color:var(--muted);font-size:.75rem">' + esc(v.unit) + '</div></div>';
    });
    h += '</div>';
  }

  // Medications
  if (d.medications && d.medications.length) {
    h += '<h4 style="font-size:.85rem;margin:12px 0 6px">Medications</h4>';
    h += '<table class="data"><tr><th>Name</th><th>Dosage</th><th>Frequency</th><th>ATC</th></tr>';
    d.medications.forEach(function(m) {
      h += '<tr><td>' + esc(m.name) + '</td><td>' + (m.dosage ? esc(m.dosage) : '-') + '</td>';
      h += '<td>' + (m.frequency ? esc(m.frequency) : '-') + '</td>';
      h += '<td>' + (m.atc_code ? '<span class="tag tag-blue">' + esc(m.atc_code) + '</span>' : '-') + '</td></tr>';
    });
    h += '</table>';
  }

  // Diagnoses
  if (d.diagnoses && d.diagnoses.length) {
    h += '<h4 style="font-size:.85rem;margin:12px 0 6px">Diagnoses</h4>';
    h += '<table class="data"><tr><th>Name</th><th>Date</th><th>ICD-10</th></tr>';
    d.diagnoses.forEach(function(di) {
      h += '<tr><td>' + esc(di.name) + '</td><td>' + (di.date ? esc(di.date) : '-') + '</td>';
      h += '<td>' + (di.icd_code ? '<span class="tag tag-blue">' + esc(di.icd_code) + '</span>' : '-') + '</td></tr>';
    });
    h += '</table>';
  }

  // Procedures
  if (d.procedures && d.procedures.length) {
    h += '<h4 style="font-size:.85rem;margin:12px 0 6px;color:var(--teal)">Procedures</h4>';
    h += '<table class="data"><tr><th>Name</th><th>Date</th><th>Provider</th></tr>';
    d.procedures.forEach(function(p) {
      h += '<tr><td>' + esc(p.name) + '</td><td>' + (p.date ? esc(p.date) : '-') + '</td>';
      h += '<td>' + (p.provider ? esc(p.provider) : '-') + '</td></tr>';
    });
    h += '</table>';
  }

  // Clinical Notes
  if (d.clinical_notes && d.clinical_notes.length) {
    h += '<h4 style="font-size:.85rem;margin:12px 0 6px">Clinical Notes</h4>';
    d.clinical_notes.forEach(function(n) {
      h += '<details style="margin-bottom:4px"><summary style="cursor:pointer;font-size:.85rem;color:var(--primary)">';
      h += esc(n.note_type) + '</summary>';
      h += '<div style="padding:8px;font-size:.8rem;color:var(--muted);background:var(--surface);border-radius:4px;margin-top:4px">';
      h += esc(n.content) + '</div></details>';
    });
  }

  // Quality
  var ec = d.entity_counts || {};
  var total = 0;
  for (var k in ec) total += ec[k];
  h += '<h4 style="font-size:.85rem;margin:16px 0 6px;color:var(--muted)">Pipeline Quality</h4>';
  h += '<div style="font-size:.8rem;line-height:1.8">';
  h += 'Total entities: <strong>' + total + '</strong><br>';
  h += 'Flow: <span class="tag tag-purple">' + esc(d.extraction_flow || '-') + '</span><br>';
  var cd = d.confidence_distribution || {};
  h += 'Confidence: <span class="tag tag-green">' + (cd.high || 0) + ' high</span> ';
  h += '<span class="tag tag-orange">' + (cd.medium || 0) + ' medium</span> ';
  h += '<span class="tag tag-red">' + (cd.low || 0) + ' low</span><br>';
  h += 'Normalization: ';
  var nc = d.normalization_coverage || {};
  for (var m in nc) h += '<span class="tag tag-blue">' + m + ': ' + nc[m] + '</span> ';
  h += '</div>';

  document.getElementById('insightsResult').innerHTML = h;
}

// ==================== Document Viewer ====================
document.getElementById('btnPrevPage').addEventListener('click', function() { changePage(-1); });
document.getElementById('btnNextPage').addEventListener('click', function() { changePage(1); });
document.getElementById('toggleOverlay').addEventListener('change', function() { loadDocPage(); });

function changePage(delta) {
  var np = CURRENT_PAGE + delta;
  if (np >= 0 && np < TOTAL_PAGES) {
    CURRENT_PAGE = np;
    loadDocPage();
  }
}

async function loadDocPage() {
  if (!SID) return;
  document.getElementById('pageInfo').textContent = 'Page ' + (CURRENT_PAGE + 1) + ' / ' + TOTAL_PAGES;
  var container = document.getElementById('docViewerContainer');
  container.innerHTML = '<div style="text-align:center;padding:20px"><div class="spinner"></div> Loading page...</div>';

  try {
    var imgUrl = BASE + '/' + SID + '/page/' + CURRENT_PAGE;
    var showOverlay = document.getElementById('toggleOverlay').checked;

    // Fetch word data if overlay enabled
    var wordData = null;
    if (showOverlay) {
      try {
        wordData = await api('GET', '/' + SID + '/words/' + CURRENT_PAGE);
      } catch (e) {
        // Words not available yet
      }
    }

    // Build HTML
    var html = '<div style="position:relative;display:inline-block;width:100%">';
    html += '<img id="docImg" src="' + imgUrl + '" style="display:block;max-width:100%;width:100%">';
    if (wordData && wordData.words && wordData.annotated_count > 0) {
      html += '<svg id="wordOverlay" style="position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none"></svg>';
    }
    html += '</div>';

    if (wordData) {
      html += '<div style="margin-top:8px;font-size:.75rem;color:var(--muted)">';
      html += wordData.word_count + ' words, ' + wordData.annotated_count + ' annotated';
      html += '</div>';
    }

    container.innerHTML = html;

    // Draw overlay when image loads
    var img = document.getElementById('docImg');
    if (img) {
      img.onload = function() {
        if (wordData && wordData.annotated_count > 0) {
          drawOverlay(img, wordData);
        }
      };
      if (img.complete && img.naturalWidth > 0) {
        if (wordData && wordData.annotated_count > 0) {
          drawOverlay(img, wordData);
        }
      }
    }
  } catch (e) {
    container.innerHTML = '<div class="error-box">' + esc(e.message || 'Failed to load page') + '</div>';
  }
}

function drawOverlay(img, wordData) {
  var svg = document.getElementById('wordOverlay');
  if (!svg || !wordData.words || !wordData.words.length) return;

  var pw = 0, ph = 0;
  for (var i = 0; i < wordData.words.length; i++) {
    if (wordData.words[i].page_width && wordData.words[i].page_height) {
      pw = wordData.words[i].page_width;
      ph = wordData.words[i].page_height;
      break;
    }
  }
  if (!pw || !ph) return;

  var imgW = img.clientWidth;
  var imgH = img.clientHeight;
  var scaleX = imgW / pw;
  var scaleY = imgH / ph;

  svg.setAttribute('viewBox', '0 0 ' + imgW + ' ' + imgH);

  var rects = '';
  var colors = wordData.entity_colors || ENTITY_COLORS;

  wordData.words.forEach(function(w, idx) {
    if (!w.entities || !w.entities.length) return;
    var cat = w.entities[0].category;
    var color = colors[cat] || '#6b7280';
    var x = w.bbox[0] * scaleX;
    var y = w.bbox[1] * scaleY;
    var width = (w.bbox[2] - w.bbox[0]) * scaleX;
    var height = (w.bbox[3] - w.bbox[1]) * scaleY;

    rects += '<rect x="' + x + '" y="' + y + '" width="' + width + '" height="' + height + '"';
    rects += ' fill="' + color + '" opacity="0.3" rx="2"';
    rects += ' style="pointer-events:all;cursor:pointer"';
    rects += ' data-idx="' + idx + '"/>';
  });

  svg.innerHTML = rects;

  // Add event listeners for tooltips
  svg.querySelectorAll('rect').forEach(function(rect) {
    rect.addEventListener('mouseenter', function(evt) {
      var idx = parseInt(rect.getAttribute('data-idx'));
      var w = wordData.words[idx];
      if (!w || !w.entities || !w.entities.length) return;
      var e = w.entities[0];
      var catLabel = e.category.replace(/_/g, ' ');
      var color = colors[e.category] || '#6b7280';
      var tip = document.getElementById('tooltipBox');
      tip.innerHTML = '<div style="color:' + color + ';font-weight:600;text-transform:capitalize">' + esc(catLabel) + '</div>'
        + '<div style="margin-top:4px">' + esc(e.name) + '</div>'
        + (e.details && e.details !== e.name ? '<div style="color:var(--muted);margin-top:2px;font-size:.7rem">' + esc(e.details) + '</div>' : '');
      tip.style.display = 'block';
      tip.style.left = (evt.clientX + 12) + 'px';
      tip.style.top = (evt.clientY + 12) + 'px';
    });
    rect.addEventListener('mousemove', function(evt) {
      var tip = document.getElementById('tooltipBox');
      tip.style.left = (evt.clientX + 12) + 'px';
      tip.style.top = (evt.clientY + 12) + 'px';
    });
    rect.addEventListener('mouseleave', function() {
      document.getElementById('tooltipBox').style.display = 'none';
    });
  });
}

// ==================== JSON Tab ====================
async function loadJsonTab() {
  if (!SID) return;
  try {
    var d = await api('GET', '/' + SID + '/json');
    document.getElementById('jsonResult').innerHTML =
      '<div class="result-panel">' + esc(JSON.stringify(d, null, 2)) + '</div>';
  } catch (e) {
    // Not ready yet
  }
}

// ==================== Save & Chat ====================
document.getElementById('btnLoadProfiles').addEventListener('click', loadProfiles);
document.getElementById('btnSave').addEventListener('click', doSave);
document.getElementById('btnChat').addEventListener('click', doChat);
document.getElementById('chatQuery').addEventListener('keydown', function(e) {
  if (e.key === 'Enter') doChat();
});

async function loadProfiles() {
  try {
    var d = await api('GET', '/db/profiles');
    var sel = document.getElementById('saveProfile');
    sel.innerHTML = '<option value="">Select profile...</option>';
    (d.profiles || []).forEach(function(p) {
      var opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = (p.full_name || 'Profile') + ' (' + p.id.substring(0, 8) + ')';
      sel.appendChild(opt);
    });
    document.getElementById('btnSave').disabled = false;
  } catch (e) {
    document.getElementById('saveResult').innerHTML =
      '<div class="error-box">Could not load profiles: ' + esc(e.message) + '</div>';
  }
}

async function doSave() {
  if (!SID) return;
  var pid = document.getElementById('saveProfile').value;
  if (!pid) { alert('Select a profile first'); return; }
  document.getElementById('saveResult').innerHTML = '<div class="spinner"></div> Saving...';
  try {
    var fd = new FormData();
    fd.append('profile_id', pid);
    var d = await api('POST', '/' + SID + '/save', fd);
    document.getElementById('saveResult').innerHTML =
      '<div class="success-box">Saved! Document: ' + esc(d.document_id) +
      ', Embeddings: ' + d.embeddings_saved +
      (d.embeddings_error ? ' (embed error: ' + esc(d.embeddings_error) + ')' : '') + '</div>';
  } catch (e) {
    document.getElementById('saveResult').innerHTML =
      '<div class="error-box">Save failed: ' + esc(e.message) + '</div>';
  }
}

async function doChat() {
  var q = document.getElementById('chatQuery').value.trim();
  var pid = document.getElementById('saveProfile').value;
  if (!q) return;
  if (!pid) { alert('Select a profile first (in Save section)'); return; }
  document.getElementById('chatResult').innerHTML = '<div class="spinner"></div> Thinking...';
  try {
    var fd = new FormData();
    fd.append('query', q);
    fd.append('profile_id', pid);
    var d = await api('POST', '/db/chat', fd);
    var h = '';
    if (d.answer) {
      h += '<div class="chat-answer">' + esc(d.answer) + '</div>';
    } else if (d.warning) {
      h += '<div style="color:var(--orange);font-size:.85rem">' + esc(d.warning) + '</div>';
    }
    if (d.sources && d.sources.length) {
      h += '<div style="font-size:.8rem;color:var(--muted);margin-top:8px">Sources:</div>';
      d.sources.forEach(function(s) {
        h += '<div style="padding:6px;margin:4px 0;background:var(--surface2);border-radius:4px;font-size:.8rem">';
        h += '<strong>' + esc(s.document_title) + '</strong> ';
        h += '<span style="color:var(--primary)">' + (s.similarity * 100).toFixed(0) + '%</span>';
        h += '<div style="color:var(--muted);margin-top:4px">' + esc(s.chunk_text) + '</div></div>';
      });
    }
    document.getElementById('chatResult').innerHTML = h || '<div style="color:var(--muted)">No response.</div>';
  } catch (e) {
    document.getElementById('chatResult').innerHTML = '<div class="error-box">' + esc(e.message) + '</div>';
  }
}
