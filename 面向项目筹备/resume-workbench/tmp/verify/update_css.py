from pathlib import Path

path = Path('src/index.css')
text = path.read_text(encoding='utf-8')

photo_css = '''
.photo-control {
  display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 10px; align-items: center;
  margin: 9px 0 8px; padding: 9px;
  background: linear-gradient(145deg, #fbf8f1, #f5efe4);
  border: 1px solid var(--line-soft); border-radius: 4px;
}
.photo-control-thumb {
  width: 56px; height: 78px; border-radius: 3px; overflow: hidden;
  display: grid; place-items: center; color: #8a9c95; background: #fff;
  border: 1px solid #d9cebd; box-shadow: inset 0 0 0 3px #f7f3ea;
}
.photo-control-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.photo-control-copy { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.photo-control-copy strong { font-size: 11px; color: var(--pine-2); }
.photo-control-copy span { font-size: 9.5px; line-height: 1.45; color: var(--muted); }
.photo-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 3px; }
.photo-action {
  display: inline-flex; align-items: center; gap: 4px; padding: 4px 7px;
  border: 1px solid var(--line); border-radius: 3px; background: #fff;
  color: var(--pine-2); font-size: 9.5px; line-height: 1.2; cursor: pointer;
}
.photo-action:hover { border-color: #b6a98f; }
.photo-action.danger { color: var(--red); border-color: #e2c7c0; background: #fff9f7; }
.photo-action.disabled { opacity: 0.6; pointer-events: none; }
.photo-action input { display: none; }
.photo-tip { font-size: 9.5px; line-height: 1.5; color: var(--muted); margin-bottom: 7px; }

'''

anchor = '.file-name code { display: block; font-size: 9.5px; color: var(--ink-soft); margin-top: 3px; word-break: break-all; line-height: 1.5; }\n'
if anchor not in text:
    raise SystemExit('photo css anchor not found')
text = text.replace(anchor, anchor + photo_css, 1)

sheet_css = '''
.print-sheet {
  --sheet-ink: #17231f;
  --sheet-muted: #5e6b66;
  --sheet-teal: #143f36;
  --sheet-teal-2: #1e5a4b;
  --sheet-coral: #bf5a41;
  --sheet-gold: #c89c58;
  --sheet-mist: #edf5f1;
  --sheet-line: #d6e4de;
  position: relative;
  width: 100%;
  max-width: 820px;
  aspect-ratio: 210 / 297;
  margin: 0 auto;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: #fff;
  box-shadow: 0 2px 6px rgba(20, 26, 24, 0.08), 0 28px 60px -34px rgba(20, 26, 24, 0.62);
  color: var(--sheet-ink);
  font-family: var(--sans);
  font-size: 11.5px;
  line-height: 1.62;
  -webkit-font-smoothing: antialiased;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

.sheet-hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8mm;
  min-height: 43mm;
  padding: 5.5mm 10mm 5mm 13mm;
  overflow: hidden;
  color: #fffaf0;
  background:
    radial-gradient(circle at 88% 6%, rgba(200, 156, 88, 0.24), transparent 32%),
    radial-gradient(circle at 58% 130%, rgba(191, 90, 65, 0.22), transparent 46%),
    linear-gradient(125deg, #0c2822 0%, #123a31 54%, #1d5849 100%);
}
.sheet-hero::before {
  content: '';
  position: absolute; inset: 0 0 auto; height: 3px;
  background: linear-gradient(90deg, var(--sheet-coral) 0 28%, var(--sheet-gold) 28% 54%, rgba(255,255,255,0.24) 54% 100%);
}
.sheet-hero::after {
  content: 'CV';
  position: absolute; right: 38mm; bottom: -15mm;
  font-family: var(--serif); font-size: 92px; font-weight: 700;
  line-height: 1; color: rgba(255, 255, 255, 0.045); letter-spacing: -0.08em;
  pointer-events: none;
}
.sheet-hero-copy { position: relative; z-index: 1; flex: 1; min-width: 0; }
.sheet-kicker {
  display: flex; align-items: center; gap: 7px;
  font-family: var(--mono); font-size: 7px; letter-spacing: 0.16em;
  color: rgba(255, 250, 240, 0.66);
}
.sheet-kicker span {
  padding: 2px 6px; border: 1px solid rgba(255,255,255,0.3);
  color: #f0cf98; letter-spacing: 0.12em;
}
.sheet-hero h1 {
  margin-top: 5px; font-family: var(--serif); font-size: 31px; font-weight: 600;
  line-height: 1.08; letter-spacing: 0.14em; color: #fffdf8;
  text-shadow: 0 1px 0 rgba(0,0,0,0.18);
}
.sheet-role {
  display: flex; align-items: center; gap: 7px; margin-top: 5px;
  font-size: 11.5px; color: #efd4a5; letter-spacing: 0.1em;
}
.sheet-role > span { width: 17px; height: 1px; background: var(--sheet-coral); }
.sheet-contact {
  display: grid; grid-template-columns: minmax(0, 0.86fr) minmax(0, 1.14fr);
  gap: 3px 17px; margin-top: 10px; max-width: 390px;
  font-size: 9.6px; line-height: 1.45; color: rgba(255, 253, 248, 0.9);
}
.sheet-contact span { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.sheet-contact small {
  flex: 0 0 auto; font-family: var(--mono); font-size: 6.2px;
  letter-spacing: 0.08em; color: #d7b87d; white-space: nowrap;
}
.sheet-photo {
  position: relative; z-index: 1; flex: 0 0 auto;
  width: 28mm; height: 38mm; padding: 1.5mm;
  background: #fffdf8; box-shadow: 0 9px 24px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.4);
  transform: rotate(0.35deg);
}
.sheet-photo::after {
  content: ''; position: absolute; right: -2px; bottom: -2px; width: 7mm; height: 7mm;
  border-right: 2px solid var(--sheet-gold); border-bottom: 2px solid var(--sheet-gold);
}
.sheet-photo img { width: 100%; height: 100%; display: block; object-fit: cover; }
.sheet-photo-empty {
  height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 4px; text-align: center; color: #3b685b;
  border: 0.5mm dashed rgba(30, 90, 75, 0.45);
  background: linear-gradient(145deg, #fffefb, #f1f7f3);
}
.sheet-photo-empty strong { font-family: var(--serif); font-size: 15px; letter-spacing: 0.15em; font-weight: 600; }
.sheet-photo-empty span { font-family: var(--mono); font-size: 6.5px; letter-spacing: 0.12em; color: #7c958c; }
.sheet-photo-empty em { font-style: normal; font-family: var(--mono); font-size: 6px; color: #a0afa9; }

.sheet-main { flex: 1; display: flex; flex-direction: column; padding: 4mm 12mm 0; }
.sheet-intro { padding-bottom: 2.5mm; border-bottom: 1px solid var(--sheet-line); }
.sheet-summary { font-size: 11px; line-height: 1.72; color: #2a3732; }
.sheet-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 2mm; }
.sheet-tags span {
  padding: 1px 8px; border: 1px solid #cfdfd8; border-radius: 999px;
  background: var(--sheet-mist); color: #245c4d; font-size: 8.5px; line-height: 1.55;
  letter-spacing: 0.02em;
}
.sheet-section { margin-top: 3.4mm; }
.sheet-section > h2 {
  display: flex; align-items: center; gap: 7px; margin-bottom: 2mm;
  padding-bottom: 1.1mm; border-bottom: 1px solid var(--sheet-line);
  font-family: var(--serif); font-size: 13px; font-weight: 600; line-height: 1.25;
  color: var(--sheet-teal); letter-spacing: 0.08em;
}
.sheet-section > h2 > span {
  width: 19px; height: 17px; display: grid; place-items: center;
  background: var(--sheet-coral); color: #fff; border-radius: 1px;
  font-family: var(--mono); font-size: 6.5px; font-weight: 500; letter-spacing: 0;
}
.sheet-section > h2 small {
  margin-left: auto; font-family: var(--mono); font-size: 6.3px; font-weight: 400;
  letter-spacing: 0.12em; color: #9b8768; white-space: nowrap;
}
.sheet-project {
  position: relative; margin-bottom: 2.1mm; padding-left: 3mm;
  border-left: 0.55mm solid #d8e7e1;
}
.sheet-project:first-of-type { border-left-color: rgba(191, 90, 65, 0.72); }
.sheet-project-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.sheet-project-head strong { font-size: 11.5px; line-height: 1.42; color: #173f36; font-weight: 600; }
.sheet-project-head > span {
  flex: 0 0 auto; padding: 0 5px; border-radius: 2px; background: #fbefeb;
  color: #a44c38; font-family: var(--mono); font-size: 7.5px; line-height: 1.7;
}
.sheet-project-sub {
  display: flex; flex-wrap: wrap; align-items: center; gap: 4px;
  margin-top: 0.5mm; color: #6f7c77; font-size: 8.7px; line-height: 1.45;
}
.sheet-project-sub i { font-style: normal; color: #b6c5bf; }
.sheet-project ul { margin: 1.2mm 0 0; padding-left: 3.2mm; }
.sheet-project li { margin-bottom: 0.55mm; color: #293530; font-size: 10.3px; line-height: 1.64; }
.sheet-project li::marker { color: var(--sheet-coral); font-size: 0.8em; }
.sheet-project li strong { color: var(--sheet-teal-2); font-weight: 600; }
.sheet-project li strong::after { content: '：'; color: #7e948b; font-weight: 400; }
.sheet-project li > span { color: #293530; }
.sheet-skills { display: flex; flex-direction: column; }
.sheet-skills p {
  display: grid; grid-template-columns: 25mm minmax(0, 1fr); gap: 3mm; align-items: start;
  padding: 1.2mm 0; border-bottom: 1px dashed #dbe7e2; font-size: 10.1px; line-height: 1.6;
}
.sheet-skills p:last-child { border-bottom: 0; }
.sheet-skills strong {
  padding: 0.3mm 4px; border-radius: 2px; background: var(--sheet-mist);
  color: #245c4d; font-size: 8.7px; font-weight: 600; text-align: center; line-height: 1.55;
}
.sheet-skills span { color: #293530; }
.sheet-edu {
  padding: 2mm 3mm; border: 1px solid #dbe7e2; border-left: 0.7mm solid var(--sheet-gold);
  background: linear-gradient(105deg, #f2f8f5, #fbfdfc 72%);
}
.sheet-honors { margin-top: 1mm; color: #68756f; font-size: 8.8px; line-height: 1.55; }
.risk-mark { font-style: normal; font-size: 8.5px; color: #b0432e; margin-left: 4px; }
.risk-mark.ev-partial { color: #a1762f; }
.risk-mark.ev-verified { color: #2e6a58; }

.sheet-foot {
  min-height: 9mm; margin-top: auto; padding: 0 12mm;
  display: flex; align-items: center; gap: 8px;
  color: rgba(245, 250, 247, 0.82);
  background:
    linear-gradient(90deg, rgba(191, 90, 65, 0.85) 0 1.5mm, transparent 1.5mm),
    linear-gradient(100deg, #102f28, #1b5143);
}
.sheet-foot-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--sheet-gold); flex: 0 0 auto; }
.sheet-foot > div { display: flex; align-items: baseline; gap: 7px; min-width: 0; }
.sheet-foot strong { font-family: var(--serif); font-size: 9.5px; font-weight: 600; letter-spacing: 0.1em; color: #fff9ed; }
.sheet-foot small { font-family: var(--mono); font-size: 6.5px; letter-spacing: 0.08em; color: #a9c2b8; }
.sheet-foot-edition { margin-left: auto; font-family: var(--mono); font-size: 6.8px; letter-spacing: 0.06em; color: #d9c29b; }

.print-sheet.dense { font-size: 10.8px; }
.print-sheet.dense .sheet-hero { min-height: 40mm; padding-top: 4mm; padding-bottom: 4mm; }
.print-sheet.dense .sheet-main { padding-top: 3mm; }
.print-sheet.dense .sheet-section { margin-top: 2.5mm; }
.print-sheet.dense .sheet-project { margin-bottom: 1.3mm; }
.print-sheet.dense .sheet-project li { font-size: 9.8px; line-height: 1.55; }
.print-sheet.dense .sheet-skills p { padding: 0.8mm 0; font-size: 9.7px; line-height: 1.5; }
'''

start_marker = '.print-sheet {\n'
end_marker = '/* ---------- settings ---------- */'
start = text.index(start_marker)
end = text.index(end_marker, start)
text = text[:start] + sheet_css.strip() + '\n\n' + text[end:]

print_css = '''/* ---------- print ---------- */
@media print {
  @page { size: A4; margin: 0; }
  html, body { width: 210mm; min-width: 210mm; background: #fff !important; }
  .sidebar, .topbar, .mobile-menu-btn, .sidebar-scrim, .toast, .modal-backdrop,
  .page-head, .export-side, .preview-bar, .preview-meta, .banner { display: none !important; }
  .app-shell, .main-shell { display: block !important; }
  .main-content { padding: 0 !important; max-width: none !important; }
  .page { gap: 0 !important; }
  .export-grid { display: block !important; }
  .export-preview { width: 100% !important; }
  .print-sheet {
    width: 210mm !important;
    max-width: 210mm !important;
    min-height: 296.8mm;
    aspect-ratio: auto !important;
    margin: 0 !important;
    box-shadow: none !important;
    font-size: 9.15pt;
    line-height: 1.56;
    color: #17231f;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .print-sheet .sheet-hero { min-height: 42mm; padding: 5.3mm 10mm 4.8mm 13mm; gap: 8mm; break-inside: avoid; }
  .print-sheet .sheet-hero h1 { font-size: 24pt; }
  .print-sheet .sheet-kicker { font-size: 6.2pt; }
  .print-sheet .sheet-role { font-size: 9.2pt; }
  .print-sheet .sheet-contact { max-width: 100mm; gap: 2.2pt 9pt; margin-top: 6pt; font-size: 7.7pt; }
  .print-sheet .sheet-contact small { font-size: 5.1pt; }
  .print-sheet .sheet-photo { width: 28mm; height: 38mm; padding: 1.5mm; }
  .print-sheet .sheet-photo-empty strong { font-size: 11pt; }
  .print-sheet .sheet-photo-empty span { font-size: 5.2pt; }
  .print-sheet .sheet-photo-empty em { font-size: 4.8pt; }
  .print-sheet .sheet-main { padding: 3.7mm 12mm 0; }
  .print-sheet .sheet-intro { padding-bottom: 2mm; }
  .print-sheet .sheet-summary { font-size: 8.8pt; line-height: 1.6; }
  .print-sheet .sheet-tags { margin-top: 1.4mm; }
  .print-sheet .sheet-tags span { font-size: 6.9pt; line-height: 1.45; }
  .print-sheet .sheet-section { margin-top: 3mm; break-inside: avoid; }
  .print-sheet .sheet-section > h2 { margin-bottom: 1.5mm; padding-bottom: 0.9mm; font-size: 10.4pt; }
  .print-sheet .sheet-section > h2 > span { width: 16px; height: 14px; font-size: 5.3pt; }
  .print-sheet .sheet-section > h2 small { font-size: 5.1pt; }
  .print-sheet .sheet-project { margin-bottom: 1.6mm; padding-left: 2.4mm; break-inside: avoid; }
  .print-sheet .sheet-project-head strong { font-size: 9.3pt; }
  .print-sheet .sheet-project-head > span { font-size: 6.2pt; }
  .print-sheet .sheet-project-sub { font-size: 7pt; }
  .print-sheet .sheet-project ul { margin-top: 0.9mm; }
  .print-sheet .sheet-project li { margin-bottom: 0.35mm; font-size: 8.35pt; line-height: 1.55; }
  .print-sheet .sheet-skills p { grid-template-columns: 24mm minmax(0, 1fr); padding: 0.85mm 0; font-size: 8.2pt; line-height: 1.5; }
  .print-sheet .sheet-skills strong { font-size: 7pt; }
  .print-sheet .sheet-edu { padding: 1.5mm 2.5mm; }
  .print-sheet .sheet-honors { font-size: 7.2pt; }
  .print-sheet .sheet-foot { min-height: 8.5mm; padding: 0 12mm; }
  .print-sheet .sheet-foot strong { font-size: 7.8pt; }
  .print-sheet .sheet-foot small, .print-sheet .sheet-foot-edition { font-size: 5.7pt; }
  .print-sheet.dense { font-size: 8.8pt; }
  .print-sheet.dense .sheet-hero { min-height: 40mm; padding-top: 4.4mm; padding-bottom: 4mm; }
  .print-sheet.dense .sheet-main { padding-top: 3mm; }
  .print-sheet.dense .sheet-section { margin-top: 2.2mm; }
  .print-sheet.dense .sheet-project { margin-bottom: 1mm; }
  .print-sheet.dense .sheet-project li { font-size: 7.95pt; line-height: 1.48; }
  .print-sheet.dense .sheet-skills p { padding: 0.55mm 0; font-size: 7.8pt; line-height: 1.42; }
  .risk-mark { display: none !important; }
}
'''

print_start = text.index('/* ---------- print ---------- */')
text = text[:print_start] + print_css
path.write_text(text, encoding='utf-8')
print('css updated', len(text))